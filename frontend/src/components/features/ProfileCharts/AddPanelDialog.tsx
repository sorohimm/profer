import { useCallback, useMemo, useState } from "react";
import { CloseIcon, PlusIcon, SearchIcon } from "@/components/ui/icons";
import {
  getProfileTypeColor,
  getProfileTypeLabel,
  PROFILE_TYPES,
} from "@/lib/constants/profileTypes.ts";
import type { DashboardPanel } from "@/types/dashboard.ts";

interface AddPanelDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onAddPanel: (panel: Omit<DashboardPanel, "id">) => void;
  availableTargets?: Array<{ id: string; name: string }>;
}

export function AddPanelDialog({
  isOpen,
  onClose,
  onAddPanel,
  availableTargets = [],
}: AddPanelDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState("");

  // Filter profile types by search
  const filteredTypes = useMemo(() => {
    if (!searchQuery) return PROFILE_TYPES;
    const query = searchQuery.toLowerCase();
    return PROFILE_TYPES.filter(
      (type) =>
        type.value.toLowerCase().includes(query) ||
        type.label.toLowerCase().includes(query) ||
        type.description.toLowerCase().includes(query),
    );
  }, [searchQuery]);

  // Handle add panel
  const handleAddPanel = useCallback(() => {
    if (!selectedType) return;

    const panel: Omit<DashboardPanel, "id"> = {
      type: "chart",
      title: customTitle || `${getProfileTypeLabel(selectedType)} Chart`,
      profileType: selectedType,
      targetId: selectedTarget || undefined,
    };

    onAddPanel(panel);

    setSearchQuery("");
    setSelectedType(null);
    setSelectedTarget(null);
    setCustomTitle("");
    onClose();
  }, [selectedType, selectedTarget, customTitle, onAddPanel, onClose]);

  // Handle escape key
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "Enter" && selectedType) {
        handleAddPanel();
      }
    },
    [onClose, selectedType, handleAddPanel],
  );

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={handleKeyDown}
    >
      <div className="modal-content max-w-2xl w-full">
        {}
        <div className="flex items-center justify-between px-6 py-4 border-b border-linear-border">
          <div>
            <h2 className="text-lg font-semibold text-text-primary">
              Add Panel
            </h2>
            <p className="text-sm text-text-muted mt-0.5">
              Select a profile type to add to your dashboard
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-linear-surface-hover transition-colors"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        {}
        <div className="p-6 space-y-6">
          {}
          <div className="relative">
            <SearchIcon
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="text"
              placeholder="Search profile types..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input pl-10"
              autoFocus
            />
          </div>

          {}
          <div>
            <label className="label">Profile Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredTypes.map((profileType) => {
                const color = getProfileTypeColor(profileType.value);
                const isSelected = selectedType === profileType.value;

                return (
                  <button
                    key={profileType.value}
                    onClick={() =>
                      setSelectedType(isSelected ? null : profileType.value)
                    }
                    className={`
                                            relative flex items-center gap-3 p-4 rounded-lg border text-left transition-all
                                            ${
                                              isSelected
                                                ? "border-accent-primary bg-accent-primary/10"
                                                : "border-linear-border bg-linear-surface hover:border-linear-border-hover"
                                            }
                                        `}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: `${color}20` }}
                    >
                      <div
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-text-primary">
                        {profileType.label}
                      </div>
                      <div className="text-xs text-text-muted truncate">
                        {profileType.description}
                      </div>
                    </div>
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-accent-primary flex items-center justify-center">
                        <svg
                          className="w-3 h-3 text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={3}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {}
          {availableTargets.length > 0 && selectedType && (
            <div>
              <label className="label">Target (Optional)</label>
              <select
                value={selectedTarget || ""}
                onChange={(e) => setSelectedTarget(e.target.value || null)}
                className="input"
              >
                <option value="">All Targets</option>
                {availableTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Custom Title */}
          {selectedType && (
            <div>
              <label className="label">Panel Title (Optional)</label>
              <input
                type="text"
                placeholder={`${getProfileTypeLabel(selectedType)} Chart`}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="input"
              />
            </div>
          )}
        </div>

        {}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-linear-border bg-linear-surface">
          <button onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button
            onClick={handleAddPanel}
            disabled={!selectedType}
            className="btn btn-primary"
          >
            <PlusIcon size={16} />
            <span>Add Panel</span>
          </button>
        </div>
      </div>
    </div>
  );
}
