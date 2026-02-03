import React, { memo } from "react";
import type { ViewMode, ColorScheme } from "./types";

interface FlameGraphControlsProps {
  viewMode: ViewMode;
  colorScheme: ColorScheme;
  onViewModeChange: (mode: ViewMode) => void;
  onColorSchemeChange: (scheme: ColorScheme) => void;
  isZoomed: boolean;
  onResetZoom: () => void;
}

interface SegmentOption<T> {
  value: T;
  label: string;
  title?: string;
}

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      {label && <span className="text-xs text-text-muted">{label}:</span>}
      <div
        className="flex rounded-md overflow-hidden"
        style={{ border: "1px solid rgba(120, 160, 140, 0.15)" }}
      >
        {options.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            title={opt.title}
            className={`px-2.5 py-1 text-xs font-medium transition-colors ${
              value === opt.value
                ? "bg-accent-primary/20 text-accent-primary"
                : "bg-surface-primary text-text-muted hover:text-text-secondary hover:bg-surface-secondary"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const viewOptions: SegmentOption<ViewMode>[] = [
  {
    value: "icicle",
    label: "Icicle",
    title: "Top-down: root at top, leaves at bottom",
  },
  {
    value: "flame",
    label: "Flame",
    title: "Bottom-up: root at bottom, leaves at top",
  },
];

const colorOptions: SegmentOption<ColorScheme>[] = [
  {
    value: "percentage",
    label: "% Total",
    title: "Color by percentage of total value",
  },
  { value: "package", label: "Package", title: "Color by Go package" },
  {
    value: "self-time",
    label: "Self",
    title: "Color by self time (hotter = more self time)",
  },
];

const FlameGraphControlsComponent: React.FC<FlameGraphControlsProps> = ({
  viewMode,
  colorScheme,
  onViewModeChange,
  onColorSchemeChange,
  isZoomed,
  onResetZoom,
}) => {
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <SegmentedControl
        label="View"
        options={viewOptions}
        value={viewMode}
        onChange={onViewModeChange}
      />
      <SegmentedControl
        label="Color"
        options={colorOptions}
        value={colorScheme}
        onChange={onColorSchemeChange}
      />
      {isZoomed && (
        <button onClick={onResetZoom} className="btn btn-secondary btn-sm">
          Reset Zoom
        </button>
      )}
    </div>
  );
};

export const FlameGraphControls = memo(FlameGraphControlsComponent);
FlameGraphControls.displayName = "FlameGraphControls";
