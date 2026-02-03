import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getProfileTypeColor,
  getProfileTypeLabel,
} from "@/lib/constants/profileTypes.ts";
import { PROFILE_TYPE_METRICS } from "@/lib/constants/profileMetrics.ts";
import { formatGapTime, formatGapDuration } from "@/lib/utils/formatters.ts";
import {
  buildTimeBasedLayout,
  findClosestPoint,
} from "@/lib/utils/chartUtils.ts";
import type { SparklineData } from "@/types/sparkline.ts";
import {
  ChartLegendStats,
  type HoverData,
} from "@/components/ui/Chart/ChartLegendStats.tsx";

export { PROFILE_TYPE_METRICS } from "@/lib/constants/profileMetrics.ts";

export interface ChartDisplayData {
  value: number;
  unit: string;
  time: number;
}

interface ResponsiveChartProps {
  data: SparklineData;
  color?: string;
  onSelectProfile: (profileId: string) => void;
  selectedMetric?: string;
  showGaps?: boolean;
  showArea?: boolean;
  gapThreshold?: number;
  compact?: boolean;

  hideHeader?: boolean;

  onDisplayDataChange?: (data: ChartDisplayData) => void;
}

const MIN_WIDTH = 150;
const MIN_HEIGHT = 60;
const COMPACT_HEIGHT_THRESHOLD = 120;
const VERY_COMPACT_HEIGHT_THRESHOLD = 80;

function calculateTargetGridLines(width: number): number {
  if (width < 200) return 2;
  if (width < 350) return 3;
  if (width < 500) return 4;
  if (width < 700) return 5;
  return Math.min(8, Math.floor(width / 100));
}

