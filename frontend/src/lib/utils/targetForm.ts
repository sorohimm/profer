import type { LabelEntry, TimeUnit } from "@/types/targetForm";
import type { StorageUnit } from "@/components/ui/UnitInput";

export function parseTimeValue(raw: string | undefined): {
  value: string;
  unit: TimeUnit;
} {
  if (!raw) return { value: "", unit: "sec" };

  const simpleMatch = raw.match(/^(\d+(?:\.\d+)?)(s|m|h)$/);
  if (simpleMatch) {
    const val = simpleMatch[1];
    const u = simpleMatch[2];
    if (u === "h") return { value: val, unit: "hours" };
    if (u === "m") return { value: val, unit: "min" };
    return { value: val, unit: "sec" };
  }

  const totalSeconds = parseGoDuration(raw);
  if (totalSeconds > 0) {
    if (totalSeconds >= 3600 && totalSeconds % 3600 === 0) {
      return { value: String(totalSeconds / 3600), unit: "hours" };
    }
    if (totalSeconds >= 60 && totalSeconds % 60 === 0) {
      return { value: String(totalSeconds / 60), unit: "min" };
    }
    return { value: String(totalSeconds), unit: "sec" };
  }

  return { value: raw, unit: "sec" };
}

function parseGoDuration(s: string): number {
  let total = 0;
  let remaining = s;

  const hMatch = remaining.match(/^(\d+(?:\.\d+)?)h/);
  if (hMatch) {
    total += parseFloat(hMatch[1]) * 3600;
    remaining = remaining.slice(hMatch[0].length);
  }

  const mMatch = remaining.match(/^(\d+(?:\.\d+)?)m/);
  if (mMatch) {
    total += parseFloat(mMatch[1]) * 60;
    remaining = remaining.slice(mMatch[0].length);
  }

  const sMatch = remaining.match(/^(\d+(?:\.\d+)?)s/);
  if (sMatch) {
    total += parseFloat(sMatch[1]);
    remaining = remaining.slice(sMatch[0].length);
  }

  if (remaining === "" && total > 0) {
    return total;
  }

  return 0;
}

export function timeValueToString(value: string, unit: TimeUnit): string {
  if (!value || parseFloat(value) <= 0) return "";
  switch (unit) {
    case "sec":
      return `${value}s`;
    case "min":
      return `${value}m`;
    case "hours":
      return `${value}h`;
  }
}

export function formatDefaultInterval(interval: string): string {
  const match = interval.match(/^(\d+)(s|m|h)$/);
  if (match) {
    const val = match[1];
    const u = match[2];
    if (u === "h") return `${val} hours`;
    if (u === "m") return `${val} min`;
    return `${val} sec`;
  }

  const totalSeconds = parseGoDuration(interval);
  if (totalSeconds > 0) {
    if (totalSeconds >= 3600 && totalSeconds % 3600 === 0) {
      return `${totalSeconds / 3600} hours`;
    }
    if (totalSeconds >= 60 && totalSeconds % 60 === 0) {
      return `${totalSeconds / 60} min`;
    }
    return `${totalSeconds} sec`;
  }

  return interval;
}

export function parseIntervalSeconds(interval: string): number {
  const match = interval.match(/^(\d+)(s|m|h)$/);
  if (match) {
    const value = parseInt(match[1]);
    const unit = match[2];
    if (unit === "s") return value;
    if (unit === "m") return value * 60;
    if (unit === "h") return value * 3600;
  }

  const totalSeconds = parseGoDuration(interval);
  if (totalSeconds > 0) return totalSeconds;

  return 30;
}

export function parseDurationToSeconds(duration: string | undefined): number {
  if (!duration) return 30;
  const match = duration.match(/^(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h)?$/);
  if (!match) return 30;
  const value = parseFloat(match[1]);
  const unit = match[2] || "s";
  switch (unit) {
    case "ns":
      return value / 1e9;
    case "us":
    case "µs":
      return value / 1e6;
    case "ms":
      return value / 1e3;
    case "s":
      return value;
    case "m":
      return value * 60;
    case "h":
      return value * 3600;
    default:
      return 30;
  }
}

export function parseStorageLimit(bytes: number | undefined): {
  value: string;
  unit: StorageUnit;
} {
  if (!bytes || bytes === 0) return { value: "", unit: "GB" };
  if (bytes >= 1024 * 1024 * 1024 * 1024)
    return {
      value: String(+(bytes / (1024 * 1024 * 1024 * 1024)).toFixed(2)),
      unit: "TB",
    };
  if (bytes >= 1024 * 1024 * 1024)
    return {
      value: String(+(bytes / (1024 * 1024 * 1024)).toFixed(2)),
      unit: "GB",
    };
  return { value: String(+(bytes / (1024 * 1024)).toFixed(2)), unit: "MB" };
}

export function storageLimitToBytes(value: string, unit: StorageUnit): number {
  const num = parseFloat(value);
  if (!num || num <= 0) return 0;
  switch (unit) {
    case "MB":
      return Math.round(num * 1024 * 1024);
    case "GB":
      return Math.round(num * 1024 * 1024 * 1024);
    case "TB":
      return Math.round(num * 1024 * 1024 * 1024 * 1024);
  }
}

export function labelsToEntries(
  labels: Record<string, string> | undefined,
): LabelEntry[] {
  if (!labels || Object.keys(labels).length === 0) {
    return [{ key: "", value: "" }];
  }
  return Object.entries(labels).map(([key, value]) => ({ key, value }));
}

export function entriesToLabels(entries: LabelEntry[]): Record<string, string> {
  const labels: Record<string, string> = {};
  entries.forEach(({ key, value }) => {
    if (key.trim()) {
      labels[key.trim()] = value;
    }
  });
  return labels;
}
