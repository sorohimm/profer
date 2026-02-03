import React, { memo } from "react";
import type { SampleTypeInfo } from "@/api";

interface FlameGraphSampleTypeSelectorProps {
  availableTypes: SampleTypeInfo[];
  selectedType: string;
  onChange: (type: string) => void;
  disabled?: boolean;
}

const shortLabels: Record<string, string> = {
  inuse_space: "In-use",
  inuse_objects: "Objects",
  alloc_space: "Alloc",
  alloc_objects: "Alloc Obj",
  cpu: "CPU",
  samples: "Samples",
  contentions: "Contentions",
  delay: "Delay",
};

const FlameGraphSampleTypeSelectorComponent: React.FC<
  FlameGraphSampleTypeSelectorProps
> = ({ availableTypes, selectedType, onChange, disabled }) => {
  if (!availableTypes || availableTypes.length <= 1) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-text-muted">Sample:</span>
      <div
        className="flex rounded-md overflow-hidden"
        style={{ border: "1px solid rgba(120, 160, 140, 0.15)" }}
      >
        {availableTypes.map((st) => (
          <button
            key={st.type}
            onClick={() => onChange(st.type)}
            disabled={disabled}
            title={`${st.label} (${st.unit})`}
            className={`px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedType === st.type
                ? "bg-accent-primary/20 text-accent-primary"
                : "bg-surface-primary text-text-muted hover:text-text-secondary hover:bg-surface-secondary"
            } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            {shortLabels[st.type] || st.type}
          </button>
        ))}
      </div>
    </div>
  );
};

export const FlameGraphSampleTypeSelector = memo(
  FlameGraphSampleTypeSelectorComponent,
);
FlameGraphSampleTypeSelector.displayName = "FlameGraphSampleTypeSelector";
