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
from app.services import firebase_service, intent_parser, supabase_service, whatsapp_service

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


class PublicInquiryResponse(BaseModel):
    lead: LeadOut
    auto_reply: str
    whatsapp_sent: bool


def _normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        return f"+91{digits}"
    if digits.startswith("91") and len(digits) == 12:
        return f"+{digits}"
    return phone.strip()


def _build_portal_auto_reply(
    name: str,
    intent_type: str,
    category: Optional[str],
    locality: Optional[str],
    budget_max: Optional[int],
    agency_name: str,
) -> str:
    cat_label = category or "property"
    loc_part = f" in *{locality}*" if locality else ""
    action_word = (
        "rent/lease"
        if intent_type == "RENT"
        else "invest in"
        if intent_type == "INVEST"
        else "buy"
    )

    budget_part = ""
    if budget_max and budget_max > 0:
        if budget_max >= 10_000_000:
            budget_part = f" (budget up to ₹{budget_max / 10_000_000:.2f} Cr)"
        elif budget_max >= 100_000:
            budget_part = f" (budget up to ₹{budget_max / 100_000:.1f} L)"
        else:
            budget_part = f" (budget ₹{budget_max:,})"

    return (
        f"Hi {name}! 👋\n\n"
        f"Thank you for submitting your requirement to *{agency_name}* to {action_word} a *{cat_label}*{loc_part}{budget_part}.\n\n"
        f"Your inquiry has been assigned directly to our Principal Broker. We are shortlisting verified options matching your criteria and will share details with you shortly! 🙏\n\n"
        f"_— {agency_name} | Powered by VaastuDesk_"
    )


@router.post("/leads/public", response_model=PublicInquiryResponse, status_code=status.HTTP_201_CREATED)
async def create_public_lead(body: PublicInquiryRequest) -> PublicInquiryResponse:
    phone_clean = _normalize_phone(body.phone)
    name_clean = body.name.strip()
    raw_msg = body.message.strip()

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

    # Fetch Principal Broker agency name for personalized reply
    sb = supabase_service.get_supabase()
    agency_name = "VaastuDesk Realty"
    try:
        b_res = sb.table("brokers").select("agency_name").order("created_at", desc=False).limit(1).execute()
        if b_res.data and b_res.data[0].get("agency_name"):
            agency_name = b_res.data[0]["agency_name"]
    except Exception:
        pass

    auto_reply = _build_portal_auto_reply(
        name=name_clean,
        intent_type=chosen_intent,
        category=chosen_category,
        locality=chosen_locality,
        budget_max=budget_max,
        agency_name=agency_name,
    )

    # Attempt automatic WhatsApp Cloud API delivery (strips '+' for Meta API format)
    wa_digits = re.sub(r"\D", "", phone_clean)
    whatsapp_sent = await whatsapp_service.send_whatsapp_message(wa_digits, auto_reply)

    if lead_id:
        await supabase_service.save_message(lead_id, "INBOUND", raw_msg)
        await supabase_service.save_message(lead_id, "OUTBOUND", auto_reply)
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
                sb.table("leads").update({"firebase_alert_id": firebase_doc_id}).eq("id", lead_id).execute()
        except Exception as exc:
            logger.warning("Firebase alert skipped for public lead %s: %s", lead_id, exc)

    return PublicInquiryResponse(
        lead=LeadOut.model_validate(saved_lead),
        auto_reply=auto_reply,
        whatsapp_sent=whatsapp_sent,
    )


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