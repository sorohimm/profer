export const profileTypeLabels: Record<string, string> = {
  heap: "Heap",
  profile: "CPU",
  goroutine: "Goroutine",
  block: "Block",
  mutex: "Mutex",
  allocs: "Allocs",
};

export const profileTypeColors: Record<string, string> = {
  heap: "#a78bfa",
  profile: "#fbbf24",
  goroutine: "#34d399",
  block: "#f472b6",
  mutex: "#22d3ee",
  allocs: "#818cf8",
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024)
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

export function formatProfileValue(value: number, type?: string): string {
  if (type === "heap" || type === "allocs") {
    return formatBytes(value);
  }

  if (type === "cpu" || type === "block" || type === "mutex") {
    if (value >= 1e9) return (value / 1e9).toFixed(2) + " s";
    if (value >= 1e6) return (value / 1e6).toFixed(2) + " ms";
    if (value >= 1e3) return (value / 1e3).toFixed(2) + " µs";
    return value + " ns";
  }

  if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
  if (value >= 1e3) return (value / 1e3).toFixed(2) + "K";
  return value.toLocaleString();
}

export function formatCount(count: number): string {
  if (count >= 1_000_000) return (count / 1_000_000).toFixed(1) + "M";
  if (count >= 1_000) return (count / 1_000).toFixed(1) + "K";
  return count.toString();
}

export function formatRelativeTime(timestamp: number | Date): string {
  const now = Date.now();
  const time = typeof timestamp === "number" ? timestamp : timestamp.getTime();
  const diffMs = now - time;
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatTimestamp(timestamp: number | Date | string): string {
  const date =
    typeof timestamp === "string"
      ? new Date(timestamp)
      : typeof timestamp === "number"
        ? new Date(timestamp)
        : timestamp;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatValueWithUnit(value: number, unit: string): string {
  if (unit === "bytes" || unit === "byte") {
    return formatBytes(value);
  }

  if (unit === "nanoseconds" || unit === "nanosecond") {
    if (value >= 1e9) return (value / 1e9).toFixed(2) + " s";
    if (value >= 1e6) return (value / 1e6).toFixed(2) + " ms";
    if (value >= 1e3) return (value / 1e3).toFixed(2) + " µs";
    return value + " ns";
  }

  if (unit === "count" || unit === "" || unit === "objects") {
    if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
    if (value >= 1e3) return (value / 1e3).toFixed(2) + "K";
    return value.toLocaleString();
  }

  if (unit === "contentions") {
    if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
    if (value >= 1e3) return (value / 1e3).toFixed(2) + "K";
    return value.toLocaleString();
  }

  return `${value.toLocaleString()} ${unit}`;
}

export function formatSparklineValue(value: number, unit: string): string {
  if (unit === "count" || unit === "") {
    if (value >= 1000000) return (value / 1000000).toFixed(1) + "M";
    if (value >= 1000) return (value / 1000).toFixed(1) + "K";
    return value.toString();
  }
  if (unit === "nanoseconds") {
    if (value >= 1000000000) return (value / 1000000000).toFixed(2) + "s";
    if (value >= 1000000) return (value / 1000000).toFixed(1) + "ms";
    if (value >= 1000) return (value / 1000).toFixed(1) + "µs";
    return value + "ns";
  }

  if (value >= 1073741824) return (value / 1073741824).toFixed(1) + " GB";
  if (value >= 1048576) return (value / 1048576).toFixed(1) + " MB";
  if (value >= 1024) return (value / 1024).toFixed(1) + " KB";
  return value + " B";
}

export function getUnitLabel(unit: string, profileType: string): string {
  if (unit === "count") {
    if (profileType === "goroutine") return "goroutines";
    return "count";
  }
  return "size";
}

export function formatGapTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatGapDuration(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s gap`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m gap`;
  const hrs = Math.floor(min / 60);
  const remainMin = min % 60;
  return remainMin > 0 ? `${hrs}h ${remainMin}m gap` : `${hrs}h gap`;
}
