import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./icons";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export const Select = memo(function Select({
  value,
  options,
  onChange,
  placeholder = "Select...",
  disabled = false,
  size = "sm",
  className = "",
}: SelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label || placeholder;

  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!disabled) {
        setIsOpen((prev) => !prev);
      }
    },
    [disabled],
  );

  const handleSelect = useCallback(
    (optionValue: string) => {
      onChange(optionValue);
      setIsOpen(false);
    },
    [onChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (disabled) return;

      switch (e.key) {
        case "Enter":
        case " ":
          e.preventDefault();
          setIsOpen((prev) => !prev);
          break;
        case "Escape":
          setIsOpen(false);
          break;
        case "ArrowDown":
          e.preventDefault();
          if (!isOpen) {
            setIsOpen(true);
          } else {
            const currentIndex = options.findIndex(
              (opt) => opt.value === value,
            );
            const nextIndex = Math.min(currentIndex + 1, options.length - 1);
            onChange(options[nextIndex].value);
          }
          break;
        case "ArrowUp":
          e.preventDefault();
          if (isOpen) {
            const currentIndex = options.findIndex(
              (opt) => opt.value === value,
            );
            const prevIndex = Math.max(currentIndex - 1, 0);
            onChange(options[prevIndex].value);
          }
          break;
      }
    },
    [disabled, isOpen, options, value, onChange],
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const sizeClasses =
    size === "sm"
      ? "text-xs px-2 py-1 min-h-[26px]"
      : "text-sm px-3 py-1.5 min-h-[32px]";

  return (
    <div ref={containerRef} className={`select-container ${className}`}>
      {}
      <button
        type="button"
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        className={`
                    select-trigger ${sizeClasses}
                    ${isOpen ? "select-trigger-open" : ""}
                    ${disabled ? "select-trigger-disabled" : ""}
                `}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="select-value">{displayLabel}</span>
        <ChevronDownIcon
          size={size === "sm" ? 12 : 14}
          className={`select-chevron ${isOpen ? "select-chevron-open" : ""}`}
        />
      </button>

      {}
      {isOpen && (
        <div ref={dropdownRef} className="select-dropdown" role="listbox">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => handleSelect(option.value)}
              className={`
                                select-option
                                ${option.value === value ? "select-option-selected" : ""}
                            `}
              role="option"
              aria-selected={option.value === value}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
