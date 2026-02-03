import { z } from "zod";

const timeUnitSchema = z.enum(["sec", "min", "hours"]);
const storageUnitSchema = z.enum(["MB", "GB", "TB"]);

const profileConfigSchema = z.object({
  intervalValue: z.string(),
  intervalUnit: timeUnitSchema,
  durationValue: z.string(),
  durationUnit: timeUnitSchema,
  delta: z.boolean().optional(),
  debug: z.number().min(0).max(2).optional(),
});

const labelEntrySchema = z.object({
  key: z.string(),
  value: z.string(),
});

function toSeconds(value: string, unit: string): number {
  const v = parseFloat(value);
  if (isNaN(v) || v <= 0) return NaN;
  if (unit === "min") return v * 60;
  if (unit === "hours") return v * 3600;
  return v;
}

export const targetFormSchema = z
  .object({
    mode: z.enum(["pull", "push"]),

    name: z
      .string()
      .min(1, "Target name is required")
      .max(128, "Maximum 128 characters")
      .regex(
        /^[a-zA-Z0-9\-_]+$/,
        "Only letters, numbers, hyphens and underscores",
      ),
    url: z.string(),
    projectId: z.string(),
    enabled: z.boolean(),
    targetUid: z.string(),

    interval: z.string(),
    scrapeTimeout: z.string(),

    profileTypes: z
      .array(z.string())
      .min(1, "Select at least one profile type"),
    profileConfigs: z.record(z.string(), profileConfigSchema),

    headersJson: z.string(),
    insecureSkipVerify: z.boolean(),

    cpuProfileDuration: z
      .number()
      .min(1, "Minimum 1 second")
      .max(300, "Maximum 300 seconds"),
    cpuProfileRate: z
      .number()
      .min(1, "Minimum 1 Hz")
      .max(500, "Maximum 500 Hz"),
    blockProfileRate: z
      .number()
      .min(0, "Minimum 0")
      .max(1000000000, "Maximum 1000000000"),
    mutexProfileFraction: z
      .number()
      .min(0, "Minimum 0")
      .max(1000000000, "Maximum 1000000000"),
    memProfileRate: z
      .number()
      .min(0, "Minimum 0 (all allocations)")
      .max(1073741824, "Maximum 1GB"),
    forceGCBeforeHeap: z.boolean(),
    retentionDays: z
      .number()
      .min(1, "Minimum 1 day")
      .max(730, "Maximum 730 days (2 years)"),
    storageLimitValue: z.string(),
    storageLimitUnit: storageUnitSchema,

    labelEntries: z.array(labelEntrySchema),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "pull") {
      if (!data.url) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "URL is required",
          path: ["url"],
        });
      } else {
        try {
          new URL(data.url);
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid URL format",
            path: ["url"],
          });
        }
      }
    }

    if (data.headersJson.trim()) {
      try {
        JSON.parse(data.headersJson);
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid JSON syntax",
          path: ["headersJson"],
        });
      }
    }

    for (const [key, cfg] of Object.entries(data.profileConfigs)) {
      if (!cfg.intervalValue) continue;
      const sec = toSeconds(cfg.intervalValue, cfg.intervalUnit);
      if (!isNaN(sec) && sec < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Interval must be at least 1 second",
          path: ["profileConfigs", key, "intervalValue"],
        });
      }
    }

    if (data.profileTypes.includes("cpu")) {
      const cpuCfg = data.profileConfigs["cpu"];
      if (cpuCfg?.intervalValue) {
        const intervalSec = toSeconds(
          cpuCfg.intervalValue,
          cpuCfg.intervalUnit,
        );
        if (!isNaN(intervalSec) && data.cpuProfileDuration > intervalSec) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "CPU duration cannot exceed CPU interval",
            path: ["cpuProfileDuration"],
          });
        }
      }
    }
  });

export type TargetFormValues = z.infer<typeof targetFormSchema>;
