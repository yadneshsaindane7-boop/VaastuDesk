"""
VaastuDesk — Properties REST API Router
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status

from app.models.schemas import PropertyCreate, PropertyOut
from app.services import supabase_service

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/properties", response_model=PropertyOut, status_code=status.HTTP_201_CREATED)
async def create_property(prop: PropertyCreate) -> PropertyOut:
    try:
        saved = await supabase_service.create_property(prop)
        return PropertyOut.model_validate(saved)
    except Exception as exc:
        logger.error("Property create failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


@router.get("/properties", response_model=list[PropertyOut])
async def list_properties(
    category: Optional[str] = Query(default=None),
    locality: Optional[str] = Query(default=None),
    broker_id: Optional[str] = Query(default=None),
    is_available: bool = Query(default=True),
) -> list[PropertyOut]:
    items = await supabase_service.get_properties(
        category=category,
        locality=locality,
        broker_id=broker_id,
        is_available=is_available,
    )
    return [PropertyOut.model_validate(i) for i in items]
