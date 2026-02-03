export interface ProfileSettings {
  enabled: boolean;
  interval?: string;
  duration?: string;
  rate?: number;
  debug?: number;
  forceGCBeforeHeap?: boolean;
  delta?: boolean;
}

export type OnlineStatus = "online" | "stale" | "offline" | "unknown";

export interface Target {
  id: string;
  name: string;
  url: string;
  projectId: string;
  headers: Record<string, string>;
  enabled: boolean;
  labels: Record<string, string>;
  scrapeTimeout: string;
  retentionDays: number;
  insecureSkipVerify: boolean;
  createdAt: string;
  updatedAt: string;

  profiles: Record<string, ProfileSettings>;

  mode: "pull" | "push";

  configSource: "code" | "ui";
  isManualOverride: boolean;
  lastCodeConfig?: SDKConfigState;

  onlineStatus: OnlineStatus;
  lastSeenAt?: string;
  lastError?: string;

  archivedAt?: string;
}

export interface SDKConfigState {
  receivedAt?: string;
  profiles?: Record<string, ProfileSettings>;
}

export type ConfigSyncStatus = "synced" | "sdk" | "ui" | "unknown";

export function getEnabledProfileTypes(target: Target): string[] {
  return Object.entries(target.profiles || {})
    .filter(([, ps]) => ps.enabled)
    .map(([pt]) => pt);
}

export function getConfigSyncStatus(target: Target): ConfigSyncStatus {
  if (target.mode !== "push") return "unknown";
  if (!target.lastCodeConfig?.profiles) {
    return target.isManualOverride ? "ui" : "unknown";
  }

  const sdkProfiles = target.lastCodeConfig.profiles;
  const currentProfiles = target.profiles || {};

  const currentEnabled = Object.entries(currentProfiles)
    .filter(([, ps]) => ps.enabled)
    .map(([pt]) => pt)
    .sort();
  const sdkEnabled = Object.entries(sdkProfiles)
    .filter(([, ps]) => ps.enabled)
    .map(([pt]) => pt)
    .sort();
  if (currentEnabled.join(",") !== sdkEnabled.join(",")) {
    return target.isManualOverride ? "ui" : "sdk";
  }

  for (const pt of currentEnabled) {
    const current = currentProfiles[pt];
    const sdk = sdkProfiles[pt];
    if (
      sdk &&
      current.rate !== undefined &&
      sdk.rate !== undefined &&
      current.rate !== sdk.rate
    ) {
      return target.isManualOverride ? "ui" : "sdk";
    }
  }

  return "synced";
}

export const PROFILE_TYPES = [
  { value: "heap", label: "Heap", description: "Memory allocations" },
  { value: "goroutine", label: "Goroutine", description: "Goroutine stacks" },
  { value: "cpu", label: "CPU", description: "CPU profiling (30s)" },
  { value: "allocs", label: "Allocs", description: "Memory allocation stats" },
  { value: "block", label: "Block", description: "Blocking operations" },
  { value: "mutex", label: "Mutex", description: "Mutex contention" },
] as const;

export interface SampleValue {
  value: number;
  unit: string;
}

export interface Profile {
  id: string;
  targetId: string;
  type: string;
  storagePath: string;
  size: number;
  totalValue: number;
  unit: string;
  sampleValues?: Record<string, SampleValue>;
  duration?: string;
  collectedAt: string;
  metadata?: ProfileMetadata;

  trend: "up" | "down" | "stable";
  delta: number;
  deltaPercent: number;
}

export interface ProfileMetadata {
  goVersion?: string;
  runtimeOs?: string;
  runtimeArch?: string;
  numGoroutine?: number;
}

export type DeltaType =
  | "new"
  | "removed"
  | "increased"
  | "decreased"
  | "unchanged";

export interface FlameNode {
  id: string;
  name: string;
  fullName: string;
  package: string;
  file?: string;
  line?: number;
  value: number;
  self: number;
  selfPercent: number;
  valuePercent: number;
  depth: number;
  color: string;
  children?: FlameNode[];
  delta?: number;
  deltaPercent?: number | null;
  deltaType?: DeltaType;
}

export interface SampleTypeInfo {
  type: string;
  unit: string;
  label: string;
}

export interface FlameGraphProfileInfo {
  type: string;
  sampleType: string;
  unit: string;
  totalValue: number;
  availableSampleTypes?: SampleTypeInfo[];
  capturedAt: string;
  duration?: string;
  metadata?: ProfileMetadata;
}

export interface FlameGraphStats {
  totalValue: number;
  uniqueFunctions: number;
  maxDepth: number;
  samplesCount: number;
}

export interface TopFunctionEntry {
  name: string;
  package: string;
  self: number;
  selfPercent: number;
  total: number;
  totalPercent: number;
}

export interface FlameGraphResponse {
  profile: FlameGraphProfileInfo;
  stats: FlameGraphStats;
  topFunctions: TopFunctionEntry[];
  root: FlameNode;
}

export type FlameGraphData = FlameNode;

export interface ChartDataPoint {
  profileId: string;
  timestamp: string;
  size: number;
  value: number;
  unit: string;
  sampleValues?: Record<string, SampleValue>;
}

export interface ChartSeries {
  type: string;
  points: ChartDataPoint[];
}

export interface ChartDataResponse {
  targetId: string;
  series: ChartSeries[];
  total: number;
}

export interface TimeInterval {
  id: string;
  startTime: string;
  endTime: string;
}

export interface ProfileListParams {
  targetId?: string;
  types?: string;
  limit?: number;
  offset?: number;
  startTime?: string;
  endTime?: string;
  intervals?: string;
}

export interface ProfileListResponse {
  profiles: Profile[];
  total: number;
  limit: number;
  offset: number;
  intervalCounts?: Record<string, number>;
}

export interface ComparisonResult {
  baseId: string;
  targetId: string;
  summary: {
    totalBase: number;
    totalTarget: number;
    totalDelta: number;
    deltaPercent: number;
  };
  newFunctions: Hotspot[];
  removedFunctions: Hotspot[];
  topGrowers: Hotspot[];
  topShrinkers: Hotspot[];
}

export interface Hotspot {
  functionName: string;
  file: string;
  line: number;
  package: string;
  deltaType: DeltaType;

  baseSelf: number;
  targetSelf: number;
  selfDelta: number;
  selfDeltaPercent?: number | null;

  baseCum: number;
  targetCum: number;
  cumDelta: number;
  cumDeltaPercent?: number | null;
}

export interface ConnectionTestResult {
  success: boolean;
  responseTime?: string;
  statusCode?: number;
  error?: string;
  profiles?: string[];
}

export interface TargetListParams {
  enabled?: boolean;
  archived?: boolean;
  projectId?: string;
  search?: string;
  status?: "all" | "online" | "offline";
  labels?: Record<string, string>;
  hasProfiles?: boolean;
  limit?: number;
  offset?: number;
}

export interface SuggestionsResponse {
  suggestions: string[];
}

export interface TargetListResponse {
  targets: Target[];
  total: number;
  limit: number;
  offset: number;
}
