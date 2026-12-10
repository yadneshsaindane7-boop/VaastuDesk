"use client";

import { useState, useEffect } from "react";
import { Sidebar, type WorkspaceSection } from "@/components/Sidebar";
import { LeadsPanel } from "@/components/LeadsPanel";
import { PropertiesPanel } from "@/components/PropertiesPanel";
import { LiveAlertBanner } from "@/components/LiveAlertBanner";
import { useFirestoreAlerts } from "@/hooks/useFirestoreAlerts";
import { checkApiHealth } from "@/lib/api";
import type { PropertyCategory } from "@/lib/types";

export default function DashboardPage() {
  const [section, setSection] = useState<WorkspaceSection>("LEADS");
  const [activeTab, setActiveTab] = useState<"ALL" | PropertyCategory>("ALL");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openLeadId, setOpenLeadId] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const { alerts, unreadCount, markAllRead } = useFirestoreAlerts();

  useEffect(() => {
    void checkApiHealth().then(setApiOnline);
  }, []);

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
              {section === "LEADS" ? "Pune Lead Command Center" : "Pune Property Inventory"}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-3">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
              >
                Mark all read ({unreadCount})
              </button>
            )}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-900 leading-none">Principal Broker</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Pune Workspace</p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 text-xs font-bold">
                VD
              </div>
            </div>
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
              refreshTrigger={alerts.length}
              externalLeadId={openLeadId}
              onExternalLeadHandled={() => setOpenLeadId(null)}
            />
          ) : (
            <PropertiesPanel activeTab={activeTab} />
          )}
        </main>
      </div>
    </div>
  );
}