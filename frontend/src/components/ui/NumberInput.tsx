import { forwardRef } from "react";

const HIDDEN_SPINNERS =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:ring-0";

const SIZE_CLASSES = {
  sm: "h-8 px-2.5 rounded-md text-xs",
  md: "h-10 px-3 rounded-lg text-sm",
} as const;

export interface NumberInputProps {
  value: string | number;
  onChange: (raw: string) => void;

  integer?: boolean;

  error?: boolean;

  size?: "sm" | "md";
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  disabled?: boolean;

  className?: string;
}

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  function NumberInput(
    {
      value,
      onChange,
      integer = false,
      error,
      size = "md",
      min,
      max,
      step,
      placeholder,
      disabled,
      className,
    },
    ref,
  ) {
    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.ctrlKey || e.metaKey) return;
      if (
        [
          "Backspace",
          "Delete",
          "Tab",
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
          "Home",
          "End",
        ].includes(e.key)
      )
        return;
      const allowed = integer ? /^\d$/ : /^[\d.]$/;
      if (!allowed.test(e.key)) e.preventDefault();
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      if (v !== "" && Number(v) < 0) return;
      onChange(v);
    };

    const defaultClassName = [
      "w-full",
      SIZE_CLASSES[size],
      "bg-[#0d1210] border text-white font-mono placeholder-neutral-600 outline-none transition-colors",
      error
        ? "border-red-500/50 focus:border-red-500/50"
        : "border-white/[0.08] focus:border-emerald-500/50",
      HIDDEN_SPINNERS,
    ].join(" ");

    return (
      <input
        ref={ref}
        type="number"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        disabled={disabled}
        className={
          className ? `${className} ${HIDDEN_SPINNERS}` : defaultClassName
        }
      />
    );
  },
);
