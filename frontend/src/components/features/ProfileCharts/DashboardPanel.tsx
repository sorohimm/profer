import React, {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DragHandleIcon, DotsVerticalIcon } from "@/components/ui/icons";
import { PanelContextMenu } from "./PanelContextMenu.tsx";
import { useDashboard } from "./DashboardContext.tsx";
import type { DashboardPanel as DashboardPanelType } from "@/types/dashboard.ts";

interface DashboardPanelProps {
  panel: DashboardPanelType;
  children: ReactNode;
  onEdit?: () => void;
}

interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

const DashboardPanelComponent: React.FC<DashboardPanelProps> = ({
  panel,
  children,
  onEdit,
}) => {
  const { isEditMode, selectedPanelId, setSelectedPanel, setSoloPanel } =
    useDashboard();
  const [menuAnchor, setMenuAnchor] = useState<AnchorRect | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  const isSelected = selectedPanelId === panel.id;
  const isMenuOpen = menuAnchor !== null;

  const handlePanelClick = useCallback(
    (e: React.MouseEvent) => {
      if (!isEditMode) return;
      e.stopPropagation();
      setSelectedPanel(isSelected ? null : panel.id);
    },
    [isEditMode, isSelected, panel.id, setSelectedPanel],
  );

  const handleMenuClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (isMenuOpen) {
        setMenuAnchor(null);
      } else {
        const rect = e.currentTarget.getBoundingClientRect();
        setMenuAnchor({
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        });
      }
    },
    [isMenuOpen],
  );

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();

    setMenuAnchor({
      top: e.clientY,
      left: e.clientX,
      right: e.clientX,
      bottom: e.clientY,
      width: 0,
      height: 0,
    });
  }, []);

  const handleCloseMenu = useCallback(() => {
    setMenuAnchor(null);
  }, []);

  const handleView = useCallback(() => {
    setSoloPanel(panel.id);
  }, [panel.id, setSoloPanel]);

  useEffect(() => {
    if (!panelRef.current) return;

    resizeObserverRef.current = new ResizeObserver(() => {
      window.dispatchEvent(
        new CustomEvent("dashboard-panel-resize", {
          detail: { panelId: panel.id },
        }),
      );
    });

    resizeObserverRef.current.observe(panelRef.current);

    return () => {
      resizeObserverRef.current?.disconnect();
    };
  }, [panel.id]);

  return (
    <>
      <div
        ref={panelRef}
        className={`
                    dashboard-panel group h-full flex flex-col rounded-lg overflow-hidden
                    bg-linear-surface border transition-all duration-200
                    ${
                      isEditMode
                        ? isSelected
                          ? "border-accent-primary shadow-lg shadow-accent-primary/10"
                          : "border-linear-border-hover hover:border-accent-primary/50"
                        : "border-linear-border hover:border-linear-border-hover"
                    }
                `}
        onClick={handlePanelClick}
        onContextMenu={handleContextMenu}
      >
        {}
        <div
          className={`
                    flex items-center gap-2 px-3 py-2 border-b border-linear-border
                    ${isEditMode ? "bg-linear-surface-elevated" : "bg-transparent"}
                `}
        >
          {}
          {isEditMode && (
            <div
              className="drag-handle cursor-grab active:cursor-grabbing p-1 -ml-1 rounded hover:bg-linear-surface-hover text-text-muted hover:text-text-secondary transition-colors"
              title="Drag to move"
            >
              <DragHandleIcon size={16} />
            </div>
          )}

          {}
          <h3 className="flex-1 text-sm font-medium text-text-primary truncate">
            {panel.title}
          </h3>

          {}
          {panel.profileType && (
            <span className={`badge badge-${panel.profileType} text-2xs`}>
              {panel.profileType}
            </span>
          )}

          {}
          <button
            className={`chart-menu-trigger ${isMenuOpen ? "active" : ""}`}
            onClick={handleMenuClick}
            title="Panel options"
          >
            <DotsVerticalIcon size={16} />
          </button>
        </div>

        {}
        <div className="flex-1 overflow-hidden p-3">{children}</div>

        {}
        {isEditMode && (
          <div className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize opacity-0 group-hover:opacity-100 transition-opacity">
            <svg
              className="w-full h-full text-text-muted"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path
                d="M11 11v4h4v-4h-4zm-2 0H5v4h4v-4zm6-2V5h-4v4h4zM9 5H5v4h4V5z"
                opacity="0.3"
              />
            </svg>
          </div>
        )}
      </div>

      {}
      <PanelContextMenu
        isOpen={isMenuOpen}
        anchorRect={menuAnchor}
        onClose={handleCloseMenu}
        onView={handleView}
        onEdit={onEdit}
      />
    </>
  );
};

export const DashboardPanel = memo(DashboardPanelComponent);

DashboardPanel.displayName = "DashboardPanel";
