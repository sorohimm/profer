export interface ChartSettings {
  showGaps: boolean;
  showArea: boolean;
  gapThreshold: number;
}

export interface GridLayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

export type GridLayouts = Record<string, GridLayoutItem[]>;

export interface DashboardSettings {
  targetId: string;
  gridLayouts?: GridLayouts;
  chartSettings?: Record<string, ChartSettings>;
  selectedMetrics?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSettingsUpdateRequest {
  gridLayouts?: GridLayouts;
  chartSettings?: Record<string, ChartSettings>;
  selectedMetrics?: Record<string, string>;
}
