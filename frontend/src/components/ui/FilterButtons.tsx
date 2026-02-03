import { memo } from "react";

export interface FilterOption<T extends string = string> {
  value: T;
  label: string;

  colorVariant?: string;
}

export interface FilterButtonsProps<T extends string = string> {
  value: T | T[];

  options: FilterOption<T>[];

  onChange: (value: T | T[]) => void;

  multiple?: boolean;

  counts?: Partial<Record<T, number>>;

  className?: string;

  size?: "sm" | "md";
}

function FilterButtonsInner<T extends string = string>({
  value,
  options,
  onChange,
  multiple = false,
  counts,
  className = "",
  size = "md",
}: FilterButtonsProps<T>) {
  const selectedValues = Array.isArray(value) ? value : [value];

  const handleClick = (optionValue: T) => {
    if (multiple) {
      const newValues = selectedValues.includes(optionValue)
        ? selectedValues.filter((v) => v !== optionValue)
        : [...selectedValues, optionValue];
      onChange(newValues as T[]);
    } else {
      onChange(optionValue);
    }
  };

  const sizeClasses =
    size === "sm" ? "px-2 py-1 text-2xs" : "px-3 py-1.5 text-xs";

  return (
    <div
      className={`flex items-center flex-wrap gap-1.5 ${className}`}
      role="group"
    >
      {options.map((option) => {
        const count = counts?.[option.value];
        const isActive = selectedValues.includes(option.value);

        const activeClass = option.colorVariant
          ? `badge-${option.colorVariant}`
          : "bg-accent-primary/20 text-accent-primary border-accent-primary/30";

        const inactiveClass = option.colorVariant
          ? "bg-surface-tertiary text-text-muted hover:text-text-secondary border-transparent"
          : "bg-zinc-800/50 text-text-secondary border-zinc-700/50 hover:bg-zinc-700/50";

        return (
          <button
            key={option.value}
            type="button"
            onClick={() => handleClick(option.value)}
            className={`${sizeClasses} font-medium rounded-md transition-colors border ${
              isActive ? activeClass : inactiveClass
            }`}
            aria-pressed={isActive}
          >
            {option.label}
            {count !== undefined && (
              <span
                className={`ml-1.5 ${isActive ? "opacity-70" : "text-text-muted"}`}
              >
                ({count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const FilterButtons = memo(
  FilterButtonsInner,
) as typeof FilterButtonsInner;
