import { useCallback, useEffect, useMemo, useState } from "react";
import { targetsApi } from "@/api/profiling/api";
import { type Target, getConfigSyncStatus } from "@/api/profiling/types";
import { projectsApi } from "@/api/projects/api";
import type { APIKey, Project } from "@/api/projects/types";
import {
  type TargetStatus,
  useSmartTicker,
  useTargetStatus,
} from "@/hooks/useTargetStatus";
import { formatBytes } from "@/lib/utils/formatters";
import TargetForm from "./TargetForm";
import UnitInput, { type StorageUnit } from "./ui/UnitInput";
import {
  ConfirmDialog,
  DataTable,
  type Column,
  Pagination,
  SearchWithSuggestions,
  StatusFilterButtons,
  type StatusFilter,
} from "@/components/ui";
import { useConfirmDialog } from "@/hooks/useConfirmDialog";
import {
  CheckCircleIcon,
  ChevronLeftIcon,
  DownloadIcon,
  PlusIcon,
  TargetIcon,
  UploadIcon,
  WrenchIcon,
} from "@/components/ui/icons";

interface ProjectDetailProps {
  projectId: string;
  initialTab: string;
  onNavigateToProfiles: () => void;
  onBack: () => void;
}

type Tab = "targets" | "setup";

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

const TARGETS_PER_PAGE = 20;

function LabelChip({
  labelKey,
  value,
  onClick,
}: {
  labelKey: string;
  value: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] bg-zinc-800/50 hover:bg-zinc-700/50 border border-zinc-700/50 hover:border-zinc-600 transition-colors group"
      title={`Filter by ${labelKey}=${value}`}
    >
      <span className="text-cyan-400/80 group-hover:text-cyan-400">
        {labelKey}
      </span>
      <span className="text-zinc-500">=</span>
      <span className="text-emerald-400/80 group-hover:text-emerald-400">
        {value}
      </span>
    </button>
  );
}

