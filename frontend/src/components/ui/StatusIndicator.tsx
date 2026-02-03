import { useEffect, useMemo, useState } from "react";

export type TargetStatusType = "online" | "stale" | "offline" | "unknown";

interface StatusIndicatorProps {
  status: TargetStatusType;

  animate?: boolean;

  timestamp?: string;

  size?: "sm" | "md" | "lg";
}

const sizeClasses = {
  sm: "h-2 w-2",
  md: "h-2.5 w-2.5",
  lg: "h-3 w-3",
};

const colors: Record<TargetStatusType, string> = {
  online: "bg-emerald-500",
  stale: "bg-amber-500",
  offline: "bg-zinc-500",
  unknown: "bg-zinc-600",
};

export function StatusIndicator({
  status,
  animate = true,
  timestamp,
  size = "md",
}: StatusIndicatorProps) {
  const [isPulsing, setIsPulsing] = useState(false);
  const prevTimestamp = useMemo(() => timestamp, [timestamp]);

  useEffect(() => {
    if (animate && timestamp && timestamp !== prevTimestamp) {
      setIsPulsing(true);
      const timeout = setTimeout(() => setIsPulsing(false), 1000);
      return () => clearTimeout(timeout);
    }
  }, [animate, timestamp, prevTimestamp]);

  const sizeClass = sizeClasses[size];
  const colorClass = colors[status];

  return (
    <span className={`relative flex ${sizeClass}`}>
      {}
      {(status === "online" || isPulsing) && (
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full ${colorClass} opacity-75`}
        />
      )}
      {}
      <span
        className={`relative inline-flex rounded-full ${sizeClass} ${colorClass} transition-colors duration-500`}
      />
    </span>
  );
}

export default StatusIndicator;
