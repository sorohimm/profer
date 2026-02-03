import React, { memo } from "react";

interface BreadcrumbEntry {
  name: string;
  index: number;
}

interface FlameGraphBreadcrumbProps {
  breadcrumbs: BreadcrumbEntry[];
  onNavigate: (index: number) => void;
}

const FlameGraphBreadcrumbComponent: React.FC<FlameGraphBreadcrumbProps> = ({
  breadcrumbs,
  onNavigate,
}) => {
  if (breadcrumbs.length <= 1) return null;

  return (
    <nav
      className="flex items-center gap-1 text-xs overflow-x-auto py-1"
      aria-label="Flame graph zoom breadcrumb"
    >
      {breadcrumbs.map((entry, idx) => {
        const isLast = idx === breadcrumbs.length - 1;

        const displayName =
          entry.name.length > 30
            ? entry.name.slice(0, 27) + "\u2026"
            : entry.name;

        return (
          <React.Fragment key={idx}>
            {idx > 0 && (
              <span className="text-text-disabled select-none">\u203a</span>
            )}
            {isLast ? (
              <span
                className="font-mono text-accent-primary truncate max-w-[200px]"
                title={entry.name}
              >
                {displayName}
              </span>
            ) : (
              <button
                onClick={() => onNavigate(entry.index)}
                className="font-mono text-text-muted hover:text-text-primary truncate max-w-[200px] transition-colors"
                title={entry.name}
              >
                {displayName}
              </button>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};

export const FlameGraphBreadcrumb = memo(FlameGraphBreadcrumbComponent);
FlameGraphBreadcrumb.displayName = "FlameGraphBreadcrumb";
