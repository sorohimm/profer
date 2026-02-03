import { CheckSquare, Square } from "lucide-react";

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: number;
  className?: string;
}

export function Checkbox({
  checked,
  onChange,
  disabled = false,
  size = 16,
  className = "",
}: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`flex-shrink-0 transition-colors ${
        disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
      } ${
        checked
          ? "text-accent-primary"
          : "text-text-muted hover:text-text-primary"
      } ${className}`}
    >
      {checked ? (
        <CheckSquare style={{ width: size, height: size }} />
      ) : (
        <Square style={{ width: size, height: size }} />
      )}
    </button>
  );
}