function TargetsTab({
  targets,
  totalTargets,
  showArchived,
  searchQuery,
  labelsFilter,
  statusFilter,
  currentPage,
  projectId,
  loading,
  getStatus,
  getStatusData,
  onSelectTarget,
  onAddTarget,
  onEditTarget,
  onArchiveTarget,
  onUnarchiveTarget,
  onToggleArchived,
  onToggleTarget,
  onSearchChange,
  onLabelFilterChange,
  onStatusFilterChange,
  onPageChange,
}: {
  targets: Target[];
  totalTargets: number;
  showArchived: boolean;
  searchQuery: string;
  labelsFilter: Record<string, string>;
  statusFilter: StatusFilter;
  currentPage: number;
  projectId: string;
  loading: boolean;
  getStatus: (id: string) => TargetStatus;
  getStatusData: (id: string) => { t?: string; l?: number; e?: string } | null;
  onSelectTarget: () => void;
  onAddTarget: () => void;
  onEditTarget: (target: Target) => void;
  onArchiveTarget: (id: string) => void;
  onUnarchiveTarget: (id: string) => void;
  onToggleArchived: () => void;
  onToggleTarget: (target: Target) => void;
  onSearchChange: (query: string) => void;
  onLabelFilterChange: (labels: Record<string, string>) => void;
  onStatusFilterChange: (value: StatusFilter) => void;
  onPageChange: (page: number) => void;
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

  const totalPages = Math.ceil(totalTargets / TARGETS_PER_PAGE);

  const searchDisplayValue = useMemo(() => {
    const parts: string[] = [];
    for (const [key, value] of Object.entries(labelsFilter)) {
      parts.push(`${key}=${value}`);
    }
    if (searchQuery) {
      parts.push(searchQuery);
    }
    return parts.join(" ");
  }, [searchQuery, labelsFilter]);

  const handleSearchChange = (query: string) => {
    onSearchChange(query);
    onPageChange(1);
  };

  const handleLabelFilterChange = (labels: Record<string, string>) => {
    onLabelFilterChange(labels);
    onPageChange(1);
  };

  const handleStatusFilterChange = (value: StatusFilter) => {
    onStatusFilterChange(value);
    onPageChange(1);
  };

  const handleLabelClick = (key: string, value: string) => {
    onLabelFilterChange({ ...labelsFilter, [key]: value });
    onPageChange(1);
  };

  const hasFilters =
    searchQuery !== "" ||
    statusFilter !== "all" ||
    Object.keys(labelsFilter).length > 0;

  return (
    <div className="space-y-4">
      {}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 p-2 bg-zinc-900/50 rounded-lg border border-zinc-800/50">
          {}
          <SearchWithSuggestions
            value={searchDisplayValue}
            onChange={handleSearchChange}
            onLabelFilter={handleLabelFilterChange}
            projectId={projectId}
            placeholder="Search targets or type key=value..."
            className="w-[320px]"
          />

          {}
          <div className="w-px h-6 bg-zinc-700/50" />

          {}
          {!showArchived && (
            <StatusFilterButtons
              value={statusFilter}
              onChange={handleStatusFilterChange}
            />
          )}

          {}
          {!showArchived && <div className="w-px h-6 bg-zinc-700/50" />}

          {}
          <button
            onClick={onToggleArchived}
            className={`text-xs px-2.5 py-1.5 rounded-md border transition-colors whitespace-nowrap ${
              showArchived
                ? "border-amber-500/50 text-amber-400 bg-amber-500/10"
                : "border-zinc-700 text-zinc-500 hover:text-zinc-400 hover:border-zinc-600"
            }`}
          >
            {showArchived ? "Showing archived" : "Show archived"}
          </button>
        </div>

        {!showArchived && (
          <button onClick={() => onAddTarget()} className="btn btn-primary">
            <PlusIcon size={16} />
            Add Target
          </button>
        )}
      </div>

      {}
      {loading && (
        <div className="card p-8 text-center">
          <div className="loader mx-auto" />
          <p className="mt-4 text-zinc-500 text-sm">Loading targets...</p>
        </div>
      )}

      {}
      {!loading && targets.length === 0 ? (
        <div className="card p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-linear-surface-elevated mx-auto mb-3 flex items-center justify-center">
            <TargetIcon size={24} className="text-text-muted" />
          </div>
          {searchQuery || Object.keys(labelsFilter).length > 0 ? (
            <>
              <h3 className="text-base font-medium text-text-primary mb-1">
                No targets found matching your filters
              </h3>
              <p className="text-sm text-text-muted mb-4">
                Try different search terms or clear the filters
              </p>
              <button
                onClick={() => {
                  onSearchChange("");
                  onLabelFilterChange({});
                }}
                className="btn btn-secondary btn-sm"
              >
                Clear filters
              </button>
            </>
          ) : hasFilters ? (
            <>
              <h3 className="text-base font-medium text-text-primary mb-1">
                No targets match your filters
              </h3>
              <p className="text-sm text-text-muted mb-4">
                Try adjusting your filter criteria
              </p>
            </>
          ) : showArchived ? (
            <>
              <h3 className="text-base font-medium text-text-primary mb-1">
                No archived targets
              </h3>
              <p className="text-sm text-text-muted mb-4">
                Archived targets will appear here
              </p>
            </>
          ) : (
            <>
              <h3 className="text-base font-medium text-text-primary mb-1">
                No targets in this project
              </h3>
              <p className="text-sm text-text-muted mb-4">
                Add targets to this project or check the Setup tab for SDK
                integration
              </p>
              <button
                onClick={() => onAddTarget()}
                className="btn btn-primary btn-sm"
              >
                <PlusIcon size={16} />
                Add Target
              </button>
            </>
          )}
        </div>
      ) : (
        !loading && (
          <DataTable<Target>
            columns={
              [
                {
                  key: "status",
                  header: "Status",
                  render: (target) => {
                    const isArchived = !!target.archivedAt;
                    const status = isArchived
                      ? ("offline" as TargetStatus)
                      : target.enabled
                        ? getStatus(target.id)
                        : ("offline" as TargetStatus);
                    return (
                      <div className="flex items-center gap-2">
                        <StatusIndicator status={status} />
                        <span
                          className={`text-xs font-medium ${isArchived ? "text-zinc-600" : statusColor[status]}`}
                        >
                          {isArchived ? "Archived" : statusLabel[status]}
                        </span>
                      </div>
                    );
                  },
                },
                {
                  key: "name",
                  header: "Name",
                  render: (target) => {
                    const isArchived = !!target.archivedAt;
                    return (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTarget();
                        }}
                        className={`font-medium text-sm transition-colors ${
                          isArchived
                            ? "text-zinc-500 hover:text-zinc-400"
                            : "text-text-primary hover:text-accent-primary"
                        }`}
                      >
                        {target.name}
                      </button>
                    );
                  },
                },
                {
                  key: "labels",
                  header: "Labels",
                  render: (target) => (
                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                      {Object.entries(target.labels || {})
                        .slice(0, 3)
                        .map(([key, value]) => (
                          <LabelChip
                            key={key}
                            labelKey={key}
                            value={value}
                            onClick={() => handleLabelClick(key, value)}
                          />
                        ))}
                      {Object.keys(target.labels || {}).length > 3 && (
                        <span className="text-[10px] text-zinc-500">
                          +{Object.keys(target.labels).length - 3}
                        </span>
                      )}
                    </div>
                  ),
                },
                {
                  key: "mode",
                  header: "Mode",
                  render: (target) =>
                    target.mode === "push" ? (
                      (() => {
                        const syncStatus = getConfigSyncStatus(target);
                        const statusStyles = {
                          synced: "bg-emerald-500/5 text-emerald-400/70",
                          sdk: "bg-violet-500/5 text-violet-400/70",
                          ui: "bg-blue-500/5 text-blue-400/70",
                          unknown: "bg-zinc-500/5 text-zinc-400/70",
                        };
                        const labels = {
                          synced: "Synced",
                          sdk: "SDK",
                          ui: "UI",
                          unknown: "...",
                        };
                        const titles = {
                          synced: "Server config matches SDK config",
                          sdk: "Using SDK configuration",
                          ui: "Configuration overridden from UI",
                          unknown: "Awaiting SDK configuration",
                        };
                        return (
                          <div className="flex items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-500/10 text-violet-400 border border-violet-500/20"
                              title="Agent pushes profiles to server"
                            >
                              <UploadIcon size={10} />
                              Push
                            </span>
                            <span
                              className={`inline-flex items-center px-1 py-0.5 rounded text-[9px] font-medium ${statusStyles[syncStatus]}`}
                              title={titles[syncStatus]}
                            >
                              {labels[syncStatus]}
                            </span>
                          </div>
                        );
                      })()
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                        title="Server pulls profiles from target"
                      >
                        <DownloadIcon size={10} />
                        Pull
                      </span>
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
                  key: "lastSeen",
                  header: "Last Seen",
                  align: "right",
                  render: (target) => {
                    const isArchived = !!target.archivedAt;
                    const statusData = getStatusData(target.id);
                    return isArchived ? (
                      <span className="text-xs text-zinc-600">
                        {new Date(target.archivedAt!).toLocaleDateString()}
                      </span>
                    ) : (
                      <LastSeenTicker timestamp={statusData?.t} />
                    );
                  },
                },
                {
                  key: "actions",
                  header: "Actions",
                  align: "right",
                  render: (target) => {
                    const isArchived = !!target.archivedAt;
                    return (
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {isArchived ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnarchiveTarget(target.id);
                            }}
                            className="btn btn-ghost btn-sm text-xs text-emerald-500 hover:text-emerald-400"
                          >
                            Restore
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditTarget(target);
                              }}
                              className="btn btn-ghost btn-sm text-xs"
                            >
                              Edit
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleTarget(target);
                              }}
                              className="btn btn-ghost btn-sm text-xs"
                            >
                              {target.enabled ? "Disable" : "Enable"}
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onArchiveTarget(target.id);
                              }}
                              className="btn btn-ghost btn-sm text-xs text-zinc-500 hover:text-amber-400"
                            >
                              Archive
                            </button>
                          </>
                        )}
                      </div>
                    );
                  },
                },
              ] satisfies Column<Target>[]
            }
            data={targets}
            keyExtractor={(t) => t.id}
            rowClassName={(target) => {
              const isArchived = !!target.archivedAt;
              return isArchived ? "opacity-50" : "";
            }}
          />
        )
      )}

      {/* Pagination */}
      {!loading && totalTargets > 0 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalTargets}
          itemsPerPage={TARGETS_PER_PAGE}
          onPageChange={onPageChange}
          itemLabel="targets"
        />
      )}
    </div>
  );
}

