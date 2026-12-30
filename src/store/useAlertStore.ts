import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import type {
  AlertItem,
  AlertSeverity,
  ServerNode,
  ThresholdSettings,
} from "../types";
import { evaluateServerAlerts } from "../utils/alertEvaluator";

const MAX_HISTORY_ITEMS = 200;
const TOAST_COOLDOWN_MS = 60_000;

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

function sortActiveAlerts(items: AlertItem[]): AlertItem[] {
  return [...items].sort((a, b) => {
    const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (rankDiff !== 0) return rankDiff;
    return b.triggeredAt - a.triggeredAt;
  });
}

function shouldEmitToast(
  cooldowns: Record<string, number>,
  key: string,
  now: number,
): boolean {
  const lastAt = cooldowns[key] ?? 0;
  return now - lastAt >= TOAST_COOLDOWN_MS;
}

export interface AlertStoreState {
  activeAlerts: AlertItem[];
  alertHistory: AlertItem[];
  autoToastEnabled: boolean;
  bannerDismissedAt: number | null;
  toastCooldowns: Record<string, number>;

  evaluateAlerts: (
    servers: ServerNode[],
    thresholds: ThresholdSettings,
  ) => void;
  markAsRead: (id: string) => void;
  acknowledgeAlert: (id: string) => void;
  markAllAsRead: () => void;
  clearHistory: () => void;
  removeServerAlerts: (serverId: string) => void;
  setAutoToastEnabled: (enabled: boolean) => void;
  dismissBanner: () => void;
}

