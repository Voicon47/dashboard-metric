import React from "react";
import { useServerStore } from "../../store/useServerStore";
import { useUIStore } from "../../store/useUIStore";
import { MetricKey, METRIC_CONFIG } from "../../constants/chartConfig";
import {
  CHART_TIME_RANGES,
  getChartTimeRangeConfig,
} from "../../utils/chartHistoryUtils";
import { MetricChart } from "./MetricChart";
import { ChevronDown, Pause, Play, SlidersHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";

export const SystemOverviewChart: React.FC = React.memo(() => {
  const servers = useServerStore((state) => state.servers);
  const theme = useUIStore((state) => state.settings?.theme || "light");
  const visibleMetrics = useUIStore(
    (state) => state.visibleChartMetrics,
  ) as MetricKey[];
  const setVisibleMetrics = useUIStore((state) => state.setVisibleChartMetrics);
  const chartTimeRange = useUIStore((state) => state.chartTimeRange);
  const setChartTimeRange = useUIStore((state) => state.setChartTimeRange);
  const isChartPaused = useUIStore((state) => state.isChartPaused);
  const toggleChartPaused = useUIStore((state) => state.toggleChartPaused);

  const isDark = theme === "dark";
  const textColor = isDark ? "#f1f5f9" : "#334155";
  const gridLineColor = isDark ? "#334155" : "#e2e8f0";
  const bgColor = "transparent";
  const rangeConfig = getChartTimeRangeConfig(chartTimeRange);

  const toggleMetric = (key: MetricKey) => {
    setVisibleMetrics((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  if (servers.length === 0) {
    return (
      <div className="w-full rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white/60 dark:bg-[#0c101d]/60 shadow-sm p-4 h-[300px] flex items-center justify-center text-slate-400 text-sm">
        Chưa có server nào. Hãy thêm server để xem biểu đồ.
      </div>
    );
  }

  return (
    <div className="w-full rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white/60 dark:bg-[#0c101d]/60 shadow-sm p-4">
      {/* --- Thanh Toolbar chứa Bộ chọn thời gian, Live/Pause & Dropdown --- */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4 px-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Biểu đồ So sánh Hệ thống
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Khung xem: {rangeConfig.label} · Tự động gộp điểm (lưu tối đa 24g trên trình duyệt) · Kéo chuột để zoom trục X
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Time Range Selector */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70"
            role="group"
            aria-label="Chọn khoảng thời gian biểu đồ"
          >
            {CHART_TIME_RANGES.map((option) => {
              const isSelected = chartTimeRange === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setChartTimeRange(option.value)}
                  className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md transition-all cursor-pointer ${
                    isSelected
                      ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs ring-1 ring-slate-200/80 dark:ring-slate-700"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Live / Pause Button */}
          <button
            type="button"
            onClick={toggleChartPaused}
            title={
              isChartPaused
                ? "Tiếp tục cập nhật biểu đồ trực tiếp"
                : "Tạm dừng biểu đồ để soi điểm dữ liệu"
            }
            className={`px-2.5 py-1.5 text-[12px] font-medium rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer ${
              isChartPaused
                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/60"
                : "bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200/90 dark:border-emerald-800/60"
            }`}
          >
            {isChartPaused ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Tạm dừng</span>
              </>
            ) : (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <Pause className="w-3 h-3 opacity-80" />
                <span>Live</span>
              </>
            )}
          </button>

          {/* Visible Metrics Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="px-3 py-1.5 text-[12px] sm:text-sm font-medium bg-white dark:bg-[#151b2b] border border-slate-200 dark:border-slate-700/80 rounded-lg shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <SlidersHorizontal className="w-3.5 h-3.5 opacity-70" />
                Hiển thị ({visibleMetrics.length}/4)
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-xs text-slate-500 uppercase tracking-wider py-1.5">
                Chọn biểu đồ
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {(Object.keys(METRIC_CONFIG) as MetricKey[]).map((key) => {
                const isChecked = visibleMetrics.includes(key);
                return (
                  <DropdownMenuCheckboxItem
                    key={key}
                    checked={isChecked}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={() => toggleMetric(key)}
                    className="text-xs py-2 cursor-pointer"
                  >
                    <span className="text-[13px]">
                      {METRIC_CONFIG[key].label}
                    </span>
                  </DropdownMenuCheckboxItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {/* --- Kết thúc Toolbar --- */}

      {/* Render các chart đang được tick chọn (Chia lưới 2 cột) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleMetrics.length === 0 ? (
          <div className="col-span-full h-[200px] flex items-center justify-center text-slate-400 text-sm italic">
            Vui lòng chọn ít nhất một biểu đồ để hiển thị.
          </div>
        ) : (
          visibleMetrics.map((key) => (
            <div key={key} className="w-full">
              <MetricChart
                metricKey={key}
                servers={servers}
                timeRange={chartTimeRange}
                isPaused={isChartPaused}
                isDark={isDark}
                textColor={textColor}
                gridLineColor={gridLineColor}
                bgColor={bgColor}
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
});