export const ResponsiveChart = memo(function ResponsiveChart({
  data,
  color: propColor,
  onSelectProfile,
  selectedMetric,
  showGaps = true,
  showArea = true,
  gapThreshold = 1.5,
  compact: propCompact,
  hideHeader = false,
  onDisplayDataChange,
}: ResponsiveChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const chartBodyRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({
    width: MIN_WIDTH,
    height: MIN_HEIGHT,
  });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredGap, setHoveredGap] = useState<number | null>(null);
  const [hoverData, setHoverData] = useState<HoverData | null>(null);
  const resizeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isResizing, setIsResizing] = useState(false);

  const color = propColor || getProfileTypeColor(data.type);
  const availableMetrics = PROFILE_TYPE_METRICS[data.type] || [];
  const effectiveMetric =
    selectedMetric ||
    (availableMetrics.length > 0 ? availableMetrics[0].key : null);

  const isCompact = propCompact ?? dimensions.height < COMPACT_HEIGHT_THRESHOLD;
  const isVeryCompact = dimensions.height < VERY_COMPACT_HEIGHT_THRESHOLD;

  useEffect(() => {
    const target = chartBodyRef.current || containerRef.current;
    if (!target) return;

    const rect = target.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setDimensions({
        width: Math.max(rect.width, MIN_WIDTH),
        height: Math.max(rect.height, MIN_HEIGHT),
      });
    }

    const observer = new ResizeObserver((entries) => {
      setIsResizing(true);

      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
      }

      resizeTimeoutRef.current = setTimeout(() => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            setDimensions({
              width: Math.max(width, MIN_WIDTH),
              height: Math.max(height, MIN_HEIGHT),
            });
          }
        }
        setIsResizing(false);
      }, 50);
    });

    observer.observe(target);

    return () => {
      observer.disconnect();
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
      }
    };
  }, []);

  const chartValues = useMemo(() => {
    if (!effectiveMetric) {
      return data.points.map((p) => ({ value: p.value, unit: p.unit }));
    }
    return data.points.map((p) => {
      const sv = p.sampleValues?.[effectiveMetric];
      if (sv) return { value: sv.value, unit: sv.unit };
      return { value: p.value, unit: p.unit };
    });
  }, [data.points, effectiveMetric]);

  const chartLayout = useMemo(() => {
    if (data.points.length < 2) return null;

    const { width, height } = dimensions;
    const values = chartValues.map((v) => v.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const paddingLeft = Math.max(4, Math.min(8, width * 0.02));
    const paddingRight = Math.max(8, Math.min(16, width * 0.04));
    const paddingTop = isVeryCompact ? 2 : isCompact ? 4 : 8;
    const paddingBottom = isVeryCompact ? 2 : isCompact ? 4 : 8;
    const labelSpace = isCompact ? 0 : 16;
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom - labelSpace;
    const baselineY = paddingTop + chartHeight;

    const pointsWithY = data.points.map((p, i) => ({
      time: p.time,
      y:
        paddingTop +
        chartHeight -
        ((chartValues[i].value - min) / range) * chartHeight,
    }));

    const effectiveThreshold = showGaps ? gapThreshold : Infinity;

    const targetGridLines = calculateTargetGridLines(width);
    const layout = buildTimeBasedLayout(
      pointsWithY,
      paddingLeft,
      chartWidth,
      baselineY,
      effectiveThreshold,
      targetGridLines,
    );

    const pointCoords = layout.allPoints.map((tp, i) => ({
      ...tp,
      point: data.points[i],
      chartValue: chartValues[i],
      index: i,
    }));

    const lastCoord = pointCoords[pointCoords.length - 1];

    return {
      width,
      height,
      paddingLeft,
      paddingTop,
      chartHeight,
      baselineY,
      pointCoords,
      segments: layout.segments,
      gridLines: isCompact ? [] : layout.gridLines,
      gaps: layout.gaps,
      lastCoord,
    };
  }, [
    data.points,
    chartValues,
    dimensions,
    showGaps,
    gapThreshold,
    isCompact,
    isVeryCompact,
  ]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current || !chartLayout) return;

      const svgRect = svgRef.current.getBoundingClientRect();
      const scaleX = chartLayout.width / svgRect.width;
      const mouseX = (e.clientX - svgRect.left) * scaleX;

      const result = findClosestPoint(
        chartLayout.pointCoords,
        mouseX,
        30 * scaleX,
      );
      if (result) {
        setHoveredIndex(result.index);
        const pointData = chartLayout.pointCoords[result.index];
        setHoverData({
          value: pointData.chartValue.value,
          unit: pointData.chartValue.unit,
          time: pointData.point.time,
        });
      } else {
        setHoveredIndex(null);
        setHoverData(null);
      }
    },
    [chartLayout],
  );

  const handleMouseLeave = useCallback(() => {
    setHoveredIndex(null);
    setHoveredGap(null);
    setHoverData(null);
  }, []);

  const handleClick = useCallback(() => {
    if (hoveredIndex !== null) {
      onSelectProfile(data.points[hoveredIndex].profileId);
    }
  }, [hoveredIndex, data.points, onSelectProfile]);

  const handleGapMouseEnter = useCallback(
    (_e: React.MouseEvent, gapIndex: number) => {
      setHoveredGap(gapIndex);
      setHoverData(null);
    },
    [],
  );

  const latestChartValue = chartValues[chartValues.length - 1] || {
    value: 0,
    unit: "bytes",
  };
  const latestTime = data.points[data.points.length - 1]?.time ?? Date.now();
  const hoveredPoint =
    hoveredIndex !== null && chartLayout
      ? chartLayout.pointCoords[hoveredIndex]
      : null;

  useEffect(() => {
    if (onDisplayDataChange) {
      onDisplayDataChange({
        value: hoverData ? hoverData.value : latestChartValue.value,
        unit: hoverData ? hoverData.unit : latestChartValue.unit,
        time: hoverData ? hoverData.time : latestTime,
      });
    }
  }, [hoverData, latestChartValue, latestTime, onDisplayDataChange]);

  if (!chartLayout) {
    return (
      <div
        ref={containerRef}
        className="responsive-chart-container responsive-chart-empty"
      >
        <span className="text-text-muted text-sm">Not enough data points</span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`responsive-chart-container ${isResizing ? "is-resizing" : ""}`}
    >
      {}
      {!hideHeader && (
        <div className="responsive-chart-header">
          <ChartLegendStats
            label={getProfileTypeLabel(data.type)}
            hoverData={hoverData}
            latestValue={latestChartValue.value}
            latestUnit={latestChartValue.unit}
            latestTime={latestTime}
            color={color}
            compact={isVeryCompact}
          />
          {!hoverData && !isVeryCompact && data.trend !== "stable" && (
            <span
              className={`responsive-chart-trend ${
                data.trend === "up" ? "trend-up" : "trend-down"
              }`}
            >
              {data.trend === "up" ? "↑" : "↓"}
            </span>
          )}
        </div>
      )}

      {}
      <div ref={chartBodyRef} className="responsive-chart-body">
        <svg
          ref={svgRef}
          className="responsive-chart-svg"
          viewBox={`0 0 ${chartLayout.width} ${chartLayout.height}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
          role="img"
          aria-label={`${getProfileTypeLabel(data.type)} trend with ${data.points.length} data points`}
        >
          <defs>
            <linearGradient
              id={`gradient-responsive-${data.type}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={color} stopOpacity="0.3" />
              <stop offset="100%" stopColor={color} stopOpacity="0.05" />
            </linearGradient>
          </defs>

          {}
          {chartLayout.gridLines.map((gl, i) => (
            <g key={`grid-${i}`}>
              <line
                x1={gl.x}
                y1={chartLayout.paddingTop}
                x2={gl.x}
                y2={chartLayout.baselineY}
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.08"
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={gl.x}
                y={chartLayout.baselineY + 12}
                textAnchor="middle"
                fill="currentColor"
                opacity="0.3"
                fontSize="9"
                fontFamily="monospace"
              >
                {gl.label}
              </text>
            </g>
          ))}

          {}
          {chartLayout.segments.map((seg, i) => (
            <g key={`seg-${i}`}>
              {showArea && (
                <polygon
                  points={seg.areaPath}
                  fill={`url(#gradient-responsive-${data.type})`}
                />
              )}
              <polyline
                points={seg.linePath}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}

          {}
          {showGaps &&
            chartLayout.gaps.map((gap, i) => (
              <rect
                key={`gap-${i}`}
                x={gap.startX}
                y={chartLayout.baselineY - 3}
                width={Math.max(2, gap.endX - gap.startX)}
                height={3}
                fill="#ef4444"
                opacity={hoveredGap === i ? 0.6 : 0.3}
                rx={1.5}
                className="cursor-pointer"
                onMouseEnter={(e) => handleGapMouseEnter(e, i)}
                onMouseLeave={() => setHoveredGap(null)}
              />
            ))}

          {}
          <circle
            cx={chartLayout.lastCoord.x}
            cy={chartLayout.lastCoord.y}
            r={4}
            fill={color}
            vectorEffect="non-scaling-stroke"
          />

          {}
          {hoveredPoint && (
            <>
              <line
                x1={hoveredPoint.x}
                y1={chartLayout.paddingTop}
                x2={hoveredPoint.x}
                y2={chartLayout.baselineY}
                stroke={color}
                strokeWidth="1"
                strokeDasharray="3,3"
                opacity="0.5"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={hoveredPoint.x}
                cy={hoveredPoint.y}
                r="6"
                fill={color}
                stroke="white"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>

        {}
        {hoveredGap !== null && chartLayout.gaps[hoveredGap] && !isResizing && (
          <div className="responsive-chart-gap-indicator">
            <span className="responsive-chart-gap-label">No Data</span>
            <span className="responsive-chart-gap-time">
              {formatGapTime(chartLayout.gaps[hoveredGap].startTime)} —{" "}
              {formatGapTime(chartLayout.gaps[hoveredGap].endTime)}
            </span>
            <span className="responsive-chart-gap-duration">
              (
              {formatGapDuration(
                chartLayout.gaps[hoveredGap].endTime -
                  chartLayout.gaps[hoveredGap].startTime,
              )}
              )
            </span>
          </div>
        )}
      </div>
    </div>
  );
});
