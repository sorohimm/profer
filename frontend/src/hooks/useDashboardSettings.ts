import { useCallback, useEffect, useState } from "react";
import { dashboardSettingsApi } from "@/api";
import type {
  ChartSettings,
  GridLayouts,
  DashboardSettings,
} from "@/api/dashboard/types";

const DEFAULT_CHART_SETTINGS: ChartSettings = {
  showGaps: true,
  showArea: true,
  gapThreshold: 1.5,
};

interface UseDashboardSettingsResult {
  gridLayouts: GridLayouts | undefined;
  chartSettings: Record<string, ChartSettings>;
  selectedMetrics: Record<string, string>;
  loading: boolean;
  saving: boolean;
  error: string | null;

  getChartSettings: (chartType: string) => ChartSettings;
  updateChartSettings: (
    chartType: string,
    patch: Partial<ChartSettings>,
  ) => void;
  setGridLayouts: (layouts: GridLayouts) => void;
  setSelectedMetric: (chartType: string, metric: string) => void;
  saveSettings: () => Promise<void>;
  resetSettings: () => Promise<void>;
}

export function useDashboardSettings(
  targetId: string,
): UseDashboardSettingsResult {
  const [settings, setSettings] = useState<DashboardSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingSave, setPendingSave] = useState(false);

  useEffect(() => {
    if (!targetId) return;

    let mounted = true;
    setLoading(true);
    setError(null);

    dashboardSettingsApi
      .get(targetId)
      .then((data) => {
        if (mounted) {
          setSettings(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          console.error("Failed to load dashboard settings:", err);
          setError("Failed to load settings");
          setLoading(false);

          setSettings({
            targetId,
            chartSettings: {},
            selectedMetrics: {},
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      mounted = false;
    };
  }, [targetId]);

  useEffect(() => {
    if (!pendingSave || !settings || !targetId) return;

    const timeoutId = setTimeout(() => {
      setSaving(true);
      dashboardSettingsApi
        .update(targetId, {
          gridLayouts: settings.gridLayouts,
          chartSettings: settings.chartSettings,
          selectedMetrics: settings.selectedMetrics,
        })
        .then(() => {
          setPendingSave(false);
          setSaving(false);
        })
        .catch((err) => {
          console.error("Failed to save dashboard settings:", err);
          setError("Failed to save settings");
          setSaving(false);
        });
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [pendingSave, settings, targetId]);

  const getChartSettings = useCallback(
    (chartType: string): ChartSettings => {
      const perChart = settings?.chartSettings?.[chartType];
      if (perChart) {
        return { ...DEFAULT_CHART_SETTINGS, ...perChart };
      }
      return DEFAULT_CHART_SETTINGS;
    },
    [settings?.chartSettings],
  );

  const updateChartSettings = useCallback(
    (chartType: string, patch: Partial<ChartSettings>) => {
      setSettings((prev) => {
        if (!prev) return prev;
        const current =
          prev.chartSettings?.[chartType] || DEFAULT_CHART_SETTINGS;
        const updated: ChartSettings = {
          showGaps: patch.showGaps ?? current.showGaps,
          showArea: patch.showArea ?? current.showArea,
          gapThreshold: patch.gapThreshold ?? current.gapThreshold,
        };
        return {
          ...prev,
          chartSettings: {
            ...prev.chartSettings,
            [chartType]: updated,
          },
          updatedAt: new Date().toISOString(),
        };
      });
      setPendingSave(true);
    },
    [],
  );

  const setGridLayouts = useCallback((layouts: GridLayouts) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        gridLayouts: layouts,
        updatedAt: new Date().toISOString(),
      };
    });
    setPendingSave(true);
  }, []);

  const setSelectedMetric = useCallback((chartType: string, metric: string) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        selectedMetrics: {
          ...prev.selectedMetrics,
          [chartType]: metric,
        },
        updatedAt: new Date().toISOString(),
      };
    });
    setPendingSave(true);
  }, []);

  const saveSettings = useCallback(async () => {
    if (!settings || !targetId) return;

    setSaving(true);
    try {
      await dashboardSettingsApi.update(targetId, {
        gridLayouts: settings.gridLayouts,
        chartSettings: settings.chartSettings,
        selectedMetrics: settings.selectedMetrics,
      });
      setPendingSave(false);
    } catch (err) {
      console.error("Failed to save dashboard settings:", err);
      setError("Failed to save settings");
      throw err;
    } finally {
      setSaving(false);
    }
  }, [settings, targetId]);

  const resetSettings = useCallback(async () => {
    if (!targetId) return;

    setSaving(true);
    try {
      await dashboardSettingsApi.delete(targetId);
      setSettings({
        targetId,
        chartSettings: {},
        selectedMetrics: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setPendingSave(false);
    } catch (err) {
      console.error("Failed to reset dashboard settings:", err);
      setError("Failed to reset settings");
      throw err;
    } finally {
      setSaving(false);
    }
  }, [targetId]);

  return {
    gridLayouts: settings?.gridLayouts,
    chartSettings: settings?.chartSettings || {},
    selectedMetrics: settings?.selectedMetrics || {},
    loading,
    saving,
    error,
    getChartSettings,
    updateChartSettings,
    setGridLayouts,
    setSelectedMetric,
    saveSettings,
    resetSettings,
  };
}
