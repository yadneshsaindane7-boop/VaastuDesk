"use client";

import { useState, useEffect } from "react";
import { updateCurrentBroker, type BrokerProfile, type AuthResponse } from "@/lib/api";

interface BrokerProfileDrawerProps {
  open: boolean;
  broker: BrokerProfile;
  token: string;
  onClose: () => void;
  onUpdated: (auth: AuthResponse) => void;
  onLogout: () => void;
}

export function BrokerProfileDrawer({
  open,
  broker,
  token,
  onClose,
  onUpdated,
  onLogout,
}: BrokerProfileDrawerProps) {
  const [name, setName] = useState(broker.name);
  const [email, setEmail] = useState(broker.email);
  const [phone, setPhone] = useState(broker.phone);
  const [agencyName, setAgencyName] = useState(broker.agency_name || "VaastuDesk Pune Realty");
  const [city, setCity] = useState(broker.city || "Pune");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setName(broker.name);
    setEmail(broker.email);
    setPhone(broker.phone);
    setAgencyName(broker.agency_name || "VaastuDesk Pune Realty");
    setCity(broker.city || "Pune");
    setStatusMsg(null);
  }, [broker, open]);

  if (!open) return null;

  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "PB";

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await updateCurrentBroker(token, {
        name,
        email,
        phone,
        agency_name: agencyName,
        city,
      });
      onUpdated(updated);
      setStatusMsg({ type: "ok", text: "Profile updated and saved to database." });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save profile changes.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
      />
      <aside className="relative z-10 flex w-full max-w-md flex-col bg-white h-full shadow-2xl border-l border-slate-200 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-emerald-400 text-sm font-bold">
              {initials}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Principal Broker Profile</h2>
              <p className="text-xs text-slate-500">Synced directly with Supabase</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close profile"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Agency / Firm</label>
              <input
                type="text"
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City Workspace</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {statusMsg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                statusMsg.type === "ok"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {saving ? "Saving to Database..." : "Save Profile Changes"}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
            >
              Sign Out of This Device
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}