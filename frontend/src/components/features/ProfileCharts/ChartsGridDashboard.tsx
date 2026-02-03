import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Responsive,
  useContainerWidth,
  type Layout,
  type ResponsiveLayouts,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";

import { PanelContextMenu } from "./PanelContextMenu.tsx";
import { SoloModeModal } from "./SoloModeModal.tsx";
import ChartSettingsDrawer from "@/components/ChartSettingsDrawer.tsx";
import type { ChartSettings } from "@/hooks/useChartSettings.ts";
import {
  DragHandleIcon,
  DotsVerticalIcon,
  EditIcon,
  GridIcon,
  LockIcon,
  UnlockIcon,
} from "@/components/ui/icons";
import { Select, type SelectOption } from "@/components/ui";
import {
  getProfileTypeLabel,
  getProfileTypeColor,
} from "@/lib/constants/profileTypes.ts";
import { PROFILE_TYPE_METRICS } from "@/lib/constants/profileMetrics.ts";

const BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 480 } as const;
const COLS = { lg: 12, md: 10, sm: 6, xs: 4 } as const;
const ROW_HEIGHT = 130;

interface ChartItem {
  type: string;
  data: unknown;
}

type GridLayouts = Record<string, GridLayoutItem[]>;

interface RenderChartOptions {
  isFullScreen?: boolean;
  hideHeader?: boolean;
  onDisplayDataChange?: (data: ChartDisplayData) => void;
}

interface ChartsGridDashboardProps {
  targetId: string;
  charts: ChartItem[];
  renderChart: (chart: ChartItem, options?: RenderChartOptions) => ReactNode;
  getChartSettings: (chartType: string) => ChartSettings;
  onChartSettingsChange: (
    chartType: string,
    patch: Partial<ChartSettings>,
  ) => void;
  selectedMetrics: Record<string, string>;
  onMetricChange: (chartType: string, metric: string) => void;

  initialLayouts?: GridLayouts;
  onLayoutChange?: (layouts: GridLayouts) => void;
  saving?: boolean;
}

interface GridLayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

const MIN_TILE_W = 3;
const MIN_TILE_H = 2;

function generateDefaultLayout(
  charts: ChartItem[],
): Record<string, GridLayoutItem[]> {
  const createLayout = (cols: number) => {
    const minWidth = Math.min(MIN_TILE_W, cols);
    const itemsPerRow = Math.min(Math.floor(cols / minWidth), charts.length);
    const itemWidth = Math.max(minWidth, Math.floor(cols / itemsPerRow));

    return charts.map((chart, index) => ({
      i: chart.type,
      x: (index % itemsPerRow) * itemWidth,
      y: Math.floor(index / itemsPerRow) * MIN_TILE_H,
      w: itemWidth,
      h: MIN_TILE_H,
      minW: Math.min(minWidth, cols),
      minH: MIN_TILE_H,
    }));
  };

  return {
    lg: createLayout(12),
    md: createLayout(10),
    sm: createLayout(6),
    xs: createLayout(4),
  };
}

interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

import {
  formatSparklineValue,
  formatRelativeTime,
} from "@/lib/utils/formatters.ts";
import type { ChartDisplayData } from "./ResponsiveChart.tsx";

interface ChartPanelProps {
  type: string;
  color: string;
  isEditMode: boolean;
  isMenuOpen: boolean;
  onMenuOpen: (anchorRect: AnchorRect | null) => void;
  selectedMetric?: string;
  onMetricChange?: (metric: string) => void;
  displayData: ChartDisplayData | null;
  children: ReactNode;
}

