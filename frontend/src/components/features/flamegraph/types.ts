import type { FlameNode, TopFunctionEntry } from "@/api";

export type ViewMode = "flame" | "icicle" | "sandwich";

export type WidthMode = "proportional" | "expanded";

export type ColorScheme = "percentage" | "package" | "self-time" | "diff";

export interface FrameNode {
  id: string;
  name: string;
  fullName: string;
  package: string;
  value: number;
  self: number;
  selfPercent: number;
  valuePercent: number;
  depth: number;
  color: string;
  x: number;
  width: number;
  children: FrameNode[];
  parent: FrameNode | null;
  data: FlameNode;
}

export interface FrameColors {
  bg: string;
  text: string;
  stroke: string;
}

export interface FunctionMatch {
  name: string;
  value: number;
  self: number;
  percent: number;
  selfPercent: number;
  count: number;
}

export interface ZoomEntry {
  node: FlameNode;
  name: string;
}

export interface TooltipState {
  frame: FrameNode;
  clientX: number;
  clientY: number;
}

export interface ContextMenuState {
  frame: FrameNode;
  x: number;
  y: number;
}

export type TopFunction = TopFunctionEntry;

export interface LayoutResult {
  frames: FrameNode[];
  maxDepth: number;
  root: FrameNode | null;
}

export interface PackageColorMap {
  [prefix: string]: string;
}

export interface FlameGraphConfig {
  viewMode: ViewMode;
  widthMode: WidthMode;
  colorScheme: ColorScheme;
  cellHeight: number;
  minWidthForText: number;
  minWidthToRender: number;
  minVisibleWidth: number;
}

export const DEFAULT_CONFIG: FlameGraphConfig = {
  viewMode: "flame",
  widthMode: "proportional",
  colorScheme: "percentage",
  cellHeight: 24,
  minWidthForText: 40,
  minWidthToRender: 1,
  minVisibleWidth: 3,
};
