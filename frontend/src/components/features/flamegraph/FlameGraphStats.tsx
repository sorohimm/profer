import React, { memo, useMemo, useState } from "react";
import type { TopFunction } from "./types";
import {
  formatValue,
  formatPercent,
  getProfileTypeLabel,
  getUnitLabel,
} from "./utils/format";

type SortBy = "self" | "total";

interface FlameGraphStatsProps {
  topFunctions: TopFunction[];
  totalValue: number;
  uniqueFunctions: number;
  maxDepth: number;
  profileType?: string;
  unit?: string;
  capturedAt?: string;
  onFunctionClick?: (name: string) => void;
}

const FlameGraphStatsComponent: React.FC<FlameGraphStatsProps> = ({
  topFunctions,
  totalValue,
  uniqueFunctions,
  maxDepth,
  profileType,
  unit,
  capturedAt,
  onFunctionClick,
}) => {
  const [sortBy, setSortBy] = useState<SortBy>("self");

  const sortedFunctions = useMemo(() => {
    if (sortBy === "total") {
      return [...topFunctions].sort((a, b) => b.total - a.total);
    }
    return topFunctions;
  }, [topFunctions, sortBy]);

  return (
    <div className="space-y-3">
      {}
      <div className="card p-3">
        <h4 className="text-xs font-medium text-text-secondary mb-2">
          Profile Statistics
        </h4>
        <div className="space-y-1.5 text-xs">
          <StatRow
            label="Total"
            value={formatValue(totalValue, profileType, unit)}
          />
          <StatRow
            label="Unique funcs"
            value={uniqueFunctions.toLocaleString()}
          />
          <StatRow label="Max depth" value={maxDepth.toString()} />
          <StatRow
            label="Type"
            value={getProfileTypeLabel(profileType || "")}
          />
          <StatRow label="Unit" value={getUnitLabel(profileType)} />
          {capturedAt && (
            <StatRow
              label="Captured"
              value={new Date(capturedAt).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            />
          )}
        </div>
      </div>

      {}
      <div className="card p-3">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-medium text-text-secondary">
            Top Functions
          </h4>
          <div className="flex rounded-md overflow-hidden border border-border-primary">
            <button
              onClick={() => setSortBy("self")}
              className={`px-2 py-0.5 text-[10px] font-medium transition-colors ${
                sortBy === "self"
                  ? "bg-accent-primary/20 text-accent-primary"
                  : "bg-surface-primary text-text-muted hover:text-text-secondary"
              }`}
            >
              Self
            </button>
            <button
              onClick={() => setSortBy("total")}
              className={`px-2 py-0.5 text-[10px] font-medium transition-colors ${
                sortBy === "total"
                  ? "bg-accent-primary/20 text-accent-primary"
                  : "bg-surface-primary text-text-muted hover:text-text-secondary"
              }`}
            >
              Total
            </button>
          </div>
        </div>
        <div className="space-y-0.5">
          {sortedFunctions.map((func, idx) => (
            <button
              key={idx}
              className="flex items-center gap-2 w-full text-left px-1.5 py-1 rounded hover:bg-surface-secondary transition-colors group"
              onClick={() => onFunctionClick?.(func.name)}
              title={func.name}
            >
              <span className="text-[10px] text-text-disabled w-4 text-right flex-shrink-0">
                {idx + 1}.
              </span>
              <span className="font-mono text-[10px] text-text-primary truncate flex-1 group-hover:text-accent-primary">
                {shortenName(func.name)}
              </span>
              <span className="font-mono text-[10px] text-text-muted flex-shrink-0">
                {formatValue(
                  sortBy === "self" ? func.self : func.total,
                  profileType,
                  unit,
                )}
              </span>
              <span className="font-mono text-[10px] text-accent-primary flex-shrink-0 w-10 text-right">
                {formatPercent(
                  sortBy === "self" ? func.selfPercent : func.totalPercent,
                )}
              </span>
            </button>
          ))}
          {sortedFunctions.length === 0 && (
            <p className="text-xs text-text-disabled py-2">No data</p>
          )}
        </div>
      </div>
    </div>
  );
};

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-text-muted">{label}:</span>
      <span className="font-mono text-text-primary">{value}</span>
    </div>
  );
}

function shortenName(name: string): string {
  const parts = name.split("/");
  if (parts.length > 2) {
    return "\u2026/" + parts.slice(-2).join("/");
  }
  return name;
}

export const FlameGraphStats = memo(FlameGraphStatsComponent);
FlameGraphStats.displayName = "FlameGraphStats";
