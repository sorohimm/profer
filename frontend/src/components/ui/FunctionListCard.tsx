import { memo, useMemo, useState } from "react";

type SortBy = "self" | "total";

interface FunctionItem {
  name: string;
  self: number;
  total: number;
  selfPercent: number;
  totalPercent: number;
}

interface FunctionListCardProps {
  title: string;

  functions: FunctionItem[];

  formatValue: (value: number) => string;

  formatPercent: (value: number) => string;

  onFunctionClick?: (name: string) => void;

  maxItems?: number;

  className?: string;
}

function shortenName(name: string): string {
  const parts = name.split("/");
  if (parts.length > 2) {
    return "\u2026/" + parts.slice(-2).join("/");
  }
  return name;
}

const FunctionListCardComponent: React.FC<FunctionListCardProps> = ({
  title,
  functions,
  formatValue,
  formatPercent,
  onFunctionClick,
  maxItems = 10,
  className = "",
}) => {
  const [sortBy, setSortBy] = useState<SortBy>("self");

  const sortedFunctions = useMemo(() => {
    const sorted = [...functions];
    if (sortBy === "total") {
      sorted.sort((a, b) => b.total - a.total);
    } else {
      sorted.sort((a, b) => b.self - a.self);
    }
    return sorted.slice(0, maxItems);
  }, [functions, sortBy, maxItems]);

  return (
    <div className={`card p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-medium text-text-secondary">{title}</h4>
        <div className="flex items-center gap-2">
          <span className="text-xs text-text-muted">Sort:</span>
          <div
            className="flex rounded-md overflow-hidden"
            style={{ border: "1px solid rgba(120, 160, 140, 0.15)" }}
          >
            <button
              onClick={() => setSortBy("self")}
              className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                sortBy === "self"
                  ? "bg-accent-primary/20 text-accent-primary"
                  : "bg-surface-primary text-text-muted hover:text-text-secondary hover:bg-surface-secondary"
              }`}
            >
              Self
            </button>
            <button
              onClick={() => setSortBy("total")}
              className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                sortBy === "total"
                  ? "bg-accent-primary/20 text-accent-primary"
                  : "bg-surface-primary text-text-muted hover:text-text-secondary hover:bg-surface-secondary"
              }`}
            >
              Total
            </button>
          </div>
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
              {formatValue(sortBy === "self" ? func.self : func.total)}
            </span>
            <span className="font-mono text-[10px] text-accent-primary flex-shrink-0 w-12 text-right">
              {formatPercent(
                sortBy === "self" ? func.selfPercent : func.totalPercent,
              )}
            </span>
          </button>
        ))}
        {sortedFunctions.length === 0 && (
          <p className="text-xs text-text-disabled py-2 text-center">No data</p>
        )}
      </div>
    </div>
  );
};

export const FunctionListCard = memo(FunctionListCardComponent);
FunctionListCard.displayName = "FunctionListCard";
