"""
VaastuDesk — Leads REST API Router
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from typing import Optional

from io import BytesIO
from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from pydantic import BaseModel, Field

from app.models.schemas import LeadCreate, LeadOut, LeadUpdate, LeadsListResponse, LiveAlert
from app.services import firebase_service, intent_parser, supabase_service, whatsapp_service

logger = logging.getLogger(__name__)
router = APIRouter()


class PublicInquiryRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=25)
    intent_type: Optional[str] = Field(default="BUY", max_length=20)
    category: Optional[str] = Field(default=None, max_length=40)
    preferred_locality: Optional[str] = Field(default=None, max_length=120)
    budget_lakhs: Optional[float] = Field(default=None, ge=0)
    urgency: Optional[str] = Field(default=None, max_length=20)
    broker_id: Optional[str] = Field(default=None, max_length=64)
    message: str = Field(..., min_length=3, max_length=1000)


class PublicInquiryResponse(BaseModel):
    lead: LeadOut
    auto_reply: str
    whatsapp_sent: bool


def _normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        return f"+91{digits}"
    if digits.startswith("91") and len(digits) == 12:
        return f"+{digits}"
    return phone.strip()


def _build_portal_auto_reply(
    name: str,
    intent_type: str,
    category: Optional[str],
    locality: Optional[str],
    budget_max: Optional[int],
    agency_name: str,
) -> str:
    cat_label = category or "property"
    loc_part = f" in *{locality}*" if locality else ""
    action_word = (
        "rent/lease"
        if intent_type == "RENT"
        else "invest in"
        if intent_type == "INVEST"
        else "buy"
    )

    budget_part = ""
    if budget_max and budget_max > 0:
        if budget_max >= 10_000_000:
            budget_part = f" (budget up to ₹{budget_max / 10_000_000:.2f} Cr)"
        elif budget_max >= 100_000:
            budget_part = f" (budget up to ₹{budget_max / 100_000:.1f} L)"
        else:
            budget_part = f" (budget ₹{budget_max:,})"

    return (
        f"Hi {name}! 👋\n\n"
        f"Thank you for submitting your requirement to *{agency_name}* to {action_word} a *{cat_label}*{loc_part}{budget_part}.\n\n"
        f"Your inquiry has been assigned directly to our Principal Broker. We are shortlisting verified options matching your criteria and will share details with you shortly! 🙏\n\n"
        f"_— {agency_name} | Powered by VaastuDesk_"
    )


@router.post("/leads/public", response_model=PublicInquiryResponse, status_code=status.HTTP_201_CREATED)
async def create_public_lead(body: PublicInquiryRequest) -> PublicInquiryResponse:
    phone_clean = _normalize_phone(body.phone)
    name_clean = body.name.strip()
    raw_msg = body.message.strip()

    hints: list[str] = []
    if body.intent_type:
        hints.append(body.intent_type)
    if body.category:
        hints.append(body.category)
    if body.preferred_locality:
        hints.append(f"in {body.preferred_locality.strip()}")
    if body.budget_lakhs and body.budget_lakhs > 0:
        hints.append(f"budget {body.budget_lakhs} lakhs")
    if body.urgency:
        hints.append(body.urgency.lower())

    combined_text = f"{' '.join(hints)} — {raw_msg}" if hints else raw_msg
    intent = await intent_parser.parse_intent(combined_text)

    valid_categories = {"1BHK", "2BHK", "3BHK", "COMMERCIAL", "LAND"}
    chosen_category = (
        body.category.upper()
        if body.category and body.category.upper() in valid_categories
        else intent.category
    )
    chosen_locality = (
        body.preferred_locality.strip()
        if body.preferred_locality and body.preferred_locality.strip()
        else intent.preferred_locality
    )
    chosen_intent = (
        body.intent_type.upper()
        if body.intent_type and body.intent_type.upper() in {"BUY", "RENT", "INVEST"}
        else intent.intent_type
    )
    chosen_urgency = (
        body.urgency.upper()
        if body.urgency and body.urgency.upper() in {"HIGH", "MEDIUM", "LOW"}
        else intent.urgency
    )
    budget_max = (
        int(body.budget_lakhs * 100_000)
        if body.budget_lakhs and body.budget_lakhs > 0
        else intent.budget_inr_max
    )

    # Resolve target broker (explicit link ?broker=<id> or fallback to Principal Broker)
    sb = supabase_service.get_supabase()
    target_broker_id: Optional[str] = None
    agency_name = "VaastuDesk Realty"
    try:
        b_row = None
        if body.broker_id:
            spec = sb.table("brokers").select("id, agency_name").eq("id", body.broker_id.strip()).limit(1).execute()
            if spec.data:
                b_row = spec.data[0]
        if b_row is None:
            fb = sb.table("brokers").select("id, agency_name").order("created_at", desc=False).limit(1).execute()
            if fb.data:
                b_row = fb.data[0]
        if b_row:
            target_broker_id = b_row.get("id")
            if b_row.get("agency_name"):
                agency_name = b_row["agency_name"]
    except Exception:
        pass

    lead_data = LeadCreate(
        phone=phone_clean,
        name=name_clean,
        raw_message=raw_msg,
        category=chosen_category,
        intent_type=chosen_intent,
        preferred_locality=chosen_locality,
        budget_inr_min=intent.budget_inr_min,
        budget_inr_max=budget_max,
        urgency=chosen_urgency,
        parsed_json=intent.model_dump(),
        source="WEB_PORTAL",
        broker_id=target_broker_id,
    )

    saved_lead = await supabase_service.create_lead(lead_data)
    lead_id = saved_lead.get("id", "")

    auto_reply = _build_portal_auto_reply(
        name=name_clean,
        intent_type=chosen_intent,
        category=chosen_category,
        locality=chosen_locality,
        budget_max=budget_max,
        agency_name=agency_name,
    )

    # Attempt automatic WhatsApp Cloud API delivery (strips '+' for Meta API format)
    wa_digits = re.sub(r"\D", "", phone_clean)
    whatsapp_sent = await whatsapp_service.send_whatsapp_message(wa_digits, auto_reply)

    if lead_id:
        await supabase_service.save_message(lead_id, "INBOUND", raw_msg)
        await supabase_service.save_message(lead_id, "OUTBOUND", auto_reply)
        try:
            alert = LiveAlert(
                lead_id=lead_id,
                phone=phone_clean,
                name=name_clean,
                category=chosen_category,
                raw_message=raw_msg,
                status="NEW",
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            firebase_doc_id = await firebase_service.push_live_alert(alert.model_dump())
            if firebase_doc_id:
                sb.table("leads").update({"firebase_alert_id": firebase_doc_id}).eq("id", lead_id).execute()
        except Exception as exc:
            logger.warning("Firebase alert skipped for public lead %s: %s", lead_id, exc)

    return PublicInquiryResponse(
        lead=LeadOut.model_validate(saved_lead),
        auto_reply=auto_reply,
        whatsapp_sent=whatsapp_sent,
    )



def _fmt_inr(val: Optional[int]) -> str:
    if not val:
        return ""
    if val >= 10_000_000:
        return f"₹{val / 10_000_000:.2f} Cr"
    if val >= 100_000:
        return f"₹{val / 100_000:.2f} L"
    return f"₹{val:,}"


@router.get("/leads/export/excel")
async def export_leads_excel(
    category: Optional[str] = Query(default=None, description="Optional category filter"),
    lead_status: Optional[str] = Query(default=None, alias="status", description="Optional status filter"),
    broker_id: Optional[str] = Query(default=None, description="Optional broker filter"),
) -> StreamingResponse:
    sb = supabase_service.get_supabase()
    query = sb.table("leads").select("*").order("created_at", desc=True)
    if broker_id:
        query = query.eq("broker_id", broker_id)
    if category and category != "ALL":
        query = query.eq("category", category)
    if lead_status and lead_status != "ACTIVE_DEALS":
        query = query.eq("status", lead_status)

    res = query.execute()
    rows = res.data or []
    if lead_status == "ACTIVE_DEALS":
        rows = [r for r in rows if r.get("status") in {"SITE_VISIT", "NEGOTIATION", "CLOSED"}]

    props_q = sb.table("properties").select("*").order("created_at", desc=True)
    if broker_id:
        props_q = props_q.eq("broker_id", broker_id)
    props_res = props_q.execute()
    props = props_res.data or []

    wb = Workbook()

    # Styling palette
    header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    sub_header_fill = PatternFill(start_color="065F46", end_color="065F46", fill_type="solid")
    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    body_font = Font(name="Calibri", size=10, color="0F172A")
    bold_font = Font(name="Calibri", size=10, bold=True, color="0F172A")
    thin_side = Side(border_style="thin", color="CBD5E1")
    cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    stage_fills = {
        "NEW": PatternFill(start_color="DBEAFE", end_color="DBEAFE", fill_type="solid"),
        "CONTACTED": PatternFill(start_color="E0E7FF", end_color="E0E7FF", fill_type="solid"),
        "SITE_VISIT": PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid"),
        "NEGOTIATION": PatternFill(start_color="FFEDD5", end_color="FFEDD5", fill_type="solid"),
        "CLOSED": PatternFill(start_color="D1FAE5", end_color="D1FAE5", fill_type="solid"),
        "COLD": PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid"),
    }
    urgency_fills = {
        "HIGH": PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid"),
        "MEDIUM": PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid"),
        "LOW": PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid"),
    }

    # ── Sheet 1: Client Inquiries & Choices ─────────────────────────
    ws = wb.active
    ws.title = "Client Inquiries & Choices"
    ws.views.sheetView[0].showGridLines = True

    headers = [
        "Sr No",
        "Client Name",
        "Phone / WhatsApp",
        "Pipeline Stage",
        "Urgency",
        "Intent",
        "Property Choice",
        "Preferred Locality",
        "Max Budget (INR)",
        "Budget Formatted",
        "Lead Source",
        "Client Requirement / Message",
        "Broker Notes",
        "Inquiry Date (UTC)",
    ]
    ws.append(headers)
    ws.row_dimensions[1].height = 26
    for col_idx in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = cell_border

    for idx, item in enumerate(rows, start=1):
        budget_max = item.get("budget_inr_max")
        st = (item.get("status") or "NEW").upper()
        urg = (item.get("urgency") or "MEDIUM").upper()
        created_raw = str(item.get("created_at") or "")[:19].replace("T", " ")

        row_vals = [
            idx,
            item.get("name") or "Unknown Buyer",
            item.get("phone") or "",
            st,
            urg,
            (item.get("intent_type") or "BUY").upper(),
            item.get("category") or "Unspecified",
            item.get("preferred_locality") or "Any Pune Locality",
            int(budget_max) if budget_max else "",
            _fmt_inr(budget_max),
            item.get("source") or "WHATSAPP",
            item.get("raw_message") or "",
            item.get("notes") or "",
            created_raw,
        ]
        ws.append(row_vals)
        r_num = idx + 1
        ws.row_dimensions[r_num].height = 24

        for c_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=r_num, column=c_idx)
            cell.font = body_font
            cell.border = cell_border
            cell.alignment = Alignment(
                horizontal="center" if c_idx in {1, 4, 5, 6, 7, 10, 11, 14} else "right" if c_idx == 9 else "left",
                vertical="center",
                wrap_text=c_idx in {12, 13},
            )
            if idx % 2 == 0:
                cell.fill = zebra_fill

        if st in stage_fills:
            ws.cell(row=r_num, column=4).fill = stage_fills[st]
            ws.cell(row=r_num, column=4).font = bold_font
        if urg in urgency_fills:
            ws.cell(row=r_num, column=5).fill = urgency_fills[urg]
            ws.cell(row=r_num, column=5).font = bold_font
        if budget_max:
            ws.cell(row=r_num, column=9).number_format = "#,##0"

    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{max(len(rows) + 1, 2)}"

    col_widths = [7, 22, 17, 15, 11, 10, 16, 20, 16, 15, 14, 44, 30, 20]
    for i, w in enumerate(col_widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

    # ── Sheet 2: Pipeline Summary ───────────────────────────────────
    ws_sum = wb.create_sheet(title="Pipeline Summary")
    ws_sum["A1"] = "VaastuDesk Pipeline Summary Report"
    ws_sum["A1"].font = Font(name="Calibri", size=14, bold=True, color="0F172A")

    ws_sum["A3"] = "Pipeline Stage"
    ws_sum["B3"] = "Lead Count"
    for c_i in (1, 2):
        cell = ws_sum.cell(row=3, column=c_i)
        cell.fill = sub_header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = cell_border

    stages_order = ["NEW", "CONTACTED", "SITE_VISIT", "NEGOTIATION", "CLOSED", "COLD"]
    for offset, st_name in enumerate(stages_order, start=4):
        cnt = sum(1 for r in rows if (r.get("status") or "NEW").upper() == st_name)
        c1 = ws_sum.cell(row=offset, column=1, value=st_name)
        c2 = ws_sum.cell(row=offset, column=2, value=cnt)
        c1.font = bold_font
        c2.font = body_font
        c1.border = cell_border
        c2.border = cell_border
        c2.alignment = Alignment(horizontal="center")

    tot_row = 4 + len(stages_order)
    ws_sum.cell(row=tot_row, column=1, value="Total Inquiries").font = bold_font
    ws_sum.cell(row=tot_row, column=1).border = cell_border
    tot_cell = ws_sum.cell(row=tot_row, column=2, value=f"=SUM(B4:B{tot_row - 1})")
    tot_cell.font = bold_font
    tot_cell.border = cell_border
    tot_cell.alignment = Alignment(horizontal="center")

    ws_sum["D3"] = "Property Segment"
    ws_sum["E3"] = "Inquiries"
    for c_i in (4, 5):
        cell = ws_sum.cell(row=3, column=c_i)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = cell_border

    cats_order = ["1BHK", "2BHK", "3BHK", "COMMERCIAL", "LAND"]
    for offset, cat_name in enumerate(cats_order, start=4):
        cnt = sum(1 for r in rows if (r.get("category") or "").upper() == cat_name)
        c1 = ws_sum.cell(row=offset, column=4, value=cat_name)
        c2 = ws_sum.cell(row=offset, column=5, value=cnt)
        c1.font = bold_font
        c2.font = body_font
        c1.border = cell_border
        c2.border = cell_border
        c2.alignment = Alignment(horizontal="center")

    ws_sum.column_dimensions["A"].width = 22
    ws_sum.column_dimensions["B"].width = 14
    ws_sum.column_dimensions["C"].width = 4
    ws_sum.column_dimensions["D"].width = 22
    ws_sum.column_dimensions["E"].width = 14

    # ── Sheet 3: Property Inventory ─────────────────────────────────
    ws_prop = wb.create_sheet(title="Property Inventory")
    prop_headers = ["Property Title", "Category", "Locality", "Sale Price (INR)", "Monthly Rent (INR)", "Status"]
    ws_prop.append(prop_headers)
    for col_idx in range(1, len(prop_headers) + 1):
        c = ws_prop.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font
        c.alignment = Alignment(horizontal="center", vertical="center")
        c.border = cell_border

    for idx, p in enumerate(props, start=2):
        ws_prop.append([
            p.get("title") or "",
            p.get("category") or "",
            p.get("locality") or "",
            p.get("price_inr") or "",
            p.get("rent_inr_month") or "",
            p.get("status") or "AVAILABLE",
        ])
        for col_idx in range(1, len(prop_headers) + 1):
            cell = ws_prop.cell(row=idx, column=col_idx)
            cell.font = body_font
            cell.border = cell_border

    for i, w in enumerate([34, 14, 18, 18, 18, 14], start=1):
        ws_prop.column_dimensions[get_column_letter(i)].width = w

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)

    date_stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"VaastuDesk_Client_Leads_{date_stamp}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

@router.get("/leads", response_model=LeadsListResponse)
async def list_leads(
    category: Optional[str] = Query(default=None, description="Filter by property category"),
    lead_status: Optional[str] = Query(default=None, alias="status", description="Filter by lead status"),
    broker_id: Optional[str] = Query(default=None, description="Filter by broker ID"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
) -> LeadsListResponse:
    items, total = await supabase_service.get_leads(
        category=category,
        status=lead_status,
        broker_id=broker_id,
        page=page,
        page_size=page_size,
    )
    return LeadsListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=[LeadOut.model_validate(item) for item in items],
    )


@router.get("/leads/{lead_id}", response_model=LeadOut)
async def get_lead(lead_id: str) -> LeadOut:
    lead = await supabase_service.get_lead_by_id(lead_id)
    if not lead:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lead not found")
    return LeadOut.model_validate(lead)


@router.patch("/leads/{lead_id}", response_model=LeadOut)
async def update_lead(lead_id: str, update: LeadUpdate) -> LeadOut:
    try:
        updated = await supabase_service.update_lead(lead_id, update)
        return LeadOut.model_validate(updated)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


@router.get("/leads/{lead_id}/messages")
async def get_lead_messages(lead_id: str) -> list[dict]:
    sb = supabase_service.get_supabase()
    response = (
        sb.table("message_history")
        .select("*")
        .eq("lead_id", lead_id)
        .order("sent_at", desc=False)
        .execute()
    )
    return response.data or []