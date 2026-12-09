"""
VaastuDesk — Leads REST API Router
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status

from app.models.schemas import LeadOut, LeadUpdate, LeadsListResponse
from app.services import supabase_service

logger = logging.getLogger(__name__)
router = APIRouter()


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
