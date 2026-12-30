import React from "react";
import { Cpu, HardDrive, Activity, AlertOctagon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { useUIStore } from "../../store/useUIStore";
import type { ServerNode } from "../../types";
import {
  formatCompactNumber,
  formatExactNumber,
} from "../../utils/formatUtils";
import {
  getMetricStatusColor,
  getRamColor,
  getRpsColor,
} from "../../constants/metricTheme";

export type MetricType = "cpu" | "ram" | "rps" | "5xx";
export type MetricLayout = "card" | "matrix";

export interface MetricCellProps {
  type: MetricType;
  server: ServerNode;
  layout?: MetricLayout;
}

export const MetricCell = React.memo(function MetricCell({
  type,
  server,
  layout = "card",
}: MetricCellProps) {
  const thresholds = useUIStore((state) => state.settings.thresholds);

  let icon: React.ReactNode;
  let iconClassName: string;
  let label: string;
  let primaryText: React.ReactNode;
  let secondaryText: React.ReactNode;
  let primaryColor: string;
  let secondaryColor: string;
  let secondaryTruncate = true;
  let tooltipContent: React.ReactNode;

  const isOffline = server.status === "offline";

  switch (type) {
    case "cpu": {
      const cpuVal = server.metrics.cpuPercent ?? 0;
      const isWarning = cpuVal >= thresholds.cpu.warning;
      const isDegraded = cpuVal >= thresholds.cpu.degraded;

      icon = <Cpu />;
      iconClassName =
        "w-3 h-3 text-slate-400 dark:text-slate-500 group-hover:text-emerald-500 transition-colors";
      label = "CPU";
      primaryText = `${cpuVal.toFixed(1)}%`;
      primaryColor =
        layout === "card"
          ? isDegraded
            ? "text-red-600 dark:text-red-400"
            : isWarning
              ? "text-amber-600 dark:text-amber-400"
              : "text-emerald-600 dark:text-emerald-400"
          : getMetricStatusColor(
              cpuVal,
              thresholds.cpu.warning,
              thresholds.cpu.degraded,
            );

      secondaryText = isDegraded
        ? "Quá tải"
        : isWarning
          ? "Cảnh báo"
          : "Ổn định";
      secondaryColor = isDegraded
        ? "text-red-500 dark:text-red-400"
        : isWarning
          ? "text-amber-500 dark:text-amber-400"
          : "text-emerald-600 dark:text-emerald-400";
      secondaryTruncate = false;

      tooltipContent = (
        <>
          <p className="font-semibold text-slate-900 dark:text-white">
            CPU: {primaryText}
          </p>
          <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
            Cảnh báo: &ge;{thresholds.cpu.warning}% | Quá tải: &ge;
            {thresholds.cpu.degraded}%
          </p>
        </>
      );
      break;
    }
    case "ram": {
      const gb = server.metrics.ramGB ?? 0;
      const heapMb = server.metrics.managedHeapMb;

      icon = <HardDrive />;
      iconClassName =
        "w-3 h-3 text-slate-400 dark:text-slate-500 group-hover:text-indigo-500 transition-colors";
      label = "RAM";
      primaryText =
        layout === "card" ? `${gb.toFixed(1)}GB` : `${gb.toFixed(1)} GB`;
      primaryColor =
        layout === "card"
          ? "text-slate-800 dark:text-slate-100"
          : getRamColor(gb);

      secondaryText = heapMb ? `${Math.round(heapMb)}M heap` : "Heap OK";
      secondaryColor = "text-slate-500 dark:text-slate-400";

      tooltipContent = (
        <>
          <p className="font-semibold text-slate-900 dark:text-white">
            RAM: {primaryText}
          </p>
          <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
            Managed Heap: {heapMb ? `${heapMb} MB` : "N/A"}
          </p>
        </>
      );
      break;
    }
    case "rps": {
      const rps = server.metrics.rps ?? 0;
      const totalReq = server.metrics.totalRequests ?? 0;

      icon = <Activity />;
      iconClassName =
        "w-3 h-3 text-slate-400 dark:text-slate-500 group-hover:text-blue-500 transition-colors";
      label = "RPS";
      primaryText = formatCompactNumber(rps);
      primaryColor =
        layout === "card"
          ? "text-blue-600 dark:text-blue-400"
          : getRpsColor(rps);

      secondaryText = `${formatCompactNumber(totalReq)} tổng`;
      secondaryColor = "text-slate-500 dark:text-slate-400";

      tooltipContent = (
        <>
          <p className="font-semibold text-slate-900 dark:text-white">
            RPS: {formatExactNumber(rps)} req/giây
          </p>
          <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
            Tổng số request: {formatExactNumber(totalReq)}
          </p>
        </>
      );
      break;
    }
    case "5xx": {
      const err = server.metrics.errorRate5xx ?? 0;
      const errCount = server.metrics.errorCount5xx ?? 0;
      const isWarning = err >= thresholds.error5xx.warning;
      const isDegraded = err >= thresholds.error5xx.degraded;

      icon = <AlertOctagon />;
      iconClassName = `w-3 h-3 ${
        isDegraded || isWarning
          ? "text-red-500"
          : "text-slate-400 dark:text-slate-500"
      } group-hover:text-amber-500 transition-colors`;
      label = "5XX";
      primaryText = `${err.toFixed(2)}%`;
      primaryColor =
        layout === "card"
          ? isDegraded
            ? "text-red-600 dark:text-red-400"
            : isWarning
              ? "text-amber-600 dark:text-amber-400"
              : err === 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-700 dark:text-slate-300"
          : getMetricStatusColor(
              err,
              thresholds.error5xx.warning,
              thresholds.error5xx.degraded,
            );

      secondaryText = err === 0 ? "0 lỗi" : `${errCount} lỗi`;
      secondaryColor =
        err === 0
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-red-500 dark:text-red-400";

      tooltipContent = (
        <>
          <p className="font-semibold text-slate-900 dark:text-white">
            Lỗi 5xx: {primaryText}
          </p>
          <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
            Cảnh báo: &ge;{thresholds.error5xx.warning}% | Nguy hiểm: &ge;
            {thresholds.error5xx.degraded}%
          </p>
        </>
      );
      break;
    }
  }

  // Nếu là layout matrix
  if (layout === "matrix") {
    if (isOffline) {
      return <span className="text-slate-500 font-mono text-sm">—</span>;
    }

    // Matrix RPS có Tooltip và gạch chân (cursor-help)
    if (type === "rps") {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={`font-mono font-bold text-xs sm:text-sm tracking-tight cursor-help border-b border-dashed border-slate-300 dark:border-slate-600 ${primaryColor}`}
            >
              {primaryText}
            </span>
          </TooltipTrigger>
          <TooltipContent className="font-mono text-xs">
            {formatExactNumber(server.metrics.rps ?? 0)} req/s
          </TooltipContent>
        </Tooltip>
      );
    }

    if (type === "5xx") {
      const errCount = server.metrics.errorCount5xx ?? 0;
      return (
        <span
          className={`font-mono font-extrabold text-xs sm:text-sm tracking-tight ${primaryColor}`}
        >
          {primaryText}{" "}
          <span className="font-normal text-[11px] opacity-80">
            ({errCount})
          </span>
        </span>
      );
    }

    return (
      <span
        className={`font-mono font-extrabold text-xs sm:text-sm tracking-tight ${primaryColor}`}
      >
        {primaryText}
      </span>
    );
  }

  // Nếu là layout card
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-white dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 shadow-2xs hover:border-slate-300 dark:hover:border-slate-600 transition-all cursor-default text-center group min-w-0">
          <div className="flex items-center gap-1 mb-1">
            {React.cloneElement(icon as React.ReactElement, {
              className: iconClassName,
            })}
            <span className="text-[10px] font-bold font-mono tracking-wider text-slate-400 dark:text-slate-500 uppercase">
              {label}
            </span>
          </div>
          <span
            className={`font-mono font-extrabold text-[13px] sm:text-sm tracking-tight leading-tight ${primaryColor}`}
          >
            {primaryText}
          </span>
          <span
            className={`text-[9.5px] font-mono font-semibold leading-none mt-1 ${
              secondaryTruncate ? "truncate max-w-full " : ""
            }${secondaryColor}`}
          >
            {secondaryText}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        {tooltipContent}
      </TooltipContent>
    </Tooltip>
  );
});
