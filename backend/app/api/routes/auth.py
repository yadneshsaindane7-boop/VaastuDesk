"""
VaastuDesk — Broker Authentication & Profile Router
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.services import supabase_service

router = APIRouter()

SECRET_KEY = (
    os.getenv("AUTH_SECRET_KEY")
    or getattr(settings, "supabase_service_key", "")
    or "vaastudesk-pune-broker-secret-2026"
)


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    phone: str = Field(..., min_length=8, max_length=25)
    password: str = Field(..., min_length=4, max_length=128)
    agency_name: Optional[str] = Field(default="VaastuDesk Pune Realty", max_length=160)
    city: Optional[str] = Field(default="Pune", max_length=80)


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[str] = Field(default=None, min_length=5, max_length=160)
    phone: Optional[str] = Field(default=None, min_length=8, max_length=25)
    agency_name: Optional[str] = Field(default=None, max_length=160)
    city: Optional[str] = Field(default=None, max_length=80)


def _hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_val = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt_val.encode("utf-8"),
        100_000,
    ).hex()
    return f"{salt_val}${digest}"


def _verify_password(password: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt_val, _ = stored.split("$", 1)
    return hmac.compare_digest(_hash_password(password, salt_val), stored)


def _create_token(broker_id: str, email: str) -> str:
    payload = json.dumps({"sub": broker_id, "email": email}).encode("utf-8")
    b64 = base64.urlsafe_b64encode(payload).decode("utf-8")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), b64.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def _decode_token(token: str) -> dict:
    if "." not in token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session token")
    b64, sig = token.split(".", 1)
    expected = hmac.new(SECRET_KEY.encode("utf-8"), b64.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session signature")
    try:
        raw = base64.urlsafe_b64decode(b64.encode("utf-8")).decode("utf-8")
        return json.loads(raw)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed session token") from exc


def _normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        return f"+91{digits}"
    if digits.startswith("91") and len(digits) == 12:
        return f"+{digits}"
    return phone.strip()


def _sanitize_broker(row: dict) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "phone": row["phone"],
        "agency_name": row.get("agency_name") or "VaastuDesk Pune Realty",
        "city": row.get("city") or "Pune",
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
    }


def _extract_bearer(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authorization token")
    return authorization.split(" ", 1)[1].strip()


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
async def register_broker(body: RegisterRequest) -> dict:
    sb = supabase_service.get_supabase()
    email_clean = body.email.strip().lower()
    phone_clean = _normalize_phone(body.phone)

    existing_email = sb.table("brokers").select("id").eq("email", email_clean).execute()
    if existing_email.data:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists. Please sign in.")

    existing_phone = sb.table("brokers").select("id").eq("phone", phone_clean).execute()
    if existing_phone.data:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this mobile number already exists. Please sign in.")

    now_iso = datetime.now(timezone.utc).isoformat()
    record = {
        "name": body.name.strip(),
        "email": email_clean,
        "phone": phone_clean,
        "password_hash": _hash_password(body.password),
        "agency_name": (body.agency_name or "VaastuDesk Pune Realty").strip(),
        "city": (body.city or "Pune").strip(),
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    res = sb.table("brokers").insert(record).execute()
    if not res.data:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to register broker")

    broker = _sanitize_broker(res.data[0])
    token = _create_token(broker["id"], broker["email"])
    return {"token": token, "broker": broker}


@router.post("/auth/login")
async def login_broker(body: LoginRequest) -> dict:
    sb = supabase_service.get_supabase()
    ident = body.identifier.strip()

    if "@" in ident:
        res = sb.table("brokers").select("*").eq("email", ident.lower()).execute()
    else:
        phone_clean = _normalize_phone(ident)
        res = sb.table("brokers").select("*").eq("phone", phone_clean).execute()
        if not res.data:
            res = sb.table("brokers").select("*").eq("phone", ident).execute()

    if not res.data:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No broker account found with those details.")

    row = res.data[0]
    if not _verify_password(body.password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password.")

    broker = _sanitize_broker(row)
    token = _create_token(broker["id"], broker["email"])
    return {"token": token, "broker": broker}


@router.get("/auth/me")
async def get_current_broker(authorization: Optional[str] = Header(default=None)) -> dict:
    token = _extract_bearer(authorization)
    claims = _decode_token(token)
    sb = supabase_service.get_supabase()
    res = sb.table("brokers").select("*").eq("id", claims["sub"]).execute()
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Broker profile not found")
    return {"broker": _sanitize_broker(res.data[0])}


@router.patch("/auth/me")
async def update_current_broker(
    body: ProfileUpdateRequest,
    authorization: Optional[str] = Header(default=None),
) -> dict:
    token = _extract_bearer(authorization)
    claims = _decode_token(token)
    broker_id = claims["sub"]
    sb = supabase_service.get_supabase()

    updates: dict = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if body.name is not None:
        updates["name"] = body.name.strip()
    if body.email is not None:
        email_clean = body.email.strip().lower()
        dup = sb.table("brokers").select("id").eq("email", email_clean).neq("id", broker_id).execute()
        if dup.data:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already in use by another broker.")
        updates["email"] = email_clean
    if body.phone is not None:
        phone_clean = _normalize_phone(body.phone)
        dup_p = sb.table("brokers").select("id").eq("phone", phone_clean).neq("id", broker_id).execute()
        if dup_p.data:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mobile number is already in use by another broker.")
        updates["phone"] = phone_clean
    if body.agency_name is not None:
        updates["agency_name"] = body.agency_name.strip()
    if body.city is not None:
        updates["city"] = body.city.strip()

    res = sb.table("brokers").update(updates).eq("id", broker_id).execute()
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Broker profile not found")

    broker = _sanitize_broker(res.data[0])
    new_token = _create_token(broker["id"], broker["email"])
    return {"token": new_token, "broker": broker}

@router.get("/auth/public-broker")
async def get_public_broker_contact(
    broker_id: Optional[str] = Query(default=None, alias="broker"),
) -> dict:
    sb = supabase_service.get_supabase()
    row = None
    if broker_id:
        try:
            specific = sb.table("brokers").select("id, name, phone, agency_name, city").eq("id", broker_id.strip()).limit(1).execute()
            if specific.data:
                row = specific.data[0]
        except Exception:
            row = None

    if row is None:
        res = sb.table("brokers").select("id, name, phone, agency_name, city").order("created_at", desc=False).limit(1).execute()
        if res.data:
            row = res.data[0]

    if not row:
        return {
            "id": None,
            "name": "Principal Broker",
            "phone": "",
            "agency_name": "VaastuDesk Pune Realty",
            "city": "Pune",
        }
    return {
        "id": row.get("id"),
        "name": row.get("name") or "Principal Broker",
        "phone": row.get("phone") or "",
        "agency_name": row.get("agency_name") or "VaastuDesk Pune Realty",
        "city": row.get("city") or "Pune",
    }