import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { profilesApi } from "@/api/profiling/api";
import type { ChartSeries, Profile, SampleValue } from "@/api/profiling/types";
import {
  BarChart3,
  Download,
  Minus,
  Share2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useTarget } from "@/hooks";
import {
  DataTable,
  type Column,
  type RowGroup,
  ErrorBoundary,
  FilterButtons,
  type FilterOption,
  Pagination,
  SelectionBar,
} from "@/components/ui";
import { RefreshIcon, XMarkIcon } from "@/components/ui/icons";
import ProfileDrawer from "./ProfileDrawer";
import { useDashboardSettings } from "@/hooks/useDashboardSettings";
import {
  ChartsGridDashboard,
  ResponsiveChart,
} from "@/components/features/ProfileCharts";
import {
  getProfileTypeColor,
  getProfileTypeLabel,
  PROFILE_TYPES,
} from "@/lib/constants/profileTypes";
import { TIME_RANGES, type TimeRange } from "@/lib/constants/timeRanges";
import { formatBytes } from "@/lib/utils/formatters";

interface TargetDetailPageProps {
  targetId: string;
  onSelectProfile: (id: string) => void;
  onCompare: (baseId: string, targetId: string) => void;
}

interface DateInterval {
  id: string;
  startDate: string;
  endDate: string;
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
  unit: string;
  points: SparklinePoint[];
  latest: number;
  trend: "up" | "down" | "stable";
}

function formatIntervalLabel(start: string, end: string): string {
  const startDate = new Date(start);
  const endDate = new Date(end);
  const formatOpts: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };
  return `${startDate.toLocaleDateString("en-US", formatOpts)} → ${endDate.toLocaleDateString("en-US", formatOpts)}`;
}

function formatDateTime(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDuration(duration: string | undefined): string {
  if (!duration) return "-";
  const match = duration.match(/^(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h)?$/);
  if (!match) return duration;
  const value = parseFloat(match[1]);
  const unit = match[2] || "s";
  switch (unit) {
    case "ns":
      return `${(value / 1e6).toFixed(0)}ms`;
    case "us":
    case "µs":
      return `${(value / 1e3).toFixed(0)}ms`;
    case "ms":
      return `${value.toFixed(0)}ms`;
    case "s":
      return `${value.toFixed(0)}s`;
    case "m":
      return `${value.toFixed(0)}m`;
    case "h":
      return `${value.toFixed(0)}h`;
    default:
      return duration;
  }
}

const TrendIndicator = memo(function TrendIndicator({
  trend,
  percent,
}: {
  trend: string;
  percent: number;
}) {
  if (!trend || trend === "stable") {
    return <Minus className="w-3 h-3 text-text-muted" />;
  }

  const isUp = trend === "up";
  const Icon = isUp ? TrendingUp : TrendingDown;
  const colorClass = isUp ? "text-amber-400" : "text-emerald-400";

  return (
    <span className={`inline-flex items-center gap-0.5 ${colorClass}`}>
      <Icon className="w-3 h-3" />
      {percent !== undefined && Math.abs(percent) >= 1 && (
        <span className="text-2xs font-mono">
          {isUp ? "+" : ""}
          {percent.toFixed(0)}%
        </span>
      )}
    </span>
  );
});

// Profile Type Badge
const ProfileTypeBadge = memo(function ProfileTypeBadge({
  type,
}: {
  type: string;
}) {
  const color = getProfileTypeColor(type);
  const label = getProfileTypeLabel(type);

  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium"
      style={{
        backgroundColor: `${color}20`,
        color: color,
        border: `1px solid ${color}40`,
      }}
    >
      {label}
    </span>
  );
});

const PROFILES_PER_PAGE = 50;

const PROFILE_TYPE_OPTIONS: FilterOption<string>[] = PROFILE_TYPES.map((t) => ({
  value: t.value,
  label: t.label,
  colorVariant: t.value,
}));

