import type { MetricOption } from "@/types/sparkline";

export const PROFILE_TYPE_METRICS: Record<string, MetricOption[]> = {
  heap: [
    { key: "inuse_space", label: "In-use Memory" },
    { key: "inuse_objects", label: "In-use Objects" },
    { key: "alloc_space", label: "Alloc Memory" },
    { key: "alloc_objects", label: "Alloc Objects" },
  ],
  allocs: [
    { key: "alloc_space", label: "Alloc Memory" },
    { key: "alloc_objects", label: "Alloc Objects" },
  ],
  profile: [
    { key: "samples", label: "CPU Samples" },
    { key: "cpu", label: "CPU Time" },
  ],
  goroutine: [{ key: "goroutine", label: "Count" }],
  block: [
    { key: "delay", label: "Wait Time" },
    { key: "contentions", label: "Contentions" },
  ],
  mutex: [
    { key: "delay", label: "Wait Time" },
    { key: "contentions", label: "Contentions" },
  ],
};

export function getProfileMetrics(profileType: string): MetricOption[] {
  return PROFILE_TYPE_METRICS[profileType] || [];
}

export function getDefaultMetric(profileType: string): string | null {
  const metrics = PROFILE_TYPE_METRICS[profileType];
  return metrics && metrics.length > 0 ? metrics[0].key : null;
}
