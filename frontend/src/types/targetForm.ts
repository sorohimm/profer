import type { ConnectionTestResult, Project, Target } from "@/api";
import type { StorageUnit } from "@/components/ui/UnitInput";

export type TargetMode = "pull" | "push";
export type TimeUnit = "sec" | "min" | "hours";

export interface LabelEntry {
  key: string;
  value: string;
}

export interface ProfileConfig {
  intervalValue: string;
  intervalUnit: TimeUnit;
  durationValue: string;
  durationUnit: TimeUnit;
  delta?: boolean;
  debug?: number;
}

export interface TargetFormProps {
  target: Target | null;
  onSave: (target: Target) => void;
  onClose: () => void;
  defaultProjectId?: string;
}

export interface TargetFormState {
  general: {
    name: string;
    url: string;
    projectId: string;
    projects: Project[];
    enabled: boolean;
    mode: TargetMode;
    targetUid: string;
  };
  timing: {
    interval: string;
    scrapeTimeout: string;
  };
  profiles: {
    profileTypes: string[];
    profileConfigs: Record<string, ProfileConfig>;
    hoveredProfileType: string | null;
    popoverProfile: string | null;
    bulkIntervalValue: string;
    bulkIntervalUnit: TimeUnit;
  };
  security: {
    headersJson: string;
    headersError: string | null;
    insecureSkipVerify: boolean;
  };
  storage: {
    retentionDays: number;
    storageLimitValue: string;
    storageLimitUnit: StorageUnit;
  };
  profiling: {
    cpuProfileDuration: number;
    cpuProfileRate: number;
    blockProfileRate: number;
    mutexProfileFraction: number;
    memProfileRate: number;
    forceGCBeforeHeap: boolean;
  };
  ui: {
    saving: boolean;
    error: string | null;
    testing: boolean;
    testResult: ConnectionTestResult | null;
  };
}

export interface TargetFormActions {
  setName: (v: string) => void;
  setUrl: (v: string) => void;
  setProjectId: (v: string) => void;
  setEnabled: (v: boolean) => void;
  setMode: (v: TargetMode) => void;
  setTargetUid: (v: string) => void;
  setInterval: (v: string) => void;
  setScrapeTimeout: (v: string) => void;
  setHeadersJson: (v: string) => void;
  setInsecureSkipVerify: (v: boolean) => void;
  setCpuProfileDuration: (v: number) => void;
  setCpuProfileRate: (v: number) => void;
  setBlockProfileRate: (v: number) => void;
  setMutexProfileFraction: (v: number) => void;
  setMemProfileRate: (v: number) => void;
  setForceGCBeforeHeap: (v: boolean) => void;
  setRetentionDays: (v: number) => void;
  setStorageLimitValue: (v: string) => void;
  setStorageLimitUnit: (v: StorageUnit) => void;
  setHoveredProfileType: (v: string | null) => void;
  setPopoverProfile: (v: string | null) => void;
  setBulkIntervalValue: (v: string) => void;
  setBulkIntervalUnit: (v: TimeUnit) => void;
  setTestResult: (v: ConnectionTestResult | null) => void;
  toggleProfileType: (type: string) => void;
  updateProfileConfig: (
    type: string,
    field: keyof ProfileConfig,
    value: string | TimeUnit | boolean | number,
  ) => void;
  applyBulkInterval: () => void;
  testConnection: () => Promise<void>;
  handleSubmit: (e: React.FormEvent) => Promise<Target | null>;
  addLabelEntry: () => void;
  removeLabelEntry: (index: number) => void;
  updateLabelEntry: (
    index: number,
    field: "key" | "value",
    value: string,
  ) => void;
}

export interface TargetFormComputed {
  labelEntries: LabelEntry[];
}