function SetupTab({
  project,
  apiKeys,
  onCreateKey,
  onRevokeKey,
  onDeleteKey,
  onUpdateStorageLimit,
  onClearStorageData,
  onProjectUpdated,
}: {
  project: Project;
  apiKeys: APIKey[];
  onCreateKey: (name: string) => Promise<string | undefined>;
  onRevokeKey: (keyId: string) => Promise<void>;
  onDeleteKey: (keyId: string) => Promise<void>;
  onUpdateStorageLimit: (limitBytes: number) => Promise<void>;
  onClearStorageData: () => Promise<void>;
  onProjectUpdated: () => void;
}) {
  const { showConfirm, confirmState, handleConfirm, handleCancel } =
    useConfirmDialog();
  const [newKeyName, setNewKeyName] = useState("");
  const [creating, setCreating] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Storage settings state
  const [storageLimitValue, setStorageLimitValue] = useState("");
  const [storageLimitUnit, setStorageLimitUnit] = useState<StorageUnit>("GB");
  const [updatingLimit, setUpdatingLimit] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageSuccess, setStorageSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (project.storageLimitBytes > 0) {
      const limitInTB = project.storageLimitBytes / (1024 * 1024 * 1024 * 1024);
      if (limitInTB >= 1) {
        setStorageLimitValue(limitInTB.toString());
        setStorageLimitUnit("TB");
      } else {
        const limitInGB = project.storageLimitBytes / (1024 * 1024 * 1024);
        if (limitInGB >= 1) {
          setStorageLimitValue(limitInGB.toString());
          setStorageLimitUnit("GB");
        } else {
          const limitInMB = project.storageLimitBytes / (1024 * 1024);
          setStorageLimitValue(limitInMB.toString());
          setStorageLimitUnit("MB");
        }
      }
    }
  }, [project.storageLimitBytes]);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    setCreating(true);
    setError(null);
    try {
      const plainKey = await onCreateKey(newKeyName.trim());
      setNewKeyName("");
      if (plainKey) {
        setNewlyCreatedKey(plainKey);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create key");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateStorageLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingLimit(true);
    setStorageError(null);
    setStorageSuccess(null);

    try {
      const value = parseFloat(storageLimitValue);
      if (isNaN(value) || value < 0) {
        throw new Error("Please enter a valid positive number");
      }

      const multipliers: Record<StorageUnit, number> = {
        MB: 1024 * 1024,
        GB: 1024 * 1024 * 1024,
        TB: 1024 * 1024 * 1024 * 1024,
      };
      const limitBytes = Math.floor(value * multipliers[storageLimitUnit]);

      await onUpdateStorageLimit(limitBytes);
      setStorageSuccess("Storage limit updated");
      onProjectUpdated();
      setTimeout(() => setStorageSuccess(null), 3000);
    } catch (e) {
      setStorageError(
        e instanceof Error ? e.message : "Failed to update limit",
      );
    } finally {
      setUpdatingLimit(false);
    }
  };

  const handleClearStorageData = async () => {
    const confirmed = await showConfirm({
      title: "Clear Project Data",
      message:
        "Are you sure you want to clear all project data? This will reset the storage counter. This action cannot be undone.",
      confirmText: "Clear Data",
      variant: "danger",
    });
    if (!confirmed) return;

    setClearingData(true);
    setStorageError(null);
    setStorageSuccess(null);

    try {
      await onClearStorageData();
      setStorageSuccess("Project data cleared");
      onProjectUpdated();
      setTimeout(() => setStorageSuccess(null), 3000);
    } catch (e) {
      setStorageError(e instanceof Error ? e.message : "Failed to clear data");
    } finally {
      setClearingData(false);
    }
  };

  const activeKeys = apiKeys.filter((k) => !k.isRevoked);

  return (
    <div className="space-y-6">
      {}
      <div className="card">
        <div className="p-4 border-b border-zinc-800/50">
          <h3 className="text-sm font-medium text-text-primary">
            Project Keys
          </h3>
          <p className="text-xs text-text-muted mt-1">
            Keys for Agent(SDK) integration. Prefix:{" "}
            <code className="text-accent-primary">gp_proj_</code>
          </p>
        </div>

        <div className="p-4 space-y-4">
          {error && <div className="alert alert-error text-sm">{error}</div>}

          {}
          {newlyCreatedKey && (
            <div className="p-3 rounded-lg bg-accent-success/10 border border-accent-success/20">
              <div className="flex items-start gap-3">
                <CheckCircleIcon
                  size={20}
                  className="text-accent-success flex-shrink-0 mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-accent-success">
                    Key Created
                  </p>
                  <p className="text-xs text-text-muted mt-1 mb-2">
                    Copy this key now. You won't see it again!
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 bg-linear-surface p-2 rounded text-xs font-mono text-text-primary break-all">
                      {newlyCreatedKey}
                    </code>
                    <button
                      onClick={() =>
                        navigator.clipboard.writeText(newlyCreatedKey)
                      }
                      className="btn btn-secondary btn-sm text-xs"
                    >
                      Copy
                    </button>
                  </div>
                  <button
                    onClick={() => setNewlyCreatedKey(null)}
                    className="text-xs text-text-muted hover:text-text-secondary mt-2"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          {}
          <form onSubmit={handleCreateKey} className="flex gap-2">
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key name (e.g., production-sdk)"
              className="input flex-1"
            />
            <button
              type="submit"
              disabled={creating || !newKeyName.trim()}
              className="btn btn-primary"
            >
              {creating ? (
                <span className="loader loader-sm" />
              ) : (
                "Generate Key"
              )}
            </button>
          </form>

          {}
          {activeKeys.length > 0 && (
            <div className="space-y-2">
              {activeKeys.map((key) => (
                <div
                  key={key.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-linear-surface"
                >
                  <div>
                    <span className="text-sm font-medium text-text-primary">
                      {key.name}
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <code className="text-xs text-text-muted">
                        {key.keyPrefix}...
                      </code>
                      {key.lastUsedAt && (
                        <span className="text-xs text-text-muted">
                          Last used:{" "}
                          {new Date(key.lastUsedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => onRevokeKey(key.id)}
                      className="btn btn-ghost btn-sm text-xs text-amber-500 hover:text-amber-400"
                    >
                      Revoke
                    </button>
                    <button
                      onClick={() => onDeleteKey(key.id)}
                      className="btn btn-ghost btn-sm text-xs text-red-400 hover:text-red-300"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {}
      <div className="card">
        <div className="p-4 border-b border-zinc-800/50">
          <h3 className="text-sm font-medium text-text-primary">
            Storage Management
          </h3>
          <p className="text-xs text-text-muted mt-1">
            Configure storage limits and manage project data
          </p>
        </div>

        <div className="p-4 space-y-5">
          {storageError && (
            <div className="alert alert-error text-sm">{storageError}</div>
          )}
          {storageSuccess && (
            <div className="alert alert-success text-sm">{storageSuccess}</div>
          )}

          {}
          <div>
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-wide">
              Current Usage
            </span>
            <div className="mt-2">
              {}
              {project.storageLimitBytes > 0 ? (
                <>
                  <div className="w-full bg-zinc-800 rounded-full h-2.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        project.storageUsedBytes / project.storageLimitBytes >=
                        0.95
                          ? "bg-rose-500"
                          : project.storageUsedBytes /
                                project.storageLimitBytes >=
                              0.8
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{
                        width: `${Math.min(100, (project.storageUsedBytes / project.storageLimitBytes) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-sm">
                    <span className="text-zinc-500">Used: </span>
                    <span className="text-zinc-100 font-medium">
                      {formatBytes(project.storageUsedBytes)}
                    </span>
                    <span className="text-zinc-500"> / </span>
                    <span className="text-zinc-100 font-medium">
                      {formatBytes(project.storageLimitBytes)}
                    </span>
                    <span className="text-zinc-500"> (</span>
                    <span className="text-zinc-100 font-medium">
                      {(
                        (project.storageUsedBytes / project.storageLimitBytes) *
                        100
                      ).toFixed(1)}
                      %
                    </span>
                    <span className="text-zinc-500">)</span>
                  </p>
                </>
              ) : (
                <p className="text-sm">
                  <span className="text-zinc-500">Used: </span>
                  <span className="text-zinc-100 font-medium">
                    {formatBytes(project.storageUsedBytes)}
                  </span>
                  <span className="text-zinc-500"> / </span>
                  <span className="text-zinc-400 italic">Unlimited</span>
                </p>
              )}
            </div>
          </div>

          {}
          <div>
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-wide">
              Storage Limit
            </span>
            <form onSubmit={handleUpdateStorageLimit} className="mt-2">
              <div className="flex items-center gap-2 max-w-[50%]">
                <UnitInput
                  value={storageLimitValue}
                  unit={storageLimitUnit}
                  onValueChange={setStorageLimitValue}
                  onUnitChange={setStorageLimitUnit}
                  placeholder="0"
                  disabled={updatingLimit}
                />
                <button
                  type="submit"
                  disabled={updatingLimit}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-md text-sm text-zinc-100 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {updatingLimit ? (
                    <span className="loader loader-sm" />
                  ) : (
                    "Update"
                  )}
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                Set to 0 for unlimited storage. Limit applies to new profiles
                only.
              </p>
            </form>
          </div>

          {}
          <div className="pt-5 mt-5 border-t border-zinc-800">
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-wide">
              Clear Project Data
            </span>
            <div className="mt-2 flex items-center justify-between">
              <p className="text-sm text-zinc-400">
                Delete all stored profiles and reset the storage counter.
              </p>
              <button
                onClick={handleClearStorageData}
                disabled={clearingData || project.storageUsedBytes === 0}
                className="px-4 py-2 bg-transparent border border-zinc-700 rounded-md text-sm text-zinc-300 font-medium transition-colors hover:border-rose-500/50 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-zinc-700 disabled:hover:text-zinc-300 disabled:hover:bg-transparent"
              >
                {clearingData ? (
                  <span className="loader loader-sm" />
                ) : (
                  "Clear Data"
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {}
      <div className="card p-4">
        <h3 className="text-sm font-medium text-text-primary mb-3">
          Project Information
        </h3>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-text-muted">Project ID</span>
            <p className="font-mono text-xs text-text-secondary mt-0.5">
              {project.id}
            </p>
          </div>
          <div>
            <span className="text-text-muted">Slug</span>
            <p className="font-mono text-xs text-text-secondary mt-0.5">
              {project.slug}
            </p>
          </div>
          <div>
            <span className="text-text-muted">Created</span>
            <p className="text-text-secondary mt-0.5">
              {new Date(project.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div>
            <span className="text-text-muted">Updated</span>
            <p className="text-text-secondary mt-0.5">
              {new Date(project.updatedAt).toLocaleDateString()}
            </p>
          </div>
        </div>
      </div>
      <ConfirmDialog
        {...confirmState}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}

export default function ProjectDetail({
  projectId,
  initialTab,
  onNavigateToProfiles,
  onBack,
}: ProjectDetailProps) {
  const { showConfirm, confirmState, handleConfirm, handleCancel } =
    useConfirmDialog();
  const [project, setProject] = useState<Project | null>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [totalTargets, setTotalTargets] = useState(0);
  const [apiKeys, setApiKeys] = useState<APIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [targetsLoading, setTargetsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>(
    (initialTab as Tab) || "targets",
  );
  const [showTargetForm, setShowTargetForm] = useState(false);
  const [editingTarget, setEditingTarget] = useState<Target | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [labelsFilter, setLabelsFilter] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);

  const targetIds = useMemo(() => targets.map((t) => t.id), [targets]);
  const { getStatus, getStatusData } = useTargetStatus(targetIds);

  const loadTargets = useCallback(async () => {
    setTargetsLoading(true);
    try {
      const response = await targetsApi.list({
        projectId,
        archived: showArchived || undefined,
        search: searchQuery || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        labels: Object.keys(labelsFilter).length > 0 ? labelsFilter : undefined,
        limit: TARGETS_PER_PAGE,
        offset: (currentPage - 1) * TARGETS_PER_PAGE,
      });
      setTargets(response.targets);
      setTotalTargets(response.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load targets");
    } finally {
      setTargetsLoading(false);
    }
  }, [
    projectId,
    showArchived,
    searchQuery,
    labelsFilter,
    statusFilter,
    currentPage,
  ]);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [projectRes, keysRes] = await Promise.all([
          projectsApi.get(projectId),
          projectsApi.listAPIKeys(projectId),
        ]);
        setProject(projectRes);
        setApiKeys(keysRes.apiKeys || []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load project");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [projectId]);

  useEffect(() => {
    loadTargets();
  }, [loadTargets]);

  const handleCreateKey = async (name: string): Promise<string | undefined> => {
    const result = await projectsApi.createAPIKey(projectId, { name });
    const keysRes = await projectsApi.listAPIKeys(projectId);
    setApiKeys(keysRes.apiKeys || []);
    return result.plainKey;
  };

  const handleRevokeKey = async (keyId: string) => {
    const confirmed = await showConfirm({
      title: "Revoke API Key",
      message: "Are you sure you want to revoke this key?",
      confirmText: "Revoke",
      variant: "warning",
    });
    if (!confirmed) return;
    await projectsApi.revokeAPIKey(projectId, keyId);
    const keysRes = await projectsApi.listAPIKeys(projectId);
    setApiKeys(keysRes.apiKeys || []);
  };

  const handleDeleteKey = async (keyId: string) => {
    const confirmed = await showConfirm({
      title: "Delete API Key",
      message:
        "Are you sure you want to delete this key? This action cannot be undone.",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    await projectsApi.deleteAPIKey(projectId, keyId);
    const keysRes = await projectsApi.listAPIKeys(projectId);
    setApiKeys(keysRes.apiKeys || []);
  };

  const handleUpdateStorageLimit = async (limitBytes: number) => {
    await projectsApi.updateStorageLimit(projectId, limitBytes);
  };

  const handleClearStorageData = async () => {
    await projectsApi.clearStorageData(projectId);
  };

  const handleProjectUpdated = async () => {
    const projectRes = await projectsApi.get(projectId);
    setProject(projectRes);
  };

  const handleTargetSave = async () => {
    setShowTargetForm(false);
    setEditingTarget(null);
    await loadTargets();
  };

  const handleArchiveTarget = async (id: string) => {
    const confirmed = await showConfirm({
      title: "Archive Target",
      message:
        "Are you sure you want to archive this target? Connected agents will pause collection.",
      confirmText: "Archive",
      variant: "warning",
    });
    if (!confirmed) return;
    await targetsApi.archive(id);
    await loadTargets();
  };

  const handleUnarchiveTarget = async (id: string) => {
    await targetsApi.unarchive(id);
    await loadTargets();
  };

  const handleToggleTarget = async (target: Target) => {
    try {
      if (target.enabled) {
        await targetsApi.disable(target.id);
      } else {
        await targetsApi.enable(target.id);
      }
      await loadTargets();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to toggle target");
    }
  };

  const handleShowArchivedToggle = () => {
    setShowArchived(!showArchived);
    setSearchQuery("");
    setLabelsFilter({});
    setStatusFilter("all");
    setCurrentPage(1);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="loader mx-auto" />
          <p className="mt-4 text-zinc-500 text-sm">Loading project...</p>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="btn btn-ghost text-sm">
          <ChevronLeftIcon size={16} className="mr-1" />
          Back to Projects
        </button>
        <div className="alert alert-error">{error || "Project not found"}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {}
      <div className="flex items-center gap-4">
        <button onClick={onBack} className="btn btn-ghost btn-sm">
          <ChevronLeftIcon size={16} />
        </button>
        <div>
          <h2 className="text-xl font-semibold text-text-primary">
            {project.name}
          </h2>
          <p className="text-sm text-text-muted font-mono">{project.slug}</p>
        </div>
      </div>

      {}
      <div className="flex gap-1 border-b border-zinc-800/50">
        <button
          onClick={() => setActiveTab("targets")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "targets"
              ? "border-accent-primary text-accent-primary"
              : "border-transparent text-text-muted hover:text-text-secondary"
          }`}
        >
          <span className="flex items-center gap-2">
            <TargetIcon size={16} />
            Targets
            {totalTargets > 0 && (
              <span className="text-xs bg-linear-surface px-1.5 py-0.5 rounded">
                {totalTargets}
              </span>
            )}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("setup")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "setup"
              ? "border-accent-primary text-accent-primary"
              : "border-transparent text-text-muted hover:text-text-secondary"
          }`}
        >
          <span className="flex items-center gap-2">
            <WrenchIcon size={16} />
            Setup
          </span>
        </button>
      </div>

      {}
      {activeTab === "targets" && (
        <TargetsTab
          targets={targets}
          totalTargets={totalTargets}
          showArchived={showArchived}
          searchQuery={searchQuery}
          labelsFilter={labelsFilter}
          statusFilter={statusFilter}
          currentPage={currentPage}
          projectId={projectId}
          loading={targetsLoading}
          getStatus={getStatus}
          getStatusData={getStatusData}
          onSelectTarget={onNavigateToProfiles}
          onAddTarget={() => {
            setEditingTarget(null);
            setShowTargetForm(true);
          }}
          onEditTarget={(target) => {
            setEditingTarget(target);
            setShowTargetForm(true);
          }}
          onArchiveTarget={handleArchiveTarget}
          onUnarchiveTarget={handleUnarchiveTarget}
          onToggleArchived={handleShowArchivedToggle}
          onToggleTarget={handleToggleTarget}
          onSearchChange={setSearchQuery}
          onLabelFilterChange={setLabelsFilter}
          onStatusFilterChange={setStatusFilter}
          onPageChange={setCurrentPage}
        />
      )}
      {activeTab === "setup" && (
        <SetupTab
          project={project}
          apiKeys={apiKeys}
          onCreateKey={handleCreateKey}
          onRevokeKey={handleRevokeKey}
          onDeleteKey={handleDeleteKey}
          onUpdateStorageLimit={handleUpdateStorageLimit}
          onClearStorageData={handleClearStorageData}
          onProjectUpdated={handleProjectUpdated}
        />
      )}

      {}
      {showTargetForm && (
        <TargetForm
          target={editingTarget}
          defaultProjectId={projectId}
          onSave={handleTargetSave}
          onClose={() => {
            setShowTargetForm(false);
            setEditingTarget(null);
          }}
        />
      )}
      <ConfirmDialog
        {...confirmState}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}
