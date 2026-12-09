"use client";

import { useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { LeadsPanel } from "@/components/LeadsPanel";
import { LiveAlertBanner } from "@/components/LiveAlertBanner";
import { useFirestoreAlerts } from "@/hooks/useFirestoreAlerts";
import type { PropertyCategory } from "@/lib/types";

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<"ALL" | PropertyCategory>("ALL");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { alerts, unreadCount, markAllRead } = useFirestoreAlerts();

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setSidebarOpen(false);
        }}
        unreadCount={unreadCount}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main content */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-gray-200 bg-white px-4 shadow-sm">
          {/* Hamburger — mobile only */}
          <button
            className="md:hidden -ml-1 p-2 rounded-md text-gray-500 hover:bg-gray-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex items-center gap-2">
            {/* Logo visible on mobile only since sidebar displays it on desktop */}
            <img src="/logo.svg" alt="VaastuDesk" className="md:hidden h-7" />
          </div>

          <div className="ml-auto flex items-center gap-3">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs text-brand-600 hover:text-brand-800 font-medium"
              >
                Mark all read ({unreadCount})
              </button>
            )}
            <div className="h-8 w-8 rounded-full bg-brand-600 flex items-center justify-center text-white text-sm font-bold">
              B
            </div>
          </div>
        </header>

        {/* Live alert banner */}
        {alerts.length > 0 && <LiveAlertBanner alerts={alerts} />}

        {/* Leads panel */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <LeadsPanel activeTab={activeTab} refreshTrigger={alerts.length} />
        </main>
      </div>
    </div>
  );
}