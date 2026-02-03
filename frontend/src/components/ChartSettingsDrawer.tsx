import type { ChartSettings } from "@/hooks/useChartSettings";
import { SidePanel, Checkbox } from "@/components/ui";

interface ChartSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ChartSettings;
  onSettingsChange: (patch: Partial<ChartSettings>) => void;
  title?: string;
}

const GAP_THRESHOLD_OPTIONS = [
  { value: 1.5, label: "1.5x (Sensitive)" },
  { value: 2, label: "2x (Default)" },
  { value: 3, label: "3x (Relaxed)" },
  { value: 5, label: "5x (Very Relaxed)" },
];

export default function ChartSettingsDrawer({
  isOpen,
  onClose,
  settings,
  onSettingsChange,
  title,
}: ChartSettingsDrawerProps) {
  return (
    <SidePanel
      isOpen={isOpen}
      title={title || "Chart Settings"}
      onClose={onClose}
      width={320}
    >
      <div className="space-y-6">
        {}
        <div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-text-primary">
                Show Gaps
              </div>
              <div className="text-xs text-text-muted mt-0.5">
                Break lines where data is missing
              </div>
            </div>
            <Checkbox
              checked={settings.showGaps}
              onChange={(checked) => onSettingsChange({ showGaps: checked })}
            />
          </div>
        </div>

        {}
        <div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-text-primary">
                Area Fill
              </div>
              <div className="text-xs text-text-muted mt-0.5">
                Gradient background under line
              </div>
            </div>
            <Checkbox
              checked={settings.showArea}
              onChange={(checked) => onSettingsChange({ showArea: checked })}
            />
          </div>
        </div>

        {}
        <div>
          <div className="text-sm font-medium text-text-primary mb-1">
            Gap Threshold
          </div>
          <div className="text-xs text-text-muted mb-2">
            How large a time gap must be (relative to median interval) to be
            considered missing data
          </div>
          <select
            className="metric-selector w-full"
            value={settings.gapThreshold}
            onChange={(e) =>
              onSettingsChange({ gapThreshold: parseFloat(e.target.value) })
            }
            disabled={!settings.showGaps}
          >
            {GAP_THRESHOLD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {!settings.showGaps && (
            <div className="text-2xs text-text-muted mt-1">
              Enable "Show Gaps" to adjust threshold
            </div>
          )}
        </div>
      </div>
    </SidePanel>
  );
}
