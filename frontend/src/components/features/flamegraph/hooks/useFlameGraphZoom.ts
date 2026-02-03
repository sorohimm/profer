import { useCallback, useState } from "react";
import type { FlameNode } from "@/api";
import type { FrameNode, ZoomEntry } from "../types";

export function useFlameGraphZoom(rootData: FlameNode | null) {
  const [zoomStack, setZoomStack] = useState<ZoomEntry[]>([]);

  const zoomNode =
    zoomStack.length > 0 ? zoomStack[zoomStack.length - 1].node : null;

  const displayData = zoomNode || rootData;

  const zoomIn = useCallback((frame: FrameNode) => {
    if (!frame.data.children || frame.data.children.length === 0) return;

    setZoomStack((prev) => [...prev, { node: frame.data, name: frame.name }]);
  }, []);

  const zoomTo = useCallback((index: number) => {
    if (index < 0) {
      setZoomStack([]);
    } else {
      setZoomStack((prev) => prev.slice(0, index + 1));
    }
  }, []);

  const resetZoom = useCallback(() => {
    setZoomStack([]);
  }, []);

  const breadcrumbs: Array<{ name: string; index: number }> = [
    { name: rootData?.name || "root", index: -1 },
    ...zoomStack.map((entry, idx) => ({ name: entry.name, index: idx })),
  ];

  const isZoomed = zoomStack.length > 0;

  return {
    zoomNode,
    displayData,
    zoomIn,
    zoomTo,
    resetZoom,
    breadcrumbs,
    isZoomed,
  };
}
