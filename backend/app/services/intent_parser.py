from __future__ import annotations

import json
import logging
import re
from typing import Any

from app.core.config import settings
from app.models.schemas import ParsedIntent

logger = logging.getLogger(__name__)

CATEGORY_PATTERNS: dict[str, list[str]] = {
    "1BHK":       [r"\b1\s*bhk\b", r"\bone\s*bhk\b", r"\b1\s*bedroom\b", r"\b1\s*rk\b"],
    "2BHK":       [r"\b2\s*bhk\b", r"\btwo\s*bhk\b", r"\b2\s*bedroom\b"],
    "3BHK":       [r"\b3\s*bhk\b", r"\bthree\s*bhk\b", r"\b3\s*bedroom\b"],
    "Commercial": [r"\bcommercial\b", r"\boffice\b", r"\bshop\b", r"\bshowroom\b", r"\bwarehouse\b", r"\bgodown\b", r"\bit\s*space\b"],
    "Plot":       [r"\bplot\b", r"\bland\b", r"\bsite\b", r"\bopen\s*land\b", r"\bagricultural\b", r"\bna\s*plot\b"],
    "Rent":       [r"\brent\b", r"\brental\b", r"\blease\b", r"\bpg\b", r"\bto\s*let\b", r"\bon\s*rent\b"],
}

INTENT_PATTERNS: dict[str, list[str]] = {
    "RENT":    [r"\brent\b", r"\brental\b", r"\blease\b", r"\bkiraya\b", r"\bto\s*let\b"],
    "SELL":    [r"\bsell\b", r"\bbechna\b", r"\bfor\s*sale\b", r"\blist\s*my\b"],
    "INVEST":  [r"\binvest\b", r"\binvestment\b", r"\breturns\b", r"\broi\b"],
    "BUY":     [
        r"\bbuy\b", r"\bpurchase\b", r"\bkhareedna\b", r"\bkharidna\b",
        r"\blooking\s*for\b", r"\bwant\b", r"\bneed\b", r"\bsearching\b",
        r"\bflat\b", r"\bapartment\b", r"\bbungalow\b", r"\brow\s*house\b", r"\bvilla\b",
    ],
    "INQUIRY": [r"\binquir\b", r"\binfo\b", r"\bdetails\b", r"\bavailable\b", r"\brate\b", r"\bprice\b"],
}

URGENCY_PATTERNS: dict[str, list[str]] = {
    "HIGH":   [r"\burgent\b", r"\bimmediately\b", r"\bthis\s*week\b", r"\btoday\b", r"\basap\b", r"\bjaldi\b", r"\bready\s*to\s*move\b"],
    "MEDIUM": [r"\bthis\s*month\b", r"\bnext\s*month\b", r"\bsoon\b", r"\bplanning\b"],
    "LOW":    [r"\beventually\b", r"\bfuture\b", r"\bsomeday\b", r"\bno\s*rush\b"],
}

KNOWN_LOCALITIES: list[str] = [
    # Pune & PCMC Prime Micro-Markets
    "Hinjewadi", "Hinjawadi", "Wakad", "Baner", "Balewadi", "Aundh",
    "Kothrud", "Karve Nagar", "Bavdhan", "Pashan", "Sus", "Mahalunge",
    "Pimple Saudagar", "Pimple Nilakh", "Pimple Gurav", "Ravet", "Tathawade", "Punawale",
    "Kharadi", "Viman Nagar", "Kalyani Nagar", "Koregaon Park", "Vadgaon Sheri",
    "Hadapsar", "Magarpatta", "Mundhwa", "Wagholi", "Lohegaon", "Dhanori", "Vishrantwadi",
    "Shivajinagar", "Shivaji Nagar", "Deccan Gymkhana", "Model Colony", "Prabhat Road",
    "Senapati Bapat Road", "SB Road", "FC Road", "JM Road", "Camp", "Swargate",
    "Sinhagad Road", "Dhankawadi", "Bibwewadi", "Katraj", "Ambegaon", "Nanded City",
    "Kondhwa", "NIBM Road", "Undri", "Pisoli", "Wanowrie", "Fatima Nagar",
    "Pimpri", "Chinchwad", "Akurdi", "Nigdi", "Moshi", "Chakan", "Talegaon",
    # Nashik Micro-Markets (secondary support)
    "College Road", "Gangapur Road", "Indira Nagar", "Govind Nagar",
    "Pathardi Phata", "Mumbai Naka", "Cidco", "Satpur", "Panchavati", "Nashik Road",
]

BUDGET_PATTERN = re.compile(
    r"(?:budget|price|rate|cost|around|upto|up\s*to|under|within)?[^\d]*"
    r"(?:(\d+(?:\.\d+)?)\s*(?:cr|crore|lac|lakh|lakhs|l|k)?\s*(?:to|-)\s*)?"
    r"(\d+(?:\.\d+)?)\s*(cr|crore|lac|lakh|lakhs|l|k)\b",
    re.IGNORECASE,
)

