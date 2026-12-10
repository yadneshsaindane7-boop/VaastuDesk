"use client";

import { cn } from "@/lib/utils";
import type { PropertyCategory } from "@/lib/types";

export type WorkspaceSection = "LEADS" | "PROPERTIES";

interface SidebarProps {
  section: WorkspaceSection;
  onSectionChange: (sec: WorkspaceSection) => void;
  activeTab: "ALL" | PropertyCategory;
  onTabChange: (tab: "ALL" | PropertyCategory) => void;
  unreadCount: number;
  apiOnline: boolean | null;
  isOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ key: "ALL" | PropertyCategory; label: string }> = [
  { key: "ALL", label: "All Segments" },
  { key: "1BHK", label: "1 BHK Flats" },
  { key: "2BHK", label: "2 BHK Flats" },
  { key: "3BHK", label: "3 BHK Flats" },
  { key: "Commercial", label: "Commercial" },
  { key: "Plot", label: "Land & Plots" },
  { key: "Rent", label: "Rentals & Lease" },
];

function CategoryIcon({ category, active }: { category: "ALL" | PropertyCategory; active: boolean }) {
  const cls = cn(
    "h-4 w-4 flex-shrink-0 transition-colors",
    active ? "text-emerald-400" : "text-slate-400 group-hover:text-slate-200"
  );
  switch (category) {
    case "ALL":
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      );
    case "Commercial":
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      );
    case "Plot":
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </svg>
      );
    case "Rent":
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
        </svg>
      );
    default:
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      );
  }
}

export function Sidebar({
  section,
  onSectionChange,
  activeTab,
  onTabChange,
  unreadCount,
  apiOnline,
  isOpen,
  onClose,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-slate-950 text-slate-200 border-r border-slate-800",
        "transition-transform duration-200 ease-in-out",
        "md:relative md:translate-x-0 md:flex",
        isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}
    >
      <div className="flex h-16 items-center gap-3 border-b border-slate-800/80 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold tracking-tight text-white">VaastuDesk</p>
          <p className="text-[11px] font-medium text-slate-400">Pune Brokerage OS</p>
        </div>
        {unreadCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[11px] font-bold text-slate-950">
            {unreadCount}
          </span>
        )}
        <button
          onClick={onClose}
          className="md:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close navigation"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Primary Workspace Switcher */}
      <div className="px-3 pt-4 pb-2">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Workspace
        </p>
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1 border border-slate-800">
          <button
            onClick={() => onSectionChange("LEADS")}
            className={cn(
              "rounded-lg py-2 text-xs font-semibold transition-all",
              section === "LEADS"
                ? "bg-emerald-500 text-slate-950 shadow-xs"
                : "text-slate-400 hover:text-white"
            )}
          >
            Buyer Leads
          </button>
          <button
            onClick={() => onSectionChange("PROPERTIES")}
            className={cn(
              "rounded-lg py-2 text-xs font-semibold transition-all",
              section === "PROPERTIES"
                ? "bg-emerald-500 text-slate-950 shadow-xs"
                : "text-slate-400 hover:text-white"
            )}
          >
            Properties
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Property Segments
        </p>
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ key, label }) => {
            const active = activeTab === key;
            return (
              <li key={key}>
                <button
                  onClick={() => onTabChange(key)}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                    active
                      ? "bg-emerald-500/15 text-white border border-emerald-500/25 shadow-sm"
                      : "text-slate-400 hover:bg-slate-900 hover:text-slate-100 border border-transparent"
                  )}
                >
                  <CategoryIcon category={key} active={active} />
                  <span className="flex-1 text-left">{label}</span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                apiOnline === null
                  ? "bg-amber-400 animate-pulse"
                  : apiOnline
                  ? "bg-emerald-400 animate-pulse"
                  : "bg-rose-500"
              )}
            />
            <span className="text-xs font-semibold text-slate-200">
              {apiOnline === null
                ? "Connecting to API..."
                : apiOnline
                ? "Backend & Webhook Online"
                : "Backend Waking Up"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Pune &amp; PCMC lead qualification active.
          </p>
        </div>
      </div>
    </aside>
  );
}