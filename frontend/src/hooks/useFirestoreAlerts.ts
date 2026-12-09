"use client";

import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import type { LiveAlert } from "@/lib/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export function useFirestoreAlerts(limitCount = 10) {
  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!supabase) return;

    const channel = supabase
      .channel("vaastudesk-leads-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "leads" },
        (payload) => {
          const row = payload.new as Record<string, any>;
          const newAlert: LiveAlert = {
            id: row.id ?? String(Date.now()),
            lead_id: row.id ?? "",
            name: row.name ?? undefined,
            phone: row.phone ?? "",
            category: row.category ?? undefined,
            raw_message: row.raw_message ?? "",
            status: row.status ?? "NEW",
            created_at: row.created_at ?? new Date().toISOString(),
            read: false,
          };

          setAlerts((prev) => {
            const updated = [newAlert, ...prev].slice(0, limitCount);
            setUnreadCount(updated.filter((a) => !a.read).length);
            return updated;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [limitCount]);

  const markAllRead = () => {
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    setUnreadCount(0);
  };

  return { alerts, unreadCount, markAllRead };
}