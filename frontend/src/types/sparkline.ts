import type { SampleValue } from "@/api/profiling/types";

export interface SparklinePoint {
  time: number;
  value: number;
  unit: string;
  profileId: string;
  sampleValues?: Record<string, SampleValue>;
}

export interface SparklineData {
  type: string;
  unit: string;
  points: SparklinePoint[];
  latest: number;
  trend: "up" | "down" | "stable";
}

export interface MetricOption {
  key: string;
  label: string;
}
