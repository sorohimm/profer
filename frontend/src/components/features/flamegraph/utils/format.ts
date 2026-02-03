export function formatValue(
  value: number,
  profileType?: string,
  unit?: string,
): string {
  if (unit) {
    if (unit === "bytes") return formatBytes(value);
    if (unit === "objects" || unit === "count") return formatCount(value);
    if (unit === "nanoseconds") return formatDuration(value);
  }

  if (!profileType) profileType = "heap";

  switch (profileType) {
    case "heap":
    case "allocs":
      return formatBytes(value);
    case "cpu":
    case "block":
    case "mutex":
      return formatDuration(value);
    case "goroutine":
      return formatCount(value) + (value === 1 ? " goroutine" : " goroutines");
    default:
      return formatCount(value);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024)
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

export function formatDuration(ns: number): string {
  if (ns >= 1e9) return (ns / 1e9).toFixed(2) + " s";
  if (ns >= 1e6) return (ns / 1e6).toFixed(2) + " ms";
  if (ns >= 1e3) return (ns / 1e3).toFixed(2) + " \u00b5s";
  return ns + " ns";
}

export function formatCount(count: number): string {
  if (count >= 1_000_000) return (count / 1_000_000).toFixed(1) + "M";
  if (count >= 1_000) return (count / 1_000).toFixed(1) + "K";
  return count.toLocaleString();
}

export function formatPercent(value: number, decimals = 1): string {
  return value.toFixed(decimals) + "%";
}

export function getUnitLabel(profileType?: string): string {
  switch (profileType) {
    case "heap":
      return "bytes (inuse_space)";
    case "allocs":
      return "bytes (alloc_space)";
    case "cpu":
      return "nanoseconds (CPU)";
    case "block":
      return "nanoseconds (blocked)";
    case "mutex":
      return "nanoseconds (contention)";
    case "goroutine":
      return "count";
    default:
      return "samples";
  }
}

export function getProfileTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    heap: "Heap Memory",
    cpu: "CPU Profile",
    goroutine: "Goroutines",
    block: "Block Profile",
    mutex: "Mutex Contention",
    allocs: "Allocations",
  };
  return labels[type] || type;
}
