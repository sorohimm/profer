import { useCallback } from "react";
import { type Target, targetsApi } from "@/api";
import { MultiSelectDropdown, type MultiSelectOption } from "@/components/ui";
import { XMarkIcon } from "@/components/ui/icons";

interface FilterPanelProps {
  targets: Target[];
  selectedTargetIds: string[];
  onTargetChange: (ids: string[]) => void;
}

function targetToOption(target: Target): MultiSelectOption {
  return {
    id: target.id,
    name: target.name,
    subtitle: target.url,
    enabled: target.enabled,
  };
}

export default function FilterPanel({
  targets,
  selectedTargetIds,
  onTargetChange,
}: FilterPanelProps) {
  const options = targets.map(targetToOption);

  const handleSearch = useCallback(
    async (query: string): Promise<MultiSelectOption[]> => {
      const response = await targetsApi.list({
        search: query,
        limit: 50,
        hasProfiles: true,
      });
      return response.targets.map(targetToOption);
    },
    [],
  );

  const clearAll = useCallback(() => {
    onTargetChange([]);
  }, [onTargetChange]);

  return (
    <div className="filter-panel">
      <div className="flex flex-wrap items-center gap-3">
        <MultiSelectDropdown
          options={options}
          selectedIds={selectedTargetIds}
          onChange={onTargetChange}
          placeholder="Filter by target..."
          searchPlaceholder="Search targets..."
          onSearch={handleSearch}
          showStatusDot
          className="flex-1 min-w-[300px]"
        />

        {selectedTargetIds.length > 0 && (
          <button
            onClick={clearAll}
            className="btn btn-ghost btn-sm text-text-muted"
          >
            <XMarkIcon className="w-4 h-4" size={16} />
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
