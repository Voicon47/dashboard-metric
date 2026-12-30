// ============================================================
// ADSUN Dashboard — AlertBanner.tsx
// Compact top summary banner synced with centralized Alert Store
// ============================================================

import React from "react";
import { AlertOctagon, AlertTriangle, ChevronRight, X } from "lucide-react";
import { useAlertStore } from "../../store/useAlertStore";
import { useUIStore } from "../../store/useUIStore";
import { cn } from "../../lib/utils";

export function AlertBanner() {
  const activeAlerts = useAlertStore((state) => state.activeAlerts);
  const bannerDismissedAt = useAlertStore((state) => state.bannerDismissedAt);
  const dismissBanner = useAlertStore((state) => state.dismissBanner);
  const openModal = useUIStore((state) => state.openModal);

  if (activeAlerts.length === 0 || bannerDismissedAt !== null) {
    return null;
  }

  const criticalCount = activeAlerts.filter(
    (a) => a.severity === "critical",
  ).length;
  const hasCritical = criticalCount > 0;
  const topAlerts = activeAlerts.slice(0, 2);

  return (
    <div
      className={cn(
        "w-full px-3.5 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs mb-3 shadow-xs transition-colors",
        hasCritical
          ? "bg-rose-50 border-rose-200 text-rose-900 dark:bg-[#240c13] dark:border-[#5c1d24] dark:text-[#fca5a5]"
          : "bg-amber-50 border-amber-200 text-amber-900 dark:bg-[#241b0b] dark:border-[#5c4318] dark:text-[#fcd34d]",
      )}
      role="alert"
    >
      <div className="flex items-center gap-2 flex-1 min-w-0">
        {hasCritical ? (
          <AlertOctagon className="h-4 w-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
        ) : (
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
        )}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 leading-snug">
          <span className="font-bold whitespace-nowrap">
            {hasCritical
              ? `${criticalCount} cảnh báo nguy hiểm`
              : `${activeAlerts.length} cảnh báo`}
            {hasCritical && activeAlerts.length > criticalCount
              ? ` · ${activeAlerts.length - criticalCount} cảnh báo mức nhẹ`
              : ""}
            :
          </span>

          {topAlerts.map((alert, idx) => (
            <span
              key={alert.id}
              className="inline-flex items-center gap-1 min-w-0"
            >
              {idx > 0 && <span className="opacity-40">|</span>}
              <span className="font-mono font-bold px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[10.5px]">
                {alert.serverName}
              </span>
              <span className="truncate max-w-[260px]">{alert.title}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={() => openModal("alerts")}
          className={cn(
            "inline-flex items-center gap-1 font-semibold text-xs px-2.5 py-1 rounded-md border transition-colors cursor-pointer",
            hasCritical
              ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-700/30 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 dark:text-rose-200 dark:border-rose-500/40"
              : "bg-amber-600 hover:bg-amber-700 text-white border-amber-700/30 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 dark:text-amber-200 dark:border-amber-500/40",
          )}
        >
          <span>Xem tất cả ({activeAlerts.length})</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Tạm ẩn thanh cảnh báo"
          title="Tạm ẩn (sẽ tự hiện lại khi có cảnh báo mới)"
          className="p-1 rounded-md opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-all cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
