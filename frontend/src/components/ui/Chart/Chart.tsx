import React, { memo, useCallback, useMemo, useRef, useState } from "react";
import { formatGapTime, formatGapDuration } from "@/lib/utils/formatters";
import {
  getProfileTypeColor,
  getProfileTypeLabel,
} from "@/lib/constants/profileTypes";
import {
  buildTimeBasedLayout,
  findClosestPoint,
  type TimePoint,
} from "@/lib/utils/chartUtils";
import { ChartLegendStats, type HoverData } from "./ChartLegendStats";

export interface ChartDataPoint {
  time: number;
  value: number;
  unit: string;
  id: string;
}

export interface ChartData {
  type: string;
  points: ChartDataPoint[];
  trend: "up" | "down" | "stable";
}

interface ChartProps {
  data: ChartData;
  width?: number;
  height?: number;
  onSelectPoint?: (id: string) => void;
  showHeader?: boolean;
  showFooter?: boolean;
  showGaps?: boolean;
  showArea?: boolean;
  gapThreshold?: number;
}

interface PointCoord extends TimePoint {
  point: ChartDataPoint;
  index: number;
}

const ChartComponent: React.FC<ChartProps> = ({
  data,
  width = 320,
  height = 120,
  onSelectPoint,
  showHeader = true,
  showFooter = true,
  showGaps = true,
  showArea = true,
  gapThreshold = 1.5,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredGap, setHoveredGap] = useState<number | null>(null);
  const [hoverData, setHoverData] = useState<HoverData | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const color = getProfileTypeColor(data.type);
  const latestValue = data.points[data.points.length - 1]?.value ?? 0;
  const latestUnit = data.points[data.points.length - 1]?.unit ?? "bytes";

  const chartLayout = useMemo(() => {
    if (data.points.length < 2) return null;

    const values = data.points.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const paddingLeft = 8;
    const paddingRight = 16;
    const paddingY = 8;
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingY * 2;
    const baselineY = paddingY + chartHeight;

    const pointsWithY = data.points.map((p) => ({
      time: p.time,
      y: paddingY + chartHeight - ((p.value - min) / range) * chartHeight,
    }));

    const effectiveThreshold = showGaps ? gapThreshold : Infinity;
    const layout = buildTimeBasedLayout(
      pointsWithY,
      paddingLeft,
      chartWidth,
      baselineY,
      effectiveThreshold,
    );

    const pointCoords: PointCoord[] = layout.allPoints.map((tp, i) => ({
      ...tp,
      point: data.points[i],
      index: i,
    }));

    const lastCoord = pointCoords[pointCoords.length - 1];

    return {
      paddingLeft,
      paddingY,
      chartHeight,
      baselineY,
      pointCoords,
      segments: layout.segments,
      gridLines: layout.gridLines,
      gaps: layout.gaps,
      lastCoord,
    };
  }, [data.points, width, height, showGaps, gapThreshold]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current || !chartLayout) return;

      const rect = svgRef.current.getBoundingClientRect();
      const scaleX = width / rect.width;
      const mouseX = (e.clientX - rect.left) * scaleX;

      const result = findClosestPoint(
        chartLayout.pointCoords,
        mouseX,
        30 * scaleX,
      );
      if (result) {
        setHoveredIndex(result.index);
        const point = data.points[result.index];
        setHoverData({
          value: point.value,
          unit: point.unit,
          time: point.time,
        });
      } else {
        setHoveredIndex(null);
        setHoverData(null);
      }
    },
    [chartLayout, width, data.points],
  );

  const handleMouseLeave = useCallback(() => {
    setHoveredIndex(null);
    setHoveredGap(null);
    setHoverData(null);
  }, []);

  const handleClick = useCallback(() => {
    if (hoveredIndex !== null && onSelectPoint) {
      onSelectPoint(data.points[hoveredIndex].id);
    }
  }, [hoveredIndex, data.points, onSelectPoint]);

  const hoveredPoint =
    hoveredIndex !== null && chartLayout
      ? chartLayout.pointCoords[hoveredIndex]
      : null;

  if (data.points.length < 2) {
    return (
      <div
        className="chart-tile"
        role="figure"
        aria-label={`${getProfileTypeLabel(data.type)} chart`}
      >
        {showHeader && (
          <div className="chart-tile-header">
            <span className={`badge badge-${data.type}`}>
              {getProfileTypeLabel(data.type)}
            </span>
            <span className="text-sm text-text-muted">No data</span>
          </div>
        )}
        <div className="chart-tile-empty" aria-label="Not enough data points">
          <span className="text-text-muted">Not enough data points</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="chart-tile"
      role="figure"
      aria-label={`${getProfileTypeLabel(data.type)} chart`}
    >
      {showHeader && (
        <div className="chart-tile-header">
          <ChartLegendStats
            label={getProfileTypeLabel(data.type)}
            hoverData={hoverData}
            latestValue={latestValue}
            latestUnit={latestUnit}
            latestTime={data.points[data.points.length - 1]?.time ?? Date.now()}
            color={color}
          />
          {!hoverData && data.trend !== "stable" && (
            <span
              className={`text-sm font-mono ${
                data.trend === "up" ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              {data.trend === "up" ? "↑" : "↓"}
            </span>
          )}
        </div>
      )}

      <div className="chart-tile-body relative">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          className="overflow-visible cursor-pointer w-full"
          style={{ maxWidth: "100%" }}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
          role="img"
          aria-label={`${getProfileTypeLabel(data.type)} trend chart with ${data.points.length} data points`}
        >
          <defs>
            <linearGradient
              id={`gradient-${data.type}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={color} stopOpacity="0.3" />
              <stop offset="100%" stopColor={color} stopOpacity="0.05" />
            </linearGradient>
          </defs>

          {chartLayout && (
            <>
              {}
              {chartLayout.gridLines.map((gl, i) => (
                <g key={`grid-${i}`}>
                  <line
                    x1={gl.x}
                    y1={chartLayout.paddingY}
                    x2={gl.x}
                    y2={chartLayout.baselineY}
                    stroke="currentColor"
                    strokeWidth="1"
                    opacity="0.08"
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
                      fill={`url(#gradient-${data.type})`}
                    />
                  )}
                  <polyline
                    points={seg.linePath}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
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
                    onMouseEnter={() => {
                      setHoveredGap(i);
                      setHoverData(null);
                    }}
                    onMouseLeave={() => setHoveredGap(null)}
                  />
                ))}

              <circle
                cx={chartLayout.lastCoord.x}
                cy={chartLayout.lastCoord.y}
                r={4}
                fill={color}
              />

              {hoveredPoint && (
                <>
                  <line
                    x1={hoveredPoint.x}
                    y1={chartLayout.paddingY}
                    x2={hoveredPoint.x}
                    y2={chartLayout.baselineY}
                    stroke={color}
                    strokeWidth="1"
                    strokeDasharray="3,3"
                    opacity="0.5"
                  />
                  <circle
                    cx={hoveredPoint.x}
                    cy={hoveredPoint.y}
                    r="6"
                    fill={color}
                    stroke="white"
                    strokeWidth="2"
                  />
                </>
              )}
            </>
          )}
        </svg>

        {}
        {hoveredGap !== null && chartLayout?.gaps[hoveredGap] && (
          <div className="chart-gap-indicator">
            <span className="chart-gap-label">No Data</span>
            <span className="chart-gap-time">
              {formatGapTime(chartLayout.gaps[hoveredGap].startTime)} —{" "}
              {formatGapTime(chartLayout.gaps[hoveredGap].endTime)}
            </span>
            <span className="chart-gap-duration">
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

      {showFooter && (
        <div className="chart-tile-footer">
          <span className="text-xs text-text-muted">
            {data.points.length} samples
          </span>
        </div>
      )}
    </div>
  );
};

export const Chart = memo(ChartComponent);

Chart.displayName = "Chart";
