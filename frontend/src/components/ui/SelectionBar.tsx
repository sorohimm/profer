import { memo, useMemo } from "react";
import { createPortal } from "react-dom";
import { GitCompare, Layers, X } from "lucide-react";
import { Tooltip } from "./Tooltip";

interface SelectedItem {
  id: string;
  type: string;
}

interface SelectionBarProps {
  selectedItems: SelectedItem[];
  onCompare: (ids: string[]) => void;
  onMerge?: (ids: string[]) => void;
  onClear: () => void;
}

export const SelectionBar = memo(function SelectionBar({
  selectedItems,
  onCompare,
  onMerge,
  onClear,
}: SelectionBarProps) {
  const count = selectedItems.length;

  const validation = useMemo(() => {
    if (count === 0) return { valid: true, types: new Set<string>() };

    const types = new Set(selectedItems.map((item) => item.type));
    return {
      valid: types.size === 1,
      types,
      singleType: types.size === 1 ? Array.from(types)[0] : null,
    };
  }, [selectedItems, count]);

  if (count === 0) return null;

  const canCompare = count === 2 && validation.valid;
  const canMerge = count >= 2 && validation.valid;

  const selectedIds = selectedItems.map((item) => item.id);

  let compareTooltip = "";
  if (!validation.valid) {
    compareTooltip = "Selected profiles must have the same type";
  } else if (count === 1) {
    compareTooltip = "Select 1 more profile to compare";
  } else if (count > 2) {
    compareTooltip = "Only 2 profiles can be compared";
  }

  let mergeTooltip = "";
  if (!validation.valid) {
    mergeTooltip = "Selected profiles must have the same type";
  } else if (count < 2) {
    mergeTooltip = "Select at least 2 profiles to merge";
  }

  return createPortal(
    <div className="selection-bar">
      <div className="selection-bar-content">
        {}
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-secondary">
            <span className="font-semibold text-text-primary">{count}</span>{" "}
            profile{count !== 1 ? "s" : ""} selected
          </span>
          <button
            onClick={onClear}
            className="flex items-center gap-1.5 px-2 py-1 text-xs text-text-muted hover:text-text-primary hover:bg-white/5 rounded transition-colors"
          >
            <X className="w-3 h-3" />
            Deselect all
          </button>
        </div>

        {}
        {!validation.valid && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/20 rounded-lg">
            <span className="text-xs text-amber-400">
              Selected profiles must have the same type
            </span>
          </div>
        )}

        {}
        <div className="flex items-center gap-2">
          {}
          <Tooltip
            label={compareTooltip}
            enabled={!canCompare && compareTooltip !== ""}
            position="top"
          >
            <button
              onClick={() => canCompare && onCompare(selectedIds)}
              disabled={!canCompare}
              className={`selection-bar-btn ${canCompare ? "selection-bar-btn-primary" : "selection-bar-btn-disabled"}`}
            >
              <GitCompare className="w-4 h-4" />
              Compare
            </button>
          </Tooltip>

          {}
          {onMerge && (
            <Tooltip
              label={mergeTooltip}
              enabled={!canMerge && mergeTooltip !== ""}
              position="top"
            >
              <button
                onClick={() => canMerge && onMerge(selectedIds)}
                disabled={!canMerge}
                className={`selection-bar-btn ${canMerge ? (count > 2 ? "selection-bar-btn-primary" : "selection-bar-btn-secondary") : "selection-bar-btn-disabled"}`}
              >
                <Layers className="w-4 h-4" />
                Merge
              </button>
            </Tooltip>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
});
