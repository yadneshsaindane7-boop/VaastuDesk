"""
VaastuDesk — Intent Parser Service
Extracts structured lead intent from raw WhatsApp message text.

Priority: Gemini → Groq → Regex fallback
"""
from __future__ import annotations

import json
import logging
import re
from typing import Any

from app.core.config import settings
from app.models.schemas import ParsedIntent

logger = logging.getLogger(__name__)

# ── Category keyword map ─────────────────────────────────────
CATEGORY_PATTERNS: dict[str, list[str]] = {
    "1BHK":       [r"\b1\s*bhk\b", r"\bone\s*bhk\b", r"\b1\s*bedroom\b"],
    "2BHK":       [r"\b2\s*bhk\b", r"\btwo\s*bhk\b", r"\b2\s*bedroom\b"],
    "3BHK":       [r"\b3\s*bhk\b", r"\bthree\s*bhk\b", r"\b3\s*bedroom\b"],
    "Commercial": [r"\bcommercial\b", r"\boffice\b", r"\bshop\b", r"\bshowroom\b", r"\bwarehouse\b", r"\bgodown\b"],
    "Plot":       [r"\bplot\b", r"\bland\b", r"\bsite\b", r"\bopen\s*land\b", r"\bagricultural\b"],
    "Rent":       [r"\brent\b", r"\blease\b", r"\bpg\b", r"\bto\s*let\b", r"\bon\s*rent\b"],
}

INTENT_PATTERNS: dict[str, list[str]] = {
    "BUY":     [r"\bbuy\b", r"\bpurchase\b", r"\bkhareedna\b", r"\bkharidna\b"],
    "SELL":    [r"\bsell\b", r"\bbechna\b", r"\bsale\b", r"\blisting\b"],
    "RENT":    [r"\brent\b", r"\blease\b", r"\bkiraya\b"],
    "INVEST":  [r"\binvest\b", r"\binvestment\b"],
    "INQUIRY": [r"\binquir\b", r"\binfo\b", r"\bdetails\b", r"\bavailable\b", r"\brate\b", r"\bprice\b"],
}

URGENCY_PATTERNS: dict[str, list[str]] = {
    "HIGH":   [r"\burgent\b", r"\bimmediately\b", r"\bthis\s*week\b", r"\btoday\b", r"\basap\b", r"\bjaldi\b"],
    "MEDIUM": [r"\bthis\s*month\b", r"\bnext\s*month\b", r"\bsoon\b", r"\bplanning\b"],
    "LOW":    [r"\beventually\b", r"\bfuture\b", r"\bsomeday\b", r"\bno\s*rush\b"],
}

BUDGET_PATTERN = re.compile(
    r"(?:budget|price|rate|cost)[^\d]*"
    r"(?:(\d+(?:\.\d+)?)\s*(?:cr|crore|lac|lakh|l|k)?\s*(?:to|-)\s*)?"
    r"(\d+(?:\.\d+)?)\s*(cr|crore|lac|lakh|l|k)?",
    re.IGNORECASE,
)

LOCALITY_INDICATORS = [
    "near", "in", "at", "around", "locality", "area", "sector",
    "nagar", "colony", "road", "marg", "enclave", "vihar", "puram",
]

LLM_SYSTEM_PROMPT = """You are a real estate lead parser for an Indian broker.
Extract structured JSON from the user's WhatsApp message.
Return ONLY valid JSON with these fields:
{
  "category": "1BHK"|"2BHK"|"3BHK"|"Commercial"|"Plot"|"Rent"|null,
  "intent_type": "BUY"|"SELL"|"RENT"|"INVEST"|"INQUIRY"|"UNKNOWN",
  "preferred_locality": "<string or null>",
  "budget_inr_min": <integer or null>,
  "budget_inr_max": <integer or null>,
  "urgency": "HIGH"|"MEDIUM"|"LOW"|"UNKNOWN",
  "confidence": <0.0-1.0>
}
Budget must be in INR integers (convert Lakh/Crore). Return null if unknown."""


