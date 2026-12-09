"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  ALL_CATEGORIES,
  CATEGORY_EMOJI,
  type PropertyCategory,
} from "@/lib/types";

interface SidebarProps {
  activeTab: "ALL" | PropertyCategory;
  onTabChange: (tab: "ALL" | PropertyCategory) => void;
  unreadCount: number;
  isOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ key: "ALL" | PropertyCategory; label: string; emoji: string }> = [
  { key: "ALL", label: "All Leads", emoji: "📋" },
  { key: "1BHK", label: "1 BHK", emoji: CATEGORY_EMOJI["1BHK"] },
  { key: "2BHK", label: "2 BHK", emoji: CATEGORY_EMOJI["2BHK"] },
  { key: "3BHK", label: "3 BHK", emoji: CATEGORY_EMOJI["3BHK"] },
  { key: "Commercial", label: "Commercial", emoji: CATEGORY_EMOJI["Commercial"] },
  { key: "Plot", label: "Plots", emoji: CATEGORY_EMOJI["Plot"] },
  { key: "Rent", label: "Rentals", emoji: CATEGORY_EMOJI["Rent"] },
];

export function Sidebar({ activeTab, onTabChange, unreadCount, isOpen, onClose }: SidebarProps) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex w-60 flex-col bg-white border-r border-gray-200 shadow-sm",
        "transition-transform duration-200 ease-in-out",
        "md:relative md:translate-x-0 md:flex",
        isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}
    >
      {/* Brand header */}
      <div className="flex h-14 items-center gap-3 border-b border-gray-100 px-4">
        <img src="/logo.svg" alt="VaastuDesk" className="h-8 w-auto" />
        {unreadCount > 0 && (
          <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
          Property Types
        </p>
        <ul className="space-y-0.5">
          {NAV_ITEMS.map(({ key, label, emoji }) => (
            <li key={key}>
              <button
                onClick={() => onTabChange(key)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  activeTab === key
                    ? "bg-brand-50 text-brand-700"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                )}
              >
                <span className="text-base">{emoji}</span>
                <span className="flex-1 text-left">{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <div className="border-t border-gray-100 px-4 py-3">
        <p className="text-[11px] text-gray-400 leading-tight">
          VaastuDesk CRM v1.0<br />
          Real Estate Lead Manager
        </p>
      </div>
    </aside>
  );
}
