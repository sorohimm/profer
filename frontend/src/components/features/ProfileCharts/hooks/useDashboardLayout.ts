import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DashboardConfig,
  DashboardLayoutItem,
  DashboardPanel,
} from "@/types/dashboard.ts";
import { COLS, getDefaultPanelLayout } from "@/types/dashboard.ts";

const STORAGE_KEY_PREFIX = "profer_dashboard_";
const DEBOUNCE_DELAY = 500;

interface UseDashboardLayoutOptions {
  dashboardId: string;
  initialPanels?: DashboardPanel[];
  saveToApi?: (config: DashboardConfig) => Promise<void>;
}

interface UseDashboardLayoutReturn {
  config: DashboardConfig;
  updateLayouts: (layouts: { [key: string]: DashboardLayoutItem[] }) => void;
  addPanel: (panel: DashboardPanel) => void;
  removePanel: (panelId: string) => void;
  duplicatePanel: (panelId: string) => void;
  updatePanel: (panelId: string, updates: Partial<DashboardPanel>) => void;
  resetLayout: () => void;
  isSaving: boolean;
}

function generateId(): string {
  return `panel_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function getDefaultConfig(
  dashboardId: string,
  initialPanels: DashboardPanel[] = [],
): DashboardConfig {
  const panels = initialPanels.length > 0 ? initialPanels : [];
  const lgLayout = panels.map((panel, index) =>
    getDefaultPanelLayout(
      panel.id,
      panel.type,
      panels
        .slice(0, index)
        .map((p) => getDefaultPanelLayout(p.id, p.type, [])),
    ),
  );

  return {
    id: dashboardId,
    name: "Profile Charts Dashboard",
    panels,
    layouts: {
      lg: lgLayout,
      md: lgLayout.map((l) => ({ ...l, w: Math.min(l.w, COLS.md) })),
      sm: lgLayout.map((l) => ({ ...l, w: Math.min(l.w, COLS.sm), x: 0 })),
      xs: lgLayout.map((l) => ({ ...l, w: COLS.xs, x: 0 })),
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function loadFromStorage(dashboardId: string): DashboardConfig | null {
  try {
    const stored = localStorage.getItem(`${STORAGE_KEY_PREFIX}${dashboardId}`);
    if (stored) {
      return JSON.parse(stored) as DashboardConfig;
    }
  } catch (e) {
    console.error("Failed to load dashboard from storage:", e);
  }
  return null;
}

function saveToStorage(config: DashboardConfig): void {
  try {
    localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${config.id}`,
      JSON.stringify(config),
    );
  } catch (e) {
    console.error("Failed to save dashboard to storage:", e);
  }
}