const ChartPanel = memo(function ChartPanel({
  type,
  color,
  isEditMode,
  isMenuOpen,
  onMenuOpen,
  selectedMetric,
  onMetricChange,
  displayData,
  children,
}: ChartPanelProps) {
  const availableMetrics = PROFILE_TYPE_METRICS[type] || [];
  const effectiveMetric =
    selectedMetric ||
    (availableMetrics.length > 0 ? availableMetrics[0].key : "");
  const hasMultipleMetrics = availableMetrics.length > 1 && onMetricChange;

  // Convert metrics to SelectOption format
  const metricOptions: SelectOption[] = availableMetrics.map((m) => ({
    value: m.key,
    label: m.label,
  }));

  const handleMenuClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Toggle: close if already open, open if closed
    if (isMenuOpen) {
      onMenuOpen(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      onMenuOpen({
        top: rect.top,
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      });
    }
  };

  return (
    <div
      className={`
            chart-dashboard-panel h-full flex flex-col rounded-lg overflow-hidden
            bg-linear-surface border transition-all duration-200
            ${
              isEditMode
                ? "border-linear-border-hover hover:border-accent-primary/50"
                : "border-linear-border hover:border-linear-border-hover"
            }
        `}
    >
      {/* Panel Header */}
      <div
        className={`
                flex items-center gap-2 px-3 py-1.5 border-b border-linear-border flex-shrink-0
                ${isEditMode ? "bg-linear-surface-elevated" : "bg-transparent"}
            `}
      >
        {/* Drag Handle - only visible in edit mode */}
        {isEditMode && (
          <div
            className="charts-drag-handle cursor-grab active:cursor-grabbing p-1 -ml-1 rounded hover:bg-linear-surface-hover text-text-muted hover:text-text-secondary transition-colors"
            title="Drag to move"
          >
            <DragHandleIcon size={16} />
          </div>
        )}

        {/* Panel Title & Value */}
        <div className="chart-panel-header-stats">
          <span className="chart-panel-header-label">
            {getProfileTypeLabel(type)}
          </span>
          {displayData && (
            <>
              <span className="chart-panel-header-separator">:</span>
              <span className="chart-panel-header-value" style={{ color }}>
                {formatSparklineValue(displayData.value, displayData.unit)}
              </span>
              <span className="chart-panel-header-divider">|</span>
              <span className="chart-panel-header-time">
                {formatRelativeTime(displayData.time)}
              </span>
            </>
          )}
        </div>

        {/* Metric Selector - inline in header */}
        {hasMultipleMetrics && (
          <Select
            value={effectiveMetric}
            options={metricOptions}
            onChange={(value) => onMetricChange(value)}
            size="sm"
          />
        )}

        <div className="flex-1" />

        {/* Menu Button */}
        <button
          className={`chart-menu-trigger ${isMenuOpen ? "active" : ""}`}
          onClick={handleMenuClick}
          title="Panel options"
        >
          <DotsVerticalIcon size={16} />
        </button>
      </div>

      {}
      <div className="flex-1 overflow-hidden">{children}</div>
    </div>
  );
});

