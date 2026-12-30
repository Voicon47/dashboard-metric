import React, { useMemo } from "react";
import { Badge } from "../ui/badge";
import type { ServerNode, ServerColumnsFilter, Endpoint } from "../../types";
import {
  MetricSection,
  LatencyRow,
  RpsRow,
  Error4xxRow,
  Error5xxRow,
  FastLatencyRow,
} from "./MetricSection";
import {
  Clock,
  Zap,
  AlertTriangle,
  AlertOctagon,
  RotateCw,
  Cpu,
  HardDrive,
  Activity,
} from "lucide-react";
import { useUIStore } from "../../store/useUIStore";
import { useEndpointTopMetrics } from "../../hooks/useEndpointTopMetrics";
import { QueueGauges } from "../queue/QueueGauges";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { formatCompactNumber, formatExactNumber } from "../../utils/formatUtils";
import { MetricCell } from "../primitives/MetricCell";

export interface ServerColumnCardProps {
  server: ServerNode;
  endpointFilter?: ServerColumnsFilter;
  serverCount?: number;
}

export const ServerColumnCard = React.memo(function ServerColumnCard({
  server,
  endpointFilter,
  serverCount = 1,
}: ServerColumnCardProps) {
  const isSingleServer = serverCount === 1;
  const isCompactColumn = serverCount >= 4;
  const isDegraded = server.status === "degraded";
  const isOffline = server.status === "offline";

  // Filter endpoints by method
  const filteredEndpoints = useMemo(() => {
    let list = server.endpoints;
    if (!endpointFilter) return list;

    if (endpointFilter.endpointMethod.length > 0) {
      list = list.filter((ep) =>
        endpointFilter.endpointMethod.includes(ep.method),
      );
    }

    return list;
  }, [server.endpoints, endpointFilter]);

  const { topLatency, topRps, top4xx, top5xx, topFast } =
    useEndpointTopMetrics(filteredEndpoints);

  // Use real minLatencyMs for Fast Path header
  const minFast =
    topFast.length > 0
      ? (
          topFast[0].minLatencyMs ??
          topFast[0].latencyCurrentAvgMs ??
          0
        ).toFixed(1)
      : "0";

  return (
    <div
      className={`w-full h-full shrink-0 rounded-2xl ${
        isCompactColumn ? "p-3" : "p-4"
      } transition-all duration-300 shadow-sm hover:shadow-md flex flex-col ${
        isOffline
          ? "bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 opacity-70"
          : isDegraded
            ? "bg-[#fff8f8] dark:bg-[#1a0f16]/90 border border-[#fca5a5] dark:border-red-900/50"
            : "bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-slate-800/80"
      }`}
    >
      {/* ── Column Top Header: Server Tag + Status Badge ── */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 font-mono">
          <span
            className={`font-bold text-sm sm:text-[15px] tracking-tight ${
              isOffline
                ? "text-slate-500 dark:text-slate-400"
                : isDegraded
                  ? "text-red-700 dark:text-red-400"
                  : "text-slate-900 dark:text-slate-100"
            }`}
          >
            {server.name}
          </span>
          {filteredEndpoints.length !== server.endpoints.length && (
            <span className="text-xs text-blue-600 dark:text-blue-400 font-mono font-semibold">
              ({filteredEndpoints.length}/{server.endpoints.length})
            </span>
          )}
        </div>

        <Badge
          variant={server.status}
          className="uppercase text-[10px] px-2 py-0.5 font-semibold"
        >
          {server.status}
        </Badge>
      </div>

      {/* ── Sub-bar: Modern 4-Card Metric Grid ── */}
      <div
        className={`grid grid-cols-4 ${
          isSingleServer
            ? "gap-2.5 sm:gap-3 p-2.5"
            : isCompactColumn
              ? "gap-1 p-1"
              : "gap-1.5 p-1.5"
        } mb-3.5 bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-200/70 dark:border-slate-800/80 shadow-2xs`}
      >
        <MetricCell type="cpu" server={server} layout="card" />
        <MetricCell type="ram" server={server} layout="card" />
        <MetricCell type="rps" server={server} layout="card" />
        <MetricCell type="5xx" server={server} layout="card" />
      </div>

      <div
        className={`flex-1 overflow-y-auto pr-1 -mr-1 custom-scrollbar ${
          isSingleServer
            ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 [&>*]:mt-0"
            : "flex flex-col"
        }`}
      >
        {/* Section 6: Queue Monitor */}
        <QueueGauges queues={server.queues} />
        {/* Section 1: Top Latency */}
        <MetricSection
          title="1. ĐỘ TRỄ (AVG)"
          icon={<Clock className="w-3 h-3" />}
          summary={`Max: ${(server.metrics.maxLatencyMs ?? 0).toFixed(2)}ms`}
          themeColor="latency"
        >
          {topLatency.map((ep) => (
            <LatencyRow key={`lat-${ep.id}`} ep={ep} />
          ))}
        </MetricSection>

        {/* Section 2: Top RPS */}
        <MetricSection
          title="2. TOP REQUEST"
          icon={<RotateCw className="w-3 h-3" />}
          summary={`${formatCompactNumber(server.metrics.rps)} rps`}
          themeColor="rps"
        >
          {topRps.map((ep) => (
            <RpsRow key={`rps-${ep.id}`} ep={ep} />
          ))}
        </MetricSection>

        {/* Section 3: 4xx Errors */}
        <MetricSection
          title="3. LỖI 4XX"
          icon={<AlertTriangle className="w-3 h-3" />}
          summary={`4xx: ${(server.metrics.errorRate4xx ?? 0).toFixed(2)}% (${server.metrics.errorCount4xx ?? 0})`}
          themeColor="error4xx"
        >
          {top4xx.map((ep) => (
            <Error4xxRow key={`4xx-${ep.id}`} ep={ep} />
          ))}
        </MetricSection>

        {/* Section 4: 5xx Errors */}
        <MetricSection
          title="4. LỖI 5XX"
          icon={<AlertOctagon className="w-3 h-3" />}
          summary={
            (server.metrics.errorRate5xx ?? 0) > 5
              ? `${(server.metrics.errorRate5xx ?? 0).toFixed(2)}% (${server.metrics.errorCount5xx ?? 0}) [CRIT]`
              : `5xx: ${(server.metrics.errorRate5xx ?? 0).toFixed(2)}% (${server.metrics.errorCount5xx ?? 0}) [TỐT]`
          }
          themeColor="error5xx"
        >
          {top5xx.map((ep) => (
            <Error5xxRow key={`5xx-${ep.id}`} ep={ep} />
          ))}
        </MetricSection>

        {/* Section 5: Fast Path */}
        <MetricSection
          title="5. ĐỘ TRỄ THẤP"
          icon={<Zap className="w-3 h-3" />}
          summary={`${minFast}ms min`}
          themeColor="fastPath"
        >
          {topFast.map((ep) => (
            <FastLatencyRow key={`fast-${ep.id}`} ep={ep} />
          ))}
        </MetricSection>
      </div>
    </div>
  );
});
