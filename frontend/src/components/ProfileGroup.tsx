import React, { useEffect, useMemo, useState } from "react";
import {
  type ChartSeries,
  type Profile,
  profilesApi,
  type SampleValue,
  type Target,
} from "@/api";
import {
  formatBytes,
  formatValueWithUnit,
  profileTypeColors,
  profileTypeLabels,
} from "@/lib/utils/formatters";
import { ChevronRightIcon } from "@/components/ui/icons";

const PROFILE_TYPE_METRICS: Record<string, { key: string; label: string }[]> = {
  heap: [
    { key: "inuse_space", label: "In-use Memory" },
    { key: "inuse_objects", label: "In-use Objects" },
    { key: "alloc_space", label: "Alloc Memory" },
    { key: "alloc_objects", label: "Alloc Objects" },
  ],
  allocs: [
    { key: "alloc_space", label: "Alloc Memory" },
    { key: "alloc_objects", label: "Alloc Objects" },
  ],
  profile: [
    { key: "samples", label: "CPU Samples" },
    { key: "cpu", label: "CPU Time" },
  ],
  goroutine: [{ key: "count", label: "Count" }],
  block: [
    { key: "delay", label: "Wait Time" },
    { key: "contentions", label: "Contentions" },
  ],
  mutex: [
    { key: "delay", label: "Wait Time" },
    { key: "contentions", label: "Contentions" },
  ],
};

interface ProfileGroupProps {
  target: Target;
  profiles: Profile[];
  averageSize: number;
  selectedForCompare: string[];
  onToggleCompare: (id: string) => void;
  onSelectProfile: (profile: Profile) => void;
  defaultExpanded?: boolean;
}

interface SparklinePoint {
  time: number;
  value: number;
  unit: string;
  profileId: string;
  sampleValues?: Record<string, SampleValue>;
}

interface SparklineData {
  type: string;
  points: SparklinePoint[];
  latest: number;
  latestUnit: string;
  trend: "up" | "down" | "stable";
}

interface SparklineProps {
  data: SparklineData;
  color: string;
  expanded?: boolean;
  onSelectProfile?: (profileId: string) => void;
  selectedMetric?: string;
  onMetricChange?: (metric: string) => void;
}

function formatSparklineTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - timestamp;
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return "Just now";

  if (minutes < 60) return `${minutes}m ago`;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatSparklineValue(value: number, unit: string): string {
  if (unit === "count" || unit === "") {
    if (value >= 1000000) return (value / 1000000).toFixed(1) + "M";
    if (value >= 1000) return (value / 1000).toFixed(1) + "k";
    return value.toString();
  }

  if (unit === "nanoseconds") {
    if (value >= 1000000000) return (value / 1000000000).toFixed(2) + "s";
    if (value >= 1000000) return (value / 1000000).toFixed(1) + "ms";
    if (value >= 1000) return (value / 1000).toFixed(1) + "\u00b5s";
    return value + "ns";
  }

  if (unit === "bytes") {
    if (value < 1024) return value + " B";
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
    if (value < 1024 * 1024 * 1024)
      return (value / (1024 * 1024)).toFixed(2) + " MB";
    return (value / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  }

  return formatValueWithUnit(value, unit);
}

function Sparkline({
  data,
  color,
  expanded = false,
  onSelectProfile,
  selectedMetric,
  onMetricChange,
}: SparklineProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  const svgRef = React.useRef<SVGSVGElement>(null);

  const width = expanded ? 280 : 80;
  const height = expanded ? 60 : 24;
  const availableMetrics = PROFILE_TYPE_METRICS[data.type] || [];

  const effectiveMetric =
    selectedMetric ||
    (availableMetrics.length > 0 ? availableMetrics[0].key : null);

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

  if (data.points.length < 2) {
    return (
      <div className="flex items-center gap-1.5">
        <span className={`badge badge-${data.type} text-2xs`}>
          {profileTypeLabels[data.type]}
        </span>
        <span className="text-2xs text-text-muted font-mono">--</span>
      </div>
    );
  }

  const values = chartValues.map((v) => v.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const padding = expanded ? 4 : 2;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  const pointCoords = data.points.map((p, i) => ({
    x: padding + (i / (data.points.length - 1)) * chartWidth,
    y:
      padding +
      chartHeight -
      ((chartValues[i].value - min) / range) * chartHeight,
    point: p,
    chartValue: chartValues[i],
    index: i,
  }));

  const pathPoints = pointCoords.map((p) => `${p.x},${p.y}`).join(" ");
  const lastCoord = pointCoords[pointCoords.length - 1];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current || !expanded) return;

    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    let closestIdx = 0;
    let closestDist = Infinity;

    for (let i = 0; i < pointCoords.length; i++) {
      const dist = Math.abs(pointCoords[i].x - mouseX);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }

    if (closestDist < 20) {
      setHoveredIndex(closestIdx);
      setTooltipPos({ x: e.clientX, y: e.clientY });
    } else {
      setHoveredIndex(null);
      setTooltipPos(null);
    }
  };

  const handleMouseLeave = () => {
    setHoveredIndex(null);
    setTooltipPos(null);
  };

  const handleClick = () => {
    if (hoveredIndex !== null && onSelectProfile) {
      onSelectProfile(data.points[hoveredIndex].profileId);
    }
  };

  const hoveredPoint = hoveredIndex !== null ? pointCoords[hoveredIndex] : null;

  return (
    <div className={`sparkline-wrapper ${expanded ? "expanded" : ""}`}>
      <div className="sparkline-header">
        <span
          className={`badge badge-${data.type} ${expanded ? "text-xs" : "text-2xs"}`}
        >
          {profileTypeLabels[data.type]}
        </span>
        {}
        {availableMetrics.length > 1 && onMetricChange && (
          <select
            className="metric-selector"
            value={selectedMetric || availableMetrics[0]?.key || ""}
            onChange={(e) => onMetricChange(e.target.value)}
            onClick={(e) => e.stopPropagation()}
          >
            {availableMetrics.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="relative">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          className={`overflow-visible ${expanded ? "cursor-crosshair" : ""}`}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
        >
          <defs>
            <linearGradient
              id={`gradient-${data.type}-${expanded ? "exp" : "col"}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={color} stopOpacity="0.3" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {}
          <polygon
            points={`${padding},${padding + chartHeight} ${pathPoints} ${lastCoord.x},${padding + chartHeight}`}
            fill={`url(#gradient-${data.type}-${expanded ? "exp" : "col"})`}
          />
          {}
          <polyline
            points={pathPoints}
            fill="none"
            stroke={color}
            strokeWidth={expanded ? 2 : 1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {}
          <circle
            cx={lastCoord.x}
            cy={lastCoord.y}
            r={expanded ? 4 : 2.5}
            fill={color}
          />

          {}
          {expanded && hoveredPoint && (
            <>
              {}
              <line
                x1={hoveredPoint.x}
                y1={padding}
                x2={hoveredPoint.x}
                y2={padding + chartHeight}
                stroke={color}
                strokeWidth="1"
                strokeDasharray="3,3"
                opacity="0.5"
              />
              {}
              <circle
                cx={hoveredPoint.x}
                cy={hoveredPoint.y}
                r="5"
                fill={color}
                stroke="white"
                strokeWidth="2"
                className="cursor-pointer"
              />
            </>
          )}
        </svg>

        {}
        {expanded &&
          hoveredPoint &&
          tooltipPos &&
          svgRef.current &&
          (() => {
            const rect = svgRef.current.getBoundingClientRect();
            const pointScreenX = rect.left + hoveredPoint.x;
            const pointScreenY = rect.top + hoveredPoint.y;
            return (
              <div
                className="sparkline-tooltip"
                style={{
                  position: "fixed",
                  left: pointScreenX,
                  top: pointScreenY - 8,
                  transform: "translate(-50%, -100%)",
                }}
              >
                <div className="sparkline-tooltip-time">
                  {formatSparklineTime(hoveredPoint.point.time)}
                </div>
                <div className="sparkline-tooltip-value" style={{ color }}>
                  {formatSparklineValue(
                    hoveredPoint.chartValue.value,
                    hoveredPoint.chartValue.unit,
                  )}
                </div>
                <div className="sparkline-tooltip-hint">Click to view</div>
              </div>
            );
          })()}
      </div>
      {!expanded && (
        <span
          className={`text-2xs font-mono ${
            data.trend === "up"
              ? "text-amber-400"
              : data.trend === "down"
                ? "text-emerald-400"
                : "text-text-muted"
          }`}
        >
          {data.trend === "up"
            ? "\u2191"
            : data.trend === "down"
              ? "\u2193"
              : "\u2022"}
        </span>
      )}
      {expanded && (
        <div className="sparkline-stats">
          <span
            className={`text-xs font-mono ${
              data.trend === "up"
                ? "text-amber-400"
                : data.trend === "down"
                  ? "text-emerald-400"
                  : "text-text-muted"
            }`}
          >
            {data.trend === "up"
              ? "\u2191 Growing"
              : data.trend === "down"
                ? "\u2193 Shrinking"
                : "\u2022 Stable"}
          </span>
          <span className="text-xs text-text-muted">
            {data.points.length} samples
          </span>
        </div>
      )}
    </div>
  );
}

interface TimeGroup {
  label: string;
  profiles: Profile[];
}

function groupByTime(profiles: Profile[]): TimeGroup[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const weekAgo = new Date(today.getTime() - 7 * 86400000);

  const groups: Record<string, Profile[]> = {
    today: [],
    yesterday: [],
    thisWeek: [],
    earlier: [],
  };

  for (const profile of profiles) {
    const date = new Date(profile.collectedAt);
    if (date >= today) {
      groups.today.push(profile);
    } else if (date >= yesterday) {
      groups.yesterday.push(profile);
    } else if (date >= weekAgo) {
      groups.thisWeek.push(profile);
    } else {
      groups.earlier.push(profile);
    }
  }

  const result: TimeGroup[] = [];
  if (groups.today.length > 0)
    result.push({ label: "Today", profiles: groups.today });
  if (groups.yesterday.length > 0)
    result.push({ label: "Yesterday", profiles: groups.yesterday });
  if (groups.thisWeek.length > 0)
    result.push({ label: "This Week", profiles: groups.thisWeek });
  if (groups.earlier.length > 0)
    result.push({ label: "Earlier", profiles: groups.earlier });

  return result;
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const TIME_RANGES = [
  { value: "1h", label: "1h", ms: 60 * 60 * 1000 },
  { value: "6h", label: "6h", ms: 6 * 60 * 60 * 1000 },
  { value: "24h", label: "24h", ms: 24 * 60 * 60 * 1000 },
  { value: "7d", label: "7d", ms: 7 * 24 * 60 * 60 * 1000 },
  { value: "30d", label: "30d", ms: 30 * 24 * 60 * 60 * 1000 },
  { value: "all", label: "All", ms: Infinity },
] as const;

export default function ProfileGroup({
  target,
  profiles,
  averageSize,
  selectedForCompare,
  onToggleCompare,
  onSelectProfile,
  defaultExpanded = false,
}: ProfileGroupProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [timeRange, setTimeRange] = useState<string>("24h");
  const [chartData, setChartData] = useState<ChartSeries[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [sizeFilter, setSizeFilter] = useState<"all" | "heavy" | "light">(
    "all",
  );

  const [selectedMetrics, setSelectedMetrics] = useState<
    Record<string, string>
  >({});

  function toggleType(type: string) {
    if (selectedTypes.includes(type)) {
      setSelectedTypes(selectedTypes.filter((t) => t !== type));
    } else {
      setSelectedTypes([...selectedTypes, type]);
    }
  }

  function getLoadLevel(profile: Profile): {
    percent: number;
    level: "low" | "medium" | "high";
  } {
    const value = profile.totalValue > 0 ? profile.totalValue : profile.size;
    const avgValue = profile.totalValue > 0 ? averageSize : averageSize;
    const ratio = avgValue > 0 ? value / avgValue : 1;
    const percent = Math.min(100, Math.max(5, ratio * 50));

    if (ratio <= 0.8) return { percent, level: "low" };
    if (ratio <= 1.5) return { percent, level: "medium" };
    return { percent, level: "high" };
  }

  useEffect(() => {
    async function loadChartData() {
      setChartLoading(true);
      try {
        const range = TIME_RANGES.find((r) => r.value === timeRange);
        let startTime: string | undefined;

        if (range && range.ms !== Infinity) {
          startTime = new Date(Date.now() - range.ms).toISOString();
        }

        const response = await profilesApi.getChartData(target.id, startTime);
        setChartData(response.series);
      } catch (e) {
        console.error("Failed to load chart data", e);
        setChartData([]);
      } finally {
        setChartLoading(false);
      }
    }

    loadChartData();
  }, [target.id, timeRange]);

  const sparklineData = useMemo((): SparklineData[] => {
    return chartData
      .map((series) => {
        const points: SparklinePoint[] = series.points.map((p) => ({
          time: new Date(p.timestamp).getTime(),
          value: p.value,
          unit: p.unit || "bytes",
          profileId: p.profileId,
          sampleValues: p.sampleValues,
        }));

        let trend: "up" | "down" | "stable" = "stable";
        if (points.length >= 3) {
          const recent = points.slice(-3);
          const avgRecent =
            recent.reduce((s, p) => s + p.value, 0) / recent.length;
          const older = points.slice(0, Math.max(1, points.length - 3));
          const avgOlder =
            older.reduce((s, p) => s + p.value, 0) / older.length;

          if (avgOlder > 0) {
            const change = (avgRecent - avgOlder) / avgOlder;
            if (change > 0.1) trend = "up";
            else if (change < -0.1) trend = "down";
          }
        }

        return {
          type: series.type,
          points,
          latest: points[points.length - 1]?.value || 0,
          latestUnit: points[points.length - 1]?.unit || "bytes",
          trend,
        };
      })
      .sort((a, b) => a.type.localeCompare(b.type));
  }, [chartData]);

  const filteredProfiles = useMemo(() => {
    let filtered = [...profiles];

    const range = TIME_RANGES.find((r) => r.value === timeRange);
    if (range && range.ms !== Infinity) {
      const cutoff = Date.now() - range.ms;
      filtered = filtered.filter(
        (p) => new Date(p.collectedAt).getTime() >= cutoff,
      );
    }

    if (selectedTypes.length > 0) {
      filtered = filtered.filter((p) => selectedTypes.includes(p.type));
    }

    if (sizeFilter !== "all" && filtered.length > 0) {
      const avgSize =
        filtered.reduce((sum, p) => sum + p.size, 0) / filtered.length;
      if (sizeFilter === "heavy") {
        filtered = filtered.filter((p) => p.size > avgSize * 1.2);
      } else if (sizeFilter === "light") {
        filtered = filtered.filter((p) => p.size < avgSize * 0.8);
      }
    }

    return filtered;
  }, [profiles, timeRange, selectedTypes, sizeFilter]);

  const timeGroups = groupByTime(filteredProfiles);

  return (
    <div className="profile-group">
      {}
      <div className="profile-group-header-wrapper">
        <button
          className="profile-group-header w-full"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          <div className="target-header">
            <div className="flex items-center gap-2">
              <ChevronRightIcon
                className={`w-4 h-4 text-text-muted transition-transform ${expanded ? "rotate-90" : ""}`}
                size={16}
              />
              <span
                className={`status-dot ${target.enabled ? "status-dot-online" : "status-dot-offline"}`}
              ></span>
            </div>
            <div className="text-left flex-1 min-w-0">
              <div className="target-name">{target.name}</div>
              <div className="target-url truncate">{target.url}</div>
            </div>
          </div>

          <div className="target-stats">
            <div className="target-stat">
              <span className="text-text-muted">Last seen</span>
              <strong>
                {profiles.length > 0
                  ? formatTime(profiles[0].collectedAt)
                  : "never"}
              </strong>
            </div>
          </div>
        </button>

        {}
        <div className={`sparkline-container ${expanded ? "expanded" : ""}`}>
          {}
          <div
            className="sparkline-toolbar"
            onClick={(e) => e.stopPropagation()}
          >
            {}
            <div className="filter-group">
              <span className="filter-label">Time</span>
              <div className="time-range-selector">
                {TIME_RANGES.map((range) => (
                  <button
                    key={range.value}
                    className={`time-range-btn ${timeRange === range.value ? "active" : ""}`}
                    onClick={() => setTimeRange(range.value)}
                    disabled={chartLoading}
                  >
                    {range.label}
                  </button>
                ))}
              </div>
            </div>

            {}
            {expanded && (
              <div className="filter-group">
                <span className="filter-label">Type</span>
                <div className="type-filter-selector">
                  {Object.entries(profileTypeLabels).map(([type, label]) => (
                    <button
                      key={type}
                      className={`type-filter-btn ${selectedTypes.includes(type) ? "active" : ""}`}
                      onClick={() => toggleType(type)}
                    >
                      <span
                        className={`badge badge-${type} !bg-transparent !p-0`}
                      >
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {}
            {expanded && (
              <div className="filter-group">
                <span className="filter-label">Size</span>
                <div className="size-filter-selector">
                  <button
                    className={`size-filter-btn ${sizeFilter === "all" ? "active" : ""}`}
                    onClick={() => setSizeFilter("all")}
                  >
                    All
                  </button>
                  <button
                    className={`size-filter-btn ${sizeFilter === "heavy" ? "active" : ""}`}
                    onClick={() => setSizeFilter("heavy")}
                  >
                    {"\u2191"} Heavy
                  </button>
                  <button
                    className={`size-filter-btn ${sizeFilter === "light" ? "active" : ""}`}
                    onClick={() => setSizeFilter("light")}
                  >
                    {"\u2193"} Light
                  </button>
                </div>
              </div>
            )}

            <span className="text-xs text-text-muted ml-auto">
              {chartLoading
                ? "Loading..."
                : `${filteredProfiles.length} profiles`}
            </span>
          </div>

          {}
          {chartLoading ? (
            <div className="sparkline-grid-loading">
              <div className="loader-small"></div>
            </div>
          ) : sparklineData.length > 0 ? (
            <div className={`sparkline-grid ${expanded ? "expanded" : ""}`}>
              {sparklineData.map((data) => (
                <Sparkline
                  key={data.type}
                  data={data}
                  color={profileTypeColors[data.type] || "#6b7280"}
                  expanded={expanded}
                  onSelectProfile={(profileId) => {
                    const profile = profiles.find((p) => p.id === profileId);
                    if (profile) onSelectProfile(profile);
                  }}
                  selectedMetric={selectedMetrics[data.type]}
                  onMetricChange={(metric) =>
                    setSelectedMetrics((prev) => ({
                      ...prev,
                      [data.type]: metric,
                    }))
                  }
                />
              ))}
            </div>
          ) : (
            <div className="text-xs text-text-muted py-2">
              No data in selected range
            </div>
          )}
        </div>
      </div>

      {}
      {expanded && (
        <div className="profile-group-content">
          {timeGroups.map((group) => (
            <div key={group.label}>
              <div className="time-group-header">{group.label}</div>
              {group.profiles.map((profile) => {
                const load = getLoadLevel(profile);
                return (
                  <button
                    key={profile.id}
                    className={`profile-row w-full text-left group ${selectedForCompare.includes(profile.id) ? "selected" : ""}`}
                    onClick={() => onSelectProfile(profile)}
                  >
                    {}
                    <div onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedForCompare.includes(profile.id)}
                        disabled={
                          !selectedForCompare.includes(profile.id) &&
                          selectedForCompare.length >= 2
                        }
                        onChange={(e) => {
                          e.stopPropagation();
                          onToggleCompare(profile.id);
                        }}
                        className="cursor-pointer"
                      />
                    </div>

                    {}
                    <span className={`badge badge-${profile.type} shrink-0`}>
                      {profileTypeLabels[profile.type] || profile.type}
                    </span>

                    {}
                    <div className="flex items-center gap-2 min-w-[100px]">
                      <div className="load-indicator">
                        <div
                          className={`load-indicator-fill ${load.level}`}
                          style={{ width: `${load.percent}%` }}
                        ></div>
                      </div>
                      <span className="font-mono text-xs text-text-muted whitespace-nowrap">
                        {profile.totalValue > 0 && profile.unit
                          ? formatValueWithUnit(
                              profile.totalValue,
                              profile.unit,
                            )
                          : formatBytes(profile.size)}
                      </span>
                    </div>

                    {}
                    <span className="text-xs text-text-muted ml-auto">
                      {formatTime(profile.collectedAt)}
                    </span>

                    {}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                      <ChevronRightIcon
                        className="w-4 h-4 text-text-muted"
                        size={16}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
