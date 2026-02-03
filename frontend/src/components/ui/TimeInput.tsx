import type { TimeUnit } from "@/types/targetForm";
import { TIME_UNITS } from "@/lib/constants/targetForm";
import { NumberInput } from "@/components/ui/NumberInput";

interface TimeInputProps {
  value: string;
  unit: TimeUnit;
  onValueChange: (v: string) => void;
  onUnitChange: (u: TimeUnit) => void;
  placeholder?: string;
  min?: number;
  step?: number;
}

export default function TimeInput({
  value,
  unit,
  onValueChange,
  onUnitChange,
  placeholder = "0",
  min = 0,
  step = 1,
}: TimeInputProps) {
  return (
    <div className="flex">
      <NumberInput
        value={value}
        onChange={onValueChange}
        placeholder={placeholder}
        min={min}
        step={step}
        className="w-16 px-2 py-1.5 bg-[#0d1210] border border-white/[0.08] border-r-0 rounded-l-md text-xs text-white placeholder-neutral-600 outline-none focus:border-emerald-500/50"
      />
      <select
        value={unit}
        onChange={(e) => onUnitChange(e.target.value as TimeUnit)}
        className="w-16 px-1 py-1.5 bg-[#0d1210] border border-white/[0.08] rounded-r-md text-xs text-white outline-none focus:border-emerald-500/50 appearance-none cursor-pointer"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%23737373'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "right 4px center",
          backgroundSize: "10px",
        }}
      >
        {TIME_UNITS.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
    </div>
  );
}
