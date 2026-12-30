import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Endpoint,
  ServerMetrics,
  ServerNode,
  ServerStatus,
  QueueMetrics,
  ServerHistories,
  ServerDataPoint,
} from "../types";
import { serverApi } from "../api/serverApi";
import { queueApi } from "../api/queueApi";
import { calculateServerStatus } from "../utils/statusUtils";
import { compactServerHistory } from "../utils/chartHistoryUtils";
import {
  clearPersistedHistories,
  loadPersistedHistories,
  scheduleHistoryPersist,
} from "../utils/historyStorage";
import { useUIStore } from "./useUIStore";
import { useAlertStore } from "./useAlertStore";

interface ServerErrorInfo {
  status?: number;
  reason?: string;
}

function extractErrorInfo(error: unknown): ServerErrorInfo {
  const err = error as {
    response?: { status?: number };
    code?: string;
    message?: string;
  };
  const status = err?.response?.status;
  if (status === 401 || status === 403) {
    return { status, reason: `HTTP ${status} — Sai hoặc hết hạn Token` };
  }
  if (status) {
    return { status, reason: `HTTP ${status}` };
  }
  if (err?.code === "ECONNABORTED" || /timeout/i.test(err?.message ?? "")) {
    return { reason: "Timeout (>5s)" };
  }
  return { reason: "Lỗi mạng hoặc CORS" };
}

export interface ServerStoreState {
  servers: ServerNode[];
  serverHistories: ServerHistories;
  historiesHydrated: boolean;
  addServer: (sever: ServerNode) => void;
  editServer: (sever: ServerNode) => void;
  deleteServer: (id: string) => void;
  updateServerStatus: (
    id: string,
    status: ServerStatus,
    errorInfo?: ServerErrorInfo,
  ) => void;
  updateServerData: (
    id: string,
    metrics: Partial<ServerMetrics>,
    endpoints: Endpoint[],
  ) => void;
  updateServerQueues: (id: string, queues: QueueMetrics | null) => void;
  hydrateHistories: () => Promise<void>;
  clearHistories: () => Promise<void>;
  forceSync: () => Promise<void>;
}

