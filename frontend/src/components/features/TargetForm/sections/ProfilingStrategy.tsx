import { useRef, useState } from "react";
import { PROFILE_TYPES } from "@/api";
import {
  DURATION_PROFILE_TYPES,
  PROFILE_TYPE_ICONS,
} from "@/lib/constants/targetForm";
import { formatDefaultInterval } from "@/lib/utils/targetForm";
import type { ProfileConfig, TargetMode, TimeUnit } from "@/types/targetForm";
import TimeInput from "@/components/ui/TimeInput";
import { NumberInput } from "@/components/ui/NumberInput";
import { Checkbox } from "@/components/ui/Checkbox";
import FormSection from "@/components/ui/FormSection";
import {
  CpuProfileIcon,
  ClockIcon,
  CogIcon,
  CheckIcon,
  XMarkIcon,
} from "@/components/ui/icons";

const PRESET_INTERVALS: { label: string; value: string; unit: TimeUnit }[] = [
  { label: "30 sec", value: "30", unit: "sec" },
  { label: "1 min", value: "1", unit: "min" },
  { label: "5 min", value: "5", unit: "min" },
  { label: "15 min", value: "15", unit: "min" },
];

const BULK_PRESET_INTERVALS: {
  label: string;
  value: string;
  unit: TimeUnit;
}[] = [
  { label: "30 sec", value: "30", unit: "sec" },
  { label: "1 min", value: "1", unit: "min" },
  { label: "5 min", value: "5", unit: "min" },
  { label: "15 min", value: "15", unit: "min" },
  { label: "30 min", value: "30", unit: "min" },
  { label: "1 hour", value: "1", unit: "hours" },
];

function isAggressiveInterval(
  cfg: ProfileConfig | undefined,
  ptValue: string,
): boolean {
  if (!cfg || !cfg.intervalValue) return false;
  const v = parseFloat(cfg.intervalValue);
  if (isNaN(v) || v <= 0) return false;
  let seconds = v;
  if (cfg.intervalUnit === "min") seconds = v * 60;
  if (cfg.intervalUnit === "hours") seconds = v * 3600;

  const threshold = ptValue === "cpu" ? 10 : 5;
  return seconds < threshold;
}

interface ProfilingStrategyProps {
  mode: TargetMode;
  interval: string;
  profileTypes: string[];
  profileConfigs: Record<string, ProfileConfig>;
  hoveredProfileType: string | null;
  popoverProfile: string | null;
  bulkIntervalValue: string;
  bulkIntervalUnit: TimeUnit;
  cpuProfileDuration: number;
  cpuProfileRate: number;
  blockProfileRate: number;
  mutexProfileFraction: number;
  memProfileRate: number;
  forceGCBeforeHeap: boolean;
  onToggleProfileType: (type: string) => void;
  onUpdateProfileConfig: (
    type: string,
    field: keyof ProfileConfig,
    value: string | TimeUnit | boolean | number,
  ) => void;
  onSetHoveredProfileType: (v: string | null) => void;
  onSetPopoverProfile: (v: string | null) => void;
  onSetBulkIntervalValue: (v: string) => void;
  onSetBulkIntervalUnit: (v: TimeUnit) => void;
  onApplyBulkInterval: () => void;
  onCpuProfileDurationChange: (v: number) => void;
  onCpuProfileRateChange: (v: number) => void;
  onBlockProfileRateChange: (v: number) => void;
  onMutexProfileFractionChange: (v: number) => void;
  onMemProfileRateChange: (v: number) => void;
  onForceGCBeforeHeapChange: (v: boolean) => void;
  errors?: {
    profileTypes?: string;
    cpuProfileDuration?: string;
    cpuProfileRate?: string;
    blockProfileRate?: string;
    mutexProfileFraction?: string;
    memProfileRate?: string;
  };
}