export const useAlertStore = create<AlertStoreState>()(
  persist(
    (set, get) => ({
      activeAlerts: [],
      alertHistory: [],
      autoToastEnabled: true,
      bannerDismissedAt: null,
      toastCooldowns: {},

      evaluateAlerts: (servers, thresholds) => {
        const now = Date.now();
        const {
          activeAlerts: prevActive,
          alertHistory: prevHistory,
          autoToastEnabled,
          bannerDismissedAt: prevDismissedAt,
          toastCooldowns: prevCooldowns,
        } = get();

        const candidates = evaluateServerAlerts(servers, thresholds);
        const prevByKey = new Map(prevActive.map((a) => [a.dedupKey, a]));
        const nextKeys = new Set(candidates.map((c) => c.dedupKey));
        const serverIds = new Set(servers.map((s) => s.id));

        const nextCooldowns: Record<string, number> = { ...prevCooldowns };
        const nextActive: AlertItem[] = [];
        const updatedHistoryById = new Map<string, AlertItem>();
        const newHistoryEntries: AlertItem[] = [];
        let shouldResetBanner = false;

        for (const candidate of candidates) {
          const existing = prevByKey.get(candidate.dedupKey);

          if (existing) {
            const escalated =
              existing.severity === "warning" &&
              candidate.severity === "critical";
            const nextPeak =
              candidate.metricValue !== undefined
                ? existing.peakValue !== undefined
                  ? Math.max(existing.peakValue, candidate.metricValue)
                  : candidate.metricValue
                : existing.peakValue;

            const updated: AlertItem = {
              ...existing,
              serverName: candidate.serverName,
              severity: candidate.severity,
              title: candidate.title,
              message: candidate.message,
              metricValue: candidate.metricValue,
              peakValue: nextPeak,
              threshold: candidate.threshold,
              unit: candidate.unit,
              lastSeenAt: now,
              state: "active",
              resolvedAt: undefined,
              ...(escalated ? { isRead: false, acknowledged: false } : {}),
            };

            nextActive.push(updated);
            updatedHistoryById.set(updated.id, updated);

            if (escalated) {
              shouldResetBanner = true;
              const toastKey = `${candidate.dedupKey}:critical`;
              if (
                autoToastEnabled &&
                shouldEmitToast(nextCooldowns, toastKey, now)
              ) {
                nextCooldowns[toastKey] = now;
                toast.error(`[${candidate.serverName}] ${candidate.title}`, {
                  description: candidate.message,
                  duration: 5000,
                });
              }
            }
          } else {
            const created: AlertItem = {
              id: `${candidate.dedupKey}@${now}`,
              dedupKey: candidate.dedupKey,
              serverId: candidate.serverId,
              serverName: candidate.serverName,
              ruleType: candidate.ruleType,
              severity: candidate.severity,
              state: "active",
              title: candidate.title,
              message: candidate.message,
              metricValue: candidate.metricValue,
              peakValue: candidate.metricValue,
              threshold: candidate.threshold,
              unit: candidate.unit,
              triggeredAt: now,
              lastSeenAt: now,
              isRead: false,
              acknowledged: false,
            };

            nextActive.push(created);
            newHistoryEntries.push(created);
            shouldResetBanner = true;

            const toastKey = `${candidate.dedupKey}:${candidate.severity}`;
            if (
              autoToastEnabled &&
              shouldEmitToast(nextCooldowns, toastKey, now)
            ) {
              nextCooldowns[toastKey] = now;
              if (candidate.severity === "critical") {
                toast.error(`[${candidate.serverName}] ${candidate.title}`, {
                  description: candidate.message,
                  duration: 5000,
                });
              } else {
                toast.warning(`[${candidate.serverName}] ${candidate.title}`, {
                  description: candidate.message,
                  duration: 4000,
                });
              }
            }
          }
        }

        // Auto-resolve cac canh bao khong con trong candidates
        for (const prev of prevActive) {
          if (nextKeys.has(prev.dedupKey)) continue;

          const resolved: AlertItem = {
            ...prev,
            state: "resolved",
            resolvedAt: now,
            lastSeenAt: now,
          };
          updatedHistoryById.set(resolved.id, resolved);

          if (
            serverIds.has(prev.serverId) &&
            autoToastEnabled &&
            prev.severity === "critical"
          ) {
            const recoverKey = `${prev.dedupKey}:resolved`;
            if (shouldEmitToast(nextCooldowns, recoverKey, now)) {
              nextCooldowns[recoverKey] = now;
              toast.success(`Đã hồi phục: ${prev.serverName}`, {
                description: `${prev.title} đã trở về trạng thái bình thường.`,
                duration: 3500,
              });
            }
          }
        }

        const mergedHistory = [
          ...newHistoryEntries,
          ...prevHistory.map((item) => updatedHistoryById.get(item.id) ?? item),
        ].slice(0, MAX_HISTORY_ITEMS);

        set({
          activeAlerts: sortActiveAlerts(nextActive),
          alertHistory: mergedHistory,
          toastCooldowns: nextCooldowns,
          bannerDismissedAt: shouldResetBanner ? null : prevDismissedAt,
        });
      },

      markAsRead: (id) =>
        set((state) => ({
          activeAlerts: state.activeAlerts.map((a) =>
            a.id === id ? { ...a, isRead: true } : a,
          ),
          alertHistory: state.alertHistory.map((a) =>
            a.id === id ? { ...a, isRead: true } : a,
          ),
        })),

      acknowledgeAlert: (id) =>
        set((state) => ({
          activeAlerts: state.activeAlerts.map((a) =>
            a.id === id ? { ...a, acknowledged: true, isRead: true } : a,
          ),
          alertHistory: state.alertHistory.map((a) =>
            a.id === id ? { ...a, acknowledged: true, isRead: true } : a,
          ),
        })),

      markAllAsRead: () =>
        set((state) => ({
          activeAlerts: state.activeAlerts.map((a) => ({
            ...a,
            isRead: true,
          })),
          alertHistory: state.alertHistory.map((a) => ({
            ...a,
            isRead: true,
          })),
        })),

      clearHistory: () => set({ alertHistory: [] }),

      removeServerAlerts: (serverId) =>
        set((state) => {
          const now = Date.now();
          return {
            activeAlerts: state.activeAlerts.filter(
              (a) => a.serverId !== serverId,
            ),
            alertHistory: state.alertHistory.map((a) =>
              a.serverId === serverId && a.state === "active"
                ? { ...a, state: "resolved", resolvedAt: now, lastSeenAt: now }
                : a,
            ),
          };
        }),

      setAutoToastEnabled: (enabled) => set({ autoToastEnabled: enabled }),

      dismissBanner: () => set({ bannerDismissedAt: Date.now() }),
    }),
    {
      name: "adsun-alert-store",
      partialize: (state) => ({
        alertHistory: state.alertHistory,
        autoToastEnabled: state.autoToastEnabled,
      }),
    },
  ),
);
