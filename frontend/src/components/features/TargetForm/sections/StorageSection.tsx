import type { StorageUnit } from "@/components/ui/UnitInput";
import UnitInput from "@/components/ui/UnitInput";
import FormSection from "@/components/ui/FormSection";
import { NumberInput } from "@/components/ui/NumberInput";
import { DatabaseIcon } from "@/components/ui/icons";

interface StorageSectionProps {
  retentionDays: number;
  storageLimitValue: string;
  storageLimitUnit: StorageUnit;
  onRetentionDaysChange: (v: number) => void;
  onStorageLimitValueChange: (v: string) => void;
  onStorageLimitUnitChange: (v: StorageUnit) => void;
  errors?: { retentionDays?: string };
}

export default function StorageSection({
  retentionDays,
  storageLimitValue,
  storageLimitUnit,
  onRetentionDaysChange,
  onStorageLimitValueChange,
  onStorageLimitUnitChange,
  errors,
}: StorageSectionProps) {
  return (
    <FormSection
      icon={<DatabaseIcon size={16} />}
      iconColor="bg-blue-500/10 text-blue-400"
      title="Storage"
    >
      <div className="space-y-4">
        {}
        <div>
          <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
            Retention (days)
          </label>
          <NumberInput
            value={retentionDays || ""}
            onChange={(raw) =>
              onRetentionDaysChange(raw === "" ? 0 : parseInt(raw) || 0)
            }
            integer
            min={1}
            error={!!errors?.retentionDays}
          />
          {errors?.retentionDays && (
            <p className="text-xs text-red-400 mt-1">{errors.retentionDays}</p>
          )}
        </div>

        {}
        <div>
          <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
            Storage Limit
          </label>
          <UnitInput
            value={storageLimitValue}
            unit={storageLimitUnit}
            onValueChange={onStorageLimitValueChange}
            onUnitChange={onStorageLimitUnitChange}
            placeholder="0"
            min={0}
            step={0.1}
          />
          <p className="text-xs text-neutral-500 mt-1">
            Individual storage limit for this target (0 = project default)
          </p>
        </div>
      </div>
    </FormSection>
  );
}
