import { useCallback, useEffect, useRef } from "react";

interface UseChartResizeOptions {
  panelId: string;
  onResize?: () => void;
  debounceMs?: number;
}

export function useChartResize({
  panelId,
  onResize,
  debounceMs = 100,
}: UseChartResizeOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleResize = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      onResize?.();
    }, debounceMs);
  }, [onResize, debounceMs]);

  useEffect(() => {
    const handlePanelResize = (event: CustomEvent<{ panelId: string }>) => {
      if (event.detail.panelId === panelId) {
        handleResize();
      }
    };

    window.addEventListener(
      "dashboard-panel-resize",
      handlePanelResize as EventListener,
    );

    return () => {
      window.removeEventListener(
        "dashboard-panel-resize",
        handlePanelResize as EventListener,
      );
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [panelId, handleResize]);

  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver(() => {
      handleResize();
    });

    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
    };
  }, [handleResize]);

  return { containerRef };
}

export function useChartDimensions(panelId: string) {
  const dimensionsRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const { containerRef } = useChartResize({
    panelId,
    onResize: () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        dimensionsRef.current = {
          width: rect.width,
          height: rect.height,
        };
      }
    },
  });

  const getDimensions = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
      };
    }
    return dimensionsRef.current;
  }, [containerRef]);

  return { containerRef, getDimensions };
}
