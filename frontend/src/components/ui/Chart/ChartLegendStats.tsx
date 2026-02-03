import { memo } from "react";
import {
  formatRelativeTime,
  formatSparklineValue,
} from "@/lib/utils/formatters";

export interface HoverData {
  value: number;
  unit: string;
  time: number;
}

interface ChartLegendStatsProps {
  label: string;

  hoverData: HoverData | null;

  latestValue: number;
  latestUnit: string;
  latestTime: number;

  color?: string;

  compact?: boolean;
}

const ACCENT_COLOR = "#63ffbc";

export const ChartLegendStats = memo(function ChartLegendStats({
  label,
  hoverData,
  latestValue,
  latestUnit,
  latestTime,
  color = ACCENT_COLOR,
  compact = false,
}: ChartLegendStatsProps) {
  const displayValue = hoverData ? hoverData.value : latestValue;
  const displayUnit = hoverData ? hoverData.unit : latestUnit;
  const displayTime = hoverData ? hoverData.time : latestTime;

  return (
    <div className="chart-legend-stats">
      {}
      <span className="chart-legend-stats-label">{label}</span>
      <span className="chart-legend-stats-separator">:</span>

      {}
      <span className="chart-legend-stats-value" style={{ color }}>
        {formatSparklineValue(displayValue, displayUnit)}
      </span>

      {!compact && (
        <>
          <span className="chart-legend-stats-divider">|</span>

          {}
          <span className="chart-legend-stats-time-container">
            <span className="chart-legend-stats-time">
              {formatRelativeTime(displayTime)}
            </span>
          </span>
        </>
      )}
    </div>
  );
});
