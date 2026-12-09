"""
VaastuDesk — Firebase Firestore Service
Pushes real-time live alerts to Firestore 'live_alerts' collection.
"""
from __future__ import annotations

import json
import logging
from typing import Any

from app.core.config import settings

logger = logging.getLogger(__name__)

_firebase_app = None


def _init_firebase():
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app

    try:
        import firebase_admin  # type: ignore
        from firebase_admin import credentials, firestore  # type: ignore

        if settings.firebase_service_account_path:
            cred = credentials.Certificate(settings.firebase_service_account_path)
        elif settings.firebase_service_account_json:
            sa_dict = json.loads(settings.firebase_service_account_json)
            cred = credentials.Certificate(sa_dict)
        else:
            raise ValueError("No Firebase credentials configured")

        if not firebase_admin._apps:
            _firebase_app = firebase_admin.initialize_app(cred)
        else:
            _firebase_app = firebase_admin.get_app()
    except Exception as exc:
        logger.error("Firebase init failed: %s", exc)
        raise
    return _firebase_app


async def push_live_alert(alert_data: dict[str, Any]) -> str:
    """
    Push a new lead alert to Firestore 'live_alerts' collection.
    Returns the Firestore document ID.
    """
    try:
        _init_firebase()
        from firebase_admin import firestore  # type: ignore

        db = firestore.client()
        doc_ref = db.collection("live_alerts").document()
        doc_ref.set({
            **alert_data,
            "read": False,
        })
        logger.info("Firebase alert pushed: %s", doc_ref.id)
        return doc_ref.id
    except Exception as exc:
        logger.error("Firebase push failed: %s", exc)
        return ""


async def mark_alert_read(doc_id: str) -> None:
    try:
        from firebase_admin import firestore  # type: ignore
        db = firestore.client()
        db.collection("live_alerts").document(doc_id).update({"read": True})
    except Exception as exc:
        logger.warning("Firebase mark-read failed: %s", exc)
