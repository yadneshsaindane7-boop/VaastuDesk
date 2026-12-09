"use client";

import { useEffect, useState } from "react";
import type { LiveAlert, PropertyCategory } from "@/lib/types";
import { CATEGORY_EMOJI } from "@/lib/types";
import { formatDistanceToNow } from "date-fns";

interface LiveAlertBannerProps {
  alerts: LiveAlert[];
}

export function LiveAlertBanner({ alerts }: LiveAlertBannerProps) {
  const [visible, setVisible] = useState(true);
  const unread = alerts.filter((a) => !a.read);

  if (!visible || unread.length === 0) return null;

  const latest = unread[0]!;
  const timeAgo = formatDistanceToNow(new Date(latest.created_at), { addSuffix: true });
  const emoji = latest.category ? (CATEGORY_EMOJI[latest.category as PropertyCategory] ?? "🔔") : "🔔";

  return (
    <div className="bg-brand-600 text-white px-4 py-2.5 flex items-center gap-3 text-sm shadow-md">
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
      {unread.length > 1 && (
        <span className="flex-shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
          +{unread.length - 1} more
        </span>
      )}
      <button
        onClick={() => setVisible(false)}
        className="flex-shrink-0 rounded p-1 hover:bg-white/20"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}
