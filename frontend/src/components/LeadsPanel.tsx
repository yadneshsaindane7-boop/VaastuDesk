"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchLeads, fetchLead } from "@/lib/api";
import type { Lead, LeadStatus, PropertyCategory } from "@/lib/types";
import {
  STATUS_LABELS,
  STATUS_COLORS,
  CATEGORY_EMOJI,
  formatBudget,
} from "@/lib/types";
import { LeadDrawer } from "@/components/LeadDrawer";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

interface LeadsPanelProps {
  activeTab: "ALL" | PropertyCategory;
  refreshTrigger?: number;
  externalLeadId?: string | null;
  onExternalLeadHandled?: () => void;
}

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All Status" },
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "SITE_VISIT", label: "Site Visit" },
  { value: "NEGOTIATION", label: "Negotiation" },
  { value: "CLOSED", label: "Closed" },
  { value: "COLD", label: "Cold" },
];

export function LeadsPanel({
  activeTab,
  refreshTrigger = 0,
  externalLeadId,
  onExternalLeadHandled,
}: LeadsPanelProps) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLeads({
        category: activeTab === "ALL" ? undefined : activeTab,
        status: statusFilter || undefined,
        page,
        page_size: 20,
      });
      setLeads(res.items);
      setTotal(res.total);
    } catch (err) {
      console.error("Failed to load leads:", err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, statusFilter, page, refreshTrigger]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, statusFilter]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    if (!externalLeadId) return;
    setStatusFilter("");
    const existing = leads.find((l) => l.id === externalLeadId);
    if (existing) {
      setSelectedLead(existing);
      setDrawerOpen(true);
      onExternalLeadHandled?.();
      return;
    }
    fetchLead(externalLeadId)
      .then((lead) => {
        setSelectedLead(lead);
        setDrawerOpen(true);
      })
      .catch((err) => console.error("Failed to open alert lead:", err))
      .finally(() => onExternalLeadHandled?.());
  }, [externalLeadId, leads, onExternalLeadHandled]);

  const handleLeadClick = (lead: Lead) => {
    setSelectedLead(lead);
    setDrawerOpen(true);
  };

  const handleLeadUpdate = (updated: Lead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setSelectedLead(updated);
  };

  const totalPages = Math.ceil(total / 20);
  const catLabel = activeTab === "ALL" ? "All Leads" : activeTab;

  return (
    <div className="max-w-6xl mx-auto">
      {/* Panel header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {activeTab !== "ALL" && (
              <span className="mr-2">{CATEGORY_EMOJI[activeTab as PropertyCategory]}</span>
            )}
            {catLabel}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {loading ? "Loading…" : `${total} lead${total !== 1 ? "s" : ""}`}
          </p>
        </div>

        {/* Status filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          {STATUS_FILTERS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white animate-pulse border border-gray-100" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && leads.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <span className="text-5xl mb-3">📭</span>
          <p className="text-lg font-medium">No leads found</p>
          <p className="text-sm mt-1">Leads will appear here when inquiries arrive via WhatsApp.</p>
        </div>
      )}

      {/* Lead cards */}
      {!loading && leads.length > 0 && (
        <div className="space-y-3">
          {leads.map((lead) => (
            <LeadCard key={lead.id} lead={lead} onClick={() => handleLeadClick(lead)} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm disabled:opacity-40 hover:bg-gray-50"
          >
            ← Prev
          </button>
          <span className="text-sm text-gray-600">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm disabled:opacity-40 hover:bg-gray-50"
          >
            Next →
          </button>
        </div>
      )}

      {/* Lead Drawer */}
      {selectedLead && (
        <LeadDrawer
          lead={selectedLead}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onUpdate={handleLeadUpdate}
        />
      )}
    </div>
  );
}

function LeadCard({ lead, onClick }: { lead: Lead; onClick: () => void }) {
  const timeAgo = formatDistanceToNow(new Date(lead.created_at), { addSuffix: true });

  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-xl border border-gray-100 bg-white p-4 shadow-sm hover:shadow-md hover:border-brand-200 transition-all duration-150 group"
    >
      <div className="flex items-start gap-3">
        {/* Avatar */}
        <div className="flex-shrink-0 h-10 w-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-sm">
          {lead.name ? lead.name[0]?.toUpperCase() : lead.phone.slice(-2)}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-gray-900 text-sm">
              {lead.name || lead.phone}
            </span>
            {lead.category && (
              <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-medium">
                {CATEGORY_EMOJI[lead.category as PropertyCategory]} {lead.category}
              </span>
            )}
            <span
              className={cn(
                "text-xs px-2 py-0.5 rounded-full font-medium",
                STATUS_COLORS[lead.status as LeadStatus]
              )}
            >
              {STATUS_LABELS[lead.status as LeadStatus]}
            </span>
            {lead.urgency === "HIGH" && (
              <span className="text-xs text-red-600 font-semibold">🔥 Urgent</span>
            )}
          </div>

          <p className="mt-1 text-sm text-gray-600 line-clamp-2 leading-relaxed">
            {lead.raw_message}
          </p>

          <div className="mt-2 flex items-center gap-3 text-xs text-gray-400 flex-wrap">
            {lead.phone && <span>📞 {lead.phone}</span>}
            {(lead.budget_inr_min || lead.budget_inr_max) && (
              <span>💰 {formatBudget(lead.budget_inr_min, lead.budget_inr_max)}</span>
            )}
            {lead.preferred_locality && <span>📍 {lead.preferred_locality}</span>}
            <span className="ml-auto">{timeAgo}</span>
          </div>
        </div>
      </div>
    </button>
  );
}