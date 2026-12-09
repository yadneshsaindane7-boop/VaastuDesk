"""
VaastuDesk — WhatsApp Messaging Service
Sends messages via Meta WhatsApp Cloud API.
"""
from __future__ import annotations

import logging
from typing import Optional

import httpx

from app.core.config import settings
from app.models.schemas import ParsedIntent

logger = logging.getLogger(__name__)

CATEGORY_EMOJI: dict[str, str] = {
    "1BHK":       "🏠",
    "2BHK":       "🏡",
    "3BHK":       "🏘️",
    "Commercial":  "🏢",
    "Plot":       "🌱",
    "Rent":       "🔑",
}


def _build_buffer_reply(phone: str, intent: ParsedIntent, name: Optional[str] = None) -> str:
    """
    Build a category-aware, personalized buffer reply.
    Acknowledges the exact property type and asks 2 qualifying questions.
    """
    greeting = f"Hi {name}! 👋" if name else "Hello! 👋"
    emoji = CATEGORY_EMOJI.get(intent.category or "", "🏠")
    cat_label = intent.category or "property"

    budget_line = ""
    if intent.budget_inr_min and intent.budget_inr_max:
        budget_line = f" (budget ₹{intent.budget_inr_min:,}–₹{intent.budget_inr_max:,})"
    elif intent.budget_inr_max:
        budget_line = f" (budget up to ₹{intent.budget_inr_max:,})"

    return (
        f"{greeting}\n\n"
        f"Thank you for your inquiry about a *{cat_label}* {emoji}{budget_line}.\n\n"
        f"I'm currently on a site visit and will get back to you shortly! 🙏\n\n"
        f"To help me find the *best options for you*, could you quickly answer:\n\n"
        f"1️⃣ *Which locality/area* are you looking in?\n"
        f"2️⃣ *What is your budget range* (if not mentioned)?\n\n"
        f"_— VaastuDesk CRM | Your Trusted Property Advisor_"
    )


async def send_whatsapp_message(to_phone: str, message: str) -> bool:
    """Send a text message via Meta WhatsApp Cloud API."""
    if not settings.meta_access_token or not settings.meta_phone_number_id:
        logger.warning("WhatsApp credentials not configured — message not sent")
        return False

    url = f"{settings.meta_base_url}/{settings.meta_phone_number_id}/messages"
    headers = {
        "Authorization": f"Bearer {settings.meta_access_token}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": to_phone,
        "type": "text",
        "text": {"body": message},
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            logger.info("WhatsApp message sent to %s", to_phone)
            return True
    except httpx.HTTPStatusError as exc:
        logger.error("WhatsApp API error %s: %s", exc.response.status_code, exc.response.text)
        return False
    except Exception as exc:
        logger.error("WhatsApp send failed: %s", exc)
        return False


async def process_incoming_message(
    phone: str,
    name: Optional[str],
    text: str,
    intent: ParsedIntent,
    is_duplicate: bool,
) -> str:
    """
    Decide whether to send a buffer reply (only for new sessions).
    Returns the reply text that was sent (or empty string if skipped).
    """
    if is_duplicate:
        logger.info("Duplicate sender %s — skipping auto-reply", phone)
        return ""

    reply = _build_buffer_reply(phone, intent, name)
    await send_whatsapp_message(phone, reply)
    return reply