export const useServerStore = create<ServerStoreState>()(
  persist(
    (set, get) => ({
      servers: [],
      serverHistories: {},
      historiesHydrated: false,

      addServer: (server) =>
        set((state) => ({
          servers: [...state.servers, server],
        })),

      editServer: (server) =>
        set((state) => ({
          servers: state.servers.map((s) => (s.id === server.id ? server : s)),
        })),

      deleteServer: (id) => {
        set((state) => {
          const nextHistories = { ...state.serverHistories };
          delete nextHistories[id];
          scheduleHistoryPersist(nextHistories, 1000);
          return {
            servers: state.servers.filter((s) => s.id !== id),
            serverHistories: nextHistories,
          };
        });
        useAlertStore.getState().removeServerAlerts(id);
      },

      updateServerStatus: (id, status, errorInfo) =>
        set((state) => ({
          servers: state.servers.map((s) => {
            if (s.id !== id) return s;
            if (status === "offline") {
              return {
                ...s,
                status,
                lastErrorStatus: errorInfo?.status,
                lastErrorReason: errorInfo?.reason,
              };
            }
            return {
              ...s,
              status,
              lastErrorStatus: undefined,
              lastErrorReason: undefined,
            };
          }),
        })),

      updateServerData: (id, metrics, endpoints) =>
        set((state) => ({
          servers: state.servers.map((s) => {
            if (s.id !== id) return s;

            const cpu = metrics.cpuPercent ?? s.metrics.cpuPercent;
            const latency =
              metrics.latencyCurrentAvgMs ?? s.metrics.latencyCurrentAvgMs;
            const errorRate5xx = metrics.errorRate5xx ?? s.metrics.errorRate5xx;
            const thresholds = useUIStore.getState().settings.thresholds;

            const newStatus = calculateServerStatus(
              { cpuPercent: cpu, latencyCurrentAvgMs: latency, errorRate5xx },
              thresholds,
              s.status,
            );

            return {
              ...s,
              status: newStatus,
              lastErrorStatus: undefined,
              lastErrorReason: undefined,
              metrics: { ...s.metrics, ...metrics },
              endpoints: endpoints.length > 0 ? endpoints : s.endpoints,
              lastSyncAt: Date.now(),
            };
          }),
        })),

      updateServerQueues: (id, queues) =>
        set((state) => ({
          servers: state.servers.map((s) =>
            s.id === id ? { ...s, queues } : s,
          ),
        })),

      hydrateHistories: async () => {
        const persisted = await loadPersistedHistories();
        const now = Date.now();
        set((state) => {
          const validIds = new Set(state.servers.map((s) => s.id));
          const merged: ServerHistories = {};
          const candidateIds = new Set([
            ...Object.keys(persisted),
            ...Object.keys(state.serverHistories),
          ]);

          for (const serverId of candidateIds) {
            if (!validIds.has(serverId)) continue;
            const combined = [
              ...(persisted[serverId] ?? []),
              ...(state.serverHistories[serverId] ?? []),
            ];
            const compacted = compactServerHistory(combined, now);
            if (compacted.length > 0) {
              merged[serverId] = compacted;
            }
          }

          return {
            serverHistories: merged,
            historiesHydrated: true,
          };
        });
      },

      clearHistories: async () => {
        set({ serverHistories: {} });
        await clearPersistedHistories();
      },

      forceSync: async () => {
        const {
          servers,
          updateServerData,
          updateServerStatus,
          updateServerQueues,
        } = get();
        if (servers.length === 0) {
          useAlertStore
            .getState()
            .evaluateAlerts([], useUIStore.getState().settings.thresholds);
          return;
        }
        const CHUNK_SIZE = 5;
        for (let i = 0; i < servers.length; i += CHUNK_SIZE) {
          const chunk = servers.slice(i, i + CHUNK_SIZE);
          const promises = chunk.map(async (server) => {
            const [metricsResult, queuesResult] = await Promise.allSettled([
              serverApi.getMetrics(server.baseUrl, server.accessToken),
              queueApi.getQueues(server.baseUrl, server.accessToken),
            ]);

            if (metricsResult.status === "fulfilled") {
              updateServerData(
                server.id,
                metricsResult.value.metrics,
                metricsResult.value.endpoints,
              );
            } else {
              updateServerStatus(
                server.id,
                "offline",
                extractErrorInfo(metricsResult.reason),
              );
            }

            updateServerQueues(
              server.id,
              queuesResult.status === "fulfilled" ? queuesResult.value : null,
            );
          });

          await Promise.allSettled(promises);
        }

        const now = Date.now();
        let nextHistories: ServerHistories = {};
        set((state) => {
          const updated: ServerHistories = { ...state.serverHistories };
          state.servers.forEach((server) => {
            const isOnline =
              server.status === "online" || server.status === "degraded";

            const newPoint: ServerDataPoint = {
              timestamp: now,
              totalRequest: isOnline ? (server.metrics.totalRequests ?? 0) : null,
              rps: isOnline ? (server.metrics.rps ?? 0) : null,
              cpu: isOnline ? (server.metrics?.cpuPercent ?? 0) : null,
              ram: isOnline ? (server.metrics?.ramGB ?? 0) : null,
              latency: isOnline
                ? (server.metrics?.latencyCurrentAvgMs ?? 0)
                : null,
            };
            const prevHistory = updated[server.id] ?? [];
            updated[server.id] = compactServerHistory(
              [...prevHistory, newPoint],
              now,
            );
          });
          nextHistories = updated;
          return { serverHistories: updated };
        });

        scheduleHistoryPersist(nextHistories);
        useUIStore.getState().setLastSyncAt(now);
        useAlertStore
          .getState()
          .evaluateAlerts(
            get().servers,
            useUIStore.getState().settings.thresholds,
          );
      },
    }),
    {
      name: "adsun-server-store",
      partialize: (state) => ({
        servers: state.servers,
        // serverHistories duoc persist bat dong bo qua IndexedDB (historyStorage.ts)
      }),
    },
  ),
);