def _parse_budget(text: str) -> tuple[int | None, int | None]:
    """Extract min/max budget from text."""
    match = BUDGET_PATTERN.search(text)
    if not match:
        return None, None

    def _convert(value_str: str, unit: str) -> int:
        val = float(value_str)
        u = (unit or "").lower()
        if u in ("cr", "crore"):
            return int(val * 1_00_00_000)
        if u in ("lac", "lakh", "l"):
            return int(val * 1_00_000)
        if u == "k":
            return int(val * 1_000)
        return int(val)

    unit = match.group(3) or ""
    high = _convert(match.group(2), unit) if match.group(2) else None
    low = _convert(match.group(1), unit) if match.group(1) else None

    if low and high and low > high:
        low, high = high, low
    return low, high


def _regex_parse(text: str) -> ParsedIntent:
    """Deterministic regex-based intent extraction — always available as fallback."""
    lower = text.lower()

    # Category
    category: str | None = None
    for cat, patterns in CATEGORY_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            category = cat
            break

    # Intent
    intent_type = "UNKNOWN"
    for intent, patterns in INTENT_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            intent_type = intent
            break
    if intent_type == "UNKNOWN" and category == "Rent":
        intent_type = "RENT"

    # Urgency
    urgency = "UNKNOWN"
    for urg, patterns in URGENCY_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            urgency = urg
            break

    # Budget
    budget_min, budget_max = _parse_budget(lower)

    # Locality (heuristic: word after locality indicator)
    preferred_locality: str | None = None
    for indicator in LOCALITY_INDICATORS:
        m = re.search(rf"\b{indicator}\s+([A-Za-z\s]{{2,25}}?)(?:\s+area|\s+locality|,|\.|\?|$)", text, re.IGNORECASE)
        if m:
            preferred_locality = m.group(1).strip().title()
            break

    return ParsedIntent(
        category=category,
        intent_type=intent_type,
        preferred_locality=preferred_locality,
        budget_inr_min=budget_min,
        budget_inr_max=budget_max,
        urgency=urgency,
        confidence=0.6,
        raw_parser="regex",
    )


async def _gemini_parse(text: str) -> ParsedIntent | None:
    """Call Google Gemini for structured JSON intent extraction."""
    if not settings.gemini_api_key:
        return None
    try:
        import google.generativeai as genai  # type: ignore

        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel("gemini-3.8-flash")
        prompt = f"{LLM_SYSTEM_PROMPT}\n\nMessage: {text}"
        response = model.generate_content(prompt)
        raw = response.text.strip()

        # Strip markdown code fences if present
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)

        data: dict[str, Any] = json.loads(raw)
        return ParsedIntent(**data, raw_parser="gemini")
    except Exception as exc:
        logger.warning("Gemini parse failed: %s", exc)
        return None


async def _groq_parse(text: str) -> ParsedIntent | None:
    """Call Groq for structured JSON intent extraction."""
    if not settings.groq_api_key:
        return None
    try:
        from groq import Groq  # type: ignore

        client = Groq(api_key=settings.groq_api_key)
        chat = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": LLM_SYSTEM_PROMPT},
                {"role": "user", "content": f"Message: {text}"},
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
        )
        raw = chat.choices[0].message.content or "{}"
        data: dict[str, Any] = json.loads(raw)
        return ParsedIntent(**data, raw_parser="groq")
    except Exception as exc:
        logger.warning("Groq parse failed: %s", exc)
        return None


async def parse_intent(text: str) -> ParsedIntent:
    """
    Parse intent from raw message text.
    Tries LLM first (Gemini / Groq per config), falls back to regex.
    """
    provider = settings.llm_provider

    if provider == "gemini":
        result = await _gemini_parse(text)
        if result:
            return result
    elif provider == "groq":
        result = await _groq_parse(text)
        if result:
            return result

    # Fallback
    return _regex_parse(text)
