import { useCallback, useState } from "react";

export interface ChartSettings {
  showGaps: boolean;
  showArea: boolean;
  gapThreshold: number;
}

const STORAGE_KEY = "chart-settings-per-chart";
const OLD_STORAGE_KEY = "chart-settings";

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  showGaps: true,
  showArea: true,
  gapThreshold: 1.5,
};

type PerChartSettingsMap = Record<string, Partial<ChartSettings>>;

function validateSettings(
  raw: Record<string, unknown>,
): Partial<ChartSettings> {
  const result: Partial<ChartSettings> = {};
  if (typeof raw.showGaps === "boolean") result.showGaps = raw.showGaps;
  if (typeof raw.showArea === "boolean") result.showArea = raw.showArea;
  if (typeof raw.gapThreshold === "number")
    result.gapThreshold = raw.gapThreshold;
  return result;
}

function loadPerChartSettings(): PerChartSettingsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        const result: PerChartSettingsMap = {};
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === "object" && value !== null) {
            result[key] = validateSettings(value as Record<string, unknown>);
          }
        }
        return result;
      }
    }
  } catch {}

  try {
    const oldRaw = localStorage.getItem(OLD_STORAGE_KEY);
    if (oldRaw) {
      const parsed = JSON.parse(oldRaw);
      const migrated = validateSettings(parsed);
      if (Object.keys(migrated).length > 0) {
        const result: PerChartSettingsMap = { _default: migrated };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
        localStorage.removeItem(OLD_STORAGE_KEY);
        return result;
      }
    }
  } catch {}

  return {};
}

function resolveSettings(
  map: PerChartSettingsMap,
  chartType: string,
): ChartSettings {
  const defaults = map._default || {};
  const perChart = map[chartType] || {};
  return {
    ...DEFAULT_CHART_SETTINGS,
    ...defaults,
    ...perChart,
  };
}

export function usePerChartSettings() {
  const [settingsMap, setSettingsMap] =
    useState<PerChartSettingsMap>(loadPerChartSettings);

  const getSettings = useCallback(
    (chartType: string): ChartSettings => {
      return resolveSettings(settingsMap, chartType);
    },
    [settingsMap],
  );

  const updateSettings = useCallback(
    (chartType: string, patch: Partial<ChartSettings>) => {
      setSettingsMap((prev) => {
        const current = prev[chartType] || {};
        const next = { ...prev, [chartType]: { ...current, ...patch } };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    },
    [],
  );

  return { getSettings, updateSettings };
}

export function useChartSettings(): [
  ChartSettings,
  (patch: Partial<ChartSettings>) => void,
] {
  const { getSettings, updateSettings } = usePerChartSettings();
  const settings = getSettings("_default");
  const update = useCallback(
    (patch: Partial<ChartSettings>) => {
      updateSettings("_default", patch);
    },
    [updateSettings],
  );
  return [settings, update];
}
