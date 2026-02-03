import { useCallback, useEffect, useMemo, useState } from "react";
import { type ChartSeries, profilesApi, type Target, targetsApi } from "@/api";
import { type TargetStatus, useTargetStatus } from "@/hooks/useTargetStatus";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { MiniSparkline } from "./ui/Chart";
import { StatusIndicator } from "./ui/StatusIndicator";
import { DataTable, type Column } from "./ui/DataTable";
import { Pagination } from "./ui/Pagination";
import FilterPanel from "./FilterPanel";
import {
  getProfileTypeColor,
  getProfileTypeLabel,
} from "@/lib/constants/profileTypes";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ServerStackIcon,
  WarningIcon,
  XCircleIcon,
} from "@/components/ui/icons";

interface ProfileListProps {
  onSelectProfile?: (id: string) => void;
  onCompare?: (baseId: string, targetId: string) => void;
}

interface SparklinePoint {
  time: number;
  value: number;
}

interface SparklineData {
  type: string;
  points: SparklinePoint[];
  latest: number;
  trend: "up" | "down" | "stable";
}

function computeTrend(points: SparklinePoint[]): "up" | "down" | "stable" {
  if (points.length < 3) return "stable";

  const recent = points.slice(-3);
  const avgRecent = recent.reduce((s, p) => s + p.value, 0) / recent.length;
  const older = points.slice(0, Math.max(1, points.length - 3));
  const avgOlder = older.reduce((s, p) => s + p.value, 0) / older.length;

  if (avgOlder > 0) {
    const change = (avgRecent - avgOlder) / avgOlder;
    if (change > 0.1) return "up";
    if (change < -0.1) return "down";
  }

  return "stable";
}

const statusLabel: Record<TargetStatus, string> = {
  online: "Online",
  stale: "Stale",
  offline: "Offline",
  unknown: "Unknown",
};

const statusTextColor: Record<TargetStatus, string> = {
  online: "text-emerald-500",
  stale: "text-amber-500",
  offline: "text-zinc-500",
  unknown: "text-zinc-600",
};

function computeSparklines(chartData: ChartSeries[]): SparklineData[] {
  return chartData
    .map((series) => {
      const points: SparklinePoint[] = series.points.map((p) => ({
        time: new Date(p.timestamp).getTime(),
        value: p.value,
      }));

      return {
        type: series.type,
        points,
        latest: points[points.length - 1]?.value || 0,
        trend: computeTrend(points),
      };
    })
    .sort((a, b) => a.type.localeCompare(b.type));
}

const TARGETS_PER_PAGE = 50;

