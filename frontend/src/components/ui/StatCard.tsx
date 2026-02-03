import { memo } from "react";

interface StatCardProps {
  label: string;

  value: string | number;

  className?: string;

  variant?: "default" | "growth" | "reduction";

  valueColor?: string;
}

const StatCardComponent: React.FC<StatCardProps> = ({
  label,
  value,
  className = "",
  variant = "default",
  valueColor,
}) => {
  const variantClasses = {
    default: "",
    growth: "summary-card-delta growth",
    reduction: "summary-card-delta reduction",
  };

  const valueClasses = valueColor
    ? ""
    : variant === "growth"
      ? "text-amber-400"
      : variant === "reduction"
        ? "text-emerald-400"
        : "text-text-primary";

  return (
    <div
      className={`card p-4 summary-card ${variantClasses[variant]} ${className}`}
    >
      <p className="text-xs text-text-disabled uppercase tracking-wider mb-1 font-mono">
        {label}
      </p>
      <p
        className={`text-lg font-mono ${valueClasses}`}
        style={valueColor ? { color: valueColor } : undefined}
      >
        {value}
      </p>
    </div>
  );
};

export const StatCard = memo(StatCardComponent);
StatCard.displayName = "StatCard";
