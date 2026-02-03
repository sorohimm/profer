import React, { useCallback, useMemo, useState, useEffect } from "react";
import {
  XMarkIcon,
  ChevronRightIcon,
  UploadIcon,
  DownloadIcon,
} from "@/components/ui/icons";
import {
  type ChartSeries,
  type Profile,
  profilesApi,
  type Target,
} from "@/api";
import { Modal } from "@/components/ui/Modal";
import {
  formatBytes,
  profileTypeColors,
  profileTypeLabels,
} from "@/lib/utils/formatters";

interface TargetDetailModalProps {
  target: Target;
  profiles: Profile[];
  onClose: () => void;
  onSelectProfile: (profile: Profile) => void;
  selectedForCompare: string[];
  onToggleCompare: (id: string) => void;
  onTargetUpdate?: (target: Target) => void;
  onProfileCollected?: (profile: Profile) => void;
}

const TIME_RANGES = [
  { value: "1h", label: "1h", ms: 60 * 60 * 1000 },
  { value: "6h", label: "6h", ms: 6 * 60 * 60 * 1000 },
  { value: "24h", label: "24h", ms: 24 * 60 * 60 * 1000 },
  { value: "7d", label: "7d", ms: 7 * 24 * 60 * 60 * 1000 },
  { value: "30d", label: "30d", ms: 30 * 24 * 60 * 60 * 1000 },
  { value: "all", label: "All", ms: Infinity },
] as const;

interface SparklinePoint {
  time: number;
  value: number;
  profileId: string;
}

interface SparklineData {
  type: string;
  points: SparklinePoint[];
  latest: number;
  trend: "up" | "down" | "stable";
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

interface ChartProps {
  data: SparklineData;
  color: string;
  onSelectProfile: (profileId: string) => void;
}

function Chart({ data, color, onSelectProfile }: ChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);

  const width = 320;
  const height = 100;

  if (data.points.length < 2) {
    return (
      <div className="chart-tile">
        <div className="chart-tile-header">
          <span className={`badge badge-${data.type}`}>
            {profileTypeLabels[data.type]}
          </span>
          <span className="text-sm text-text-muted">No data</span>
        </div>
        <div className="chart-tile-empty">
          <span className="text-text-muted">Not enough data points</span>
        </div>
      </div>
    );
  }

  const values = data.points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const padding = 8;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  const pointCoords = data.points.map((p, i) => ({
    x: padding + (i / (data.points.length - 1)) * chartWidth,
    y: padding + chartHeight - ((p.value - min) / range) * chartHeight,
    point: p,
    index: i,
  }));

  const pathPoints = pointCoords.map((p) => `${p.x},${p.y}`).join(" ");
  const lastCoord = pointCoords[pointCoords.length - 1];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;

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

    if (closestDist < 30) {
      setHoveredIndex(closestIdx);
    } else {
      setHoveredIndex(null);
    }
  };

  const handleClick = () => {
    if (hoveredIndex !== null) {
      onSelectProfile(data.points[hoveredIndex].profileId);
    }
  };

  const hoveredPoint = hoveredIndex !== null ? pointCoords[hoveredIndex] : null;

  return (
    <div className="chart-tile">
      <div className="chart-tile-header">
        <span className={`badge badge-${data.type}`}>
          {profileTypeLabels[data.type]}
        </span>
        <span
          className={`text-sm font-mono ${
            data.trend === "up"
              ? "text-amber-400"
              : data.trend === "down"
                ? "text-emerald-400"
                : "text-text-muted"
          }`}
        >
          {formatBytes(data.latest)}
          {data.trend === "up" ? " ↑" : data.trend === "down" ? " ↓" : ""}
        </span>
      </div>
      <div className="chart-tile-body relative">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          className="overflow-visible cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredIndex(null)}
          onClick={handleClick}
        >
          <defs>
            <linearGradient
              id={`gradient-modal-${data.type}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={color} stopOpacity="0.3" />
              <stop offset="100%" stopColor={color} stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <polygon
            points={`${padding},${padding + chartHeight} ${pathPoints} ${lastCoord.x},${padding + chartHeight}`}
            fill={`url(#gradient-modal-${data.type})`}
          />
          <polyline
            points={pathPoints}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={lastCoord.x} cy={lastCoord.y} r={4} fill={color} />

          {hoveredPoint && (
            <>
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
        </svg>

        {hoveredPoint &&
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
                  pointerEvents: "none",
                }}
              >
                <div className="sparkline-tooltip-time">
                  {formatSparklineTime(hoveredPoint.point.time)}
                </div>
                <div className="sparkline-tooltip-value" style={{ color }}>
                  {formatBytes(hoveredPoint.point.value)}
                </div>
                <div className="sparkline-tooltip-hint">Click to view</div>
              </div>
            );
          })()}
      </div>
      <div className="chart-tile-footer">
        <span className="text-xs text-text-muted">
          {data.points.length} samples
        </span>
      </div>
    </div>
  );
}

