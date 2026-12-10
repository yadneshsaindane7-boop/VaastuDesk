"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { fetchLeads, fetchLead, updateLead, downloadLeadsExcel } from "@/lib/api";
import type { Lead, LeadStatus, PropertyCategory } from "@/lib/types";
import { STATUS_LABELS, STATUS_COLORS, formatBudget } from "@/lib/types";
import { LeadDrawer } from "@/components/LeadDrawer";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

interface LeadsPanelProps {
  activeTab: "ALL" | PropertyCategory;
  brokerId: string;
  refreshTrigger?: number;
  externalLeadId?: string | null;
  onExternalLeadHandled?: () => void;
}

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All Stages" },
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "SITE_VISIT", label: "Site Visit" },
  { value: "NEGOTIATION", label: "Negotiation" },
  { value: "CLOSED", label: "Closed" },
  { value: "COLD", label: "Cold" },
];

const PIPELINE_STAGES: LeadStatus[] = [
  "NEW", "CONTACTED", "SITE_VISIT", "NEGOTIATION", "CLOSED",
];

const NEXT_STAGE: Partial<Record<LeadStatus, LeadStatus>> = {
  NEW: "CONTACTED",
  CONTACTED: "SITE_VISIT",
  SITE_VISIT: "NEGOTIATION",
  NEGOTIATION: "CLOSED",
};

