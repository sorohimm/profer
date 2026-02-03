import type { ConnectionTestResult, Project } from "@/api";
import FormSection from "@/components/ui/FormSection";
import {
  BoltIcon,
  CheckIcon,
  ServerIcon,
  XMarkIcon,
} from "@/components/ui/icons";

interface GeneralSectionPullProps {
  mode: "pull";
  name: string;
  url: string;
  projectId: string;
  projects: Project[];
  testing: boolean;
  testResult: ConnectionTestResult | null;
  onNameChange: (v: string) => void;
  onUrlChange: (v: string) => void;
  onProjectIdChange: (v: string) => void;
  onTestConnection: () => void;
  onClearTestResult: () => void;
  errors?: { name?: string; url?: string };
}

interface GeneralSectionPushProps {
  mode: "push";
  name: string;
  targetUid: string;
  projectId: string;
  projects: Project[];
  onNameChange: (v: string) => void;
  onTargetUidChange: (v: string) => void;
  onProjectIdChange: (v: string) => void;
  errors?: { name?: string };
}

type GeneralSectionProps = GeneralSectionPullProps | GeneralSectionPushProps;

const selectStyle = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%23737373'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 10px center",
  backgroundSize: "16px",
};

export default function GeneralSection(props: GeneralSectionProps) {
  const { mode, name, projectId, projects, onNameChange, onProjectIdChange } =
    props;
  const nameError = props.errors?.name;

  return (
    <FormSection
      icon={<ServerIcon size={16} />}
      iconColor="bg-emerald-500/10 text-emerald-400"
      title="General"
    >
      <div className="space-y-4">
        {}
        <div>
          <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
            Target Name <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            maxLength={128}
            placeholder="my-service-prod"
            className={`w-full h-10 px-3 rounded-lg bg-[#0d1210] border text-sm text-white placeholder-neutral-600 outline-none focus:ring-1 transition-colors ${
              nameError
                ? "border-red-500/50 focus:border-red-500/50 focus:ring-red-500/20"
                : "border-white/[0.08] focus:border-emerald-500/50 focus:ring-emerald-500/20"
            }`}
          />
          {nameError && (
            <p className="text-xs text-red-400 mt-1">{nameError}</p>
          )}
        </div>

        {mode === "pull" && (
          <>
            {}
            <div>
              <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
                Base URL <span className="text-red-400">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={props.url}
                  onChange={(e) => {
                    props.onUrlChange(e.target.value);
                    props.onClearTestResult();
                  }}
                  placeholder="http://localhost:8080"
                  className={`flex-1 h-10 px-3 rounded-lg bg-[#0d1210] border text-sm text-white placeholder-neutral-600 outline-none focus:ring-1 transition-colors ${
                    props.errors?.url
                      ? "border-red-500/50 focus:border-red-500/50 focus:ring-red-500/20"
                      : "border-white/[0.08] focus:border-emerald-500/50 focus:ring-emerald-500/20"
                  }`}
                />
                <button
                  type="button"
                  onClick={props.onTestConnection}
                  disabled={!props.url || props.testing}
                  className={`h-10 px-4 rounded-lg text-sm font-medium flex items-center gap-2 transition-all ${
                    props.testResult?.success
                      ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-400"
                      : props.testResult?.error
                        ? "bg-red-500/15 border border-red-500/30 text-red-400"
                        : "bg-white/5 border border-white/[0.08] text-neutral-400 hover:text-white hover:border-white/[0.15]"
                  } disabled:opacity-50`}
                >
                  {props.testing ? (
                    <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  ) : props.testResult?.success ? (
                    <CheckIcon size={16} />
                  ) : props.testResult?.error ? (
                    <XMarkIcon size={16} />
                  ) : (
                    <BoltIcon size={16} />
                  )}
                  Test
                </button>
              </div>
              {props.errors?.url ? (
                <p className="text-xs text-red-400 mt-1.5">
                  {props.errors.url}
                </p>
              ) : (
                <p className="text-xs text-neutral-500 mt-1.5">
                  Profer will periodically scrape profiles from this address
                </p>
              )}
              {props.testResult && (
                <p
                  className={`mt-2 text-xs ${props.testResult.success ? "text-emerald-400" : "text-red-400"}`}
                >
                  {props.testResult.success
                    ? `Connected (${props.testResult.responseTime}) - Found: ${props.testResult.profiles?.join(", ")}`
                    : props.testResult.error}
                </p>
              )}
            </div>

            {}
            <div>
              <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
                Project
              </label>
              <select
                value={projectId}
                onChange={(e) => onProjectIdChange(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#0d1210] border border-white/[0.08] text-sm text-white outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 transition-colors appearance-none cursor-pointer"
                style={selectStyle}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {projects.length === 0 && (
                  <option value="" disabled>
                    Loading...
                  </option>
                )}
              </select>
            </div>
          </>
        )}

        {mode === "push" && (
          <>
            {}
            <div>
              <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
                Target ID / UID
                <span className="text-neutral-600 normal-case tracking-normal font-normal ml-2">
                  optional
                </span>
              </label>
              <input
                type="text"
                value={props.targetUid}
                onChange={(e) => props.onTargetUidChange(e.target.value)}
                placeholder="my-service-abc123"
                className="w-full h-10 px-3 rounded-lg bg-[#0d1210] border border-white/[0.08] text-sm text-white font-mono placeholder-neutral-600 outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 transition-colors"
              />
              <p className="text-xs text-neutral-500 mt-1">
                Pre-bind this target to a specific SDK instance via UID
              </p>
            </div>

            {}
            <div>
              <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
                Project
              </label>
              <select
                value={projectId}
                onChange={(e) => onProjectIdChange(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#0d1210] border border-white/[0.08] text-sm text-white outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 transition-colors appearance-none cursor-pointer"
                style={selectStyle}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {projects.length === 0 && (
                  <option value="" disabled>
                    Loading...
                  </option>
                )}
              </select>
            </div>
          </>
        )}
      </div>
    </FormSection>
  );
}