export default function TargetDetailModal({
  target,
  profiles,
  onClose,
  onSelectProfile,
  selectedForCompare,
  onToggleCompare,
  onTargetUpdate: _onTargetUpdate,
  onProfileCollected,
}: TargetDetailModalProps) {
  void _onTargetUpdate;
  const [timeRange, setTimeRange] = useState<string>("24h");
  const [chartData, setChartData] = useState<ChartSeries[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [sizeFilter, setSizeFilter] = useState<"all" | "heavy" | "light">(
    "all",
  );

  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);
  const [selectedProfileType, setSelectedProfileType] =
    useState<string>("heap");
  const [lastCollectedProfile, setLastCollectedProfile] =
    useState<Profile | null>(null);

  function toggleType(type: string) {
    if (selectedTypes.includes(type)) {
      setSelectedTypes(selectedTypes.filter((t) => t !== type));
    } else {
      setSelectedTypes([...selectedTypes, type]);
    }
  }

  const collectNow = useCallback(async () => {
    if (target.mode !== "pull") return;

    setCollecting(true);
    setCollectError(null);
    setLastCollectedProfile(null);

    try {
      const profile = await profilesApi.collect({
        targetId: target.id,
        profileType: selectedProfileType,
        duration: selectedProfileType === "cpu" ? "30s" : undefined,
      });
      setLastCollectedProfile(profile);
      onProfileCollected?.(profile);
    } catch (e) {
      setCollectError(
        e instanceof Error ? e.message : "Failed to collect profile",
      );
    } finally {
      setCollecting(false);
    }
  }, [target.id, target.mode, selectedProfileType, onProfileCollected]);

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
          value: p.size,
          profileId: p.profileId,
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

    return filtered.sort(
      (a, b) =>
        new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime(),
    );
  }, [profiles, timeRange, selectedTypes, sizeFilter]);

  const avgSize =
    profiles.length > 0
      ? profiles.reduce((sum, p) => sum + p.size, 0) / profiles.length
      : 0;

  function getLoadLevel(size: number): {
    percent: number;
    level: "low" | "medium" | "high";
  } {
    const ratio = size / avgSize;
    const percent = Math.min(100, Math.max(5, ratio * 50));
    if (ratio <= 0.8) return { percent, level: "low" };
    if (ratio <= 1.5) return { percent, level: "medium" };
    return { percent, level: "high" };
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      size="xl"
      className="flex flex-col max-h-[calc(100vh-2rem)] overflow-hidden"
    >
      {}
      <div className="target-detail-header">
        <div className="flex items-center gap-3">
          <span
            className={`status-dot ${target.enabled ? "status-dot-online" : "status-dot-offline"}`}
          ></span>
          <div>
            <h2 className="text-xl font-semibold text-text-primary">
              {target.name}
            </h2>
            <p className="text-sm text-text-muted">{target.url}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {}
          {target.mode === "push" ? (
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-violet-500/10 text-violet-400 border border-violet-500/20"
              title="Agent pushes profiles to server"
            >
              <UploadIcon size={12} />
              Push
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
              title="Server pulls profiles from target"
            >
              <DownloadIcon size={12} />
              Pull
            </span>
          )}

          <button onClick={onClose} className="btn btn-ghost btn-sm">
            <XMarkIcon size={20} className="w-5 h-5" />
          </button>
        </div>
      </div>

      {}
      {target.mode === "pull" && (
        <div className="target-detail-collect px-6 py-3 border-b border-linear-border bg-linear-surface-elevated">
          <div className="flex items-center gap-4">
            <span className="text-sm text-text-secondary font-medium">
              Collect Now
            </span>

            {}
            <select
              value={selectedProfileType}
              onChange={(e) => setSelectedProfileType(e.target.value)}
              className="px-3 py-1.5 text-sm bg-linear-surface border border-linear-border rounded-md text-text-primary focus:outline-none focus:border-accent-primary"
              disabled={collecting}
            >
              {Object.entries(profileTypeLabels).map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>

            {}
            <button
              onClick={collectNow}
              disabled={collecting}
              className="btn btn-primary btn-sm"
            >
              {collecting ? (
                <>
                  <span className="loader loader-sm"></span>
                  Collecting...
                </>
              ) : (
                <>
                  <UploadIcon size={16} className="w-4 h-4" />
                  Collect
                </>
              )}
            </button>

            {}
            {collectError && (
              <span className="text-xs text-accent-error">{collectError}</span>
            )}
            {lastCollectedProfile && !collectError && (
              <button
                onClick={() => onSelectProfile(lastCollectedProfile)}
                className="text-xs text-accent-primary hover:underline"
              >
                View collected profile
              </button>
            )}
          </div>
        </div>
      )}

      {}
      <div className="target-detail-toolbar">
        <div className="filter-group">
          <span className="filter-label">Time Range</span>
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
        <span className="text-sm text-text-muted">
          {profiles.length} total profiles
        </span>
      </div>

      {}
      <div className="target-detail-charts">
        {chartLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="loader"></div>
          </div>
        ) : sparklineData.length > 0 ? (
          <div className="charts-grid">
            {sparklineData.map((data) => (
              <Chart
                key={data.type}
                data={data}
                color={profileTypeColors[data.type] || "#6b7280"}
                onSelectProfile={(profileId) => {
                  const profile = profiles.find((p) => p.id === profileId);
                  if (profile) onSelectProfile(profile);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-text-muted">
            No chart data available
          </div>
        )}
      </div>

      {}
      <div className="target-detail-list-header">
        <div className="flex items-center gap-4">
          <h3 className="text-base font-medium text-text-primary">Profiles</h3>
          <span className="text-sm text-text-muted">
            {filteredProfiles.length} shown
          </span>
        </div>

        <div className="flex items-center gap-4">
          {}
          <div className="filter-group">
            <span className="filter-label">Type</span>
            <div className="type-filter-selector">
              {Object.entries(profileTypeLabels).map(([type, label]) => (
                <button
                  key={type}
                  className={`type-filter-btn ${selectedTypes.includes(type) ? "active" : ""}`}
                  onClick={() => toggleType(type)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {}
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
                Heavy
              </button>
              <button
                className={`size-filter-btn ${sizeFilter === "light" ? "active" : ""}`}
                onClick={() => setSizeFilter("light")}
              >
                Light
              </button>
            </div>
          </div>
        </div>
      </div>

      {}
      <div className="target-detail-profiles">
        {filteredProfiles.length === 0 ? (
          <div className="text-center py-8 text-text-muted">
            No profiles match the current filters
          </div>
        ) : (
          filteredProfiles.map((profile) => {
            const load = getLoadLevel(profile.size);
            return (
              <button
                key={profile.id}
                className={`profile-row w-full text-left group ${selectedForCompare.includes(profile.id) ? "selected" : ""}`}
                onClick={() => onSelectProfile(profile)}
              >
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

                <span className={`badge badge-${profile.type} shrink-0`}>
                  {profileTypeLabels[profile.type] || profile.type}
                </span>

                <div className="flex items-center gap-2 min-w-[120px]">
                  <div className="load-indicator">
                    <div
                      className={`load-indicator-fill ${load.level}`}
                      style={{ width: `${load.percent}%` }}
                    ></div>
                  </div>
                  <span className="font-mono text-xs text-text-muted whitespace-nowrap">
                    {formatBytes(profile.size)}
                  </span>
                </div>

                <span className="text-xs text-text-muted flex-1">
                  {new Date(profile.collectedAt).toLocaleString()}
                </span>

                <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                  <ChevronRightIcon
                    size={16}
                    className="w-4 h-4 text-text-muted"
                  />
                </div>
              </button>
            );
          })
        )}
      </div>
    </Modal>
  );
}
