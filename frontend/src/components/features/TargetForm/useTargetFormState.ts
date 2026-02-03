import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { targetsApi } from "@/api/profiling/api";
import type { ConnectionTestResult, Target } from "@/api/profiling/types";
import { projectsApi } from "@/api/projects/api";
import type { Project } from "@/api/projects/types";
import type {
  ProfileConfig,
  TargetFormActions,
  TargetFormComputed,
  TargetFormState,
  TargetMode,
  TimeUnit,
} from "@/types/targetForm";
import {
  entriesToLabels,
  labelsToEntries,
  parseDurationToSeconds,
  parseStorageLimit,
  parseTimeValue,
  storageLimitToBytes,
  timeValueToString,
} from "@/lib/utils/targetForm";
import {
  targetFormSchema,
  type TargetFormValues,
} from "@/lib/validation/targetFormSchema";
import type { StorageUnit } from "@/components/ui/UnitInput";

function buildDefaults(
  target: Target | null,
  defaultProjectId?: string,
): TargetFormValues {
  const storageParsed = parseStorageLimit(
    (target as unknown as Record<string, unknown>)?.storageLimitBytes as
      | number
      | undefined,
  );

  const profileConfigs: Record<string, ProfileConfig> = {};
  const profileTypes: string[] = [];

  if (target?.profiles) {
    Object.entries(target.profiles).forEach(([key, val]) => {
      if (val.enabled) {
        profileTypes.push(key);
      }
      const iv = parseTimeValue(val.interval);
      const dv = parseTimeValue(val.duration);
      profileConfigs[key] = {
        intervalValue: iv.value,
        intervalUnit: iv.unit,
        durationValue: dv.value,
        durationUnit: dv.unit,
        delta: val.delta,
        debug: val.debug,
      };
    });
  }

  const cpuSettings = target?.profiles?.["cpu"];
  const blockSettings = target?.profiles?.["block"];
  const mutexSettings = target?.profiles?.["mutex"];
  const heapSettings = target?.profiles?.["heap"];

  const firstEnabledProfile = profileTypes[0];
  const defaultInterval =
    firstEnabledProfile && target?.profiles?.[firstEnabledProfile]?.interval
      ? target.profiles[firstEnabledProfile].interval
      : "1m";

  return {
    mode: target?.mode || "pull",
    name: target?.name || "",
    url: target?.url || "",
    projectId: target?.projectId || defaultProjectId || "",
    enabled: target?.enabled ?? true,
    targetUid: "",
    interval: defaultInterval || "1m",
    scrapeTimeout: target?.scrapeTimeout || "30s",
    profileTypes:
      profileTypes.length > 0 ? profileTypes : ["heap", "goroutine"],
    profileConfigs,
    headersJson: JSON.stringify(target?.headers || {}, null, 2),
    insecureSkipVerify: target?.insecureSkipVerify || false,
    cpuProfileDuration: Math.round(
      parseDurationToSeconds(cpuSettings?.duration),
    ),
    cpuProfileRate: cpuSettings?.rate || 100,
    blockProfileRate: blockSettings?.rate || 1,
    mutexProfileFraction: mutexSettings?.rate || 1,
    memProfileRate: heapSettings?.rate || 524288,
    forceGCBeforeHeap: heapSettings?.forceGCBeforeHeap ?? true,
    retentionDays: target?.retentionDays || 30,
    storageLimitValue: storageParsed.value,
    storageLimitUnit: storageParsed.unit,
    labelEntries: labelsToEntries(target?.labels),
  };
}