LLM_SYSTEM_PROMPT = """You are a real estate lead parser for an Indian property broker operating primarily in Pune, Maharashtra.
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
Rules:
- Phrases like "looking for a 2BHK/3BHK flat" or "want flat" mean intent_type = "BUY" unless rent/lease is mentioned.
- Extract Pune/PCMC neighborhood or road names (e.g., Baner, Wakad, Kharadi, Hinjewadi, Viman Nagar, Kothrud, Hadapsar, Koregaon Park, NIBM Road, Balewadi) cleanly into preferred_locality without trailing words like "budget" or "urgent".
- Convert Lakh/Lakhs (x 100,000) and Crore (x 10,000,000) into integer INR."""


def _parse_budget(text: str) -> tuple[int | None, int | None]:
    match = BUDGET_PATTERN.search(text)
    if not match:
        return None, None

    def _convert(value_str: str, unit: str) -> int:
        val = float(value_str)
        u = (unit or "").lower()
        if u in ("cr", "crore"):
            return int(val * 1_00_00_000)
        if u in ("lac", "lakh", "lakhs", "l"):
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


def _extract_locality(text: str) -> str | None:
    for loc in KNOWN_LOCALITIES:
        if re.search(rf"\b{re.escape(loc)}\b", text, re.IGNORECASE):
            return loc

    m = re.search(
        r"\b(?:near|in|at|on|around)\s+([A-Za-z][A-Za-z\s]{2,28}?)(?=\s+(?:budget|price|rate|urgent|for|with|under|around|upto|up\s*to)\b|,|\.|\?|$)",
        text,
        re.IGNORECASE,
    )
    if m:
        candidate = m.group(1).strip()
        if candidate.lower() not in ("a", "an", "the", "flat", "house", "plot", "shop", "pune"):
            return candidate.title()
    return None


def _regex_parse(text: str) -> ParsedIntent:
    lower = text.lower()

    category: str | None = None
    for cat, patterns in CATEGORY_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            category = cat
            break

    intent_type = "UNKNOWN"
    for intent, patterns in INTENT_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            intent_type = intent
            break
    if category == "Rent":
        intent_type = "RENT"

    urgency = "UNKNOWN"
    for urg, patterns in URGENCY_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            urgency = urg
            break

    budget_min, budget_max = _parse_budget(lower)
    preferred_locality = _extract_locality(text)

    return ParsedIntent(
        category=category,
        intent_type=intent_type,
        preferred_locality=preferred_locality,
        budget_inr_min=budget_min,
        budget_inr_max=budget_max,
        urgency=urgency,
        confidence=0.8,
        raw_parser="regex",
    )


def _merge_with_fallback(llm_result: ParsedIntent, fallback: ParsedIntent) -> ParsedIntent:
    if not llm_result.category and fallback.category:
        llm_result.category = fallback.category
    if llm_result.intent_type == "UNKNOWN" and fallback.intent_type != "UNKNOWN":
        llm_result.intent_type = fallback.intent_type
    if not llm_result.preferred_locality and fallback.preferred_locality:
        llm_result.preferred_locality = fallback.preferred_locality
    if not llm_result.budget_inr_max and fallback.budget_inr_max:
        llm_result.budget_inr_max = fallback.budget_inr_max
    if not llm_result.budget_inr_min and fallback.budget_inr_min:
        llm_result.budget_inr_min = fallback.budget_inr_min
    if llm_result.urgency == "UNKNOWN" and fallback.urgency != "UNKNOWN":
        llm_result.urgency = fallback.urgency
    return llm_result


async def _gemini_parse(text: str) -> ParsedIntent | None:
    if not settings.gemini_api_key:
        return None
    try:
        import google.generativeai as genai  # type: ignore

        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel("gemini-2.0-flash")
        prompt = f"{LLM_SYSTEM_PROMPT}\n\nMessage: {text}"
        response = model.generate_content(prompt)
        raw = response.text.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        data: dict[str, Any] = json.loads(raw)
        return ParsedIntent(**data, raw_parser="gemini")
    except Exception as exc:
        logger.warning("Gemini parse failed: %s", exc)
        return None


async def _groq_parse(text: str) -> ParsedIntent | None:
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
    fallback = _regex_parse(text)
    provider = settings.llm_provider

    if provider == "gemini":
        result = await _gemini_parse(text)
        if result:
            return _merge_with_fallback(result, fallback)
    elif provider == "groq":
        result = await _groq_parse(text)
        if result:
            return _merge_with_fallback(result, fallback)

    return fallback