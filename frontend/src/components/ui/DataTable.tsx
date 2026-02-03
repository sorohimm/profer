import { type ReactNode, useCallback, useState } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "@/components/ui/icons";
import { Checkbox } from "./Checkbox";

export interface Column<T> {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  headerClassName?: string;
  render: (item: T, index: number) => ReactNode;
}

export interface RowGroup<T> {
  key: string;
  label: string;
  items: T[];

  totalCount?: number;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[] | RowGroup<T>[];
  keyExtractor: (item: T) => string;
  grouped?: boolean;

  onRowClick?: (item: T) => void;
  rowClassName?: (item: T, index: number) => string;
  onRowMouseEnter?: (item: T) => void;
  onRowMouseLeave?: (item: T) => void;

  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  maxSelection?: number;

  loading?: boolean;
  emptyMessage?: string;
  loadingMessage?: string;

  toolbar?: ReactNode;
  footer?: ReactNode;

  className?: string;
}

const alignClass: Record<string, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  grouped = false,
  onRowClick,
  rowClassName,
  onRowMouseEnter,
  onRowMouseLeave,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  maxSelection,
  loading = false,
  emptyMessage = "No data",
  loadingMessage = "Loading...",
  toolbar,
  footer,
  className = "",
}: DataTableProps<T>) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    new Set(),
  );

  const toggleGroup = useCallback((groupKey: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  }, []);

  const toggleSelection = useCallback(
    (id: string) => {
      if (!onSelectionChange) return;
      if (selectedIds.includes(id)) {
        onSelectionChange(selectedIds.filter((i) => i !== id));
      } else if (!maxSelection || selectedIds.length < maxSelection) {
        onSelectionChange([...selectedIds, id]);
      }
    },
    [selectedIds, onSelectionChange, maxSelection],
  );

  const totalColumns = columns.length + (selectable ? 1 : 0);

  const groups: RowGroup<T>[] = grouped
    ? (data as RowGroup<T>[])
    : [{ key: "__all__", label: "", items: data as T[] }];

  const isEmpty = groups.every((g) => g.items.length === 0);

  const renderRow = (item: T, index: number) => {
    const key = keyExtractor(item);
    const isSelected = selectedIds.includes(key);
    const baseClassName =
      "group border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors";
    const customClassName = rowClassName ? rowClassName(item, index) : "";

    return (
      <tr
        key={key}
        className={`${baseClassName} ${customClassName} ${onRowClick ? "cursor-pointer" : ""}`}
        onClick={onRowClick ? () => onRowClick(item) : undefined}
        onMouseEnter={onRowMouseEnter ? () => onRowMouseEnter(item) : undefined}
        onMouseLeave={onRowMouseLeave ? () => onRowMouseLeave(item) : undefined}
      >
        {selectable && (
          <td className="py-3 px-4 w-10">
            <Checkbox
              checked={isSelected}
              onChange={() => toggleSelection(key)}
              disabled={
                !isSelected &&
                !!maxSelection &&
                selectedIds.length >= maxSelection
              }
            />
          </td>
        )}
        {columns.map((col) => (
          <td
            key={col.key}
            className={`py-3 px-4 ${alignClass[col.align || "left"]}`}
          >
            {col.render(item, index)}
          </td>
        ))}
      </tr>
    );
  };

  const renderGroupHeader = (group: RowGroup<T>) => {
    const count = group.totalCount ?? group.items.length;
    return (
      <tr key={`group-${group.key}`} className="group-header">
        <td colSpan={totalColumns} className="p-0">
          <button
            onClick={() => toggleGroup(group.key)}
            className="w-full flex items-center gap-3 px-4 py-2.5 bg-zinc-900/80 hover:bg-zinc-800/80 border-y border-zinc-800/50 transition-colors"
          >
            <span className="flex items-center justify-center w-5 h-5 rounded bg-zinc-800 border border-zinc-700/50">
              {collapsedGroups.has(group.key) ? (
                <ChevronRightIcon size={12} className="text-text-muted" />
              ) : (
                <ChevronDownIcon size={12} className="text-text-muted" />
              )}
            </span>
            <span className="text-xs font-medium text-text-secondary">
              {group.label}
            </span>
            <span className="text-2xs text-text-muted bg-zinc-800 px-2 py-0.5 rounded-md border border-zinc-700/50">
              {count}
            </span>
          </button>
        </td>
      </tr>
    );
  };

  return (
    <div className={`card overflow-hidden ${className}`}>
      {toolbar}

      <table className="w-full">
        <thead className="bg-zinc-900/50">
          <tr className="border-b border-zinc-800/50">
            {selectable && <th className="py-3 px-4 w-10" />}
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-3 px-4 text-xs font-medium text-zinc-500 uppercase tracking-wider ${
                  alignClass[col.align || "left"]
                } ${col.headerClassName || ""}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && isEmpty ? (
            <tr>
              <td colSpan={totalColumns}>
                <div
                  className="flex items-center justify-center py-8"
                  role="status"
                >
                  <div className="text-center">
                    <div className="loader mx-auto" aria-hidden="true" />
                    <p className="mt-4 text-text-muted text-sm">
                      {loadingMessage}
                    </p>
                  </div>
                </div>
              </td>
            </tr>
          ) : isEmpty ? (
            <tr>
              <td colSpan={totalColumns}>
                <div className="text-center py-8 text-text-muted">
                  {emptyMessage}
                </div>
              </td>
            </tr>
          ) : (
            groups.map((group) => {
              const showGroupHeader = grouped && group.key !== "__all__";
              const isCollapsed = collapsedGroups.has(group.key);

              return (
                <GroupFragment key={group.key}>
                  {showGroupHeader && renderGroupHeader(group)}
                  {(!showGroupHeader || !isCollapsed) &&
                    group.items.map((item, idx) => renderRow(item, idx))}
                </GroupFragment>
              );
            })
          )}
        </tbody>
      </table>

      {footer}
    </div>
  );
}

function GroupFragment({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
