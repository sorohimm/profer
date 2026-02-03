import { FilterButtons, type FilterOption } from "./FilterButtons";

export type StatusFilter = "all" | "online" | "offline";

export interface StatusFilterButtonsProps {
  value: StatusFilter;
  onChange: (value: StatusFilter) => void;
  counts?: {
    all?: number;
    online?: number;
    offline?: number;
  };
  className?: string;
}

const STATUS_OPTIONS: FilterOption<StatusFilter>[] = [
  { value: "all", label: "All" },
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
];

export function StatusFilterButtons({
  value,
  onChange,
  counts,
  className = "",
}: StatusFilterButtonsProps) {
  return (
    <FilterButtons
      value={value}
      options={STATUS_OPTIONS}
      onChange={(v) => onChange(v as StatusFilter)}
      counts={counts}
      className={className}
    />
  );
}
