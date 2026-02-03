import type { FlameNode } from "@/api";
import type {
  FrameNode,
  LayoutResult,
  WidthMode,
  FlameGraphConfig,
  FunctionMatch,
} from "../types";
import { DEFAULT_CONFIG } from "../types";

export function buildFrameTree(
  data: FlameNode,
  containerWidth: number,
  widthMode: WidthMode,
  config: FlameGraphConfig = DEFAULT_CONFIG,
): LayoutResult {
  if (!data || containerWidth <= 0) {
    return { frames: [], maxDepth: 0, root: null };
  }

  const rootValue = data.value;
  if (rootValue <= 0) {
    return { frames: [], maxDepth: 0, root: null };
  }

  const root = buildNodeRecursive(
    data,
    containerWidth,
    0,
    0,
    rootValue,
    containerWidth,
    widthMode,
    config,
    null,
  );
  const frames = flattenTree(root);
  const maxDepth = frames.reduce((max, f) => Math.max(max, f.depth), 0) + 1;

  return { frames, maxDepth, root };
}

function buildNodeRecursive(
  node: FlameNode,
  nodeWidth: number,
  x: number,
  depth: number,
  rootValue: number,
  containerWidth: number,
  widthMode: WidthMode,
  config: FlameGraphConfig,
  parentFrame: FrameNode | null,
): FrameNode {
  const frame: FrameNode = {
    id: node.id,
    name: node.name || "root",
    fullName: node.fullName || node.name || "root",
    package: node.package || "",
    value: node.value,
    self: node.self,
    selfPercent: node.selfPercent,
    valuePercent: node.valuePercent,
    depth,
    color: node.color || "",
    x,
    width: nodeWidth,
    children: [],
    parent: parentFrame,
    data: node,
  };

  if (!node.children || node.children.length === 0) {
    return frame;
  }

  // Sort children by value descending for consistent layout
  const sortedChildren = [...node.children].sort((a, b) => b.value - a.value);

  if (widthMode === "expanded") {
    const largestChild = sortedChildren.find((c) => c.value > 0);

    if (largestChild) {
      const childFrame = buildNodeRecursive(
        largestChild,
        nodeWidth,
        x,
        depth + 1,
        rootValue,
        containerWidth,
        widthMode,
        config,
        frame,
      );
      frame.children.push(childFrame);
    }
  } else {
    let childX = x;

    for (const child of sortedChildren) {
      if (child.value <= 0) continue;

      const childWidth = (child.value / rootValue) * containerWidth;

      if (childWidth < config.minWidthToRender) continue;

      const childFrame = buildNodeRecursive(
        child,
        childWidth,
        childX,
        depth + 1,
        rootValue,
        containerWidth,
        widthMode,
        config,
        frame,
      );
      frame.children.push(childFrame);
      childX += childWidth;
    }
  }

  return frame;
}

export function flattenTree(
  node: FrameNode,
  result: FrameNode[] = [],
): FrameNode[] {
  result.push(node);
  for (const child of node.children) {
    flattenTree(child, result);
  }
  return result;
}

export function searchFunctions(
  node: FlameNode,
  query: string,
  rootValue: number,
): FunctionMatch[] {
  if (query.length < 2) return [];

  const queryLower = query.toLowerCase();
  const results = new Map<string, FunctionMatch>();

  function traverse(n: FlameNode): void {
    if (
      n.name &&
      n.name !== "root" &&
      n.name.toLowerCase().includes(queryLower)
    ) {
      const existing = results.get(n.name);
      if (existing) {
        existing.value = Math.max(existing.value, n.value);
        existing.self += n.self;
        existing.count++;
      } else {
        results.set(n.name, {
          name: n.name,
          value: n.value,
          self: n.self,
          percent: (n.value / rootValue) * 100,
          selfPercent: (n.self / rootValue) * 100,
          count: 1,
        });
      }
    }
    n.children?.forEach(traverse);
  }

  traverse(node);

  return Array.from(results.values())
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 20);
}

export function truncateName(
  name: string,
  width: number,
  charWidth = 7,
): string {
  const maxChars = Math.floor((width - 8) / charWidth);
  if (maxChars <= 3) return "";
  if (name.length > maxChars) {
    return name.slice(0, maxChars - 1) + "\u2026";
  }
  return name;
}
