import type {
  AlertRuleType,
  AlertSeverity,
  ServerNode,
  ThresholdSettings,
} from "../types";
import { isEndpointDegraded } from "./statusUtils";

export interface EvaluatedAlertCandidate {
  dedupKey: string;
  serverId: string;
  serverName: string;
  ruleType: AlertRuleType;
  severity: AlertSeverity;
  title: string;
  message: string;
  metricValue?: number;
  threshold?: number;
  unit?: string;
}

export function evaluateServerAlerts(
  servers: ServerNode[],
  thresholds: ThresholdSettings,
): EvaluatedAlertCandidate[] {
  const candidates: EvaluatedAlertCandidate[] = [];

  for (const server of servers) {
    // 1. Offline / Auth errors (khong danh gia metric cu khi server dang offline)
    if (server.status === "offline") {
      if (server.lastErrorStatus === 401 || server.lastErrorStatus === 403) {
        candidates.push({
          dedupKey: `${server.id}:auth`,
          serverId: server.id,
          serverName: server.name,
          ruleType: "auth",
          severity: "critical",
          title: "Lỗi xác thực Token",
          message: `HTTP ${server.lastErrorStatus} — Token sai, hết hạn hoặc không đủ quyền truy cập.`,
          metricValue: server.lastErrorStatus,
        });
      } else {
        candidates.push({
          dedupKey: `${server.id}:offline`,
          serverId: server.id,
          serverName: server.name,
          ruleType: "offline",
          severity: "critical",
          title: "Server mất kết nối",
          message:
            server.lastErrorReason || "Timeout / lỗi mạng hoặc bị chặn CORS.",
        });
      }
      continue;
    }

    // 2. CPU
    const cpu = server.metrics.cpuPercent ?? 0;
    if (cpu >= thresholds.cpu.degraded) {
      candidates.push({
        dedupKey: `${server.id}:cpu`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "cpu",
        severity: "critical",
        title: "CPU quá tải",
        message: `CPU đạt ${cpu.toFixed(1)}% (ngưỡng quá tải: ≥${thresholds.cpu.degraded}%).`,
        metricValue: Number(cpu.toFixed(1)),
        threshold: thresholds.cpu.degraded,
        unit: "%",
      });
    } else if (cpu >= thresholds.cpu.warning) {
      candidates.push({
        dedupKey: `${server.id}:cpu`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "cpu",
        severity: "warning",
        title: "CPU mức cảnh báo",
        message: `CPU đạt ${cpu.toFixed(1)}% (ngưỡng cảnh báo: ≥${thresholds.cpu.warning}%).`,
        metricValue: Number(cpu.toFixed(1)),
        threshold: thresholds.cpu.warning,
        unit: "%",
      });
    }

    // 3. Latency
    const latency = server.metrics.latencyCurrentAvgMs ?? 0;
    if (latency >= thresholds.latency.degraded) {
      candidates.push({
        dedupKey: `${server.id}:latency`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "latency",
        severity: "critical",
        title: "Độ trễ quá cao",
        message: `Latency TB đạt ${latency.toFixed(1)}ms (ngưỡng quá tải: ≥${thresholds.latency.degraded}ms).`,
        metricValue: Number(latency.toFixed(1)),
        threshold: thresholds.latency.degraded,
        unit: "ms",
      });
    } else if (latency >= thresholds.latency.warning) {
      candidates.push({
        dedupKey: `${server.id}:latency`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "latency",
        severity: "warning",
        title: "Độ trễ mức cảnh báo",
        message: `Latency TB đạt ${latency.toFixed(1)}ms (ngưỡng cảnh báo: ≥${thresholds.latency.warning}ms).`,
        metricValue: Number(latency.toFixed(1)),
        threshold: thresholds.latency.warning,
        unit: "ms",
      });
    }

    // 4. Error Rate 5xx
    const error5xx = server.metrics.errorRate5xx ?? 0;
    if (error5xx >= thresholds.error5xx.degraded) {
      candidates.push({
        dedupKey: `${server.id}:error5xx`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "error5xx",
        severity: "critical",
        title: "Tỷ lệ lỗi 5xx cao",
        message: `Error 5xx đạt ${error5xx.toFixed(2)}% (ngưỡng nguy hiểm: ≥${thresholds.error5xx.degraded}%).`,
        metricValue: Number(error5xx.toFixed(2)),
        threshold: thresholds.error5xx.degraded,
        unit: "%",
      });
    } else if (error5xx >= thresholds.error5xx.warning) {
      candidates.push({
        dedupKey: `${server.id}:error5xx`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "error5xx",
        severity: "warning",
        title: "Cảnh báo lỗi 5xx",
        message: `Error 5xx đạt ${error5xx.toFixed(2)}% (ngưỡng cảnh báo: ≥${thresholds.error5xx.warning}%).`,
        metricValue: Number(error5xx.toFixed(2)),
        threshold: thresholds.error5xx.warning,
        unit: "%",
      });
    }

    // 5. Queue
    if (server.queues === null) {
      candidates.push({
        dedupKey: `${server.id}:queue_unavailable`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "queue_unavailable",
        severity: "warning",
        title: "Queue API không phản hồi",
        message: "Không thể lấy dữ liệu hàng đợi từ /api/Manager/Queues.",
      });
    } else if (server.queues) {
      const q = server.queues;
      const totalQueue =
        (q.Image ?? 0) +
        (q.Video ?? 0) +
        (q.CameraDebugLog ?? 0) +
        (q.ErrorImageLog ?? 0) +
        (q.EventAI ?? 0) +
        (q.AIConfig ?? 0);

      if (totalQueue >= thresholds.queue.degraded) {
        candidates.push({
          dedupKey: `${server.id}:queue`,
          serverId: server.id,
          serverName: server.name,
          ruleType: "queue",
          severity: "critical",
          title: "Hàng đợi tồn đọng lớn",
          message: `Tổng queue đạt ${totalQueue.toLocaleString()} (ngưỡng quá tải: ≥${thresholds.queue.degraded.toLocaleString()}).`,
          metricValue: totalQueue,
          threshold: thresholds.queue.degraded,
          unit: "msg",
        });
      } else if (totalQueue >= thresholds.queue.warning) {
        candidates.push({
          dedupKey: `${server.id}:queue`,
          serverId: server.id,
          serverName: server.name,
          ruleType: "queue",
          severity: "warning",
          title: "Hàng đợi mức cảnh báo",
          message: `Tổng queue đạt ${totalQueue.toLocaleString()} (ngưỡng cảnh báo: ≥${thresholds.queue.warning.toLocaleString()}).`,
          metricValue: totalQueue,
          threshold: thresholds.queue.warning,
          unit: "msg",
        });
      }
    }

    // 6. Endpoints vuot nguong (gom nhom theo server)
    const degradedEndpoints = (server.endpoints ?? []).filter((ep) =>
      isEndpointDegraded(ep.errorRate5xx, ep.latencyCurrentAvgMs, thresholds),
    );
    if (degradedEndpoints.length > 0) {
      const sample = degradedEndpoints
        .slice(0, 2)
        .map((ep) => ep.path)
        .join(", ");
      const remaining = degradedEndpoints.length - 2;
      const suffix = remaining > 0 ? ` và +${remaining} endpoint khác` : "";
      candidates.push({
        dedupKey: `${server.id}:endpoints`,
        serverId: server.id,
        serverName: server.name,
        ruleType: "endpoints",
        severity: "warning",
        title: `${degradedEndpoints.length} endpoint bất thường`,
        message: `Vượt ngưỡng 5xx/Latency tại: ${sample}${suffix}.`,
        metricValue: degradedEndpoints.length,
        unit: "ep",
      });
    }
  }

  return candidates;
}
