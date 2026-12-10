"""
VaastuDesk — Pydantic v2 Domain Models (strict typing)
"""
from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Enums as Literal types ───────────────────────────────────
PropertyCategory = str  # '1BHK' | '2BHK' | '3BHK' | 'Commercial' | 'Plot' | 'Rent'
VALID_CATEGORIES = {"1BHK", "2BHK", "3BHK", "Commercial", "Plot", "Rent"}

LeadStatus = str        # 'NEW' | 'CONTACTED' | 'SITE_VISIT' | 'NEGOTIATION' | 'CLOSED' | 'COLD'
VALID_STATUSES = {"NEW", "CONTACTED", "SITE_VISIT", "NEGOTIATION", "CLOSED", "COLD"}

IntentType = str        # 'BUY' | 'SELL' | 'RENT' | 'INVEST' | 'INQUIRY' | 'UNKNOWN'
UrgencyLevel = str      # 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'


# ── Parsed Intent (LLM output) ────────────────────────────────
class ParsedIntent(BaseModel):
    model_config = ConfigDict(strict=True)

    category: Optional[str] = None
    intent_type: str = "UNKNOWN"
    preferred_locality: Optional[str] = None
    budget_inr_min: Optional[int] = None
    budget_inr_max: Optional[int] = None
    urgency: str = "UNKNOWN"
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    raw_parser: str = "regex"  # 'gemini' | 'groq' | 'regex'


# ── Lead Models ───────────────────────────────────────────────
class LeadCreate(BaseModel):
    model_config = ConfigDict(strict=False)

    phone: str
    name: Optional[str] = None
    whatsapp_wa_id: Optional[str] = None
    raw_message: str
    category: Optional[str] = None
    intent_type: str = "UNKNOWN"
    preferred_locality: Optional[str] = None
    budget_inr_min: Optional[int] = None
    budget_inr_max: Optional[int] = None
    urgency: str = "UNKNOWN"
    parsed_json: Optional[dict[str, Any]] = None
    source: str = "WHATSAPP"
    dedup_key: Optional[str] = None
    firebase_alert_id: Optional[str] = None
    broker_id: Optional[str] = None


class LeadUpdate(BaseModel):
    model_config = ConfigDict(strict=False)

    name: Optional[str] = None
    status: Optional[str] = None
    broker_notes: Optional[str] = None
    broker_called_at: Optional[datetime] = None
    site_visit_date: Optional[date] = None
    preferred_locality: Optional[str] = None
    budget_inr_min: Optional[int] = None
    budget_inr_max: Optional[int] = None
    urgency: Optional[str] = None


class LeadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    phone: str
    name: Optional[str] = None
    whatsapp_wa_id: Optional[str] = None
    raw_message: str
    category: Optional[str] = None
    intent_type: str
    preferred_locality: Optional[str] = None
    budget_inr_min: Optional[int] = None
    budget_inr_max: Optional[int] = None
    urgency: str
    status: str
    broker_notes: Optional[str] = None
    broker_called_at: Optional[datetime] = None
    site_visit_date: Optional[date] = None
    parsed_json: Optional[dict[str, Any]] = None
    source: str
    firebase_alert_id: Optional[str] = None
    broker_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class LeadsListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[LeadOut]


# ── Property Models ───────────────────────────────────────────
class PropertyCreate(BaseModel):
    model_config = ConfigDict(strict=False)

    title: str
    category: str
    locality: str
    price_inr: Optional[int] = None
    rent_inr_month: Optional[int] = None
    area_sqft: Optional[float] = None
    floor_number: Optional[int] = None
    total_floors: Optional[int] = None
    bedrooms: Optional[int] = None
    bathrooms: Optional[int] = None
    parking: bool = False
    furnished: bool = False
    description: Optional[str] = None
    broker_remarks: Optional[str] = None
    images: list[str] = Field(default_factory=list)
    broker_id: Optional[str] = None


class PropertyOut(PropertyCreate):
    model_config = ConfigDict(from_attributes=True)

    id: str
    is_available: bool
    created_at: datetime
    updated_at: datetime


# ── Follow-up Models ──────────────────────────────────────────
class FollowUpCreate(BaseModel):
    lead_id: str
    scheduled_at: datetime
    notes: Optional[str] = None


class FollowUpOut(FollowUpCreate):
    id: str
    completed_at: Optional[datetime] = None
    outcome: Optional[str] = None
    created_at: datetime


# ── WhatsApp Webhook Payload Models ───────────────────────────
class WAContactProfile(BaseModel):
    model_config = ConfigDict(extra="allow")
    name: str = ""


class WAContact(BaseModel):
    model_config = ConfigDict(extra="allow")
    profile: WAContactProfile = Field(default_factory=WAContactProfile)
    wa_id: str = ""


class WATextMessage(BaseModel):
    model_config = ConfigDict(extra="allow")
    body: str = ""


class WAMessage(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = ""
    from_: str = Field(default="", alias="from")
    timestamp: str = ""
    type: str = ""
    text: Optional[WATextMessage] = None


class WAValue(BaseModel):
    model_config = ConfigDict(extra="allow")
    messaging_product: str = ""
    messages: list[WAMessage] = Field(default_factory=list)
    contacts: list[WAContact] = Field(default_factory=list)


class WAChange(BaseModel):
    model_config = ConfigDict(extra="allow")
    value: WAValue = Field(default_factory=WAValue)
    field: str = ""


class WAEntry(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = ""
    changes: list[WAChange] = Field(default_factory=list)


class WAWebhookPayload(BaseModel):
    model_config = ConfigDict(extra="allow", populate_by_name=True)
    object: str = ""
    entry: list[WAEntry] = Field(default_factory=list)


# ── Firebase Alert ────────────────────────────────────────────
class LiveAlert(BaseModel):
    lead_id: str
    phone: str
    name: Optional[str] = None
    category: Optional[str] = None
    raw_message: str
    status: str = "NEW"
    created_at: str  # ISO string for Firestore
