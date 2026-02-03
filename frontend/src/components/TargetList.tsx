import { useEffect, useMemo, useState } from "react";
import { type Target, targetsApi, getConfigSyncStatus } from "@/api";
import {
  type TargetStatus,
  useSmartTicker,
  useTargetStatus,
} from "@/hooks/useTargetStatus";
import TargetForm from "./TargetForm";
import {
  WarningIcon,
  PlusIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  XCircleIcon,
  ServerStackIcon,
} from "@/components/ui/icons";
import { ConfirmDialog } from "@/components/ui";
import { useConfirmDialog } from "@/hooks/useConfirmDialog";

interface TargetListProps {
  onSelectTarget: (id: string) => void;
}

function StatusIndicator({
  status,
  isPulsing,
}: {
  status: TargetStatus;
  isPulsing?: boolean;
}) {
  const colors: Record<TargetStatus, string> = {
    online: "bg-emerald-500",
    stale: "bg-amber-500",
    offline: "bg-zinc-500",
    unknown: "bg-zinc-600",
  };

  return (
    <span className="relative flex h-2.5 w-2.5">
      {isPulsing && status === "online" && (
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full ${colors[status]} opacity-75`}
        />
      )}
      <span
        className={`relative inline-flex rounded-full h-2.5 w-2.5 ${colors[status]} transition-colors duration-500`}
      />
    </span>
  );
}

function LastSeenTicker({ timestamp }: { timestamp?: string }) {
  const elapsed = useSmartTicker(timestamp);

  if (!elapsed) return <span className="text-zinc-600">—</span>;

  return <span className="text-zinc-500 tabular-nums">{elapsed}</span>;
}

function TargetRow({
  target,
  status,
  statusData,
  onSelect,
  onToggle,
  onEdit,
  onDelete,
  onTest,
  isTesting,
}: {
  target: Target;
  status: TargetStatus;
  statusData: { t?: string; l?: number; e?: string } | null;
  onSelect: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTest: () => void;
  isTesting: boolean;
}) {
  const [isPulsing, setIsPulsing] = useState(false);
  const prevTimestamp = useMemo(() => statusData?.t, [statusData?.t]);

  useEffect(() => {
    if (statusData?.t && statusData.t !== prevTimestamp) {
      setIsPulsing(true);
      const timeout = setTimeout(() => setIsPulsing(false), 1000);
      return () => clearTimeout(timeout);
    }
  }, [statusData?.t, prevTimestamp]);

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

  return (
    <tr className="group border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
      <td className="py-3 px-4">
        <div className="flex items-center gap-3">
          <StatusIndicator status={status} isPulsing={isPulsing} />
          <div className="flex flex-col">
            <span className={`text-xs font-medium ${statusTextColor[status]}`}>
              {statusLabel[status]}
            </span>
            <span className="text-xs">
              <LastSeenTicker timestamp={statusData?.t} />
            </span>
          </div>
        </div>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <button
            onClick={onSelect}
            className="text-text-primary font-medium hover:text-accent-primary transition-colors"
          >
            {target.name}
          </button>
          {target.mode === "push" &&
            (() => {
              const syncStatus = getConfigSyncStatus(target);
              const styles = {
                synced:
                  "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
                sdk: "bg-violet-500/10 text-violet-400 border-violet-500/20",
                ui: "bg-blue-500/10 text-blue-400 border-blue-500/20",
                unknown: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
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
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${styles[syncStatus]}`}
                  title={titles[syncStatus]}
                >
                  {labels[syncStatus]}
                </span>
              );
            })()}
        </div>
      </td>
      <td className="py-3 px-4">
        <span className="font-mono text-xs text-zinc-500">{target.url}</span>
      </td>
      <td className="py-3 px-4 text-center">
        {statusData?.l !== undefined && statusData.l > 0 ? (
          <span className="text-xs text-zinc-500 tabular-nums">
            {statusData.l}ms
          </span>
        ) : (
          <span className="text-zinc-600">—</span>
        )}
      </td>
      <td className="py-3 px-4">
        <span className="text-xs text-zinc-500">
          {Object.values(target.profiles || {}).find(
            (p) => p.enabled && p.interval,
          )?.interval || "—"}
        </span>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={onTest}
            disabled={isTesting}
            className="btn btn-ghost btn-sm text-xs"
          >
            {isTesting ? <span className="loader loader-sm" /> : "Test"}
          </button>
          <button
            onClick={onSelect}
            className="btn btn-secondary btn-sm text-xs"
          >
            Profiles
          </button>
          <button onClick={onToggle} className="btn btn-ghost btn-sm text-xs">
            {target.enabled ? "Disable" : "Enable"}
          </button>
          <button onClick={onEdit} className="btn btn-ghost btn-sm text-xs">
            Edit
          </button>
          <button
            onClick={onDelete}
            className="btn btn-ghost btn-sm text-xs text-zinc-500 hover:text-amber-400"
          >
            Archive
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function TargetList({ onSelectTarget }: TargetListProps) {
  const { showConfirm, confirmState, handleConfirm, handleCancel } =
    useConfirmDialog();
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingTarget, setEditingTarget] = useState<Target | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const targetIds = useMemo(() => targets.map((t) => t.id), [targets]);
  const { statuses, connected, getStatus, getStatusData } =
    useTargetStatus(targetIds);

  async function loadTargets() {
    setLoading(true);
    setError(null);
    try {
      const response = await targetsApi.list();
      setTargets(response.targets);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load targets");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    const confirmed = await showConfirm({
      title: "Archive Target",
      message:
        "Are you sure you want to archive this target? Connected agents will pause collection.",
      confirmText: "Archive",
      variant: "warning",
    });
    if (!confirmed) return;
    try {
      await targetsApi.archive(id);
      setTargets(targets.filter((t) => t.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to archive target");
    }
  }

  async function handleToggle(target: Target) {
    try {
      if (target.enabled) {
        await targetsApi.disable(target.id);
      } else {
        await targetsApi.enable(target.id);
      }
      setTargets(
        targets.map((t) =>
          t.id === target.id ? { ...t, enabled: !t.enabled } : t,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to toggle target");
    }
  }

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

  function handleFormSave(target: Target) {
    if (editingTarget) {
      setTargets(targets.map((t) => (t.id === target.id ? target : t)));
    } else {
      setTargets([target, ...targets]);
    }
    setShowForm(false);
    setEditingTarget(null);
  }

  useEffect(() => {
    loadTargets();
  }, []);

  const statusCounts = useMemo(() => {
    const counts = { online: 0, stale: 0, offline: 0, total: targets.length };
    targets.forEach((t) => {
      const status = getStatus(t.id);
      if (status === "online") counts.online++;
      else if (status === "stale") counts.stale++;
      else counts.offline++;
    });
    return counts;
  }, [targets, statuses, getStatus]);

  return (
    <div className="space-y-6">
      {}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-text-primary">
            Monitoring Targets
          </h2>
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
                <WarningIcon size={12} className="w-3 h-3" />
                Reconnecting...
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => {
            setEditingTarget(null);
            setShowForm(true);
          }}
          className="btn btn-primary"
        >
          <PlusIcon size={16} className="w-4 h-4" />
          Add Target
        </button>
      </div>

      {}
      {error && (
        <div className="alert alert-error">
          <AlertCircleIcon
            size={16}
            className="w-4 h-4 text-red-400 flex-shrink-0"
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
              size={16}
              className="w-4 h-4 text-emerald-400 flex-shrink-0"
            />
          ) : (
            <XCircleIcon
              size={16}
              className="w-4 h-4 text-red-400 flex-shrink-0"
            />
          )}
          <span className="text-zinc-300">{testResult.message}</span>
        </div>
      )}

      {}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-center">
            <div className="loader mx-auto" />
            <p className="mt-4 text-zinc-500 text-sm">Loading targets...</p>
          </div>
        </div>
      ) : targets.length === 0 ? (
        <div className="card empty-state border border-zinc-800/50">
          <div className="empty-state-icon">
            <ServerStackIcon size={24} className="w-6 h-6" />
          </div>
          <h3 className="text-base font-medium text-text-primary mb-1">
            No targets configured
          </h3>
          <p className="text-sm text-zinc-500 mb-4">
            Add your first target to start continuous profiling
          </p>
          <button
            onClick={() => {
              setEditingTarget(null);
              setShowForm(true);
            }}
            className="btn btn-primary btn-sm"
          >
            Add Target
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-zinc-800/50 overflow-hidden">
          <table className="w-full">
            <thead className="bg-zinc-900/50">
              <tr className="border-b border-zinc-800/50">
                <th className="text-left py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                  Endpoint
                </th>
                <th className="text-center py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                  Latency
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                  Interval
                </th>
                <th className="text-right py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {targets.map((target) => (
                <TargetRow
                  key={target.id}
                  target={target}
                  status={target.enabled ? getStatus(target.id) : "offline"}
                  statusData={getStatusData(target.id)}
                  onSelect={() => onSelectTarget(target.id)}
                  onToggle={() => handleToggle(target)}
                  onEdit={() => {
                    setEditingTarget(target);
                    setShowForm(true);
                  }}
                  onDelete={() => handleDelete(target.id)}
                  onTest={() => handleTest(target.id)}
                  isTesting={testingId === target.id}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <TargetForm
          target={editingTarget}
          onSave={handleFormSave}
          onClose={() => {
            setShowForm(false);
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
