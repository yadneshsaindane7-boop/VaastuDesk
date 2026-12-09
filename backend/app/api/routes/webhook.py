"""
VaastuDesk — WhatsApp Webhook Router
Handles Meta WhatsApp Cloud API webhook verification and incoming messages.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import PlainTextResponse

from app.core.config import settings
from app.models.schemas import WAWebhookPayload, LeadCreate, LiveAlert
from app.services import intent_parser, redis_service, supabase_service, firebase_service, whatsapp_service

logger = logging.getLogger(__name__)
router = APIRouter()


# ── GET /webhook/whatsapp — Meta Verification ─────────────────
@router.get("/whatsapp", response_class=PlainTextResponse)
async def verify_webhook(
    hub_mode: str = Query(default="", alias="hub.mode"),
    hub_verify_token: str = Query(default="", alias="hub.verify_token"),
    hub_challenge: str = Query(default="", alias="hub.challenge"),
) -> str:
    if hub_mode == "subscribe" and hub_verify_token == settings.meta_verify_token:
        logger.info("WhatsApp webhook verified")
        return hub_challenge
    logger.warning("Webhook verification failed — bad token")
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Verification failed")


# ── POST /webhook/whatsapp — Incoming Message Handler ─────────
@router.post("/whatsapp", status_code=status.HTTP_200_OK)
async def receive_message(request: Request) -> dict[str, str]:
    try:
        body = await request.json()
    except Exception:
        return {"status": "ignored", "reason": "unparseable body"}

    try:
        payload = WAWebhookPayload.model_validate(body)
    except Exception as exc:
        logger.warning("Webhook payload parse error: %s", exc)
        return {"status": "ignored", "reason": "invalid payload"}

    for entry in payload.entry:
        for change in entry.changes:
            if change.field != "messages":
                continue
            value = change.value
            for msg in value.messages:
                if msg.type != "text" or not msg.text:
                    continue

                phone = msg.from_
                text = msg.text.body.strip()
                wa_id = msg.id

                # Get contact name from contacts array
                name: str | None = None
                for contact in value.contacts:
                    if contact.wa_id == phone:
                        name = contact.profile.name or None
                        break

                logger.info("Incoming WA from %s: %s", phone, text[:100])
                await _handle_message(phone=phone, name=name, text=text, wa_message_id=wa_id)

    return {"status": "ok"}


async def _handle_message(phone: str, name: str | None, text: str, wa_message_id: str) -> None:
    """
    Full pipeline:
    1. Check Redis dedup
    2. Parse intent (LLM or regex)
    3. Send buffer reply (if not duplicate)
    4. Mark sender active in Redis
    5. Save lead to Supabase
    6. Push live alert to Firestore
    """
    # Step 1 — Dedup check
    is_duplicate = await redis_service.is_duplicate_sender(phone)

    # Step 2 — Parse intent
    intent = await intent_parser.parse_intent(text)
    logger.info("Parsed intent for %s: %s", phone, intent.model_dump())

    # Step 3 — Send buffer reply (only for new sessions)
    reply_sent = await whatsapp_service.process_incoming_message(
        phone=phone, name=name, text=text, intent=intent, is_duplicate=is_duplicate
    )

    # Step 4 — Mark sender active (always, so dedup window resets)
    dedup_key = await redis_service.mark_sender_active(phone)

    # Step 5 — Save to Supabase (always save every message as a lead / update)
    if not is_duplicate:
        # Only create new lead for first message in session
        lead_data = LeadCreate(
            phone=phone,
            name=name,
            whatsapp_wa_id=wa_message_id,
            raw_message=text,
            category=intent.category,
            intent_type=intent.intent_type,
            preferred_locality=intent.preferred_locality,
            budget_inr_min=intent.budget_inr_min,
            budget_inr_max=intent.budget_inr_max,
            urgency=intent.urgency,
            parsed_json=intent.model_dump(),
            source="WHATSAPP",
            dedup_key=dedup_key,
        )
        try:
            saved_lead = await supabase_service.create_lead(lead_data)
            lead_id = saved_lead.get("id", "")

            # Save inbound message to history
            await supabase_service.save_message(lead_id, "INBOUND", text, wa_message_id)
            if reply_sent:
                await supabase_service.save_message(lead_id, "OUTBOUND", reply_sent)

            # Step 6 — Push Firebase alert
            alert = LiveAlert(
                lead_id=lead_id,
                phone=phone,
                name=name,
                category=intent.category,
                raw_message=text,
                status="NEW",
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            firebase_doc_id = await firebase_service.push_live_alert(alert.model_dump())

            # Update lead with firebase doc id
            if firebase_doc_id:
                sb = supabase_service.get_supabase()
                sb.table("leads").update({"firebase_alert_id": firebase_doc_id}).eq("id", lead_id).execute()

        except Exception as exc:
            logger.error("Lead save pipeline failed: %s", exc)
    else:
        logger.info("Duplicate message from %s — lead not re-created", phone)
