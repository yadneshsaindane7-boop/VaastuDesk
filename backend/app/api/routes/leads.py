"""
VaastuDesk — Leads REST API Router
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.models.schemas import LeadCreate, LeadOut, LeadUpdate, LeadsListResponse, LiveAlert
from app.services import firebase_service, intent_parser, supabase_service

logger = logging.getLogger(__name__)
router = APIRouter()


class PublicInquiryRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=25)
    intent_type: Optional[str] = Field(default="BUY", max_length=20)
    category: Optional[str] = Field(default=None, max_length=40)
    preferred_locality: Optional[str] = Field(default=None, max_length=120)
    budget_lakhs: Optional[float] = Field(default=None, ge=0)
    urgency: Optional[str] = Field(default=None, max_length=20)
    message: str = Field(..., min_length=3, max_length=1000)


def _normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        return f"+91{digits}"
    if digits.startswith("91") and len(digits) == 12:
        return f"+{digits}"
    return phone.strip()


@router.post("/leads/public", response_model=LeadOut, status_code=status.HTTP_201_CREATED)
async def create_public_lead(body: PublicInquiryRequest) -> LeadOut:
    phone_clean = _normalize_phone(body.phone)
    name_clean = body.name.strip()
    raw_msg = body.message.strip()

    # Compose rich text for intent parser so explicit fields + free text both contribute
    hints: list[str] = []
    if body.intent_type:
        hints.append(body.intent_type)
    if body.category:
        hints.append(body.category)
    if body.preferred_locality:
        hints.append(f"in {body.preferred_locality.strip()}")
    if body.budget_lakhs and body.budget_lakhs > 0:
        hints.append(f"budget {body.budget_lakhs} lakhs")
    if body.urgency:
        hints.append(body.urgency.lower())

    combined_text = f"{' '.join(hints)} — {raw_msg}" if hints else raw_msg
    intent = await intent_parser.parse_intent(combined_text)

    valid_categories = {"1BHK", "2BHK", "3BHK", "COMMERCIAL", "LAND"}
    chosen_category = (
        body.category.upper()
        if body.category and body.category.upper() in valid_categories
        else intent.category
    )
    chosen_locality = (
        body.preferred_locality.strip()
        if body.preferred_locality and body.preferred_locality.strip()
        else intent.preferred_locality
    )
    chosen_intent = (
        body.intent_type.upper()
        if body.intent_type and body.intent_type.upper() in {"BUY", "RENT", "INVEST"}
        else intent.intent_type
    )
    chosen_urgency = (
        body.urgency.upper()
        if body.urgency and body.urgency.upper() in {"HIGH", "MEDIUM", "LOW"}
        else intent.urgency
    )
    budget_max = (
        int(body.budget_lakhs * 100_000)
        if body.budget_lakhs and body.budget_lakhs > 0
        else intent.budget_inr_max
    )

    lead_data = LeadCreate(
        phone=phone_clean,
        name=name_clean,
        raw_message=raw_msg,
        category=chosen_category,
        intent_type=chosen_intent,
        preferred_locality=chosen_locality,
        budget_inr_min=intent.budget_inr_min,
        budget_inr_max=budget_max,
        urgency=chosen_urgency,
        parsed_json=intent.model_dump(),
        source="WEB_PORTAL",
    )

    saved_lead = await supabase_service.create_lead(lead_data)
    lead_id = saved_lead.get("id", "")

    if lead_id:
        await supabase_service.save_message(lead_id, "INBOUND", raw_msg)
        try:
            alert = LiveAlert(
                lead_id=lead_id,
                phone=phone_clean,
                name=name_clean,
                category=chosen_category,
                raw_message=raw_msg,
                status="NEW",
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            firebase_doc_id = await firebase_service.push_live_alert(alert.model_dump())
            if firebase_doc_id:
                sb = supabase_service.get_supabase()
                sb.table("leads").update({"firebase_alert_id": firebase_doc_id}).eq("id", lead_id).execute()
        except Exception as exc:
            logger.warning("Firebase alert skipped for public lead %s: %s", lead_id, exc)

    return LeadOut.model_validate(saved_lead)


@router.get("/leads", response_model=LeadsListResponse)
async def list_leads(
    category: Optional[str] = Query(default=None, description="Filter by property category"),
    lead_status: Optional[str] = Query(default=None, alias="status", description="Filter by lead status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
) -> LeadsListResponse:
    items, total = await supabase_service.get_leads(
        category=category,
        status=lead_status,
        page=page,
        page_size=page_size,
    )
    return LeadsListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=[LeadOut.model_validate(item) for item in items],
    )


@router.get("/leads/{lead_id}", response_model=LeadOut)
async def get_lead(lead_id: str) -> LeadOut:
    lead = await supabase_service.get_lead_by_id(lead_id)
    if not lead:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lead not found")
    return LeadOut.model_validate(lead)


@router.patch("/leads/{lead_id}", response_model=LeadOut)
async def update_lead(lead_id: str, update: LeadUpdate) -> LeadOut:
    try:
        updated = await supabase_service.update_lead(lead_id, update)
        return LeadOut.model_validate(updated)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


@router.get("/leads/{lead_id}/messages")
async def get_lead_messages(lead_id: str) -> list[dict]:
    sb = supabase_service.get_supabase()
    response = (
        sb.table("message_history")
        .select("*")
        .eq("lead_id", lead_id)
        .order("sent_at", desc=False)
        .execute()
    )
    return response.data or []