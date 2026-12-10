"use client";

import { useState, useEffect } from "react";
import { Sidebar, type WorkspaceSection } from "@/components/Sidebar";
import { LeadsPanel } from "@/components/LeadsPanel";
import { PropertiesPanel } from "@/components/PropertiesPanel";
import { LiveAlertBanner } from "@/components/LiveAlertBanner";
import { AuthScreen } from "@/components/AuthScreen";
import { BrokerProfileDrawer } from "@/components/BrokerProfileDrawer";
import { useFirestoreAlerts } from "@/hooks/useFirestoreAlerts";
import {
  checkApiHealth,
  fetchCurrentBroker,
  type BrokerProfile,
  type AuthResponse,
} from "@/lib/api";
import type { PropertyCategory } from "@/lib/types";

const TOKEN_KEY = "vaastudesk_broker_token";
const PROFILE_KEY = "vaastudesk_broker_profile";

export default function DashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [broker, setBroker] = useState<BrokerProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [section, setSection] = useState<WorkspaceSection>("LEADS");
  const [activeTab, setActiveTab] = useState<"ALL" | PropertyCategory>("ALL");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openLeadId, setOpenLeadId] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const { alerts, unreadCount, markAllRead } = useFirestoreAlerts();

  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedProfileRaw = localStorage.getItem(PROFILE_KEY);

    if (savedToken && savedProfileRaw) {
      try {
        const parsed = JSON.parse(savedProfileRaw) as BrokerProfile;
        setToken(savedToken);
        setBroker(parsed);
        setAuthReady(true);

        void fetchCurrentBroker(savedToken)
          .then((fresh) => {
            setBroker(fresh);
            localStorage.setItem(PROFILE_KEY, JSON.stringify(fresh));
          })
          .catch(() => {
            // Keep cached session if backend is waking up from cold start
          });
        return;
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(PROFILE_KEY);
      }
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    void checkApiHealth().then(setApiOnline);
  }, [broker]);

  function handleAuthenticated(auth: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, auth.token);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(auth.broker));
    setToken(auth.token);
    setBroker(auth.broker);
    setApiOnline(true);
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PROFILE_KEY);
    setToken(null);
    setBroker(null);
    setProfileOpen(false);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Loading VaastuDesk Workspace...
      </div>
    );
  }

  if (!token || !broker) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const initials =
    broker.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "VD";

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-slate-950/60 backdrop-blur-xs md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar
        section={section}
        onSectionChange={(sec) => {
          setSection(sec);
          setSidebarOpen(false);
        }}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setSidebarOpen(false);
        }}
        unreadCount={unreadCount}
        apiOnline={apiOnline}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 md:px-6">
          <button
            className="md:hidden -ml-1 rounded-xl p-2 text-slate-600 hover:bg-slate-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold text-slate-900 md:hidden">VaastuDesk</span>
            <span className="hidden md:inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {section === "LEADS"
                ? `${broker.city || "Pune"} Lead Command Center`
                : `${broker.city || "Pune"} Property Inventory`}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/inquire?broker=${encodeURIComponent(broker.id)}`;
                  void navigator.clipboard.writeText(url);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors"
                title="Copy public client inquiry form link"
              >
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <span className="sm:hidden">{copiedLink ? "Copied!" : "Client Link"}</span>
                <span className="hidden sm:inline">{copiedLink ? "Client Link Copied!" : "Share Client Form"}</span>
              </button>
              <a
                href={`/inquire?broker=${encodeURIComponent(broker.id)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Open Public Client Inquiry Portal"
                aria-label="Open Public Client Inquiry Portal"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
              >
                Mark all read ({unreadCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="group flex items-center gap-2.5 pl-2.5 py-1.5 pr-1.5 rounded-2xl border-l border-slate-200 hover:bg-slate-100 transition-colors text-left"
              title="View & Edit Principal Broker Profile"
            >
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-900 leading-none group-hover:text-emerald-700 transition-colors">
                  {broker.name}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Principal Broker • {broker.city || "Pune"}
                </p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 text-xs font-bold group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                {initials}
              </div>
            </button>
          </div>
        </header>

        {alerts.length > 0 && (
          <LiveAlertBanner
            alerts={alerts}
            onSelectLead={(leadId) => {
              setSection("LEADS");
              setActiveTab("ALL");
              setOpenLeadId(leadId);
            }}
          />
        )}

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {section === "LEADS" ? (
            <LeadsPanel
              activeTab={activeTab}
              brokerId={broker.id}
              refreshTrigger={alerts.length}
              externalLeadId={openLeadId}
              onExternalLeadHandled={() => setOpenLeadId(null)}
            />
          ) : (
            <PropertiesPanel activeTab={activeTab} brokerId={broker.id} />
          )}
        </main>
      </div>

      <BrokerProfileDrawer
        open={profileOpen}
        broker={broker}
        token={token}
        onClose={() => setProfileOpen(false)}
        onUpdated={handleAuthenticated}
        onLogout={handleLogout}
      />
    </div>
  );
}