export function useDashboardLayout({
  dashboardId,
  initialPanels = [],
  saveToApi,
}: UseDashboardLayoutOptions): UseDashboardLayoutReturn {
  const [config, setConfig] = useState<DashboardConfig>(() => {
    const stored = loadFromStorage(dashboardId);
    if (stored) {
      const existingIds = new Set(stored.panels.map((p) => p.id));
      const newPanels = initialPanels.filter((p) => !existingIds.has(p.id));
      if (newPanels.length > 0) {
        return {
          ...stored,
          panels: [...stored.panels, ...newPanels],
          layouts: {
            lg: [
              ...stored.layouts.lg,
              ...newPanels.map((p, i) =>
                getDefaultPanelLayout(p.id, p.type, [
                  ...stored.layouts.lg,
                  ...newPanels
                    .slice(0, i)
                    .map((np) =>
                      getDefaultPanelLayout(np.id, np.type, stored.layouts.lg),
                    ),
                ]),
              ),
            ],
            md: [
              ...stored.layouts.md,
              ...newPanels.map((p) => ({
                ...getDefaultPanelLayout(p.id, p.type, stored.layouts.md),
                w: Math.min(4, COLS.md),
              })),
            ],
            sm: [
              ...stored.layouts.sm,
              ...newPanels.map((p) => ({
                ...getDefaultPanelLayout(p.id, p.type, stored.layouts.sm),
                w: COLS.sm,
                x: 0,
              })),
            ],
            xs: [
              ...stored.layouts.xs,
              ...newPanels.map((p) => ({
                ...getDefaultPanelLayout(p.id, p.type, stored.layouts.xs),
                w: COLS.xs,
                x: 0,
              })),
            ],
          },
        };
      }
      return stored;
    }
    return getDefaultConfig(dashboardId, initialPanels);
  });

  const [isSaving, setIsSaving] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const debouncedSave = useCallback(
    (newConfig: DashboardConfig) => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }

      saveTimeoutRef.current = setTimeout(async () => {
        const configToSave = { ...newConfig, updatedAt: Date.now() };
        saveToStorage(configToSave);

        if (saveToApi) {
          setIsSaving(true);
          try {
            await saveToApi(configToSave);
          } catch (e) {
            console.error("Failed to save dashboard to API:", e);
          } finally {
            setIsSaving(false);
          }
        }
      }, DEBOUNCE_DELAY);
    },
    [saveToApi],
  );

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  const updateLayouts = useCallback(
    (layouts: { [key: string]: DashboardLayoutItem[] }) => {
      setConfig((prev) => {
        const newConfig = {
          ...prev,
          layouts: {
            lg: layouts.lg || prev.layouts.lg,
            md: layouts.md || prev.layouts.md,
            sm: layouts.sm || prev.layouts.sm,
            xs: layouts.xs || prev.layouts.xs,
          },
        };
        debouncedSave(newConfig);
        return newConfig;
      });
    },
    [debouncedSave],
  );

  const addPanel = useCallback(
    (panel: DashboardPanel) => {
      setConfig((prev) => {
        const newLayout = getDefaultPanelLayout(
          panel.id,
          panel.type,
          prev.layouts.lg,
        );
        const newConfig = {
          ...prev,
          panels: [...prev.panels, panel],
          layouts: {
            lg: [...prev.layouts.lg, newLayout],
            md: [
              ...prev.layouts.md,
              { ...newLayout, w: Math.min(newLayout.w, COLS.md) },
            ],
            sm: [...prev.layouts.sm, { ...newLayout, w: COLS.sm, x: 0 }],
            xs: [...prev.layouts.xs, { ...newLayout, w: COLS.xs, x: 0 }],
          },
        };
        debouncedSave(newConfig);
        return newConfig;
      });
    },
    [debouncedSave],
  );

  const removePanel = useCallback(
    (panelId: string) => {
      setConfig((prev) => {
        const newConfig = {
          ...prev,
          panels: prev.panels.filter((p) => p.id !== panelId),
          layouts: {
            lg: prev.layouts.lg.filter((l) => l.i !== panelId),
            md: prev.layouts.md.filter((l) => l.i !== panelId),
            sm: prev.layouts.sm.filter((l) => l.i !== panelId),
            xs: prev.layouts.xs.filter((l) => l.i !== panelId),
          },
        };
        debouncedSave(newConfig);
        return newConfig;
      });
    },
    [debouncedSave],
  );

  const duplicatePanel = useCallback(
    (panelId: string) => {
      setConfig((prev) => {
        const panel = prev.panels.find((p) => p.id === panelId);
        if (!panel) return prev;

        const newPanel: DashboardPanel = {
          ...panel,
          id: generateId(),
          title: `${panel.title} (Copy)`,
        };

        const originalLayout = prev.layouts.lg.find((l) => l.i === panelId);
        const newLayout: DashboardLayoutItem = {
          ...(originalLayout ||
            getDefaultPanelLayout(newPanel.id, newPanel.type, prev.layouts.lg)),
          i: newPanel.id,
          y: (originalLayout?.y || 0) + (originalLayout?.h || 3),
        };

        const newConfig = {
          ...prev,
          panels: [...prev.panels, newPanel],
          layouts: {
            lg: [...prev.layouts.lg, newLayout],
            md: [
              ...prev.layouts.md,
              { ...newLayout, w: Math.min(newLayout.w, COLS.md) },
            ],
            sm: [...prev.layouts.sm, { ...newLayout, w: COLS.sm, x: 0 }],
            xs: [...prev.layouts.xs, { ...newLayout, w: COLS.xs, x: 0 }],
          },
        };
        debouncedSave(newConfig);
        return newConfig;
      });
    },
    [debouncedSave],
  );

  const updatePanel = useCallback(
    (panelId: string, updates: Partial<DashboardPanel>) => {
      setConfig((prev) => {
        const newConfig = {
          ...prev,
          panels: prev.panels.map((p) =>
            p.id === panelId ? { ...p, ...updates } : p,
          ),
        };
        debouncedSave(newConfig);
        return newConfig;
      });
    },
    [debouncedSave],
  );

  const resetLayout = useCallback(() => {
    const defaultConfig = getDefaultConfig(dashboardId, initialPanels);
    setConfig(defaultConfig);
    debouncedSave(defaultConfig);
  }, [dashboardId, initialPanels, debouncedSave]);

  return {
    config,
    updateLayouts,
    addPanel,
    removePanel,
    duplicatePanel,
    updatePanel,
    resetLayout,
    isSaving,
  };
}