export function useTargetFormState(
  target: Target | null,
  defaultProjectId?: string,
) {
  const form = useForm<TargetFormValues>({
    resolver: zodResolver(targetFormSchema),
    mode: "onBlur",
    defaultValues: buildDefaults(target, defaultProjectId),
  });

  const {
    watch,
    setValue,
    trigger,
    formState: { errors },
  } = form;

  const v = watch();

  const [projects, setProjects] = useState<Project[]>([]);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(
    null,
  );
  const [hoveredProfileType, setHoveredProfileType] = useState<string | null>(
    null,
  );
  const [popoverProfile, setPopoverProfile] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [bulkIntervalValue, setBulkIntervalValue] = useState("");
  const [bulkIntervalUnit, setBulkIntervalUnit] = useState<TimeUnit>("min");

  useEffect(() => {
    projectsApi
      .list()
      .then((res) => {
        setProjects(res.projects);

        const currentProjectId = form.getValues("projectId");
        if (!currentProjectId && res.projects.length > 0) {
          const defaultProject =
            res.projects.find((p) => p.slug === "default") || res.projects[0];
          setValue("projectId", defaultProject.id, { shouldValidate: true });
        }
      })
      .catch(() => {});
  }, [form, setValue]);

  useEffect(() => {
    if (!popoverProfile) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setPopoverProfile(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [popoverProfile]);

  const set = useCallback(
    <K extends keyof TargetFormValues>(
      field: K,
      value: TargetFormValues[K],
    ) => {
      setValue(field, value as any, {
        shouldValidate: true,
        shouldDirty: true,
      });
    },
    [setValue],
  );

  const setName = useCallback((val: string) => set("name", val), [set]);
  const setUrl = useCallback((val: string) => set("url", val), [set]);
  const setProjectId = useCallback(
    (val: string) => set("projectId", val),
    [set],
  );
  const setEnabled = useCallback((val: boolean) => set("enabled", val), [set]);
  const setTargetUid = useCallback(
    (val: string) => set("targetUid", val),
    [set],
  );
  const setInterval = useCallback((val: string) => set("interval", val), [set]);
  const setScrapeTimeout = useCallback(
    (val: string) => set("scrapeTimeout", val),
    [set],
  );
  const setHeadersJson = useCallback(
    (val: string) => set("headersJson", val),
    [set],
  );
  const setInsecureSkipVerify = useCallback(
    (val: boolean) => set("insecureSkipVerify", val),
    [set],
  );
  const setCpuProfileDuration = useCallback(
    (val: number) => set("cpuProfileDuration", val),
    [set],
  );
  const setCpuProfileRate = useCallback(
    (val: number) => set("cpuProfileRate", val),
    [set],
  );
  const setBlockProfileRate = useCallback(
    (val: number) => set("blockProfileRate", val),
    [set],
  );
  const setMutexProfileFraction = useCallback(
    (val: number) => set("mutexProfileFraction", val),
    [set],
  );
  const setMemProfileRate = useCallback(
    (val: number) => set("memProfileRate", val),
    [set],
  );
  const setForceGCBeforeHeap = useCallback(
    (val: boolean) => set("forceGCBeforeHeap", val),
    [set],
  );
  const setRetentionDays = useCallback(
    (val: number) => set("retentionDays", val),
    [set],
  );
  const setStorageLimitValue = useCallback(
    (val: string) => set("storageLimitValue", val),
    [set],
  );
  const setStorageLimitUnit = useCallback(
    (val: StorageUnit) => set("storageLimitUnit", val),
    [set],
  );

  const setMode = useCallback(
    (val: TargetMode) => {
      set("mode", val);

      set("name", "");
      // Re-validate entire form after mode change
      void trigger();
    },
    [set, trigger],
  );

  // --- Profile actions ---
  const toggleProfileType = useCallback(
    (type: string) => {
      const current = form.getValues("profileTypes");
      const next = current.includes(type)
        ? current.filter((t) => t !== type)
        : [...current, type];
      setValue("profileTypes", next, {
        shouldValidate: true,
        shouldDirty: true,
      });
    },
    [form, setValue],
  );

  const updateProfileConfig = useCallback(
    (
      type: string,
      field: keyof ProfileConfig,
      value: string | TimeUnit | boolean | number,
    ) => {
      const current = form.getValues("profileConfigs");
      const existing = current[type] || {
        intervalValue: "",
        intervalUnit: "sec" as TimeUnit,
        durationValue: "",
        durationUnit: "sec" as TimeUnit,
        delta: false,
      };
      setValue(
        "profileConfigs",
        {
          ...current,
          [type]: { ...existing, [field]: value },
        },
        { shouldValidate: true, shouldDirty: true },
      );
    },
    [form, setValue],
  );

  const applyBulkInterval = useCallback(() => {
    if (!bulkIntervalValue) return;
    const current = form.getValues("profileConfigs");
    const types = form.getValues("profileTypes");
    const next = { ...current };
    types.forEach((pt) => {
      next[pt] = {
        ...(next[pt] || {
          intervalValue: "",
          intervalUnit: "sec" as TimeUnit,
          durationValue: "",
          durationUnit: "sec" as TimeUnit,
        }),
        intervalValue: bulkIntervalValue,
        intervalUnit: bulkIntervalUnit,
      };
    });
    setValue("profileConfigs", next, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setBulkIntervalValue("");
  }, [form, setValue, bulkIntervalValue, bulkIntervalUnit]);

  // --- Label actions ---
  const addLabelEntry = useCallback(() => {
    const current = form.getValues("labelEntries");
    setValue("labelEntries", [...current, { key: "", value: "" }]);
  }, [form, setValue]);

  const removeLabelEntry = useCallback(
    (index: number) => {
      const current = form.getValues("labelEntries");
      if (current.length === 1) {
        setValue("labelEntries", [{ key: "", value: "" }]);
      } else {
        setValue(
          "labelEntries",
          current.filter((_, i) => i !== index),
        );
      }
    },
    [form, setValue],
  );

  const updateLabelEntry = useCallback(
    (index: number, field: "key" | "value", value: string) => {
      const current = form.getValues("labelEntries");
      setValue(
        "labelEntries",
        current.map((entry, i) =>
          i === index ? { ...entry, [field]: value } : entry,
        ),
      );
    },
    [form, setValue],
  );

  const testConnection = useCallback(async () => {
    const url = form.getValues("url");
    if (!url) return;
    setTesting(true);
    setTestResult(null);
    try {
      let headers: Record<string, string> = {};
      const json = form.getValues("headersJson");
      if (json.trim()) headers = JSON.parse(json);
      const result = await targetsApi.testURL({
        url,
        headers,
        insecureSkipVerify: form.getValues("insecureSkipVerify"),
      });
      setTestResult(result);
    } catch (e) {
      setTestResult({
        success: false,
        error: e instanceof Error ? e.message : "Connection test failed",
      });
    } finally {
      setTesting(false);
    }
  }, [form]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const isValid = await trigger();
      if (!isValid) return null;

      setSaving(true);
      setSubmitError(null);

      try {
        const data = form.getValues();
        let headers: Record<string, string> = {};
        if (data.headersJson.trim()) headers = JSON.parse(data.headersJson);

        const labels = entriesToLabels(data.labelEntries);
        const storageLimitBytes = storageLimitToBytes(
          data.storageLimitValue,
          data.storageLimitUnit,
        );

        const profiles: Record<
          string,
          {
            enabled: boolean;
            interval?: string;
            duration?: string;
            rate?: number;
            forceGCBeforeHeap?: boolean;
            delta?: boolean;
          }
        > = {};

        const rateMap: Record<string, number> = {
          profile: data.cpuProfileRate,
          block: data.blockProfileRate,
          mutex: data.mutexProfileFraction,
          heap: data.memProfileRate,
          allocs: data.memProfileRate,
        };

        const allTypes = [
          "cpu",
          "heap",
          "goroutine",
          "allocs",
          "block",
          "mutex",
        ];
        allTypes.forEach((pt) => {
          const isEnabled = data.profileTypes.includes(pt);
          const cfg = data.profileConfigs[pt];
          const iv = cfg
            ? timeValueToString(cfg.intervalValue, cfg.intervalUnit)
            : undefined;
          const dv = cfg
            ? timeValueToString(cfg.durationValue, cfg.durationUnit)
            : undefined;

          profiles[pt] = {
            enabled: isEnabled,
            ...(iv && { interval: iv }),
            ...(dv && { duration: dv }),
            ...(rateMap[pt] && { rate: rateMap[pt] }),
          };

          if (pt === "cpu" && data.cpuProfileDuration > 0) {
            profiles[pt].duration = `${data.cpuProfileDuration}s`;
          }

          if (pt === "heap") {
            profiles[pt].forceGCBeforeHeap = data.forceGCBeforeHeap;
          }

          if (pt === "block" || pt === "mutex" || pt === "allocs") {
            const profileCfg = data.profileConfigs[pt];
            if (profileCfg?.delta) {
              profiles[pt].delta = profileCfg.delta;
            }
          }

          if (pt === "goroutine") {
            const profileCfg = data.profileConfigs[pt];
            if (profileCfg?.debug !== undefined) {
              (profiles[pt] as Record<string, unknown>).debug =
                profileCfg.debug;
            }
          }
        });

        const payload: Record<string, unknown> = {
          name: data.name,
          projectId: data.projectId,
          profiles,
          labels,
          retentionDays: data.retentionDays,
          insecureSkipVerify: data.insecureSkipVerify,
          headers,
          mode: data.mode,
          storageLimitBytes,
        };

        if (data.mode === "pull") {
          payload.url = data.url;
          payload.interval = data.interval;
          payload.scrapeTimeout = data.scrapeTimeout;
          payload.enabled = data.enabled;
        } else {
          payload.enabled = true;
          payload.interval = data.interval;
          if (data.targetUid) payload.uid = data.targetUid;
        }

        let savedTarget: Target;
        if (target) {
          savedTarget = await targetsApi.update(target.id, payload);
        } else {
          savedTarget = await targetsApi.create(payload);
        }
        return savedTarget;
      } catch (e) {
        setSubmitError(
          e instanceof Error ? e.message : "Failed to save target",
        );
        return null;
      } finally {
        setSaving(false);
      }
    },
    [form, trigger, target],
  );

  const headersError = errors.headersJson?.message ?? null;

  const state: TargetFormState = {
    general: {
      name: v.name,
      url: v.url,
      projectId: v.projectId,
      projects,
      enabled: v.enabled,
      mode: v.mode,
      targetUid: v.targetUid,
    },
    timing: { interval: v.interval, scrapeTimeout: v.scrapeTimeout },
    profiles: {
      profileTypes: v.profileTypes,
      profileConfigs: v.profileConfigs as Record<string, ProfileConfig>,
      hoveredProfileType,
      popoverProfile,
      bulkIntervalValue,
      bulkIntervalUnit,
    },
    security: {
      headersJson: v.headersJson,
      headersError,
      insecureSkipVerify: v.insecureSkipVerify,
    },
    storage: {
      retentionDays: v.retentionDays,
      storageLimitValue: v.storageLimitValue,
      storageLimitUnit: v.storageLimitUnit,
    },
    profiling: {
      cpuProfileDuration: v.cpuProfileDuration,
      cpuProfileRate: v.cpuProfileRate,
      blockProfileRate: v.blockProfileRate,
      mutexProfileFraction: v.mutexProfileFraction,
      memProfileRate: v.memProfileRate,
      forceGCBeforeHeap: v.forceGCBeforeHeap,
    },
    ui: { saving, error: submitError, testing, testResult },
  };

  const computed: TargetFormComputed = {
    labelEntries: v.labelEntries,
  };

  const actions: TargetFormActions = {
    setName,
    setUrl,
    setProjectId,
    setEnabled,
    setMode,
    setTargetUid,
    setInterval,
    setScrapeTimeout,
    setHeadersJson,
    setInsecureSkipVerify,
    setCpuProfileDuration,
    setCpuProfileRate,
    setBlockProfileRate,
    setMutexProfileFraction,
    setMemProfileRate,
    setForceGCBeforeHeap,
    setRetentionDays,
    setStorageLimitValue,
    setStorageLimitUnit,
    setHoveredProfileType,
    setPopoverProfile,
    setBulkIntervalValue,
    setBulkIntervalUnit,
    setTestResult,
    toggleProfileType,
    updateProfileConfig,
    applyBulkInterval,
    testConnection,
    handleSubmit,
    addLabelEntry,
    removeLabelEntry,
    updateLabelEntry,
  };

  return { state, computed, actions, popoverRef, errors };
}
