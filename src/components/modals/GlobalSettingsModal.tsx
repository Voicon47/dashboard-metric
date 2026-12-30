import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { useUIStore } from "../../store/useUIStore";
import { useServerStore } from "../../store/useServerStore";
import { useAlertStore } from "../../store/useAlertStore";
import { Settings } from "lucide-react";

export function GlobalSettingsModal() {
  const isOpen = useUIStore((state) => state.modals.settings);
  const closeModal = useUIStore((state) => state.closeModal);
  const settings = useUIStore((state) => state.settings);
  const updateSettings = useUIStore((state) => state.updateSettings);

  const [localThresholds, setLocalThresholds] = useState(settings.thresholds);

  useEffect(() => {
    if (isOpen) {
      setLocalThresholds(settings.thresholds);
    }
  }, [isOpen, settings.thresholds]);

  const handleSave = () => {
    updateSettings({ ...settings, thresholds: localThresholds });
    const servers = useServerStore.getState().servers;
    if (servers.length > 0) {
      useAlertStore.getState().evaluateAlerts(servers, localThresholds);
    }
    closeModal("settings");
  };

  const handleChange = (
    key: keyof typeof settings.thresholds,
    type: "warning" | "degraded",
    value: string
  ) => {
    const num = parseFloat(value);
    setLocalThresholds((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [type]: isNaN(num) ? 0 : num,
      },
    }));
  };

  const thresholdConfigs = [
    {
      id: "cpu" as const,
      title: "CPU Threshold (%)",
      preview: (warn: number, deg: number) => (
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          &lt;{warn}% (Xanh) | &ge;{deg}% (Đỏ)
        </span>
      ),
    },
    {
      id: "latency" as const,
      title: "Latency Threshold (ms)",
      preview: (warn: number, deg: number) => (
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          &lt;{warn}ms (Xanh) | &ge;{deg}ms (Đỏ)
        </span>
      ),
    },
    {
      id: "error5xx" as const,
      title: "Error 5xx Threshold (%)",
      preview: (warn: number, deg: number) => (
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          &lt;{warn}% (Xanh) | &ge;{deg}% (Đỏ)
        </span>
      ),
    },
    {
      id: "queue" as const,
      title: "Queue Threshold",
      warnLabel: "Warning (Vàng / Cam)",
      preview: (warn: number, deg: number) => (
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          &lt;{warn} (Xanh) | &ge;{deg} (Đỏ)
        </span>
      ),
    },
  ];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && closeModal("settings")}
    >
      <DialogContent className="sm:max-w-[480px] max-h-[88vh] flex flex-col bg-white dark:bg-[#0b0f19] border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <Settings className="h-5 w-5" />
            Global Threshold Settings
          </DialogTitle>
          <DialogDescription className="text-slate-500 dark:text-slate-400">
            Tùy chỉnh ngưỡng cảnh báo (Warning & Degraded) cho toàn bộ hệ thống.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2 overflow-y-auto pr-1">
          {thresholdConfigs.map((block) => (
            <div
              key={block.id}
              className="space-y-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-100 dark:border-slate-800"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm text-slate-700 dark:text-slate-200">
                  {block.title}
                </h4>
                {block.preview &&
                  block.preview(
                    localThresholds[block.id]?.warning ?? 0,
                    localThresholds[block.id]?.degraded ?? 0,
                  )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-amber-600 dark:text-amber-500 text-xs">
                    {block.warnLabel || "Warning (Vàng)"}
                  </Label>
                  <Input
                    type="number"
                    className="h-8 bg-white dark:bg-slate-900 font-mono"
                    value={localThresholds[block.id]?.warning ?? ""}
                    onChange={(e) =>
                      handleChange(block.id, "warning", e.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-red-600 dark:text-red-500 text-xs">
                    Degraded (Đỏ)
                  </Label>
                  <Input
                    type="number"
                    className="h-8 bg-white dark:bg-slate-900 font-mono"
                    value={localThresholds[block.id]?.degraded ?? ""}
                    onChange={(e) => handleChange(block.id, "degraded", e.target.value)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => closeModal("settings")}>
            Hủy
          </Button>
          <Button
            onClick={handleSave}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            Lưu Cài Đặt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