export default function ProfilingStrategy({
  mode,
  interval,
  profileTypes,
  profileConfigs,
  hoveredProfileType,
  popoverProfile,
  bulkIntervalValue,
  bulkIntervalUnit,
  cpuProfileDuration,
  cpuProfileRate,
  blockProfileRate,
  mutexProfileFraction,
  memProfileRate,
  forceGCBeforeHeap,
  onToggleProfileType,
  onUpdateProfileConfig,
  onSetHoveredProfileType,
  onSetPopoverProfile,
  onSetBulkIntervalValue,
  onSetBulkIntervalUnit,
  onApplyBulkInterval,
  onCpuProfileDurationChange,
  onCpuProfileRateChange,
  onBlockProfileRateChange,
  onMutexProfileFractionChange,
  onMemProfileRateChange,
  onForceGCBeforeHeapChange,
  errors,
}: ProfilingStrategyProps) {
  const popoverRef = useRef<HTMLDivElement>(null);

  function getProfileIntervalLabel(ptValue: string): string | null {
    const cfg = profileConfigs[ptValue];
    if (!cfg || !cfg.intervalValue) return null;
    return `${cfg.intervalValue} ${cfg.intervalUnit}`;
  }

  return (
    <FormSection
      icon={<CpuProfileIcon className="w-4 h-4" />}
      iconColor="bg-cyan-500/10 text-cyan-400"
      title="Profiling Strategy"
      subtitle={
        mode === "push" ? "Profile types allowed from this agent" : undefined
      }
    >
      {}
      <div className="grid grid-cols-3 gap-2.5">
        {PROFILE_TYPES.map((pt) => {
          const isActive = profileTypes.includes(pt.value);
          const customInterval = getProfileIntervalLabel(pt.value);
          const ProfileIcon = PROFILE_TYPE_ICONS[pt.value];
          const aggressive =
            isActive &&
            isAggressiveInterval(profileConfigs[pt.value], pt.value);
          const hasCpuSettings = pt.value === "cpu";

          return (
            <div
              key={pt.value}
              className="relative"
              onMouseEnter={() => onSetHoveredProfileType(pt.value)}
              onMouseLeave={() => onSetHoveredProfileType(null)}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => onToggleProfileType(pt.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && onToggleProfileType(pt.value)
                }
                className={`relative p-3 rounded-lg border text-left transition-all cursor-pointer select-none ${
                  isActive
                    ? aggressive
                      ? "bg-amber-500/5 border-amber-500/30"
                      : "bg-emerald-500/5 border-emerald-500/30"
                    : "bg-[#0d1210] border-white/[0.06] hover:border-white/[0.12]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 transition-colors ${
                      isActive
                        ? aggressive
                          ? "bg-amber-500/15 text-amber-400"
                          : "bg-emerald-500/15 text-emerald-400"
                        : "bg-white/5 text-neutral-500"
                    }`}
                  >
                    {ProfileIcon && <ProfileIcon size={16} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-white truncate">
                      {pt.label}
                    </div>
                    <div className="text-[10px] text-neutral-500 truncate">
                      {pt.description}
                    </div>
                  </div>
                </div>

                {}
                <div
                  className={`absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center transition-all ${
                    isActive
                      ? aggressive
                        ? "bg-amber-500 opacity-100"
                        : "bg-emerald-500 opacity-100"
                      : "opacity-0"
                  }`}
                >
                  <CheckIcon className="w-2.5 h-2.5 text-white" />
                </div>

                {}
                {isActive && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetPopoverProfile(
                          popoverProfile === pt.value ? null : pt.value,
                        );
                      }}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                        aggressive
                          ? "bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                          : customInterval
                            ? "bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                            : "bg-white/5 text-neutral-500 hover:bg-white/10 hover:text-neutral-300"
                      }`}
                    >
                      <ClockIcon className="w-3 h-3" />
                      <span>
                        {customInterval || formatDefaultInterval(interval)}
                      </span>
                    </button>
                    {}
                    {hasCpuSettings && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetPopoverProfile(
                            popoverProfile === pt.value ? null : pt.value,
                          );
                        }}
                        className="w-5 h-5 rounded flex items-center justify-center text-neutral-500 hover:text-white hover:bg-white/10 transition-colors"
                        title="CPU profiling settings"
                      >
                        <CogIcon className="w-3 h-3" />
                      </button>
                    )}
                    {}
                    {!hasCpuSettings && hoveredProfileType === pt.value && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetPopoverProfile(
                            popoverProfile === pt.value ? null : pt.value,
                          );
                        }}
                        className="w-5 h-5 rounded flex items-center justify-center text-neutral-500 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <CogIcon className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {}
                {aggressive && (
                  <div className="mt-1.5">
                    <span className="text-[9px] text-amber-400/70">
                      ⚠ Aggressive interval
                    </span>
                  </div>
                )}
              </div>

              {}
              {popoverProfile === pt.value && (
                <ProfilePopover
                  popoverRef={popoverRef}
                  ptValue={pt.value}
                  ptLabel={pt.label}
                  interval={interval}
                  profileConfigs={profileConfigs}
                  cpuProfileDuration={cpuProfileDuration}
                  cpuProfileRate={cpuProfileRate}
                  blockProfileRate={blockProfileRate}
                  mutexProfileFraction={mutexProfileFraction}
                  memProfileRate={memProfileRate}
                  forceGCBeforeHeap={forceGCBeforeHeap}
                  onClose={() => onSetPopoverProfile(null)}
                  onUpdateConfig={onUpdateProfileConfig}
                  onCpuProfileDurationChange={onCpuProfileDurationChange}
                  onCpuProfileRateChange={onCpuProfileRateChange}
                  onBlockProfileRateChange={onBlockProfileRateChange}
                  onMutexProfileFractionChange={onMutexProfileFractionChange}
                  onMemProfileRateChange={onMemProfileRateChange}
                  onForceGCBeforeHeapChange={onForceGCBeforeHeapChange}
                  errors={{
                    cpuProfileDuration: errors?.cpuProfileDuration,
                    cpuProfileRate: errors?.cpuProfileRate,
                    blockProfileRate: errors?.blockProfileRate,
                    mutexProfileFraction: errors?.mutexProfileFraction,
                    memProfileRate: errors?.memProfileRate,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {(profileTypes.length === 0 || errors?.profileTypes) && (
        <p className="text-xs text-red-400 mt-3">
          {errors?.profileTypes || "Select at least one profile type"}
        </p>
      )}

      {}
      {profileTypes.length > 1 && (
        <div className="mt-4 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider flex-shrink-0">
              Set all intervals
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {BULK_PRESET_INTERVALS.map((preset) => {
                const isSelected =
                  bulkIntervalValue === preset.value &&
                  bulkIntervalUnit === preset.unit;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onSetBulkIntervalValue(preset.value);
                      onSetBulkIntervalUnit(preset.unit);
                    }}
                    className={`px-2 py-1 rounded text-[10px] transition-colors ${
                      isSelected
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                        : "bg-white/5 text-neutral-400 hover:bg-white/10 hover:text-neutral-300 border border-transparent"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onApplyBulkInterval}
              disabled={!bulkIntervalValue}
              className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 text-[10px] font-medium hover:bg-emerald-500/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors ml-auto"
            >
              Apply to All
            </button>
          </div>
        </div>
      )}
    </FormSection>
  );
}

interface ProfilePopoverProps {
  popoverRef: React.RefObject<HTMLDivElement>;
  ptValue: string;
  ptLabel: string;
  interval: string;
  profileConfigs: Record<string, ProfileConfig>;
  cpuProfileDuration: number;
  cpuProfileRate: number;
  blockProfileRate: number;
  mutexProfileFraction: number;
  memProfileRate: number;
  forceGCBeforeHeap: boolean;
  onClose: () => void;
  onUpdateConfig: (
    type: string,
    field: keyof ProfileConfig,
    value: string | TimeUnit | boolean | number,
  ) => void;
  onCpuProfileDurationChange: (v: number) => void;
  onCpuProfileRateChange: (v: number) => void;
  onBlockProfileRateChange: (v: number) => void;
  onMutexProfileFractionChange: (v: number) => void;
  onMemProfileRateChange: (v: number) => void;
  onForceGCBeforeHeapChange: (v: boolean) => void;
  errors?: {
    cpuProfileDuration?: string;
    cpuProfileRate?: string;
    blockProfileRate?: string;
    mutexProfileFraction?: string;
    memProfileRate?: string;
  };
}

function ProfilePopover({
  popoverRef,
  ptValue,
  ptLabel,
  interval,
  profileConfigs,
  cpuProfileDuration,
  cpuProfileRate,
  blockProfileRate,
  mutexProfileFraction,
  memProfileRate,
  forceGCBeforeHeap,
  onClose,
  onUpdateConfig,
  onCpuProfileDurationChange,
  onCpuProfileRateChange,
  onBlockProfileRateChange,
  onMutexProfileFractionChange,
  onMemProfileRateChange,
  onForceGCBeforeHeapChange,
  errors,
}: ProfilePopoverProps) {
  const hasDuration = DURATION_PROFILE_TYPES.includes(ptValue);
  const isCpu = ptValue === "cpu";
  const isBlock = ptValue === "block";
  const isMutex = ptValue === "mutex";
  const isMemory = ptValue === "heap" || ptValue === "allocs";
  const cfg = profileConfigs[ptValue] || {
    intervalValue: "",
    intervalUnit: "sec" as TimeUnit,
    durationValue: "",
    durationUnit: "sec" as TimeUnit,
  };

  const [showCustomInterval, setShowCustomInterval] = useState(false);

  const currentPreset = PRESET_INTERVALS.find(
    (p) => p.value === cfg.intervalValue && p.unit === cfg.intervalUnit,
  );
  const hasCustomValue = cfg.intervalValue && !currentPreset;

  return (
    <div
      ref={popoverRef}
      className="absolute z-50 top-full left-0 mt-2 w-72 p-4 rounded-xl bg-[#141e1a] border border-white/[0.1] shadow-xl shadow-black/40"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-white">
          {ptLabel} Settings
        </span>
        <button
          type="button"
          onClick={onClose}
          className="w-5 h-5 rounded flex items-center justify-center text-neutral-500 hover:text-white hover:bg-white/10 transition-colors"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-3">
        {}
        <div>
          <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
            Interval
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_INTERVALS.map((preset) => {
              const isSelected =
                cfg.intervalValue === preset.value &&
                cfg.intervalUnit === preset.unit;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    onUpdateConfig(ptValue, "intervalValue", preset.value);
                    onUpdateConfig(ptValue, "intervalUnit", preset.unit);
                    setShowCustomInterval(false);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
                    isSelected
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                      : "bg-white/5 text-neutral-400 hover:bg-white/10 hover:text-neutral-300 border border-transparent"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowCustomInterval(!showCustomInterval)}
              className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
                showCustomInterval || hasCustomValue
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-white/5 text-neutral-400 hover:bg-white/10 hover:text-neutral-300 border border-transparent"
              }`}
            >
              Custom
            </button>
          </div>

          {}
          {(showCustomInterval || hasCustomValue) && (
            <div className="mt-2">
              <TimeInput
                value={cfg.intervalValue}
                unit={cfg.intervalUnit}
                onValueChange={(v) =>
                  onUpdateConfig(ptValue, "intervalValue", v)
                }
                onUnitChange={(u) => onUpdateConfig(ptValue, "intervalUnit", u)}
                placeholder={formatDefaultInterval(interval)}
              />
            </div>
          )}

          <p className="text-[10px] text-neutral-600 mt-1">
            Empty = default ({formatDefaultInterval(interval)})
          </p>
        </div>

        {}
        {hasDuration && (
          <div>
            <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
              Duration
            </label>
            <TimeInput
              value={cfg.durationValue}
              unit={cfg.durationUnit}
              onValueChange={(v) => onUpdateConfig(ptValue, "durationValue", v)}
              onUnitChange={(u) => onUpdateConfig(ptValue, "durationUnit", u)}
              placeholder="30 sec"
            />
          </div>
        )}

        {}
        {isCpu && (
          <div className="pt-2 border-t border-white/[0.06] space-y-3">
            <div>
              <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
                CPU Profile Duration (sec)
              </label>
              <NumberInput
                value={cpuProfileDuration || ""}
                onChange={(raw) =>
                  onCpuProfileDurationChange(
                    raw === "" ? 0 : parseInt(raw) || 0,
                  )
                }
                integer
                min={1}
                max={300}
                size="sm"
                error={!!errors?.cpuProfileDuration}
              />
              {errors?.cpuProfileDuration ? (
                <p className="text-[10px] text-red-400 mt-0.5">
                  {errors.cpuProfileDuration}
                </p>
              ) : (
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  1-300s, default 30
                </p>
              )}
            </div>
            <div>
              <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
                CPU Profile Rate (Hz)
              </label>
              <NumberInput
                value={cpuProfileRate || ""}
                onChange={(raw) =>
                  onCpuProfileRateChange(raw === "" ? 0 : parseInt(raw) || 0)
                }
                integer
                min={1}
                max={500}
                size="sm"
                error={!!errors?.cpuProfileRate}
              />
              {errors?.cpuProfileRate ? (
                <p className="text-[10px] text-red-400 mt-0.5">
                  {errors.cpuProfileRate}
                </p>
              ) : (
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  1-500 Hz, default 100
                </p>
              )}
            </div>
          </div>
        )}

        {}
        {isBlock && (
          <div className="pt-2 border-t border-white/[0.06]">
            <div>
              <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
                Block Profile Rate (ns)
              </label>
              <NumberInput
                value={blockProfileRate || ""}
                onChange={(raw) =>
                  onBlockProfileRateChange(raw === "" ? 0 : parseInt(raw) || 0)
                }
                integer
                min={0}
                size="sm"
                error={!!errors?.blockProfileRate}
              />
              {errors?.blockProfileRate ? (
                <p className="text-[10px] text-red-400 mt-0.5">
                  {errors.blockProfileRate}
                </p>
              ) : (
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  0 = disabled, 1 = all events
                </p>
              )}
            </div>
          </div>
        )}

        {}
        {isMutex && (
          <div className="pt-2 border-t border-white/[0.06]">
            <div>
              <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
                Mutex Profile Fraction
              </label>
              <NumberInput
                value={mutexProfileFraction || ""}
                onChange={(raw) =>
                  onMutexProfileFractionChange(
                    raw === "" ? 0 : parseInt(raw) || 0,
                  )
                }
                integer
                min={0}
                size="sm"
                error={!!errors?.mutexProfileFraction}
              />
              {errors?.mutexProfileFraction ? (
                <p className="text-[10px] text-red-400 mt-0.5">
                  {errors.mutexProfileFraction}
                </p>
              ) : (
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  1/n events sampled, 0 = disabled
                </p>
              )}
            </div>
          </div>
        )}

        {}
        {ptValue === "goroutine" && (
          <div className="pt-2 border-t border-white/[0.06]">
            <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
              Debug Level
            </label>
            <div className="flex gap-1.5">
              {[
                { value: 0, label: "Binary", desc: "pprof format" },
                { value: 1, label: "Text", desc: "readable stacks" },
                { value: 2, label: "Full", desc: "with runtime" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateConfig(ptValue, "debug", opt.value)}
                  className={`flex-1 px-2 py-1.5 rounded text-[10px] font-medium transition-colors ${
                    (cfg.debug ?? 0) === opt.value
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                      : "bg-white/5 text-neutral-400 hover:bg-white/10 hover:text-neutral-300 border border-transparent"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-neutral-600 mt-1">
              0 = binary pprof, 1 = text stacks, 2 = full with runtime
              goroutines
            </p>
          </div>
        )}

        {}
        {(isBlock || isMutex || ptValue === "allocs") && (
          <div className="pt-2 border-t border-white/[0.06]">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onUpdateConfig(ptValue, "delta", !cfg.delta)}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                onUpdateConfig(ptValue, "delta", !cfg.delta)
              }
              className="flex items-center gap-2 cursor-pointer"
            >
              <Checkbox
                checked={cfg.delta || false}
                onChange={(checked) =>
                  onUpdateConfig(ptValue, "delta", checked)
                }
                size={14}
              />
              <span className="text-[11px] text-neutral-300">
                Delta profiling
              </span>
            </div>
            <p className="text-[10px] text-neutral-600 mt-1 ml-5">
              Collect delta profiles (differences between snapshots)
            </p>
          </div>
        )}

        {}
        {isMemory && (
          <div className="pt-2 border-t border-white/[0.06] space-y-3">
            <div>
              <label className="block text-[10px] text-neutral-500 uppercase tracking-wider mb-1.5">
                Memory Profile Rate (bytes)
              </label>
              <NumberInput
                value={memProfileRate || ""}
                onChange={(raw) =>
                  onMemProfileRateChange(raw === "" ? 0 : parseInt(raw) || 0)
                }
                integer
                min={0}
                size="sm"
                error={!!errors?.memProfileRate}
              />
              {errors?.memProfileRate ? (
                <p className="text-[10px] text-red-400 mt-0.5">
                  {errors.memProfileRate}
                </p>
              ) : (
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  0 = all, 512KB default
                </p>
              )}
            </div>
            {}
            {ptValue === "heap" && (
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceGCBeforeHeap}
                    onChange={(e) =>
                      onForceGCBeforeHeapChange(e.target.checked)
                    }
                    className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 text-emerald-500 focus:ring-emerald-500/30 focus:ring-offset-0"
                  />
                  <span className="text-[11px] text-neutral-300">
                    Force GC before heap
                  </span>
                </label>
                <p className="text-[10px] text-neutral-600 mt-1 ml-5.5">
                  Run garbage collection before collecting heap profile for more
                  accurate results
                </p>
              </div>
            )}
          </div>
        )}

        {}
        {cfg.intervalValue && (
          <button
            type="button"
            onClick={() => {
              onUpdateConfig(ptValue, "intervalValue", "");
              setShowCustomInterval(false);
            }}
            className="text-[10px] text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            Reset to default
          </button>
        )}
      </div>
    </div>
  );
}