function ProfileListInner(_props: ProfileListProps) {
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [totalTargets, setTotalTargets] = useState(0);
  const [chartDataByTarget, setChartDataByTarget] = useState<
    Record<string, ChartSeries[]>
  >({});
  const [currentPage, setCurrentPage] = useState(1);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const targetIds = useMemo(() => targets.map((t) => t.id), [targets]);
  const { statuses, connected, getStatus, getStatusData } =
    useTargetStatus(targetIds);

  const loadTargets = useCallback(async (page: number = 1) => {
    setLoading(true);
    try {
      const offset = (page - 1) * TARGETS_PER_PAGE;
      const response = await targetsApi.list({
        limit: TARGETS_PER_PAGE,
        offset,
        hasProfiles: true,
      });
      setTargets(response.targets);
      setTotalTargets(response.total);
    } catch (e) {
      console.error("Failed to load targets", e);
      setError(e instanceof Error ? e.message : "Failed to load targets");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadChartDataForTargets = useCallback(async (targetList: Target[]) => {
    const startTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const results: Record<string, ChartSeries[]> = {};

    await Promise.all(
      targetList.map(async (t) => {
        try {
          const response = await profilesApi.getChartData(t.id, startTime);
          results[t.id] = response.series;
        } catch (e) {
          console.error(`Failed to load chart data for ${t.id}`, e);
          results[t.id] = [];
        }
      }),
    );

    setChartDataByTarget(results);
  }, []);

  const openTargetInNewTab = useCallback((tId: string) => {
    const url = `${window.location.origin}${window.location.pathname}#target-detail?targetId=${tId}`;
    window.open(url, "_blank");
  }, []);

  async function handleTest(id: string) {
    setTestingId(id);
    setTestResult(null);
    try {
      const result = await targetsApi.testConnection(id);
      setTestResult({
        success: result.success,
        message: result.success
          ? `Connected in ${result.responseTime}. Profiles: ${result.profiles?.join(", ")}`
          : result.error || "Connection failed",
      });
    } catch (e) {
      setTestResult({
        success: false,
        message: e instanceof Error ? e.message : "Test failed",
      });
    } finally {
      setTestingId(null);
    }
  }

  const filteredTargets = useMemo(() => {
    const filtered =
      selectedTargetIds.length > 0
        ? targets.filter((t) => selectedTargetIds.includes(t.id))
        : targets;
    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  }, [targets, selectedTargetIds]);

  const totalPages = Math.max(1, Math.ceil(totalTargets / TARGETS_PER_PAGE));

  const statusCounts = useMemo(() => {
    const counts = { online: 0, stale: 0, offline: 0, total: targets.length };
    targets.forEach((t) => {
      const status = t.enabled ? getStatus(t.id) : "offline";
      if (status === "online") counts.online++;
      else if (status === "stale") counts.stale++;
      else counts.offline++;
    });
    return counts;
  }, [targets, statuses, getStatus]);

  useEffect(() => {
    loadTargets(currentPage);
  }, [currentPage, loadTargets]);

  useEffect(() => {
    if (targets.length > 0) {
      loadChartDataForTargets(targets);
    }
  }, [targets, loadChartDataForTargets]);

  return (
    <div className="space-y-6">
      {}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-text-primary">Profiles</h2>
          <div className="flex items-center gap-4 mt-1">
            <span className="text-sm text-zinc-500">
              {statusCounts.total} targets
            </span>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-zinc-500">
                  {statusCounts.online} online
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span className="text-zinc-500">
                  {statusCounts.stale} stale
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-zinc-500" />
                <span className="text-zinc-500">
                  {statusCounts.offline} offline
                </span>
              </span>
            </div>
            {!connected && (
              <span className="text-xs text-amber-500 flex items-center gap-1">
                <WarningIcon className="w-3 h-3" size={12} />
                Reconnecting...
              </span>
            )}
          </div>
        </div>
      </div>

      {}
      <FilterPanel
        targets={targets}
        selectedTargetIds={selectedTargetIds}
        onTargetChange={setSelectedTargetIds}
      />

      {}
      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircleIcon
            className="w-4 h-4 text-red-400 flex-shrink-0"
            size={16}
          />
          <span className="text-zinc-300">{error}</span>
        </div>
      )}

      {testResult && (
        <div
          className={`alert ${testResult.success ? "alert-success" : "alert-error"}`}
        >
          {testResult.success ? (
            <CheckCircleIcon
              className="w-4 h-4 text-emerald-400 flex-shrink-0"
              size={16}
            />
          ) : (
            <XCircleIcon
              className="w-4 h-4 text-red-400 flex-shrink-0"
              size={16}
            />
          )}
          <span className="text-zinc-300">{testResult.message}</span>
        </div>
      )}

      {}
      {loading ? (
        <div
          className="flex items-center justify-center py-20"
          role="status"
          aria-label="Loading"
        >
          <div className="text-center">
            <div className="loader mx-auto" aria-hidden="true"></div>
            <p className="mt-4 text-text-muted text-sm">Loading profiles...</p>
          </div>
        </div>
      ) : targets.length === 0 ? (
        <div
          className="card empty-state border border-zinc-800/50"
          role="status"
        >
          <div className="empty-state-icon">
            <ServerStackIcon className="w-6 h-6" size={24} aria-hidden="true" />
          </div>
          <h3 className="text-base font-medium text-text-primary mb-1">
            No targets configured
          </h3>
          <p className="text-sm text-text-muted">
            Add targets from project settings to start continuous profiling
          </p>
        </div>
      ) : (
        <>
          {}
          <DataTable<Target>
            columns={
              [
                {
                  key: "status",
                  header: "Status",
                  render: (target) => {
                    const status = target.enabled
                      ? getStatus(target.id)
                      : "offline";
                    const data = getStatusData(target.id);
                    return (
                      <div className="flex items-center gap-2">
                        <StatusIndicator status={status} timestamp={data?.t} />
                        <span
                          className={`text-xs font-medium ${statusTextColor[status]}`}
                        >
                          {statusLabel[status]}
                        </span>
                      </div>
                    );
                  },
                },
                {
                  key: "name",
                  header: "Name",
                  render: (target) => (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openTargetInNewTab(target.id);
                      }}
                      className="text-text-primary font-medium hover:text-accent-primary transition-colors"
                    >
                      {target.name}
                    </button>
                  ),
                },
                {
                  key: "endpoint",
                  header: "Endpoint",
                  render: (target) => (
                    <span className="font-mono text-xs text-zinc-500">
                      {target.url}
                    </span>
                  ),
                },
                {
                  key: "latency",
                  header: "Latency",
                  align: "center",
                  render: (target) => {
                    const data = getStatusData(target.id);
                    return data?.l !== undefined && data.l > 0 ? (
                      <span className="text-xs text-zinc-500 tabular-nums">
                        {data.l}ms
                      </span>
                    ) : (
                      <span className="text-zinc-600">&mdash;</span>
                    );
                  },
                },
                {
                  key: "charts",
                  header: "Charts (24h)",
                  render: (target) => {
                    const sparklines = computeSparklines(
                      chartDataByTarget[target.id] || [],
                    );
                    return (
                      <div className="flex items-center gap-2">
                        {sparklines.slice(0, 3).map((data) => (
                          <div
                            key={data.type}
                            className="flex items-center gap-1"
                          >
                            <span
                              className={`badge badge-${data.type} text-2xs`}
                            >
                              {getProfileTypeLabel(data.type)}
                            </span>
                            <MiniSparkline
                              data={data.points}
                              color={getProfileTypeColor(data.type)}
                            />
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
                          </div>
                        ))}
                      </div>
                    );
                  },
                },
                {
                  key: "actions",
                  header: "Actions",
                  align: "right",
                  render: (target) => (
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {target.mode === "pull" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTest(target.id);
                          }}
                          disabled={testingId === target.id}
                          className="btn btn-ghost btn-sm text-xs"
                        >
                          {testingId === target.id ? (
                            <span className="loader loader-sm" />
                          ) : (
                            "Test"
                          )}
                        </button>
                      )}
                    </div>
                  ),
                },
              ] satisfies Column<Target>[]
            }
            data={filteredTargets}
            keyExtractor={(t) => t.id}
          />

          {}
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalTargets}
            itemsPerPage={TARGETS_PER_PAGE}
            onPageChange={setCurrentPage}
            itemLabel="targets"
          />
        </>
      )}
    </div>
  );
}

export default function ProfileList(props: ProfileListProps) {
  return (
    <ErrorBoundary>
      <ProfileListInner {...props} />
    </ErrorBoundary>
  );
}
