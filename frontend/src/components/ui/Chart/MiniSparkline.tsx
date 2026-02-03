import React, { memo, useMemo } from "react";
import { buildTimeBasedLayout } from "@/lib/utils/chartUtils";

interface SparklinePoint {
  time: number;
  value: number;
}

interface MiniSparklineProps {
  data: SparklinePoint[];
  color: string;
  width?: number;
  height?: number;
}

const MiniSparklineComponent: React.FC<MiniSparklineProps> = ({
  data,
  color,
  width = 60,
  height = 20,
}) => {
  const chartData = useMemo(() => {
    if (data.length < 2) return null;

    const values = data.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const padding = 2;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;
    const baselineY = padding + chartHeight;

    const pointsWithY = data.map((p) => ({
      time: p.time,
      y: padding + chartHeight - ((p.value - min) / range) * chartHeight,
    }));

    const layout = buildTimeBasedLayout(
      pointsWithY,
      padding,
      chartWidth,
      baselineY,
      Infinity,
    );
    const lastCoord = layout.allPoints[layout.allPoints.length - 1];

    return {
      padding,
      chartHeight,
      baselineY,
      segments: layout.segments,
      lastCoord,
    };
  }, [data, width, height]);

  if (!chartData) {
    return <div style={{ width, height }} aria-hidden="true" />;
  }

  const gradientId = `mini-grad-${Math.random().toString(36).substr(2, 9)}`;

  return (
    <svg
      width={width}
      height={height}
      className="overflow-visible"
      role="img"
      aria-label="Sparkline trend"
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {chartData.segments.map((seg, i) => (
        <g key={i}>
          <polygon points={seg.areaPath} fill={`url(#${gradientId})`} />
          <polyline
            points={seg.linePath}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}
      <circle
        cx={chartData.lastCoord.x}
        cy={chartData.lastCoord.y}
        r={2}
        fill={color}
      />
    </svg>
  );
};

export const MiniSparkline = memo(MiniSparklineComponent);

MiniSparkline.displayName = "MiniSparkline";
