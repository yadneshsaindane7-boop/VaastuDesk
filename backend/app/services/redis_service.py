"""
VaastuDesk — Upstash Redis Service
Session deduplication: 15-minute TTL per sender phone number.
"""
from __future__ import annotations

import logging

from app.core.config import settings

logger = logging.getLogger(__name__)

DEDUP_TTL_SECONDS = 15 * 60  # 15 minutes
KEY_PREFIX = "recent_sender"


def _get_redis():
    try:
        from upstash_redis import Redis  # type: ignore
        return Redis(
            url=settings.upstash_redis_rest_url,
            token=settings.upstash_redis_rest_token,
        )
    except Exception as exc:
        logger.error("Upstash Redis init failed: %s", exc)
        raise


async def is_duplicate_sender(phone: str) -> bool:
    """
    Returns True if this sender already has an active session (sent a message
    within the last 15 minutes). Used to suppress repeat auto-replies.
    """
    if not settings.upstash_redis_rest_url:
        logger.warning("Redis not configured — dedup disabled")
        return False
    try:
        redis = _get_redis()
        key = f"{KEY_PREFIX}:{phone}"
        existing = redis.get(key)
        return existing is not None
    except Exception as exc:
        logger.error("Redis dedup check failed: %s", exc)
        return False  # Fail open — allow reply if Redis is down


async def mark_sender_active(phone: str) -> str:
    """
    Sets the dedup key for this sender with 15-minute TTL.
    Returns the Redis key set.
    """
    if not settings.upstash_redis_rest_url:
        return ""
    try:
        redis = _get_redis()
        key = f"{KEY_PREFIX}:{phone}"
        redis.set(key, "1", ex=DEDUP_TTL_SECONDS)
        return key
    except Exception as exc:
        logger.error("Redis mark-active failed: %s", exc)
        return ""
