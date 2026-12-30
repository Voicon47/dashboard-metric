import React, { useEffect, useMemo, useState } from "react";
import Highcharts from "highcharts";
import HighchartsReact from "highcharts-react-official";
import { useServerStore } from "../../store/useServerStore";
import type { ChartTimeRange, ServerHistories, ServerNode } from "../../types";
import { MetricKey, METRIC_CONFIG, SERIES_COLORS } from "../../constants/chartConfig";
import {
  downsampleSeries,
  getChartTimeRangeConfig,
  MAX_RENDER_POINTS,
} from "../../utils/chartHistoryUtils";

// ─── Cấu hình Highcharts dùng múi giờ local (thay vì UTC mặc định)
Highcharts.setOptions({
  time: {
    useUTC: false,
  } as any,
});

interface MetricChartProps {
  metricKey: MetricKey;
  servers: ServerNode[];
  timeRange: ChartTimeRange;
  isPaused: boolean;
  isDark: boolean;
  textColor: string;
  gridLineColor: string;
  bgColor: string;
}

export const MetricChart: React.FC<MetricChartProps> = React.memo(
  ({
    metricKey,
    servers,
    timeRange,
    isPaused,
    isDark,
    textColor,
    gridLineColor,
    bgColor,
  }) => {
    // Tách việc lấy history vào bên trong để tránh render lại toàn bộ component cha
    const liveHistories = useServerStore((state) => state.serverHistories);
    const [pausedSnapshot, setPausedSnapshot] = useState<{
      histories: ServerHistories;
      referenceNow: number;
    } | null>(null);

    useEffect(() => {
      if (isPaused) {
        setPausedSnapshot((prev) =>
          prev ?? {
            histories: useServerStore.getState().serverHistories,
            referenceNow: Date.now(),
          },
        );
      } else {
        setPausedSnapshot(null);
      }
    }, [isPaused]);

    const effectiveHistories = pausedSnapshot
      ? pausedSnapshot.histories
      : liveHistories;
    const metricConf = METRIC_CONFIG[metricKey];
    const rangeConfig = getChartTimeRangeConfig(timeRange);

    const options: Highcharts.Options = useMemo(() => {
      const referenceNow = pausedSnapshot
        ? pausedSnapshot.referenceNow
        : Date.now();
      const minTs = referenceNow - rangeConfig.ms;

      const series: Highcharts.SeriesSplineOptions[] = servers.map(
        (server, idx) => {
          const history = effectiveHistories[server.id] ?? [];
          const filtered: Array<[number, number | null]> = [];
          for (const pt of history) {
            if (pt.timestamp >= minTs && pt.timestamp <= referenceNow) {
              filtered.push([pt.timestamp, pt[metricKey]]);
            }
          }
          const sampled = downsampleSeries(filtered, MAX_RENDER_POINTS);

          return {
            type: "spline",
            name: server.name,
            color: SERIES_COLORS[idx % SERIES_COLORS.length],
            lineWidth: 2,
            data: sampled,
            marker: {
              enabled: false,
              states: { hover: { enabled: true, radius: 4 } },
            },
          };
        },
      );

      return {
        chart: {
          type: "spline",
          backgroundColor: bgColor,
          style: { fontFamily: "inherit" },
          animation: false,
          zooming: { type: "x" },
          height: 280,
        },
        title: {
          text: `So sánh ${metricConf.label}`,
          style: { color: textColor, fontWeight: "600", fontSize: "14px" },
        },
        credits: { enabled: false },
        xAxis: {
          type: "datetime",
          labels: {
            style: { color: textColor },
            format: rangeConfig.xAxisFormat,
          },
          lineColor: gridLineColor,
          tickColor: gridLineColor,
        },
        yAxis: {
          title: {
            text: `${metricConf.label} (${metricConf.unit})`,
            style: { color: textColor },
          },
          labels: {
            style: { color: textColor },
            format: `{value} ${metricConf.unit}`,
          },
          gridLineColor,
          min: 0,
          ...(metricConf.yMax ? { max: metricConf.yMax } : {}),
        },
        tooltip: {
          shared: true,
          xDateFormat: rangeConfig.tooltipFormat,
          valueSuffix: ` ${metricConf.unit}`,
          backgroundColor: isDark
            ? "rgba(15,23,42,0.92)"
            : "rgba(255,255,255,0.95)",
          borderColor: gridLineColor,
          style: { color: textColor },
        },
        legend: {
          itemStyle: { color: textColor, fontWeight: "normal" },
          itemHoverStyle: { color: isDark ? "#fff" : "#000" },
        },
        plotOptions: {
          spline: { connectNulls: false },
        },
        series,
      };
    }, [
      servers,
      effectiveHistories,
      pausedSnapshot,
      metricKey,
      rangeConfig,
      isDark,
      bgColor,
      textColor,
      gridLineColor,
      metricConf,
    ]);

    return <HighchartsReact highcharts={Highcharts} options={options} />;
  },
);
