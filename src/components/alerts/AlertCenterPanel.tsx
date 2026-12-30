import React, { useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Info,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import { Badge } from "../ui/badge";
import { useUIStore } from "../../store/useUIStore";
import { useAlertStore } from "../../store/useAlertStore";
import { useServerStore } from "../../store/useServerStore";
import type { AlertItem, AlertSeverity } from "../../types";
import { formatDateTime } from "../../utils/formatters";
import { cn } from "../../lib/utils";

type AlertTab = "active" | "history";
type SeverityFilter = "all" | AlertSeverity;

function formatDuration(startMs: number, endMs: number): string {
  const totalSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins < 60) return secs > 0 ? `${mins}p ${secs}s` : `${mins}p`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}g ${remMins}p` : `${hours}g`;
}

function formatMetricValue(value?: number, unit?: string): string {
  if (value === undefined) return "";
  if (!unit) return String(value);
  return `${value}${unit === "msg" || unit === "ep" ? ` ${unit}` : unit}`;
}

export function AlertCenterPanel() {
  const isOpen = useUIStore((state) => state.modals.alerts);
  const closeModal = useUIStore((state) => state.closeModal);
  const servers = useServerStore((state) => state.servers);

  const activeAlerts = useAlertStore((state) => state.activeAlerts);
  const alertHistory = useAlertStore((state) => state.alertHistory);
  const autoToastEnabled = useAlertStore((state) => state.autoToastEnabled);
  const setAutoToastEnabled = useAlertStore(
    (state) => state.setAutoToastEnabled,
  );
  const markAsRead = useAlertStore((state) => state.markAsRead);
  const acknowledgeAlert = useAlertStore((state) => state.acknowledgeAlert);
  const markAllAsRead = useAlertStore((state) => state.markAllAsRead);
  const clearHistory = useAlertStore((state) => state.clearHistory);

  const [tab, setTab] = useState<AlertTab>("active");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [serverFilter, setServerFilter] = useState<string>("all");

  const criticalCount = useMemo(
    () => activeAlerts.filter((a) => a.severity === "critical").length,
    [activeAlerts],
  );
  const warningCount = useMemo(
    () => activeAlerts.filter((a) => a.severity === "warning").length,
    [activeAlerts],
  );

  const serverOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of servers) {
      map.set(s.id, s.name);
    }
    for (const a of alertHistory) {
      if (!map.has(a.serverId)) map.set(a.serverId, a.serverName);
    }
    for (const a of activeAlerts) {
      if (!map.has(a.serverId)) map.set(a.serverId, a.serverName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [servers, alertHistory, activeAlerts]);

  const sourceList = tab === "active" ? activeAlerts : alertHistory;
  const filteredAlerts = useMemo(() => {
    return sourceList.filter((item) => {
      if (severityFilter !== "all" && item.severity !== severityFilter) {
        return false;
      }
      if (serverFilter !== "all" && item.serverId !== serverFilter) {
        return false;
      }
      return true;
    });
  }, [sourceList, severityFilter, serverFilter]);

  const hasUnread = useMemo(
    () =>
      activeAlerts.some((a) => !a.isRead) ||
      alertHistory.some((a) => !a.isRead),
    [activeAlerts, alertHistory],
  );

  const now = Date.now();

  const renderSeverityIcon = (alert: AlertItem) => {
    if (alert.state === "resolved") {
      return (
        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
      );
    }
    if (alert.severity === "critical") {
      return (
        <AlertOctagon className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
      );
    }
    if (alert.severity === "warning") {
      return (
        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
      );
    }
    return <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />;
  };

  return (
    <DialogPrimitive.Root
      open={isOpen}
      onOpenChange={(open) => !open && closeModal("alerts")}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-[460px] flex flex-col bg-white dark:bg-[#0b101d] border-l border-slate-200 dark:border-slate-800 shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right duration-200">
          {/* Header */}
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl flex items-center justify-center bg-slate-900/5 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shrink-0">
                  <Bell className="h-4 w-4 text-slate-700 dark:text-slate-200" />
                </div>
                <div className="min-w-0">
                  <DialogPrimitive.Title className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                    Trung Tâm Cảnh Báo
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>Tổng hợp cảnh báo hệ thống</span>
                    {criticalCount > 0 && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 font-mono font-bold text-[10px]">
                        {criticalCount} nguy hiểm
                      </span>
                    )}
                    {warningCount > 0 && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 font-mono font-bold text-[10px]">
                        {warningCount} cảnh báo
                      </span>
                    )}
                  </DialogPrimitive.Description>
                </div>
              </div>

              <DialogPrimitive.Close
                aria-label="Đóng trung tâm cảnh báo"
                className="rounded-lg p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1.5 mt-3 p-1 rounded-lg bg-slate-200/60 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => setTab("active")}
                className={cn(
                  "py-1.5 px-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer",
                  tab === "active"
                    ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
                )}
              >
                Đang diễn ra ({activeAlerts.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className={cn(
                  "py-1.5 px-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer",
                  tab === "history"
                    ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
                )}
              >
                Lịch sử ({alertHistory.length})
              </button>
            </div>

            {/* Filters */}
            <div className="flex items-center justify-between gap-2 mt-2.5 flex-wrap">
              <div className="flex items-center gap-1">
                {(
                  [
                    { value: "all", label: "Tất cả" },
                    { value: "critical", label: "Nguy hiểm" },
                    { value: "warning", label: "Cảnh báo" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSeverityFilter(opt.value)}
                    className={cn(
                      "px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer",
                      severityFilter === opt.value
                        ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={serverFilter}
                onChange={(e) => setServerFilter(e.target.value)}
                aria-label="Lọc theo máy chủ"
                className="h-7 text-[11px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                <option value="all">Tất cả server</option>
                {serverOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Alert List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
            {filteredAlerts.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-6">
                <div className="h-11 w-11 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                </div>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {tab === "active"
                    ? "Không có cảnh báo đang diễn ra"
                    : "Chưa có lịch sử cảnh báo"}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {severityFilter !== "all" || serverFilter !== "all"
                    ? "Thử bỏ bộ lọc để xem toàn bộ cảnh báo."
                    : "Các sự cố về CPU, Latency, 5xx, Queue, Endpoint và lỗi kết nối sẽ tập trung tại đây."}
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const isActive = alert.state === "active";
                const duration = formatDuration(
                  alert.triggeredAt,
                  alert.resolvedAt ?? now,
                );
                const borderClass =
                  !isActive
                    ? "border-emerald-200/80 dark:border-emerald-900/50 border-l-emerald-500"
                    : alert.severity === "critical"
                      ? "border-red-200/90 dark:border-red-900/60 border-l-red-500"
                      : "border-amber-200/90 dark:border-amber-900/60 border-l-amber-500";

                return (
                  <div
                    key={alert.id}
                    onClick={() => !alert.isRead && markAsRead(alert.id)}
                    className={cn(
                      "rounded-xl border border-l-4 p-3 bg-white dark:bg-[#0f1627] transition-all shadow-2xs",
                      borderClass,
                      !alert.isRead &&
                        "ring-1 ring-blue-500/25 dark:ring-blue-400/20 cursor-pointer",
                      alert.acknowledged && isActive && "opacity-75",
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      {renderSeverityIcon(alert)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            {!alert.isRead && (
                              <span
                                className={cn(
                                  "w-2 h-2 rounded-full shrink-0",
                                  alert.severity === "critical" && isActive
                                    ? "bg-red-500"
                                    : "bg-blue-500",
                                )}
                              />
                            )}
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {alert.title}
                            </span>
                          </div>
                          <Badge
                            variant={
                              !isActive
                                ? "online"
                                : alert.severity === "critical"
                                  ? "destructive"
                                  : "degraded"
                            }
                            className="text-[9.5px] px-1.5 py-0 h-4 uppercase shrink-0"
                          >
                            {!isActive
                              ? "Đã hồi phục"
                              : alert.severity === "critical"
                                ? "Nguy hiểm"
                                : "Cảnh báo"}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="font-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
                            {alert.serverName}
                          </span>
                          {alert.peakValue !== undefined &&
                            alert.peakValue !== alert.metricValue && (
                              <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                                Đỉnh: {formatMetricValue(alert.peakValue, alert.unit)}
                              </span>
                            )}
                          {alert.acknowledged && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <Check className="w-3 h-3" /> Đã xác nhận
                            </span>
                          )}
                        </div>

                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed break-words">
                          {alert.message}
                        </p>

                        <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                          <div className="flex items-center gap-2 text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>{formatDateTime(alert.triggeredAt)}</span>
                            <span className="text-slate-300 dark:text-slate-600">
                              •
                            </span>
                            <span>{duration}</span>
                          </div>

                          {isActive && !alert.acknowledged && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                acknowledgeAlert(alert.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Xác nhận
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between gap-2 shrink-0 flex-wrap">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <Switch
                checked={autoToastEnabled}
                onCheckedChange={setAutoToastEnabled}
                aria-label="Bật hoặc tắt thông báo pop-up tự động"
              />
              <span>Toast tự động</span>
            </label>

            <div className="flex items-center gap-1.5">
              {hasUnread && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={markAllAsRead}
                  className="h-7 px-2.5 text-[11px] gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Đọc tất cả
                </Button>
              )}
              {tab === "history" && alertHistory.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearHistory}
                  className="h-7 px-2.5 text-[11px] gap-1 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa lịch sử
                </Button>
              )}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
