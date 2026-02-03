export const PROFILE_TYPES = [
  {
    value: "heap",
    label: "Heap",
    description: "Memory allocations",
    unit: "bytes",
  },
  {
    value: "goroutine",
    label: "Goroutine",
    description: "Goroutine stacks",
    unit: "count",
  },
  {
    value: "cpu",
    label: "CPU",
    description: "CPU profiling (30s)",
    unit: "nanoseconds",
  },
  {
    value: "allocs",
    label: "Allocs",
    description: "Memory allocation stats",
    unit: "bytes",
  },
  {
    value: "block",
    label: "Block",
    description: "Blocking operations",
    unit: "nanoseconds",
  },
  {
    value: "mutex",
    label: "Mutex",
    description: "Mutex contention",
    unit: "nanoseconds",
  },
] as const;

export type ProfileTypeValue = (typeof PROFILE_TYPES)[number]["value"];

export const PROFILE_TYPE_LABELS: Record<ProfileTypeValue, string> = {
  heap: "Heap",
  cpu: "CPU",
  goroutine: "Goroutine",
  block: "Block",
  mutex: "Mutex",
  allocs: "Allocs",
};

export const PROFILE_TYPE_COLORS: Record<ProfileTypeValue, string> = {
  heap: "#a78bfa",
  cpu: "#fbbf24",
  goroutine: "#34d399",
  block: "#f472b6",
  mutex: "#22d3ee",
  allocs: "#818cf8",
};

export function getProfileTypeLabel(type: string): string {
  return PROFILE_TYPE_LABELS[type as ProfileTypeValue] ?? type;
}

export function getProfileTypeColor(type: string): string {
  return PROFILE_TYPE_COLORS[type as ProfileTypeValue] ?? "#6b7280";
}
