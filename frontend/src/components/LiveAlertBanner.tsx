"use client";

import { useEffect, useState } from "react";
import type { LiveAlert } from "@/lib/types";
import { formatDistanceToNow } from "date-fns";

interface LiveAlertBannerProps {
  alerts: LiveAlert[];
  onSelectLead?: (leadId: string) => void;
}

export function LiveAlertBanner({ alerts, onSelectLead }: LiveAlertBannerProps) {
  const [visible, setVisible] = useState(true);
  const unread = alerts.filter((a) => !a.read);
  const latest = unread[0];

  useEffect(() => {
    if (latest?.id) {
      setVisible(true);
    }
  }, [latest?.id]);

  if (!visible || !latest) return null;

  const timeAgo = formatDistanceToNow(new Date(latest.created_at), { addSuffix: true });

  return (
    <div
      onClick={() => onSelectLead?.(latest.lead_id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelectLead?.(latest.lead_id);
      }}
      className="bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer text-white px-4 md:px-6 py-2.5 flex items-center gap-3 text-sm border-b border-emerald-500"
    >
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-white/15">
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      </span>
      <div className="flex-1 min-w-0">
        <span className="font-semibold">New Inquiry:</span>{" "}
        <span className="font-medium">
          {latest.name ?? latest.phone}
          {latest.category ? ` (${latest.category})` : ""}
        </span>
        <span className="mx-1.5 opacity-60">|</span>
        <span className="opacity-90 truncate">{latest.raw_message.slice(0, 75)}</span>
        <span className="ml-2 text-xs text-emerald-100">{timeAgo}</span>
      </div>
      <span className="hidden sm:inline-flex items-center gap-1 flex-shrink-0 rounded-lg bg-slate-950/25 px-3 py-1 text-xs font-semibold hover:bg-slate-950/35">
        Open Lead
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </span>
      {unread.length > 1 && (
        <span className="flex-shrink-0 rounded-full bg-white text-emerald-800 px-2 py-0.5 text-xs font-bold">
          +{unread.length - 1}
        </span>
      )}
      <button
        onClick={(e) => {
          e.stopPropagation();
          setVisible(false);
        }}
        className="flex-shrink-0 rounded-lg p-1 hover:bg-white/15"
        aria-label="Dismiss alert"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}