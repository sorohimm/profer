import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { NumberInput } from "@/components/ui/NumberInput";

export type StorageUnit = "MB" | "GB" | "TB";

interface UnitInputProps {
  value: string;
  unit: StorageUnit;
  onValueChange: (value: string) => void;
  onUnitChange: (unit: StorageUnit) => void;
  placeholder?: string;
  min?: number;
  step?: number;
  disabled?: boolean;
  units?: StorageUnit[];
}

export default function UnitInput({
  value,
  unit,
  onValueChange,
  onUnitChange,
  placeholder = "0",
  min = 0,
  step = 0.1,
  disabled = false,
  units = ["MB", "GB", "TB"],
}: UnitInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleUnitSelect = (selectedUnit: StorageUnit) => {
    onUnitChange(selectedUnit);
    setIsOpen(false);
  };

  return (
    <div className="flex">
      {}
      <NumberInput
        value={value}
        onChange={onValueChange}
        placeholder={placeholder}
        min={min}
        step={step}
        disabled={disabled}
        className="w-24 px-3 py-2 bg-zinc-900 border border-zinc-800 border-r-0 rounded-l-md text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-zinc-700 focus:border-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
      />

      {}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className="flex items-center justify-between gap-1 w-16 px-2 py-2 bg-zinc-900 border border-zinc-800 rounded-r-md text-sm text-zinc-100 hover:bg-zinc-800/80 focus:outline-none focus:ring-1 focus:ring-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <span>{unit}</span>
          <ChevronDownIcon
            size={12}
            className={`w-3 h-3 text-zinc-500 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>

        {}
        {isOpen && (
          <div className="absolute z-10 mt-1 w-full bg-zinc-900 border border-zinc-800 rounded-md shadow-lg overflow-hidden">
            {units.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => handleUnitSelect(u)}
                className={`w-full px-3 py-1.5 text-left text-sm transition-colors ${
                  u === unit
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
