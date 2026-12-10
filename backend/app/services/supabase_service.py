"""
VaastuDesk — Supabase Database Service
All Supabase reads/writes go through this module.
"""
from __future__ import annotations

import logging
from typing import Any

from app.core.config import settings
from app.models.schemas import LeadCreate, LeadUpdate, PropertyCreate

logger = logging.getLogger(__name__)

_client = None


def get_supabase():
    global _client
    if _client is None:
        try:
            from supabase import create_client, Client  # type: ignore
            _client = create_client(settings.supabase_url, settings.supabase_service_role_key)
        except Exception as exc:
            logger.error("Supabase client init failed: %s", exc)
            raise
    return _client


# ── Leads ────────────────────────────────────────────────────

async def create_lead(lead: LeadCreate) -> dict[str, Any]:
    sb = get_supabase()
    payload = lead.model_dump(exclude_none=True)
    response = sb.table("leads").insert(payload).execute()
    if not response.data:
        raise RuntimeError("Supabase insert failed — no data returned")
    return response.data[0]


async def get_leads(
    category: str | None = None,
    status: str | None = None,
    broker_id: str | None = None,
    page: int = 1,
    page_size: int = 25,
) -> tuple[list[dict[str, Any]], int]:
    sb = get_supabase()
    query = sb.table("leads").select("*", count="exact")

    if broker_id:
        query = query.eq("broker_id", broker_id)
    if category:
        query = query.eq("category", category)
    if status:
        query = query.eq("status", status)

    offset = (page - 1) * page_size
    query = query.order("created_at", desc=True).range(offset, offset + page_size - 1)
    response = query.execute()
    total = response.count or 0
    return response.data or [], total


async def get_lead_by_id(lead_id: str) -> dict[str, Any] | None:
    sb = get_supabase()
    response = sb.table("leads").select("*").eq("id", lead_id).maybe_single().execute()
    return response.data


async def update_lead(lead_id: str, update: LeadUpdate) -> dict[str, Any]:
    sb = get_supabase()
    payload = update.model_dump(exclude_none=True)
    response = sb.table("leads").update(payload).eq("id", lead_id).execute()
    if not response.data:
        raise RuntimeError(f"Lead {lead_id} not found or update failed")
    return response.data[0]


async def save_message(lead_id: str, direction: str, text: str, wa_message_id: str | None = None) -> None:
    sb = get_supabase()
    sb.table("message_history").insert({
        "lead_id": lead_id,
        "direction": direction,
        "message_text": text,
        "wa_message_id": wa_message_id,
    }).execute()


# ── Properties ───────────────────────────────────────────────

async def create_property(prop: PropertyCreate) -> dict[str, Any]:
    sb = get_supabase()
    payload = prop.model_dump(exclude_none=True)
    response = sb.table("properties").insert(payload).execute()
    if not response.data:
        raise RuntimeError("Property insert failed")
    return response.data[0]


async def get_properties(
    category: str | None = None,
    locality: str | None = None,
    broker_id: str | None = None,
    is_available: bool = True,
) -> list[dict[str, Any]]:
    sb = get_supabase()
    query = sb.table("properties").select("*").eq("is_available", is_available)
    if broker_id:
        query = query.eq("broker_id", broker_id)
    if category:
        query = query.eq("category", category)
    if locality:
        query = query.ilike("locality", f"%{locality}%")
    response = query.order("created_at", desc=True).execute()
    return response.data or []