export function LeadsPanel({
  activeTab,
  brokerId,
  refreshTrigger = 0,
  externalLeadId,
  onExternalLeadHandled,
}: LeadsPanelProps) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"LIST" | "BOARD">("LIST");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchLeads({
        category: activeTab === "ALL" ? undefined : activeTab,
        broker_id: brokerId,
        page: 1,
        page_size: 100,
      });
      setLeads(res.items);
      setTotal(res.total);
    } catch (err) {
      console.error("Failed to load leads:", err);
      setLoadError("Backend server is waking up from idle sleep. Click Retry to load your leads.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, brokerId, refreshTrigger]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    if (!externalLeadId) return;
    setStatusFilter("");
    setUrgentOnly(false);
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

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter === "ACTIVE_DEALS") {
        if (l.status !== "SITE_VISIT" && l.status !== "NEGOTIATION" && l.status !== "CLOSED") {
          return false;
        }
      } else if (statusFilter && l.status !== statusFilter) {
        return false;
      }
      if (urgentOnly && l.urgency !== "HIGH") return false;
      if (!q) return true;
      return (
        (l.name ?? "").toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        (l.preferred_locality ?? "").toLowerCase().includes(q) ||
        l.raw_message.toLowerCase().includes(q)
      );
    });
  }, [leads, statusFilter, urgentOnly, searchQuery]);

  const metrics = useMemo(() => {
    const newCount = leads.filter((l) => l.status === "NEW").length;
    const urgentCount = leads.filter((l) => l.urgency === "HIGH").length;
    const activeDeals = leads.filter(
      (l) => l.status === "SITE_VISIT" || l.status === "NEGOTIATION" || l.status === "CLOSED"
    ).length;
    return { newCount, urgentCount, activeDeals };
  }, [leads]);

  const handleLeadUpdate = (updated: Lead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setSelectedLead(updated);
  };

  const handleAdvanceStage = async (e: React.MouseEvent, lead: Lead) => {
    e.stopPropagation();
    const next = NEXT_STAGE[lead.status];
    if (!next) return;
    try {
      const updated = await updateLead(lead.id, { status: next });
      handleLeadUpdate(updated);
    } catch (err) {
      console.error("Stage advance failed:", err);
    }
  };

  const catLabel = activeTab === "ALL" ? "All Buyer Inquiries" : `${activeTab} Inquiries`;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Clickable KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Pipeline"
          value={total}
          subtitle="Show all inquiries"
          accent="slate"
          active={!statusFilter && !urgentOnly}
          onClick={() => {
            setStatusFilter("");
            setUrgentOnly(false);
          }}
        />
        <KpiCard
          title="Uncontacted (New)"
          value={metrics.newCount}
          subtitle="Click to filter new leads"
          accent="blue"
          active={statusFilter === "NEW"}
          onClick={() => {
            setUrgentOnly(false);
            setStatusFilter((prev) => (prev === "NEW" ? "" : "NEW"));
          }}
        />
        <KpiCard
          title="High Urgency"
          value={metrics.urgentCount}
          subtitle="Click to filter hot leads"
          accent="rose"
          active={urgentOnly}
          onClick={() => {
            setStatusFilter("");
            setUrgentOnly((prev) => !prev);
          }}
        />
        <KpiCard
          title="Visits & Negotiations"
          value={metrics.activeDeals}
          subtitle="Active closing pipeline"
          accent="emerald"
          active={statusFilter === "ACTIVE_DEALS"}
          onClick={() => {
            setUrgentOnly(false);
            setStatusFilter((prev) => (prev === "ACTIVE_DEALS" ? "" : "ACTIVE_DEALS"));
          }}
        />
      </div>

      {/* Command Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{catLabel}</h1>
          <p className="text-xs text-slate-500">
            Showing {filteredLeads.length} of {total} qualified inquiries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, Pune locality..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={statusFilter === "ACTIVE_DEALS" ? "" : statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {STATUS_FILTERS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <button
            onClick={() => void loadLeads()}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Syncing..." : "Refresh"}
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try {
                await downloadLeadsExcel({
                  category: activeTab === "ALL" ? undefined : activeTab,
                  status: statusFilter || undefined,
                  broker_id: brokerId,
                });
              } catch (err) {
                console.error("Export failed:", err);
                alert("Could not export Excel file right now. Please try again in a moment.");
              } finally {
                setExporting(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            title="Download client inquiries, choices, and pipeline status as an Excel (.xlsx) workbook"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3" />
            </svg>
            {exporting ? "Exporting..." : "Export Excel"}
          </button>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              onClick={() => setViewMode("LIST")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                viewMode === "LIST"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              List View
            </button>
            <button
              onClick={() => setViewMode("BOARD")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                viewMode === "BOARD"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              Pipeline Board
            </button>
          </div>
        </div>
      </div>

      {/* Cold-Start Error Banner */}
      {loadError && !loading && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-950">
          <div>
            <p className="text-sm font-bold">API Server Waking Up</p>
            <p className="text-xs text-amber-800 mt-0.5">{loadError}</p>
          </div>
          <button
            onClick={() => void loadLeads()}
            className="rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 self-start sm:self-auto"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="space-y-3">
          <p className="text-xs font-medium text-slate-500">
            Syncing live pipeline from backend (may take ~20s if server was idle)...
          </p>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-white animate-pulse border border-slate-200" />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !loadError && filteredLeads.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center px-4">
          <p className="text-sm font-semibold text-slate-800">No matching inquiries found</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm">
            Try clearing your active filters or send a test inquiry to your WhatsApp webhook.
          </p>
        </div>
      )}

      {/* LIST VIEW */}
      {!loading && filteredLeads.length > 0 && viewMode === "LIST" && (
        <div className="space-y-3">
          {filteredLeads.map((lead) => {
            const cleanPhone = lead.phone.replace(/\D/g, "");
            const timeAgo = formatDistanceToNow(new Date(lead.created_at), { addSuffix: true });
            return (
              <div
                key={lead.id}
                onClick={() => {
                  setSelectedLead(lead);
                  setDrawerOpen(true);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    setSelectedLead(lead);
                    setDrawerOpen(true);
                  }
                }}
                className="group rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-400/70 hover:shadow-md transition-all cursor-pointer"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 font-bold text-sm">
                      {lead.name ? lead.name[0]?.toUpperCase() : lead.phone.slice(-2)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                          {lead.name ?? lead.phone}
                        </h3>
                        {lead.category && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {lead.category}
                          </span>
                        )}
                        <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-semibold", STATUS_COLORS[lead.status])}>
                          {STATUS_LABELS[lead.status]}
                        </span>
                        {lead.urgency === "HIGH" && (
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                            Urgent
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-slate-600 line-clamp-1">{lead.raw_message}</p>

                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">+{cleanPhone}</span>
                        <span>
                          Budget: <strong className="text-slate-800">{formatBudget(lead.budget_inr_min, lead.budget_inr_max)}</strong>
                        </span>
                        {lead.preferred_locality && (
                          <span>
                            Locality: <strong className="text-slate-800">{lead.preferred_locality}</strong>
                          </span>
                        )}
                        <span className="text-slate-400">{timeAgo}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 lg:border-0 lg:pt-0 flex-shrink-0">
                    <a
                      href={`tel:+${cleanPhone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Call
                    </a>
                    <a
                      href={`https://wa.me/${cleanPhone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      WhatsApp
                    </a>
                    {NEXT_STAGE[lead.status] && (
                      <button
                        onClick={(e) => handleAdvanceStage(e, lead)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700"
                      >
                        {STATUS_LABELS[NEXT_STAGE[lead.status]!]} &rarr;
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PIPELINE KANBAN BOARD VIEW */}
      {!loading && filteredLeads.length > 0 && viewMode === "BOARD" && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {PIPELINE_STAGES.map((stage) => {
            const stageLeads = filteredLeads.filter((l) => l.status === stage);
            return (
              <div
                key={stage}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-100/70 p-3 min-h-[420px]"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <span className={cn("rounded-lg px-2.5 py-1 text-xs font-bold", STATUS_COLORS[stage])}>
                    {STATUS_LABELS[stage]}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{stageLeads.length}</span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      onClick={() => {
                        setSelectedLead(lead);
                        setDrawerOpen(true);
                      }}
                      className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs hover:border-emerald-400 cursor-pointer transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {lead.name ?? lead.phone}
                        </p>
                        {lead.category && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 flex-shrink-0">
                            {lead.category}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">{lead.raw_message}</p>
                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                        <span className="text-[11px] font-semibold text-slate-800">
                          {formatBudget(lead.budget_inr_min, lead.budget_inr_max)}
                        </span>
                        {NEXT_STAGE[lead.status] && (
                          <button
                            onClick={(e) => handleAdvanceStage(e, lead)}
                            className="text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            Move &rarr;
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {stageLeads.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-[11px] text-slate-400">
                      No leads in stage
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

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

function KpiCard({
  title,
  value,
  subtitle,
  accent,
  active,
  onClick,
}: {
  title: string;
  value: number;
  subtitle: string;
  accent: "slate" | "blue" | "rose" | "emerald";
  active?: boolean;
  onClick?: () => void;
}) {
  const dotColors = {
    slate: "bg-slate-900",
    blue: "bg-blue-600",
    rose: "bg-rose-600",
    emerald: "bg-emerald-600",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-left rounded-2xl border bg-white p-4 shadow-xs transition-all hover:border-slate-400",
        active ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200"
      )}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500">{title}</p>
        <span className={cn("h-2 w-2 rounded-full", dotColors[accent])} />
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] text-slate-400">{subtitle}</p>
    </button>
  );
}