function TargetDetailPageInner({
  targetId,
  onSelectProfile,
  onCompare,
}: TargetDetailPageProps) {
  const { target, loading: targetLoading } = useTarget(targetId);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [totalProfiles, setTotalProfiles] = useState(0);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [timeRange, setTimeRange] = useState<string>("24h");
  const [customStartTime, setCustomStartTime] = useState<string>("");
  const [customEndTime, setCustomEndTime] = useState<string>("");
  const [chartState, setChartState] = useState<{
    data: ChartSeries[];
    total: number;
    loading: boolean;
  }>({
    data: [],
    total: 0,
    loading: false,
  });
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(10000);
  const [maxPoints, setMaxPoints] = useState(200);
  // Store selected profile IDs with their types (preserved across page changes)
  const [selectedProfiles, setSelectedProfiles] = useState<Map<string, string>>(
    new Map(),
  );
  const [drawerProfile, setDrawerProfile] = useState<Profile | null>(null);
  const chartDataLoadedRef = useRef(false);

  // Dashboard settings from backend
  const {
    gridLayouts,
    selectedMetrics,
    saving: savingSettings,
    getChartSettings,
    updateChartSettings,
    setGridLayouts,
    setSelectedMetric,
  } = useDashboardSettings(targetId);

  // Filters
  const [dateIntervals, setDateIntervals] = useState<DateInterval[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);

  const handleDownloadProfile = useCallback(
    (profileId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      // Filename is set by server via Content-Disposition header
      window.open(profilesApi.getDownloadUrl(profileId), "_blank");
    },
    [],
  );

  const handleShareProfile = useCallback(
    (profileId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const url = `${window.location.origin}${window.location.pathname}#profile?id=${profileId}`;
      navigator.clipboard.writeText(url);
    },
    [],
  );

  const addDateInterval = useCallback(() => {
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
    );
    const endOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
    );

    const formatDateTime = (d: Date) => {
      const pad = (n: number) => n.toString().padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    setDateIntervals((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        startDate: formatDateTime(startOfDay),
        endDate: formatDateTime(endOfDay),
      },
    ]);
  }, []);

  const removeDateInterval = useCallback((id: string) => {
    setDateIntervals((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const updateDateInterval = useCallback(
    (id: string, field: "startDate" | "endDate", value: string) => {
      setDateIntervals((prev) =>
        prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)),
      );
    },
    [],
  );

  const clearFilters = useCallback(() => {
    setDateIntervals([]);
    setSelectedTypes([]);
    setCurrentPage(1);
  }, []);

  const hasActiveFilters = dateIntervals.length > 0 || selectedTypes.length > 0;

  const handleCompare = useCallback(
    (ids: string[]) => {
      if (ids.length === 2) {
        onCompare(ids[0], ids[1]);
      }
    },
    [onCompare],
  );

  const handleSelectionChange = useCallback(
    (newIds: string[]) => {
      setSelectedProfiles((prev) => {
        const next = new Map<string, string>();
        for (const id of newIds) {
          if (prev.has(id)) {
            next.set(id, prev.get(id)!);
          } else {
            const profile = profiles.find((p) => p.id === id);
            next.set(id, profile?.type || "");
          }
        }
        return next;
      });
    },
    [profiles],
  );

  // Build selected items from Map for SelectionBar
  const selectedItems = useMemo(() => {
    return Array.from(selectedProfiles.entries()).map(([id, type]) => ({
      id,
      type,
    }));
  }, [selectedProfiles]);

  // Selected IDs array for DataTable
  const selectedIds = useMemo(
    () => Array.from(selectedProfiles.keys()),
    [selectedProfiles],
  );

  // Interval counts for group headers
  const [intervalCounts, setIntervalCounts] = useState<Record<string, number>>(
    {},
  );

  // Load profiles with pagination and filters - single API request
  const loadProfiles = useCallback(
    async (
      page: number,
      types: string[],
      intervals: DateInterval[],
      isInitial = false,
    ) => {
      if (isInitial) {
        setProfilesLoading(true);
      }
      try {
        const offset = (page - 1) * PROFILES_PER_PAGE;

        // Build request params
        const params: Parameters<typeof profilesApi.list>[0] = {
          targetId,
          limit: PROFILES_PER_PAGE,
          offset,
        };

        // Add profile types filter
        if (types.length > 0) {
          params.types = types.join(",");
        }

        // Add intervals (JSON-encoded for multiple, or single startTime/endTime)
        if (intervals.length === 1) {
          params.startTime = new Date(intervals[0].startDate).toISOString();
          params.endTime = new Date(intervals[0].endDate).toISOString();
        } else if (intervals.length > 1) {
          params.intervals = JSON.stringify(
            intervals.map((i) => ({
              id: i.id,
              startTime: new Date(i.startDate).toISOString(),
              endTime: new Date(i.endDate).toISOString(),
            })),
          );
        }

        const profilesRes = await profilesApi.list(params);
        setProfiles(profilesRes.profiles);
        setTotalProfiles(profilesRes.total);

        // Set interval counts from response
        if (
          profilesRes.intervalCounts &&
          Object.keys(profilesRes.intervalCounts).length > 0
        ) {
          setIntervalCounts(profilesRes.intervalCounts);
        } else if (intervals.length === 1) {
          // For single interval, use total as count
          setIntervalCounts({ [intervals[0].id]: profilesRes.total });
        } else {
          setIntervalCounts({});
        }
      } catch (e) {
        console.error("Failed to load profiles", e);
      } finally {
        setProfilesLoading(false);
      }
    },
    [targetId],
  );

  useEffect(() => {
    loadProfiles(1, [], [], true);
  }, [targetId, loadProfiles]);

  useEffect(() => {
    loadProfiles(currentPage, selectedTypes, dateIntervals);
  }, [currentPage, selectedTypes, dateIntervals, loadProfiles]);

  const loadChartData = useCallback(async () => {
    const isInitialLoad = !chartDataLoadedRef.current;

    if (isInitialLoad) {
      setChartState((prev) => ({ ...prev, loading: true }));
    }

    try {
      let startTime: string | undefined;
      let endTime: string | undefined;

      if (timeRange === "custom") {
        if (customStartTime)
          startTime = new Date(customStartTime).toISOString();
        if (customEndTime) endTime = new Date(customEndTime).toISOString();
      } else {
        const range = TIME_RANGES.find((r: TimeRange) => r.value === timeRange);
        if (range && range.ms !== Infinity) {
          startTime = new Date(Date.now() - range.ms).toISOString();
        }
      }

      const response = await profilesApi.getChartData(
        targetId,
        startTime,
        endTime,
        maxPoints,
      );
      chartDataLoadedRef.current = true;

      setChartState({
        data: response.series,
        total: response.total,
        loading: false,
      });
    } catch (e) {
      console.error("Failed to load chart data", e);
      if (isInitialLoad) {
        setChartState((prev) => ({ ...prev, loading: false }));
      }
    }
  }, [targetId, timeRange, customStartTime, customEndTime, maxPoints]);

  useEffect(() => {
    chartDataLoadedRef.current = false;
  }, [targetId]);

  useEffect(() => {
    loadChartData();
  }, [loadChartData]);

  useEffect(() => {
    if (!autoRefresh) return;

    const pollData = async () => {
      try {
        await Promise.all([
          loadChartData(),
          loadProfiles(currentPage, selectedTypes, dateIntervals, false),
        ]);
      } catch (e) {
        console.error("Polling error:", e);
      }
    };

    const intervalId = setInterval(pollData, refreshInterval);
    return () => clearInterval(intervalId);
  }, [
    loadChartData,
    loadProfiles,
    currentPage,
    selectedTypes,
    dateIntervals,
    autoRefresh,
    refreshInterval,
  ]);

  const sparklineData = useMemo((): SparklineData[] => {
    return chartState.data
      .map((series) => {
        const unit = series.points[0]?.unit || "bytes";
        const points: SparklinePoint[] = series.points.map((p) => ({
          time: new Date(p.timestamp).getTime(),
          value: p.value,
          unit: p.unit,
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
          unit,
          points,
          latest: points[points.length - 1]?.value || 0,
          trend,
        };
      })
      .sort((a, b) => a.type.localeCompare(b.type));
  }, [chartState.data]);

  const profileGroups = useMemo((): RowGroup<Profile>[] | Profile[] => {
    if (dateIntervals.length === 0) {
      return profiles;
    }

    const groups: RowGroup<Profile>[] = dateIntervals.map((interval, idx) => {
      const start = new Date(interval.startDate).getTime();
      const end = new Date(interval.endDate).getTime();
      const matchingProfiles = profiles.filter((p) => {
        const t = new Date(p.collectedAt).getTime();
        return t >= start && t <= end;
      });
      return {
        key: interval.id,
        label: `Interval ${idx + 1}: ${formatIntervalLabel(interval.startDate, interval.endDate)}`,
        items: matchingProfiles,
        totalCount: intervalCounts[interval.id] || matchingProfiles.length,
      };
    });

    return groups.filter(
      (g) => g.items.length > 0 || (g.totalCount && g.totalCount > 0),
    );
  }, [profiles, dateIntervals, intervalCounts]);

  const isGrouped = dateIntervals.length > 0;

  const totalPages = Math.max(1, Math.ceil(totalProfiles / PROFILES_PER_PAGE));

  if (targetLoading) {
    return (
      <div
        className="flex items-center justify-center py-20"
        role="status"
        aria-label="Loading"
      >
        <div className="text-center">
          <div className="loader mx-auto" aria-hidden="true"></div>
          <p className="mt-4 text-text-muted text-sm">Loading target...</p>
        </div>
      </div>
    );
  }

  if (!target) {
    return (
      <div className="text-center py-20" role="alert">
        <h2 className="text-xl font-semibold text-text-primary mb-2">
          Target not found
        </h2>
        <p className="text-text-muted">The requested target does not exist.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {}
      <div className="flex items-center gap-4">
        <span
          className={`status-dot ${target.enabled ? "status-dot-online" : "status-dot-offline"}`}
          aria-label={target.enabled ? "Online" : "Offline"}
        ></span>
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            {target.name}
          </h1>
          <p className="text-sm text-text-muted font-mono">{target.url}</p>
        </div>
      </div>

      {}
      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {}
          <div className="flex items-center gap-4">
            <div className="filter-group">
              <span className="filter-label" id="time-range-label">
                Time Range
              </span>
              <div
                className="time-range-selector"
                role="group"
                aria-labelledby="time-range-label"
              >
                {TIME_RANGES.map((range: TimeRange) => (
                  <button
                    key={range.value}
                    className={`time-range-btn ${timeRange === range.value ? "active" : ""}`}
                    onClick={() => setTimeRange(range.value)}
                    disabled={chartState.loading}
                    aria-pressed={timeRange === range.value}
                  >
                    {range.label}
                  </button>
                ))}
                <button
                  className={`time-range-btn ${timeRange === "custom" ? "active" : ""}`}
                  onClick={() => setTimeRange("custom")}
                  disabled={chartState.loading}
                  aria-pressed={timeRange === "custom"}
                >
                  Custom
                </button>
              </div>
            </div>

            {}
            {timeRange === "custom" && (
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={customStartTime}
                  onChange={(e) => setCustomStartTime(e.target.value)}
                  className="chart-date-input"
                  aria-label="Start time"
                />
                <span className="text-text-muted">→</span>
                <input
                  type="datetime-local"
                  value={customEndTime}
                  onChange={(e) => setCustomEndTime(e.target.value)}
                  className="chart-date-input"
                  aria-label="End time"
                />
              </div>
            )}
          </div>

          {}
          <div className="flex items-center gap-3">
            {}
            <div className="refresh-control">
              <button
                onClick={() => {
                  if (autoRefresh) {
                    setAutoRefresh(false);
                  } else {
                    loadChartData();
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setAutoRefresh(!autoRefresh);
                }}
                className={`refresh-btn ${autoRefresh ? "auto" : ""}`}
                title={
                  autoRefresh
                    ? `Auto-refresh every ${refreshInterval / 1000}s (click to stop, right-click to toggle)`
                    : "Click to refresh, right-click for auto-refresh"
                }
              >
                <RefreshIcon
                  size={16}
                  className={`w-4 h-4 ${autoRefresh ? "spinning" : ""}`}
                />
              </button>
              <select
                value={autoRefresh ? refreshInterval : 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (val === 0) {
                    setAutoRefresh(false);
                  } else {
                    setRefreshInterval(val);
                    setAutoRefresh(true);
                  }
                }}
                className="refresh-interval-select"
                aria-label="Refresh interval"
              >
                <option value={0}>Off</option>
                <option value={5000}>5s</option>
                <option value={10000}>10s</option>
                <option value={30000}>30s</option>
                <option value={60000}>1m</option>
              </select>
            </div>

            {}
            <select
              value={maxPoints}
              onChange={(e) => setMaxPoints(Number(e.target.value))}
              className="refresh-interval-select"
              title="Chart resolution (max points per chart)"
            >
              <option value={100}>100 pts</option>
              <option value={200}>200 pts</option>
              <option value={500}>500 pts</option>
              <option value={1000}>1000 pts</option>
            </select>

            {}
            <span
              className="text-sm text-text-muted"
              title={`${chartState.total} total profiles, showing ${sparklineData.reduce((sum, d) => sum + d.points.length, 0)} points`}
            >
              {chartState.total >
              sparklineData.reduce((sum, d) => sum + d.points.length, 0) ? (
                <>
                  {sparklineData.reduce((sum, d) => sum + d.points.length, 0)}/
                  {chartState.total}
                </>
              ) : (
                <>
                  {sparklineData.reduce((sum, d) => sum + d.points.length, 0)}
                </>
              )}{" "}
              profiles
            </span>
          </div>
        </div>
      </div>

      {}
      <div className="card p-4">
        {chartState.loading && sparklineData.length === 0 ? (
          <div className="flex items-center justify-center py-8" role="status">
            <div className="loader" aria-label="Loading charts"></div>
          </div>
        ) : (
          <ChartsGridDashboard
            targetId={targetId}
            charts={sparklineData.map((data) => ({ type: data.type, data }))}
            getChartSettings={getChartSettings}
            onChartSettingsChange={updateChartSettings}
            selectedMetrics={selectedMetrics}
            onMetricChange={setSelectedMetric}
            initialLayouts={gridLayouts}
            onLayoutChange={setGridLayouts}
            saving={savingSettings}
            renderChart={(chart, options) => {
              const chartData = chart.data as SparklineData;
              const settings = getChartSettings(chartData.type);
              return (
                <ResponsiveChart
                  data={chartData}
                  color={getProfileTypeColor(chartData.type)}
                  onSelectProfile={async (profileId) => {
                    const localProfile = profiles.find(
                      (p) => p.id === profileId,
                    );
                    if (localProfile) {
                      setDrawerProfile(localProfile);
                      return;
                    }

                    try {
                      const profile = await profilesApi.get(profileId);
                      setDrawerProfile(profile);
                    } catch (e) {
                      console.error("Failed to load profile:", e);
                    }
                  }}
                  selectedMetric={selectedMetrics[chartData.type]}
                  showGaps={settings.showGaps}
                  showArea={settings.showArea}
                  gapThreshold={settings.gapThreshold}
                  hideHeader={options?.hideHeader}
                  onDisplayDataChange={options?.onDisplayDataChange}
                />
              );
            }}
          />
        )}
      </div>

      {}
      <div className="space-y-4">
        {}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 p-3 bg-zinc-900/50 rounded-lg border border-zinc-800/50 flex-wrap">
            {}
            <FilterButtons
              value={selectedTypes}
              options={PROFILE_TYPE_OPTIONS}
              onChange={(values) => setSelectedTypes(values as string[])}
              multiple
              size="sm"
            />

            {}
            {(selectedTypes.length > 0 || dateIntervals.length > 0) && (
              <div className="w-px h-6 bg-zinc-700/50 self-center" />
            )}

            {}
            <div className="flex items-center gap-2 flex-wrap">
              {dateIntervals.map((interval, idx) => (
                <div
                  key={interval.id}
                  className="flex items-center gap-1.5 bg-zinc-800/50 rounded-md px-2 py-1 border border-zinc-700/50"
                >
                  <span className="text-2xs text-text-muted font-medium">
                    {idx + 1}.
                  </span>
                  <input
                    type="datetime-local"
                    value={interval.startDate}
                    onChange={(e) =>
                      updateDateInterval(
                        interval.id,
                        "startDate",
                        e.target.value,
                      )
                    }
                    className="bg-transparent text-xs text-text-secondary border-none outline-none w-[155px] pr-1"
                    aria-label={`Interval ${idx + 1} start date`}
                  />
                  <span className="text-text-muted text-xs">→</span>
                  <input
                    type="datetime-local"
                    value={interval.endDate}
                    onChange={(e) =>
                      updateDateInterval(interval.id, "endDate", e.target.value)
                    }
                    className="bg-transparent text-xs text-text-secondary border-none outline-none w-[155px] pr-1"
                    aria-label={`Interval ${idx + 1} end date`}
                  />
                  <button
                    type="button"
                    onClick={() => removeDateInterval(interval.id)}
                    className="p-0.5 text-text-muted hover:text-red-400 transition-colors"
                    aria-label={`Remove interval ${idx + 1}`}
                  >
                    <XMarkIcon size={12} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={addDateInterval}
                className="text-xs text-accent-primary hover:text-accent-primary-hover px-2 py-1"
              >
                + Time filter
              </button>
            </div>

            {}
            {hasActiveFilters && (
              <>
                <div className="w-px h-6 bg-zinc-700/50 self-center" />
                <button
                  onClick={clearFilters}
                  className="text-xs text-text-muted hover:text-text-secondary transition-colors"
                >
                  Clear all
                </button>
              </>
            )}
          </div>

          {}
          <div className="text-sm text-text-muted whitespace-nowrap pt-3">
            {totalProfiles} profiles
          </div>
        </div>

        <DataTable<Profile>
          columns={
            [
              {
                key: "type",
                header: "Type",
                render: (profile) => <ProfileTypeBadge type={profile.type} />,
              },
              {
                key: "size",
                header: "Size",
                render: (profile) => (
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-mono text-text-primary">
                      {formatBytes(profile.size)}
                    </span>
                    <TrendIndicator
                      trend={profile.trend}
                      percent={profile.deltaPercent}
                    />
                  </div>
                ),
              },
              {
                key: "duration",
                header: "Duration",
                render: (profile) => (
                  <span className="text-sm text-text-muted font-mono">
                    {profile.type === "cpu" && profile.duration
                      ? formatDuration(profile.duration)
                      : "-"}
                  </span>
                ),
              },
              {
                key: "collectedAt",
                header: "Collected At",
                render: (profile) => (
                  <span className="text-sm text-text-muted font-mono">
                    {formatDateTime(profile.collectedAt)}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "",
                align: "right",
                render: (profile) => (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawerProfile(profile);
                      }}
                      className="p-1.5 rounded hover:bg-surface-tertiary text-text-muted hover:text-text-primary transition-colors"
                      title="View Flamegraph"
                    >
                      <BarChart3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => handleDownloadProfile(profile.id, e)}
                      className="p-1.5 rounded hover:bg-surface-tertiary text-text-muted hover:text-text-primary transition-colors"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => handleShareProfile(profile.id, e)}
                      className="p-1.5 rounded hover:bg-surface-tertiary text-text-muted hover:text-text-primary transition-colors"
                      title="Copy Link"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                ),
              },
            ] satisfies Column<Profile>[]
          }
          data={profileGroups}
          grouped={isGrouped}
          keyExtractor={(p) => p.id}
          onRowClick={(profile) => setDrawerProfile(profile)}
          rowClassName={(profile) =>
            selectedProfiles.has(profile.id) ? "bg-accent-primary/10" : ""
          }
          selectable
          selectedIds={selectedIds}
          onSelectionChange={handleSelectionChange}
          loading={profilesLoading}
          emptyMessage="No profiles collected yet"
          loadingMessage="Loading profiles..."
          footer={
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalProfiles}
              itemsPerPage={PROFILES_PER_PAGE}
              onPageChange={setCurrentPage}
              itemLabel="profiles"
              className="px-4 py-3 border-t border-border"
            />
          }
        />
      </div>

      {}
      {drawerProfile && (
        <ProfileDrawer
          profile={drawerProfile}
          targetName={target.name}
          onClose={() => setDrawerProfile(null)}
          onViewFullGraph={(id) => {
            setDrawerProfile(null);
            onSelectProfile(id);
          }}
        />
      )}

      {}
      <SelectionBar
        selectedItems={selectedItems}
        onCompare={handleCompare}
        onClear={() => setSelectedProfiles(new Map())}
      />
    </div>
  );
}

export default function TargetDetailPage(props: TargetDetailPageProps) {
  return (
    <ErrorBoundary>
      <TargetDetailPageInner {...props} />
    </ErrorBoundary>
  );
}
