import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Chart, type ChartData } from "@/components/ui/Chart/Chart.tsx";
import { useChartResize } from "./hooks/useChartResize.ts";

interface ChartPanelContentProps {
  panelId: string;
  data: ChartData;
  onSelectPoint?: (id: string) => void;
  isFullScreen?: boolean;
}

const ChartPanelContentComponent: React.FC<ChartPanelContentProps> = ({
  panelId,
  data,
  onSelectPoint,
  isFullScreen = false,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 320, height: 200 });

  const updateDimensions = useCallback(() => {
    if (wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();

      const width = Math.max(rect.width - 16, 100);
      const height = Math.max(rect.height - 16, 80);

      setDimensions((prev) => {
        if (
          Math.abs(prev.width - width) > 5 ||
          Math.abs(prev.height - height) > 5
        ) {
          return { width, height };
        }
        return prev;
      });
    }
  }, []);

  useChartResize({
    panelId,
    onResize: updateDimensions,
    debounceMs: 50,
  });

  useEffect(() => {
    const timeout = setTimeout(updateDimensions, 50);
    return () => clearTimeout(timeout);
  }, [updateDimensions]);

  useEffect(() => {
    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, [updateDimensions]);

  const chartWidth = isFullScreen
    ? Math.max(dimensions.width, 800)
    : dimensions.width;
  const chartHeight = isFullScreen
    ? Math.max(dimensions.height, 400)
    : dimensions.height;

  return (
    <div
      ref={wrapperRef}
      className="w-full h-full flex items-center justify-center"
    >
      <Chart
        data={data}
        width={chartWidth}
        height={chartHeight}
        onSelectPoint={onSelectPoint}
        showHeader={false}
        showFooter={!isFullScreen}
        showGaps={true}
        showArea={true}
      />
    </div>
  );
};

export const ChartPanelContent = memo(ChartPanelContentComponent);

ChartPanelContent.displayName = "ChartPanelContent";
