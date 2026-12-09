"use client";

import { useEffect, useState } from "react";
import type { LiveAlert, PropertyCategory } from "@/lib/types";
import { CATEGORY_EMOJI } from "@/lib/types";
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
  const emoji = latest.category ? (CATEGORY_EMOJI[latest.category as PropertyCategory] ?? "🔔") : "🔔";

  return (
    <div
      onClick={() => onSelectLead?.(latest.lead_id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelectLead?.(latest.lead_id);
      }}
      className="bg-brand-600 hover:bg-brand-700 transition-colors cursor-pointer text-white px-4 py-2.5 flex items-center gap-3 text-sm shadow-md"
    >
      <span className="text-base">{emoji}</span>
      <div className="flex-1 min-w-0">
        <span className="font-semibold">New Lead!</span>{" "}
        <span className="opacity-90">
          {latest.name ?? latest.phone}{" "}
          {latest.category && `is looking for a ${latest.category}`} —{" "}
          <span className="italic opacity-80 truncate">{latest.raw_message.slice(0, 60)}…</span>
        </span>
        <span className="ml-2 text-xs opacity-70">{timeAgo}</span>
      </div>
      <span className="hidden sm:inline-block flex-shrink-0 rounded-md bg-white/15 px-2.5 py-0.5 text-xs font-medium">
        View Lead →
      </span>
      {unread.length > 1 && (
        <span className="flex-shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
          +{unread.length - 1} more
        </span>
      )}
      <button
        onClick={(e) => {
          e.stopPropagation();
          setVisible(false);
        }}
        className="flex-shrink-0 rounded p-1 hover:bg-white/20"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}