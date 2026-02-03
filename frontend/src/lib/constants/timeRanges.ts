export interface TimeRange {
  readonly value: string;
  readonly label: string;
  readonly ms: number;
}

export const TIME_RANGES: readonly TimeRange[] = [
  { value: "1h", label: "1h", ms: 60 * 60 * 1000 },
  { value: "6h", label: "6h", ms: 6 * 60 * 60 * 1000 },
  { value: "24h", label: "24h", ms: 24 * 60 * 60 * 1000 },
  { value: "7d", label: "7d", ms: 7 * 24 * 60 * 60 * 1000 },
  { value: "30d", label: "30d", ms: 30 * 24 * 60 * 60 * 1000 },
  { value: "all", label: "All", ms: Infinity },
] as const;

export function getTimeRangeByValue(value: string): TimeRange | undefined {
  return TIME_RANGES.find((r) => r.value === value);
}

export function getStartTimeFromRange(rangeValue: string): Date | null {
  const range = getTimeRangeByValue(rangeValue);
  if (!range || range.ms === Infinity) return null;
  return new Date(Date.now() - range.ms);
}
