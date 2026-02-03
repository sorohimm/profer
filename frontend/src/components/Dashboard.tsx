import React, { useEffect, useMemo, useState } from "react";
import {
  type Profile,
  profilesApi,
  type Project,
  projectsApi,
  storageApi,
  type StorageInfoResponse,
  type Target,
  targetsApi,
} from "@/api";
import {
  type TargetStatus,
  useSmartTicker,
  useTargetStatus,
} from "@/hooks/useTargetStatus";
import { formatBytes } from "@/lib/utils/formatters";
import {
  AlertCircleIcon,
  CheckCircleFilledIcon,
  ChevronLeftIcon,
  DatabaseIcon,
  FolderIcon,
  InfoCircleOutlineIcon,
  TargetIcon,
} from "@/components/ui/icons";

interface DashboardProps {
  onNavigateToProfiles: () => void;
  onNavigateToTarget: (id: string) => void;
  onNavigateToProjects: () => void;
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  onClick,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: { value: number; label: string };
  onClick?: () => void;
}) {
  return (
    <div
      className={`card p-5 ${onClick ? "cursor-pointer hover:border-accent-primary/30 transition-colors" : ""}`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-text-muted mb-1">
            {title}
          </p>
          <p className="text-3xl font-semibold text-text-primary tabular-nums">
            {value}
          </p>
          {subtitle && (
            <p className="text-xs text-text-secondary mt-1">{subtitle}</p>
          )}
          {trend && (
            <p
              className={`text-xs mt-1 ${trend.value >= 0 ? "text-emerald-500" : "text-red-400"}`}
            >
              {trend.value >= 0 ? "+" : ""}
              {trend.value}% {trend.label}
            </p>
          )}
        </div>
        <div className="w-10 h-10 rounded-lg bg-linear-surface-elevated flex items-center justify-center text-text-muted">
          {icon}
        </div>
      </div>
    </div>
  );
}

function StatusIndicator({ status }: { status: TargetStatus }) {
  const colors: Record<TargetStatus, string> = {
    online: "bg-emerald-500",
    stale: "bg-amber-500",
    offline: "bg-zinc-500",
    unknown: "bg-zinc-600",
  };

  return (
    <span className="relative flex h-2 w-2">
      {status === "online" && (
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full ${colors[status]} opacity-75`}
        />
      )}
      <span
        className={`relative inline-flex rounded-full h-2 w-2 ${colors[status]}`}
      />
    </span>
  );
}

function LastSeenTicker({ timestamp }: { timestamp?: string }) {
  const elapsed = useSmartTicker(timestamp);
  if (!elapsed) return <span className="text-zinc-600">-</span>;
  return <span className="text-zinc-500 tabular-nums">{elapsed}</span>;
}

function ActivityRow({
  target,
  status,
  statusData,
  onClick,
}: {
  target: Target;
  status: TargetStatus;
  statusData: { t?: string; l?: number; e?: string } | null;
  onClick: () => void;
}) {
  const statusLabel: Record<TargetStatus, string> = {
    online: "Online",
    stale: "Stale",
    offline: "Offline",
    unknown: "Unknown",
  };

  const statusColor: Record<TargetStatus, string> = {
    online: "text-emerald-500",
    stale: "text-amber-500",
    offline: "text-zinc-500",
    unknown: "text-zinc-600",
  };

  return (
    <tr
      className="border-b border-zinc-800/50 hover:bg-zinc-800/30 cursor-pointer transition-colors"
      onClick={onClick}
    >
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <StatusIndicator status={status} />
          <span className={`text-xs font-medium ${statusColor[status]}`}>
            {statusLabel[status]}
          </span>
        </div>
      </td>
      <td className="py-3 px-4">
        <span className="text-text-primary font-medium text-sm">
          {target.name}
        </span>
      </td>
      <td className="py-3 px-4">
        <span className="text-xs text-zinc-500">Default</span>
      </td>
      <td className="py-3 px-4 text-right">
        <LastSeenTicker timestamp={statusData?.t} />
      </td>
    </tr>
  );
}

function QuickActionsCard({
  icon,
  title,
  description,
  action,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <div
      className="card p-4 cursor-pointer hover:border-accent-primary/30 transition-colors group"
      onClick={onClick}
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-linear-surface-elevated flex items-center justify-center text-text-muted group-hover:text-accent-primary transition-colors">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-medium text-text-primary mb-0.5">
            {title}
          </h4>
          <p className="text-xs text-text-muted mb-2">{description}</p>
          <span className="text-xs text-accent-primary font-medium">
            {action}
          </span>
        </div>
      </div>
    </div>
  );
}

function StorageDetailsView({
  storageInfo,
  projects,
  onBack,
}: {
  storageInfo: StorageInfoResponse;
  projects: Project[];
  onBack: () => void;
}) {
  const { account } = storageInfo;
  const usagePercent = Math.min(account.usagePercent, 100);

  const getProgressColor = (percent: number) => {
    if (percent >= 90) return "bg-red-500";
    if (percent >= 75) return "bg-amber-500";
    return "bg-accent-primary";
  };

  const sortedProjects = useMemo(() => {
    return [...projects].sort(
      (a, b) => b.storageUsedBytes - a.storageUsedBytes,
    );
  }, [projects]);

  const totalProjectsStorage = useMemo(() => {
    return projects.reduce((sum, p) => sum + p.storageUsedBytes, 0);
  }, [projects]);

  return (
    <div className="space-y-6">
      {}
      <div className="flex items-center gap-4">
        <button onClick={onBack} className="btn btn-ghost btn-sm">
          <ChevronLeftIcon size={16} />
        </button>
        <div>
          <h2 className="text-xl font-semibold text-text-primary">
            Storage Details
          </h2>
          <p className="text-sm text-text-muted mt-1">
            Storage usage across all projects
          </p>
        </div>
      </div>

      {}
      <div className="card p-6">
        <h3 className="text-sm font-medium text-text-muted uppercase tracking-wider mb-4">
          Total Storage Usage
        </h3>
        <div className="flex items-end justify-between mb-3">
          <span className="text-4xl font-semibold text-text-primary tabular-nums">
            {formatBytes(account.totalStorageUsedBytes)}
          </span>
          <span className="text-lg text-text-muted">
            / {formatBytes(account.totalStorageLimitBytes)}
          </span>
        </div>
        <div className="h-4 bg-zinc-800 rounded-full overflow-hidden mb-2">
          <div
            className={`h-full ${getProgressColor(usagePercent)} transition-all duration-500`}
            style={{ width: `${usagePercent}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-text-muted">
            {usagePercent.toFixed(1)}% used
          </span>
          <span className="text-text-muted">
            {formatBytes(
              account.totalStorageLimitBytes - account.totalStorageUsedBytes,
            )}{" "}
            available
          </span>
        </div>
      </div>

      {}
      <div className="card">
        <div className="p-4 border-b border-zinc-800/50">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-medium text-text-primary">
                Storage by Project
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                {projects.length} project{projects.length !== 1 ? "s" : ""} •{" "}
                {formatBytes(totalProjectsStorage)} total
              </p>
            </div>
          </div>
        </div>

        {sortedProjects.length === 0 ? (
          <div className="p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-linear-surface-elevated mx-auto mb-3 flex items-center justify-center">
              <FolderIcon size={24} className="text-text-muted" />
            </div>
            <p className="text-sm text-text-muted">No projects found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-zinc-900/30">
                <tr className="border-b border-zinc-800/50">
                  <th className="text-left py-3 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                    Project
                  </th>
                  <th className="text-right py-3 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                    Used
                  </th>
                  <th className="text-right py-3 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                    Limit
                  </th>
                  <th className="text-left py-3 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider w-1/3">
                    Usage
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedProjects.map((project) => {
                  const projectUsagePercent =
                    project.storageLimitBytes > 0
                      ? (project.storageUsedBytes / project.storageLimitBytes) *
                        100
                      : 0;
                  const shareOfTotal =
                    account.totalStorageUsedBytes > 0
                      ? (project.storageUsedBytes /
                          account.totalStorageUsedBytes) *
                        100
                      : 0;

                  return (
                    <tr
                      key={project.id}
                      className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div>
                          <span className="text-text-primary font-medium text-sm">
                            {project.name}
                          </span>
                          <p className="text-xs text-text-muted font-mono">
                            {project.slug}
                          </p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="text-sm text-text-primary tabular-nums">
                          {formatBytes(project.storageUsedBytes)}
                        </span>
                        {shareOfTotal > 0 && (
                          <p className="text-xs text-text-muted">
                            {shareOfTotal.toFixed(1)}% of total
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="text-sm text-text-muted tabular-nums">
                          {project.storageLimitBytes > 0
                            ? formatBytes(project.storageLimitBytes)
                            : "Unlimited"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {project.storageLimitBytes > 0 ? (
                          <div>
                            <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${getProgressColor(projectUsagePercent)} transition-all duration-500`}
                                style={{
                                  width: `${Math.min(projectUsagePercent, 100)}%`,
                                }}
                              />
                            </div>
                            <span className="text-xs text-text-muted">
                              {projectUsagePercent.toFixed(1)}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-text-muted">
                            No limit set
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {}
      <div className="card p-4 bg-linear-surface-elevated border-zinc-700/50">
        <div className="flex items-start gap-3">
          <InfoCircleOutlineIcon
            size={20}
            className="text-text-muted flex-shrink-0 mt-0.5"
          />
          <div className="text-sm text-text-muted">
            <p>
              Storage is calculated based on the size of stored profile data.
            </p>
            <p className="mt-1">
              To free up storage, delete old profiles or adjust project storage
              limits in Project Settings.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function StorageWidget({
  storageInfo,
  onClick,
}: {
  storageInfo: StorageInfoResponse | null;
  onClick: () => void;
}) {
  if (!storageInfo) {
    return (
      <div className="card p-5 animate-pulse">
        <div className="h-4 bg-zinc-800 rounded w-24 mb-3"></div>
        <div className="h-8 bg-zinc-800 rounded w-32 mb-2"></div>
        <div className="h-2 bg-zinc-800 rounded w-full"></div>
      </div>
    );
  }

  const { account, topProjects } = storageInfo;
  const usagePercent = Math.min(account.usagePercent, 100);

  const getProgressColor = (percent: number) => {
    if (percent >= 90) return "bg-red-500";
    if (percent >= 75) return "bg-amber-500";
    return "bg-accent-primary";
  };

  return (
    <div
      className="card p-5 cursor-pointer hover:border-accent-primary/30 transition-colors"
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-text-muted mb-1">
            Storage Used
          </p>
          <p className="text-2xl font-semibold text-text-primary tabular-nums">
            {formatBytes(account.totalStorageUsedBytes)}
            <span className="text-sm text-text-muted ml-1">
              / {formatBytes(account.totalStorageLimitBytes)}
            </span>
          </p>
        </div>
        <div className="w-10 h-10 rounded-lg bg-linear-surface-elevated flex items-center justify-center text-text-muted">
          <DatabaseIcon size={20} />
        </div>
      </div>

      {}
      <div className="mb-4">
        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${getProgressColor(usagePercent)} transition-all duration-500`}
            style={{ width: `${usagePercent}%` }}
          />
        </div>
        <p className="text-xs text-text-muted mt-1">
          {usagePercent.toFixed(1)}% used
        </p>
      </div>

      {}
      {topProjects.length > 0 && (
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wider text-text-muted mb-2">
            Top Projects by Storage
          </p>
          <div className="space-y-2">
            {topProjects.slice(0, 3).map((project) => (
              <div
                key={project.id}
                className="flex items-center justify-between"
              >
                <span className="text-xs text-text-secondary truncate max-w-[120px]">
                  {project.name}
                </span>
                <span className="text-xs text-text-muted tabular-nums">
                  {formatBytes(project.storageUsedBytes)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Dashboard({
  onNavigateToProfiles,
  onNavigateToTarget,
  onNavigateToProjects,
}: DashboardProps) {
  const [targets, setTargets] = useState<Target[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [storageInfo, setStorageInfo] = useState<StorageInfoResponse | null>(
    null,
  );
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showStorageDetails, setShowStorageDetails] = useState(false);

  const targetIds = useMemo(() => targets.map((t) => t.id), [targets]);
  const { statuses, getStatus, getStatusData } = useTargetStatus(targetIds);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [targetsRes, profilesRes, storageRes, projectsRes] =
          await Promise.all([
            targetsApi.list(),
            profilesApi.list({ limit: 1000 }),
            storageApi.getInfo().catch(() => null),
            projectsApi.list().catch(() => ({ projects: [] })),
          ]);
        setTargets(targetsRes.targets);
        setProfiles(profilesRes.profiles);
        setStorageInfo(storageRes);
        setProjects(projectsRes.projects || []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load data");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const stats = useMemo(() => {
    const totalTargets = targets.length;
    let onlineCount = 0;

    targets.forEach((t) => {
      if (t.enabled && getStatus(t.id) === "online") {
        onlineCount++;
      }
    });

    const enabledTargets = targets.filter((t) => t.enabled).length;
    const healthPercent =
      enabledTargets > 0 ? Math.round((onlineCount / enabledTargets) * 100) : 0;

    const totalStorage = profiles.reduce((acc, p) => acc + (p.size || 0), 0);

    return {
      totalTargets,
      healthPercent,
      onlineCount,
      enabledTargets,
      totalStorage,
    };
  }, [targets, profiles, statuses, getStatus]);

  const recentTargets = useMemo(() => {
    return [...targets]
      .filter((t) => t.enabled)
      .map((t) => ({
        target: t,
        status: getStatus(t.id),
        statusData: getStatusData(t.id),
        lastSeen: getStatusData(t.id)?.t
          ? new Date(getStatusData(t.id)!.t).getTime()
          : 0,
      }))
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .slice(0, 8);
  }, [targets, statuses, getStatus, getStatusData]);

  const showQuickStart = targets.length < 3;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="loader mx-auto" />
          <p className="mt-4 text-zinc-500 text-sm">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (showStorageDetails && storageInfo) {
    return (
      <StorageDetailsView
        storageInfo={storageInfo}
        projects={projects}
        onBack={() => setShowStorageDetails(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {}
      <div>
        <h2 className="text-xl font-semibold text-text-primary">Dashboard</h2>
        <p className="text-sm text-text-muted mt-1">
          Overview of your profiling infrastructure
        </p>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircleIcon size={16} className="text-red-400 flex-shrink-0" />
          <span className="text-zinc-300">{error}</span>
        </div>
      )}

      {}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Total Targets"
          value={stats.totalTargets}
          subtitle={`${stats.enabledTargets} enabled`}
          onClick={onNavigateToProfiles}
          icon={<TargetIcon size={20} />}
        />
        <StatCard
          title="System Health"
          value={`${stats.healthPercent}%`}
          subtitle={`${stats.onlineCount} of ${stats.enabledTargets} online`}
          icon={<CheckCircleFilledIcon size={20} />}
        />
        <StorageWidget
          storageInfo={storageInfo}
          onClick={() => setShowStorageDetails(true)}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {}
        <div
          className={`${showQuickStart ? "lg:col-span-2" : "lg:col-span-3"}`}
        >
          <div className="card">
            <div className="p-4 border-b border-zinc-800/50">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-text-primary">
                    Recent Activity
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    Latest targets with profile data
                  </p>
                </div>
                <button
                  onClick={onNavigateToProfiles}
                  className="text-xs text-accent-primary hover:text-accent-primary-hover transition-colors"
                >
                  View all
                </button>
              </div>
            </div>

            {recentTargets.length === 0 ? (
              <div className="p-8 text-center">
                <div className="w-12 h-12 rounded-full bg-linear-surface-elevated mx-auto mb-3 flex items-center justify-center">
                  <TargetIcon size={24} className="text-text-muted" />
                </div>
                <p className="text-sm text-text-muted mb-3">
                  No targets configured yet
                </p>
                <button
                  onClick={onNavigateToProfiles}
                  className="btn btn-primary btn-sm"
                >
                  Add your first target
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-zinc-900/30">
                    <tr className="border-b border-zinc-800/50">
                      <th className="text-left py-2.5 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="text-left py-2.5 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                        Name
                      </th>
                      <th className="text-left py-2.5 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                        Project
                      </th>
                      <th className="text-right py-2.5 px-4 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                        Last Seen
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTargets.map(({ target, status, statusData }) => (
                      <ActivityRow
                        key={target.id}
                        target={target}
                        status={status}
                        statusData={statusData}
                        onClick={() => onNavigateToTarget(target.id)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {}
        {showQuickStart && (
          <div className="lg:col-span-1 space-y-4">
            <div>
              <h3 className="text-sm font-medium text-text-primary mb-1">
                Quick Actions
              </h3>
              <p className="text-xs text-text-muted">
                Get started with continuous profiling
              </p>
            </div>

            <QuickActionsCard
              icon={<FolderIcon size={16} />}
              title="Create a Project"
              description="Organize targets into projects for better management"
              action="Create project"
              onClick={onNavigateToProjects}
            />
          </div>
        )}
      </div>
    </div>
  );
}