export const ChartsGridDashboard = memo(function ChartsGridDashboard({
  targetId: _targetId,
  charts,
  renderChart,
  getChartSettings,
  onChartSettingsChange,
  selectedMetrics,
  onMetricChange,
  initialLayouts,
  onLayoutChange,
  saving,
}: ChartsGridDashboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, containerRef: widthContainerRef } = useContainerWidth();

  const [isEditMode, setIsEditMode] = useState(false);
  const [layouts, setLayouts] = useState<Record<string, GridLayoutItem[]>>(
    () => {
      if (initialLayouts && initialLayouts.lg && initialLayouts.lg.length > 0) {
        return initialLayouts;
      }
      return generateDefaultLayout(charts);
    },
  );
  const [menuState, setMenuState] = useState<{
    type: string;
    anchorRect: AnchorRect;
  } | null>(null);
  const [soloChart, setSoloChart] = useState<ChartItem | null>(null);
  const [settingsChartType, setSettingsChartType] = useState<string | null>(
    null,
  );
  const [displayDataMap, setDisplayDataMap] = useState<
    Record<string, ChartDisplayData>
  >({});

  const handleDisplayDataChange = useCallback(
    (chartType: string, data: ChartDisplayData) => {
      setDisplayDataMap((prev) => ({ ...prev, [chartType]: data }));
    },
    [],
  );

  useEffect(() => {
    if (initialLayouts && initialLayouts.lg && initialLayouts.lg.length > 0) {
      setLayouts(initialLayouts);
    }
  }, [initialLayouts]);

  useEffect(() => {
    const currentTypes = new Set(charts.map((c) => c.type));
    const layoutTypes = new Set(layouts.lg?.map((l) => l.i) || []);

    const needsUpdate =
      charts.some((c) => !layoutTypes.has(c.type)) ||
      layouts.lg?.some((l) => !currentTypes.has(l.i));

    if (needsUpdate) {
      const merged = { ...layouts };
      for (const breakpoint of Object.keys(COLS) as Array<keyof typeof COLS>) {
        const existing = new Set(merged[breakpoint]?.map((l) => l.i) || []);
        const defaults = generateDefaultLayout(charts)[breakpoint];

        for (const chart of charts) {
          if (!existing.has(chart.type)) {
            const defaultItem = defaults.find((d) => d.i === chart.type);
            if (defaultItem) {
              merged[breakpoint] = [...(merged[breakpoint] || []), defaultItem];
            }
          }
        }

        merged[breakpoint] = (merged[breakpoint] || []).filter((l) =>
          currentTypes.has(l.i),
        );
      }
      setLayouts(merged);
    }
  }, [charts, layouts]);

  const handleLayoutChange = useCallback(
    (_currentLayout: Layout, allLayouts: ResponsiveLayouts<string>) => {
      const converted: Record<string, GridLayoutItem[]> = {};
      for (const [key, layout] of Object.entries(allLayouts)) {
        if (layout) {
          converted[key] = layout.map((item) => ({
            i: item.i,
            x: item.x,
            y: item.y,
            w: item.w,
            h: item.h,
            minW: item.minW,
            minH: item.minH,
          }));
        }
      }
      setLayouts(converted);

      if (isEditMode && onLayoutChange) {
        onLayoutChange(converted);
      }
    },
    [isEditMode, onLayoutChange],
  );

  const handleToggleEditMode = useCallback(() => {
    if (isEditMode && onLayoutChange) {
      onLayoutChange(layouts);
    }
    setIsEditMode(!isEditMode);
  }, [isEditMode, onLayoutChange, layouts]);

  const handleResetLayout = useCallback(() => {
    const defaultLayout = generateDefaultLayout(charts);
    setLayouts(defaultLayout);
    if (onLayoutChange) {
      onLayoutChange(defaultLayout);
    }
  }, [charts, onLayoutChange]);

  const chartMap = useMemo(() => {
    return new Map(charts.map((c) => [c.type, c]));
  }, [charts]);

  const dragConfig = useMemo(
    () => ({
      enabled: isEditMode,
      handle: ".charts-drag-handle",
    }),
    [isEditMode],
  );

  const resizeConfig = useMemo(
    () => ({
      enabled: isEditMode,
    }),
    [isEditMode],
  );

  if (charts.length === 0) {
    return (
      <div className="text-center py-8 text-text-muted">
        No chart data available
      </div>
    );
  }

  return (
    <div ref={containerRef}>
      {}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-medium text-text-primary">
          Profile Charts
        </h3>
        <div className="flex items-center gap-2">
          {}
          {isEditMode && (
            <button
              onClick={handleResetLayout}
              className="p-1.5 rounded-lg hover:bg-white/[0.06] text-text-muted hover:text-text-primary transition-colors"
              title="Reset to default layout"
            >
              <GridIcon size={16} />
            </button>
          )}

          {}
          {saving && <span className="text-xs text-text-muted">Saving...</span>}

          {}
          <button
            onClick={handleToggleEditMode}
            disabled={saving}
            className={`
                            flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-all
                            ${
                              isEditMode
                                ? "bg-accent-primary text-white"
                                : "bg-white/[0.04] text-text-muted hover:text-text-primary hover:bg-white/[0.08]"
                            }
                            ${saving ? "opacity-50 cursor-not-allowed" : ""}
                        `}
            title={
              isEditMode ? "Save and Lock Layout" : "Edit Dashboard Layout"
            }
          >
            {isEditMode ? (
              <>
                <LockIcon size={14} />
                <span>{saving ? "Saving..." : "Lock"}</span>
              </>
            ) : (
              <>
                <UnlockIcon size={14} />
                <span>Edit</span>
              </>
            )}
          </button>
        </div>
      </div>

      {}
      {isEditMode && (
        <div className="mb-4 px-3 py-2 rounded-lg bg-accent-primary/10 border border-accent-primary/20 flex items-center gap-2">
          <EditIcon size={14} className="text-accent-primary" />
          <span className="text-sm text-accent-primary">
            Drag panels to rearrange, resize from corners
          </span>
        </div>
      )}

      {}
      <div
        ref={widthContainerRef as React.RefObject<HTMLDivElement>}
        className={`charts-dashboard-grid ${isEditMode ? "edit-mode" : ""}`}
      >
        {width > 0 && (
          <Responsive
            className="layout"
            width={width}
            layouts={layouts}
            breakpoints={BREAKPOINTS}
            cols={COLS}
            rowHeight={ROW_HEIGHT}
            margin={[16, 16] as const}
            containerPadding={[0, 0] as const}
            dragConfig={dragConfig}
            resizeConfig={resizeConfig}
            onLayoutChange={handleLayoutChange}
          >
            {charts.map((chart) => (
              <div key={chart.type}>
                <ChartPanel
                  type={chart.type}
                  color={getProfileTypeColor(chart.type)}
                  isEditMode={isEditMode}
                  isMenuOpen={menuState?.type === chart.type}
                  selectedMetric={selectedMetrics[chart.type]}
                  onMetricChange={(metric) =>
                    onMetricChange(chart.type, metric)
                  }
                  displayData={displayDataMap[chart.type] ?? null}
                  onMenuOpen={(anchorRect) => {
                    if (anchorRect) {
                      setMenuState({ type: chart.type, anchorRect });
                    } else {
                      setMenuState(null);
                    }
                  }}
                >
                  {renderChart(chart, {
                    hideHeader: true,
                    onDisplayDataChange: (data) =>
                      handleDisplayDataChange(chart.type, data),
                  })}
                </ChartPanel>
              </div>
            ))}
          </Responsive>
        )}
      </div>

      {}
      <PanelContextMenu
        isOpen={menuState !== null}
        anchorRect={menuState?.anchorRect ?? null}
        onClose={() => setMenuState(null)}
        onView={() => {
          if (menuState) {
            const chart = chartMap.get(menuState.type);
            if (chart) setSoloChart(chart);
          }
          setMenuState(null);
        }}
        onEdit={() => {
          if (menuState) {
            setSettingsChartType(menuState.type);
          }
          setMenuState(null);
        }}
      />

      {}
      {soloChart && (
        <SoloModeModal
          isOpen={true}
          title={getProfileTypeLabel(soloChart.type)}
          onClose={() => setSoloChart(null)}
        >
          <div className="h-full w-full">
            {renderChart(soloChart, { isFullScreen: true })}
          </div>
        </SoloModeModal>
      )}

      {}
      {settingsChartType && (
        <ChartSettingsDrawer
          isOpen={true}
          onClose={() => setSettingsChartType(null)}
          settings={getChartSettings(settingsChartType)}
          onSettingsChange={(patch) =>
            onChartSettingsChange(settingsChartType, patch)
          }
          title={`${getProfileTypeLabel(settingsChartType)} Settings`}
        />
      )}
    </div>
  );
});
