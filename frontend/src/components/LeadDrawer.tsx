"use client";

import { useState, useEffect } from "react";
import { updateLead, fetchLeadMessages, fetchProperties } from "@/lib/api";
import type { Lead, MessageRecord, LeadStatus, Property } from "@/lib/types";
import { STATUS_LABELS, STATUS_COLORS, formatBudget } from "@/lib/types";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface LeadDrawerProps {
  lead: Lead;
  open: boolean;
  onClose: () => void;
  onUpdate: (updated: Lead) => void;
}

const ALL_STATUSES: LeadStatus[] = [
  "NEW", "CONTACTED", "SITE_VISIT", "NEGOTIATION", "CLOSED", "COLD",
];

export function LeadDrawer({ lead, open, onClose, onUpdate }: LeadDrawerProps) {
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [matchedProps, setMatchedProps] = useState<Property[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [notes, setNotes] = useState(lead.broker_notes ?? "");
  const [status, setStatus] = useState<LeadStatus>(lead.status as LeadStatus);
  const [siteVisitDate, setSiteVisitDate] = useState(
    lead.site_visit_date ? lead.site_visit_date.slice(0, 10) : ""
  );
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNotes(lead.broker_notes ?? "");
    setStatus(lead.status as LeadStatus);
    setSiteVisitDate(lead.site_visit_date ? lead.site_visit_date.slice(0, 10) : "");
    fetchLeadMessages(lead.id).then(setMessages).catch(console.error);

    setLoadingMatches(true);
    fetchProperties({
      category: lead.category ?? undefined,
    })
      .then((all) => {
        const filtered = all.filter((p) => {
          const budgetOk =
            !lead.budget_inr_max ||
            !p.price_inr ||
            p.price_inr <= lead.budget_inr_max * 1.15;
          return budgetOk;
        });
        setMatchedProps(filtered.slice(0, 4));
      })
      .catch(console.error)
      .finally(() => setLoadingMatches(false));
  }, [open, lead]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await updateLead(lead.id, {
        status,
        broker_notes: notes,
        site_visit_date: siteVisitDate || undefined,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Update failed:", err);
    } finally {
      setSaving(false);
    }
  };

  const cleanPhone = lead.phone.replace(/\D/g, "");
  const pitchMessage = () => {
    const clientName = lead.name ? ` ${lead.name}` : "";
    const cat = lead.category ?? "property";
    const loc = lead.preferred_locality ?? "Pune";
    const budget = formatBudget(lead.budget_inr_min, lead.budget_inr_max);
    return `Hi${clientName}, thank you for reaching out regarding a ${cat} in ${loc} (${budget}). I have shortlisted verified options matching your requirement. When would be a good time for a quick call or site visit?`;
  };

  const buildPropertyShareUrl = (prop: Property) => {
    const clientName = lead.name ? ` ${lead.name}` : "";
    const priceText = prop.price_inr
      ? formatBudget(undefined, prop.price_inr)
      : prop.rent_inr_month
      ? `Rs.${prop.rent_inr_month.toLocaleString("en-IN")}/mo`
      : "Price on request";
    const text = `Hi${clientName}, sharing a verified ${prop.category} option in ${prop.locality}:\n*${prop.title}*\nPrice: ${priceText}${prop.area_sqft ? ` | Area: ${prop.area_sqft} sq.ft` : ""}\nWould you like to schedule a site visit?`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  };

  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(pitchMessage())}`;

  const handleCopyPitch = async () => {
    await navigator.clipboard.writeText(pitchMessage());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-white shadow-2xl border-l border-slate-200">
        {/* Header */}
        <div className="flex items-start gap-3.5 border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 font-bold text-base">
            {lead.name ? lead.name[0]?.toUpperCase() : lead.phone.slice(-2)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {lead.name ?? lead.phone}
              </h2>
              {lead.urgency === "HIGH" && (
                <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                  High Priority
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              +{cleanPhone} &bull; {lead.source} &bull; Received{" "}
              {format(new Date(lead.created_at), "dd MMM yyyy, h:mm a")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Close drawer"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Direct Broker Outreach Strip */}
        <div className="grid grid-cols-3 gap-2.5 border-b border-slate-200 bg-white px-6 py-3">
          <a
            href={`tel:+${cleanPhone}`}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
          >
            Call Client
          </a>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
          >
            WhatsApp Reply
          </a>
          <button
            onClick={handleCopyPitch}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {copied ? "Copied!" : "Copy Pitch"}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <InfoCard label="Property Segment" value={lead.category ?? "General"} />
            <InfoCard label="Budget Range" value={formatBudget(lead.budget_inr_min, lead.budget_inr_max)} />
            <InfoCard label="Preferred Locality" value={lead.preferred_locality || "Not specified"} />
            <InfoCard label="Buyer Intent" value={lead.intent_type} />
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Client Inquiry Message
            </p>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 leading-relaxed">
              &ldquo;{lead.raw_message}&rdquo;
            </div>
          </div>

          {/* Auto-Matched Inventory */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Matching Inventory ({matchedProps.length})
              </p>
              {lead.category && (
                <span className="text-[11px] text-slate-400">Filtered by {lead.category}</span>
              )}
            </div>
            {loadingMatches ? (
              <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            ) : matchedProps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-500">
                No matching {lead.category ?? ""} properties added yet. Add listings in the Properties tab to match automatically.
              </div>
            ) : (
              <div className="space-y-2">
                {matchedProps.map((prop) => (
                  <div
                    key={prop.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{prop.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {prop.locality} &bull;{" "}
                        {prop.price_inr
                          ? formatBudget(undefined, prop.price_inr)
                          : prop.rent_inr_month
                          ? `₹${prop.rent_inr_month.toLocaleString("en-IN")}/mo`
                          : "Price on call"}
                      </p>
                    </div>
                    <a
                      href={buildPropertyShareUrl(prop)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-shrink-0 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      Send Option
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pipeline Stage Selector */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Deal Pipeline Stage
            </p>
            <div className="grid grid-cols-3 gap-2">
              {ALL_STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={cn(
                    "rounded-xl px-3 py-2 text-xs font-semibold border transition-all text-center",
                    status === s
                      ? STATUS_COLORS[s] + " border-current shadow-xs"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          {/* Site Visit Scheduler */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Schedule Site Visit
            </label>
            <input
              type="date"
              value={siteVisitDate}
              onChange={(e) => setSiteVisitDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Broker Notes */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Broker Follow-Up Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Record property preferences, call feedback, or site visit notes..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
            />
          </div>

          {/* Conversation Log */}
          {messages.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                WhatsApp Conversation Log ({messages.length})
              </p>
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 max-h-52 overflow-y-auto">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed max-w-[85%]",
                      msg.direction === "INBOUND"
                        ? "bg-white border border-slate-200 text-slate-800"
                        : "bg-slate-900 text-white ml-auto"
                    )}
                  >
                    <p>{msg.message_text}</p>
                    <p className="mt-1 text-[10px] opacity-60">
                      {format(new Date(msg.sent_at), "dd MMM, h:mm a")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 flex items-center gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 shadow-xs"
          >
            {saving ? "Saving..." : "Save Lead Updates"}
          </button>
        </div>
      </aside>
    </>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">{value}</p>
    </div>
  );
}