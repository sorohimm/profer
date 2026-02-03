export interface DashboardLayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
  static?: boolean;
  isDraggable?: boolean;
  isResizable?: boolean;
}

export interface DashboardPanel {
  id: string;
  type: "chart" | "stats" | "custom";
  title: string;
  profileType?: string;
  targetId?: string;
  config?: Record<string, unknown>;
}

export interface DashboardConfig {
  id: string;
  name: string;
  panels: DashboardPanel[];
  layouts: {
    lg: DashboardLayoutItem[];
    md: DashboardLayoutItem[];
    sm: DashboardLayoutItem[];
    xs: DashboardLayoutItem[];
  };
  createdAt: number;
  updatedAt: number;
}

export interface DashboardState {
  isEditMode: boolean;
  selectedPanelId: string | null;
  soloPanelId: string | null;
}

export type PanelAction =
  | { type: "duplicate"; panelId: string }
  | { type: "remove"; panelId: string }
  | { type: "view"; panelId: string }
  | { type: "edit"; panelId: string };

export const BREAKPOINTS = {
  lg: 1200,
  md: 996,
  sm: 768,
  xs: 480,
} as const;

export const COLS = {
  lg: 12,
  md: 10,
  sm: 6,
  xs: 4,
} as const;

export const ROW_HEIGHT = 100;

export const DEFAULT_PANEL_SIZES: Record<
  string,
  { w: number; h: number; minW: number; minH: number }
> = {
  chart: { w: 4, h: 3, minW: 2, minH: 2 },
  stats: { w: 3, h: 2, minW: 2, minH: 1 },
  custom: { w: 4, h: 3, minW: 2, minH: 2 },
};

export function getDefaultPanelLayout(
  panelId: string,
  panelType: string,
  existingLayouts: DashboardLayoutItem[],
): DashboardLayoutItem {
  const size = DEFAULT_PANEL_SIZES[panelType] || DEFAULT_PANEL_SIZES.chart;

  const maxY = existingLayouts.reduce(
    (max, item) => Math.max(max, item.y + item.h),
    0,
  );

  return {
    i: panelId,
    x: 0,
    y: maxY,
    w: size.w,
    h: size.h,
    minW: size.minW,
    minH: size.minH,
  };
}
