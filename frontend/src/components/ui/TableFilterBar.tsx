import { type ReactNode } from "react";
import { FilterIcon } from "@/components/ui/icons";

export interface TableFilterBarProps {
  title: string;
  totalCount?: number;
  filters?: ReactNode;
  actions?: ReactNode;
  showFilters?: boolean;
  onToggleFilters?: () => void;
  hasActiveFilters?: boolean;
  activeFilterCount?: number;
  onClearFilters?: () => void;
  className?: string;
}

export function TableFilterBar({
  title,
  totalCount,
  filters,
  actions,
  showFilters = false,
  onToggleFilters,
  hasActiveFilters = false,
  activeFilterCount = 0,
  onClearFilters,
  className = "",
}: TableFilterBarProps) {
  return (
    <div className={className}>
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-4">
          <h3 className="text-base font-medium text-text-primary">{title}</h3>
          {totalCount !== undefined && (
            <span className="text-sm text-text-muted">{totalCount} total</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          {hasActiveFilters && onClearFilters && (
            <button
              type="button"
              className="text-xs text-text-muted hover:text-text-secondary"
              onClick={onClearFilters}
            >
              Clear filters
            </button>
          )}
          {onToggleFilters && (
            <button
              type="button"
              className={`btn btn-sm ${showFilters ? "btn-primary" : "btn-secondary"}`}
              onClick={onToggleFilters}
              aria-expanded={showFilters}
              aria-controls="table-filters-panel"
            >
              <FilterIcon
                size={16}
                className="w-4 h-4 mr-1"
                aria-hidden="true"
              />
              Filters
              {hasActiveFilters && activeFilterCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-xs bg-accent-primary/20 rounded">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {}
      {showFilters && filters && (
        <div
          id="table-filters-panel"
          className="px-4 py-3 border-b border-border bg-surface-secondary/30"
        >
          {filters}
        </div>
      )}
    </div>
  );
}
