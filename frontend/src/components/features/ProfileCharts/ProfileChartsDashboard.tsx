import { useCallback, useMemo, type ReactNode } from "react";
import {
  Responsive,
  useContainerWidth,
  type Layout,
  type ResponsiveLayouts,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";

import { DashboardProvider, useDashboard } from "./DashboardContext.tsx";
import { DashboardPanel } from "./DashboardPanel.tsx";
import { SoloModeModal } from "./SoloModeModal.tsx";
import { useDashboardLayout } from "./hooks/useDashboardLayout.ts";
import {
  BREAKPOINTS,
  COLS,
  ROW_HEIGHT,
  type DashboardConfig,
  type DashboardLayoutItem,
  type DashboardPanel as DashboardPanelType,
} from "@/types/dashboard.ts";
import {
  EditIcon,
  GridIcon,
  LayoutDashboardIcon,
  LockIcon,
  PlusIcon,
  RefreshIcon,
  UnlockIcon,
} from "@/components/ui/icons";

interface ProfileChartsDashboardProps {
  dashboardId: string;
  initialPanels?: DashboardPanelType[];
  renderPanel: (panel: DashboardPanelType, isFullScreen?: boolean) => ReactNode;
  onAddPanel?: () => void;
  saveToApi?: (config: DashboardConfig) => Promise<void>;
}

function DashboardContent({
  dashboardId,
  initialPanels = [],
  renderPanel,
  onAddPanel,
  saveToApi,
}: ProfileChartsDashboardProps) {
  const {
    isEditMode,
    soloPanelId,
    setSoloPanel,
    toggleEditMode,
    setSelectedPanel,
  } = useDashboard();
  const { width, containerRef } = useContainerWidth();

  const {
    config,
    updateLayouts,
    removePanel,
    duplicatePanel,
    resetLayout,
    isSaving,
  } = useDashboardLayout({
    dashboardId,
    initialPanels,
    saveToApi,
  });

  const handleLayoutChange = useCallback(
    (_currentLayout: Layout, allLayouts: ResponsiveLayouts<string>) => {
      const convertedLayouts: Record<string, DashboardLayoutItem[]> = {};
      for (const [key, layout] of Object.entries(allLayouts)) {
        if (layout) {
          convertedLayouts[key] = layout.map((item) => ({
            i: item.i,
            x: item.x,
            y: item.y,
            w: item.w,
            h: item.h,
            minW: item.minW,
            minH: item.minH,
            maxW: item.maxW,
            maxH: item.maxH,
            static: item.static,
            isDraggable: item.isDraggable,
            isResizable: item.isResizable,
          }));
        }
      }
      updateLayouts(convertedLayouts);
    },
    [updateLayouts],
  );

  void duplicatePanel;
  void removePanel;

  const handleBackgroundClick = useCallback(() => {
    setSelectedPanel(null);
  }, [setSelectedPanel]);

  const soloPanel = useMemo(() => {
    if (!soloPanelId) return null;
    return config.panels.find((p) => p.id === soloPanelId);
  }, [soloPanelId, config.panels]);

  const dragConfig = useMemo(
    () => ({
      enabled: isEditMode,
      handle: ".drag-handle",
    }),
    [isEditMode],
  );

  const resizeConfig = useMemo(
    () => ({
      enabled: isEditMode,
    }),
    [isEditMode],
  );

  if (config.panels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4">
        <div className="w-16 h-16 rounded-2xl bg-accent-primary/10 flex items-center justify-center mb-6">
          <LayoutDashboardIcon size={32} className="text-accent-primary" />
        </div>
        <h3 className="text-xl font-semibold text-text-primary mb-2">
          No panels added yet
        </h3>
        <p className="text-text-muted text-center max-w-md mb-6">
          Add profile charts to your dashboard to visualize and monitor your
          application&apos;s performance metrics.
        </p>
        {onAddPanel && (
          <button onClick={onAddPanel} className="btn btn-primary">
            <PlusIcon size={16} />
            <span>Add Library Panel</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="profile-charts-dashboard" onClick={handleBackgroundClick}>
      {}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-text-primary">
            Profile Charts
          </h2>
          {isSaving && (
            <span className="text-xs text-text-muted flex items-center gap-1">
              <RefreshIcon size={12} className="animate-spin" />
              Saving...
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {}
          {onAddPanel && (
            <button onClick={onAddPanel} className="btn btn-secondary btn-sm">
              <PlusIcon size={14} />
              <span>Add Panel</span>
            </button>
          )}

          {}
          {isEditMode && (
            <button
              onClick={resetLayout}
              className="btn btn-ghost btn-sm"
              title="Reset to default layout"
            >
              <GridIcon size={14} />
            </button>
          )}

          {}
          <button
            onClick={toggleEditMode}
            className={`btn btn-sm ${isEditMode ? "btn-primary" : "btn-secondary"}`}
            title={isEditMode ? "Exit Edit Mode" : "Enter Edit Mode"}
          >
            {isEditMode ? (
              <>
                <LockIcon size={14} />
                <span>Lock Dashboard</span>
              </>
            ) : (
              <>
                <UnlockIcon size={14} />
                <span>Edit Dashboard</span>
              </>
            )}
          </button>
        </div>
      </div>

      {}
      {isEditMode && (
        <div className="mb-4 px-4 py-2 rounded-lg bg-accent-primary/10 border border-accent-primary/20 flex items-center gap-2">
          <EditIcon size={14} className="text-accent-primary" />
          <span className="text-sm text-accent-primary">
            Edit mode enabled - drag panels to rearrange, resize from corners
          </span>
        </div>
      )}

      {}
      <div
        ref={containerRef as React.RefObject<HTMLDivElement>}
        className={`dashboard-grid ${isEditMode ? "edit-mode" : ""}`}
      >
        {width > 0 && (
          <Responsive
            className="layout"
            width={width}
            layouts={config.layouts}
            breakpoints={BREAKPOINTS}
            cols={COLS}
            rowHeight={ROW_HEIGHT}
            margin={[16, 16] as const}
            containerPadding={[0, 0] as const}
            dragConfig={dragConfig}
            resizeConfig={resizeConfig}
            onLayoutChange={handleLayoutChange}
          >
            {config.panels.map((panel) => (
              <div key={panel.id} className="dashboard-panel-wrapper">
                <DashboardPanel panel={panel}>
                  {renderPanel(panel)}
                </DashboardPanel>
              </div>
            ))}
          </Responsive>
        )}
      </div>

      {}
      {soloPanel && (
        <SoloModeModal
          isOpen={true}
          title={soloPanel.title}
          onClose={() => setSoloPanel(null)}
        >
          {renderPanel(soloPanel, true)}
        </SoloModeModal>
      )}
    </div>
  );
}

export function ProfileChartsDashboard(props: ProfileChartsDashboardProps) {
  return (
    <DashboardProvider>
      <DashboardContent {...props} />
    </DashboardProvider>
  );
}
