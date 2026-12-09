"use client";

import { useState, useEffect } from "react";
import { updateLead, fetchLeadMessages } from "@/lib/api";
import type { Lead, MessageRecord, LeadStatus } from "@/lib/types";
import {
  STATUS_LABELS, STATUS_COLORS, URGENCY_COLORS, CATEGORY_EMOJI, formatBudget,
} from "@/lib/types";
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
  const [notes, setNotes] = useState(lead.broker_notes ?? "");
  const [status, setStatus] = useState<LeadStatus>(lead.status as LeadStatus);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setNotes(lead.broker_notes ?? "");
      setStatus(lead.status as LeadStatus);
      fetchLeadMessages(lead.id).then(setMessages).catch(console.error);
    }
  }, [open, lead]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await updateLead(lead.id, {
        status,
        broker_notes: notes,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Update failed:", err);
    } finally {
      setSaving(false);
    }
  };

  const matchingPropertyText = () => {
    const cat = lead.category ?? "property";
    const loc = lead.preferred_locality ?? "your area";
    const budget = formatBudget(lead.budget_inr_min, lead.budget_inr_max);
    return `Hi! 👋 I have some great ${cat} options in *${loc}* within your budget (${budget}). Let me share the details with you! 🏠`;
  };

  const handleCopyMatchingInfo = async () => {
    await navigator.clipboard.writeText(matchingPropertyText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
          <div className="h-10 w-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-sm flex-shrink-0">
            {lead.name ? lead.name[0]?.toUpperCase() : lead.phone.slice(-2)}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-gray-900 truncate">
              {lead.name ?? lead.phone}
            </h2>
            <p className="text-xs text-gray-500">
              {lead.phone} • {lead.source} •{" "}
              {format(new Date(lead.created_at), "dd MMM yyyy, h:mm a")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="ml-auto rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Intent badges */}
          <div className="flex flex-wrap gap-2">
            {lead.category && (
              <span className="text-sm bg-brand-50 text-brand-700 px-3 py-1 rounded-full font-medium">
                {CATEGORY_EMOJI[lead.category as keyof typeof CATEGORY_EMOJI]} {lead.category}
              </span>
            )}
            <span className={cn(
              "text-sm px-3 py-1 rounded-full font-medium",
              STATUS_COLORS[status]
            )}>
              {STATUS_LABELS[status]}
            </span>
            <span className={cn("text-sm font-medium", URGENCY_COLORS[lead.urgency as keyof typeof URGENCY_COLORS])}>
              {lead.urgency !== "UNKNOWN" ? `⚡ ${lead.urgency} Urgency` : ""}
            </span>
          </div>

          {/* Key details */}
          <div className="grid grid-cols-2 gap-3">
            <InfoCard label="Budget" value={formatBudget(lead.budget_inr_min, lead.budget_inr_max)} icon="💰" />
            <InfoCard label="Locality" value={lead.preferred_locality ?? "Not specified"} icon="📍" />
            <InfoCard label="Intent" value={lead.intent_type} icon="🎯" />
            <InfoCard label="Urgency" value={lead.urgency} icon="⏱️" />
          </div>

          {/* Raw message */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Original Message</p>
            <div className="rounded-xl bg-gray-50 border border-gray-100 p-3 text-sm text-gray-700 leading-relaxed">
              {lead.raw_message}
            </div>
          </div>

          {/* Message history */}
          {messages.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                Message History ({messages.length})
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "rounded-xl px-3 py-2 text-sm max-w-[85%]",
                      msg.direction === "INBOUND"
                        ? "bg-gray-100 text-gray-800 self-start"
                        : "bg-brand-600 text-white ml-auto"
                    )}
                  >
                    <p>{msg.message_text}</p>
                    <p className="text-[10px] mt-1 opacity-70">
                      {format(new Date(msg.sent_at), "h:mm a")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick action */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Quick Action</p>
            <button
              onClick={handleCopyMatchingInfo}
              className={cn(
                "w-full rounded-xl border-2 px-4 py-3 text-sm font-medium transition-all",
                copied
                  ? "border-green-500 bg-green-50 text-green-700"
                  : "border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100"
              )}
            >
              {copied ? "✅ Copied to clipboard!" : "📋 Copy Matching Property Reply"}
            </button>
          </div>

          {/* Status switcher */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Lead Status</p>
            <div className="flex flex-wrap gap-2">
              {ALL_STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                    status === s
                      ? STATUS_COLORS[s] + " ring-2 ring-offset-1 ring-current"
                      : "bg-gray-50 text-gray-600 hover:bg-gray-100"
                  )}
                >
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          {/* Broker notes */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Broker Notes</p>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              placeholder="Add your notes about this lead…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-400 resize-none"
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="border-t border-gray-100 px-5 py-4 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 rounded-xl bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </aside>
    </>
  );
}

function InfoCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5">
      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">{icon} {label}</p>
      <p className="mt-0.5 text-sm font-medium text-gray-800 truncate">{value}</p>
    </div>
  );
}
