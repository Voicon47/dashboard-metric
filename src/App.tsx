// ============================================================
// ADSUN Media Metrics Dashboard — App.tsx
// Root application layout matching reference image
// ============================================================

import React, { useEffect, useRef, useState } from "react";
import { Header } from "./components/layout/Header";
import { Footer } from "./components/layout/Footer";
import { ServerConfigTable } from "./components/table/ServerConfigTable";
import { TelemetryMatrix } from "./components/dashboard/TelemetryMatrix";
import { ServerColumnsMatrix } from "./components/dashboard/ServerColumnsMatrix";
import { ServerDetailModal } from "./components/modals/ServerDetailModal";
import { AddEditServerModal } from "./components/modals/AddEditServerModal";
import { GlobalSettingsModal } from "./components/modals/GlobalSettingsModal";
import { AlertBanner } from "./components/dashboard/AlertBanner";
import { AlertCenterPanel } from "./components/alerts/AlertCenterPanel";
// import { PrometheusExporterModal } from "./components/modals/PrometheusExporterModal";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "./components/ui/resizable";
import { useUIStore } from "./store/useUIStore";
import { useServerStore } from "./store/useServerStore";
import { flushHistoryPersist } from "./utils/historyStorage";
import { serverApi } from "./api/serverApi";
import { SystemOverviewChart } from "./components/charts/SystemOverviewChart";
// ─── Responsive Desktop Hook ──────────────────────────────────
function useIsDesktop(breakpoint = 1024) {
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== "undefined" ? window.innerWidth >= breakpoint : true
  );

  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= breakpoint);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [breakpoint]);

  return isDesktop;
}

// ─── Inner App (has access to DashboardContext) ──────────────
function DashboardApp() {
  const pollingInterval = useUIStore((state) => state.pollingInterval);
  const theme = useUIStore((state) => state.settings?.theme || "light");
  const forceSync = useServerStore((state) => state.forceSync);
  const hydrateHistories = useServerStore((state) => state.hydrateHistories);
  const isDesktop = useIsDesktop(1024);

  useEffect(() => {
    void hydrateHistories();
    const handlePageHide = () => flushHistoryPersist();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushHistoryPersist();
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      flushHistoryPersist();
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [hydrateHistories]);

  useEffect(() => {
    if (!pollingInterval || pollingInterval <= 0) return;
    forceSync();
    const intervalId = setInterval(forceSync, pollingInterval * 1000);
    return () => clearInterval(intervalId);
  }, [pollingInterval, forceSync]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
  }, [theme]);
  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa] text-[#3b4151] dark:bg-[#0b0e17] dark:text-slate-100 font-sans antialiased selection:bg-emerald-600 selection:text-white transition-colors duration-200">
      {/* ─── Bar 1: Sticky Top Header ───────────────────────── */}
      <Header />

      {/* ─── Main Content ───────────────────────────────────── */}
      <main className="flex-1 w-full max-w-[1780px] mx-auto px-3 sm:px-5 py-3">
        <AlertBanner />
        {/* Section 1 & 2: Resizable Horizontal Split (Desktop) / Stacked (Mobile/Tablet) */}
        <div className="mb-4">
          {isDesktop ? (
            <ResizablePanelGroup
              direction="horizontal"
              autoSaveId="adsun-table-matrix-split"
              className="gap-2.5 h-[540px] max-h-[540px] items-stretch"
            >
              {/* Left Panel: ServerConfigTable (Scroll DỌC only, equal height) */}
              <ResizablePanel defaultSize={35} minSize={22} maxSize={55} className="min-w-0 h-full max-h-[540px] min-h-0 overflow-hidden flex flex-col">
                <ServerConfigTable className="h-full max-h-[540px] min-h-0 flex-1" />
              </ResizablePanel>

              {/* Vertical Drag Handle */}
              <ResizableHandle
                withHandle
                className="bg-transparent hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full w-2 transition-colors cursor-col-resize"
              />

              {/* Right Panel: TelemetryMatrix (Scroll NGANG only, equal height) */}
              <ResizablePanel defaultSize={65} minSize={45} className="min-w-0 h-full max-h-[540px] min-h-0 overflow-hidden flex flex-col">
                <TelemetryMatrix className="h-full max-h-[540px] min-h-0 flex-1" />
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : (
            <div className="flex flex-col gap-4">
              <ServerConfigTable className="h-[540px] max-h-[540px]" />
              <TelemetryMatrix className="h-[540px] max-h-[540px]" />
            </div>
          )}
        </div>

        {/* Section 3: Khu Vực Endpoint Theo Từng Server [CORE PIPELINE] */}
        <ServerColumnsMatrix />
        {/* Section 4: Bổ sung biểu đồ phân tích (Tích hợp Highcharts) */}
        <div className="mt-6">
          <SystemOverviewChart />
        </div>
      </main>

      {/* ─── Footer ─────────────────────────────────────────── */}
      {/* <Footer /> */}

      {/* ─── Modals ─────────────────────────────────────────── */}
      <ServerDetailModal />
      <AddEditServerModal />
      <GlobalSettingsModal />
      <AlertCenterPanel />
      {/* <PrometheusExporterModal /> */}

      {/* ─── Toast System ───────────────────────────────────── */}
      <Toaster />
    </div>
  );
}

// ─── Root App with Providers ─────────────────────────────────
export default function App() {
  return (
    <TooltipProvider delayDuration={150}>
      <DashboardApp />
    </TooltipProvider>
  );
}
