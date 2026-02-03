import { createPortal } from "react-dom";
import type { TargetFormProps } from "@/types/targetForm";
import { getConfigSyncStatus } from "@/api/profiling/types";
import { useTargetFormState } from "./useTargetFormState";
import {
  CheckCircleIcon,
  CodeBracketIcon,
  DownloadIcon,
  EditDocumentIcon,
  PlusIcon,
  UploadIcon,
  WarningIcon,
  XMarkIcon,
  CogIcon,
} from "@/components/ui/icons";
import PullModeContent from "./PullModeContent";
import PushModeContent from "./PushModeContent";
import SecuritySection from "./sections/SecuritySection";
import StorageSection from "./sections/StorageSection";
import LabelsSection from "./sections/LabelsSection";

export default function TargetForm({
  target,
  onSave,
  onClose,
  defaultProjectId,
}: TargetFormProps) {
  const { state, computed, actions, errors } = useTargetFormState(
    target,
    defaultProjectId,
  );

  const hasErrors = Object.keys(errors).length > 0;

  async function onSubmit(e: React.FormEvent) {
    const savedTarget = await actions.handleSubmit(e);
    if (savedTarget) {
      onSave(savedTarget);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      {}
      <div
        className="absolute inset-0"
        onClick={onClose}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        role="button"
        tabIndex={0}
        aria-label="Close modal"
      />

      <div className="relative z-10 w-full max-w-5xl max-h-[90vh] bg-[#0d1210] border border-white/[0.08] rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {}
        <div className="flex-shrink-0 flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-gradient-to-r from-[#0d1210] to-[#0d1210]/95">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              {target ? (
                <EditDocumentIcon size={20} className="text-emerald-400" />
              ) : (
                <PlusIcon size={20} className="text-emerald-400" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {target ? "Edit Target" : "Add Profiling Target"}
              </h2>
              <p className="text-sm text-neutral-500">
                Configure continuous profiling for your Go application
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-300 hover:bg-white/5 transition-colors"
            aria-label="Close"
          >
            <XMarkIcon size={16} />
          </button>
        </div>

        {}
        <div className="flex-shrink-0 px-6 pt-4 pb-0 border-b border-white/[0.08]">
          <div className="flex gap-1">
            {(!target || state.general.mode === "pull") && (
              <button
                type="button"
                onClick={() => !target && actions.setMode("pull")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg border border-b-0 transition-colors ${
                  state.general.mode === "pull"
                    ? "bg-[#111916] border-white/[0.08] text-white"
                    : "bg-transparent border-transparent text-neutral-500 hover:text-neutral-300"
                }`}
              >
                <DownloadIcon size={16} />
                Pull (Scrape)
              </button>
            )}
            {(!target || state.general.mode === "push") && (
              <button
                type="button"
                onClick={() => !target && actions.setMode("push")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg border border-b-0 transition-colors ${
                  state.general.mode === "push"
                    ? "bg-[#111916] border-white/[0.08] text-white"
                    : "bg-transparent border-transparent text-neutral-500 hover:text-neutral-300"
                }`}
              >
                <UploadIcon size={16} />
                Push (Agent)
              </button>
            )}
          </div>
        </div>

        {}
        <form
          id="targetForm"
          onSubmit={onSubmit}
          className="flex-1 overflow-y-auto"
        >
          <div className="p-6">
            {}
            {state.ui.error && (
              <div className="mb-6 flex items-center gap-3 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20">
                <WarningIcon size={16} />
                <span className="text-sm text-red-400">{state.ui.error}</span>
              </div>
            )}

            {}
            {target &&
              state.general.mode === "push" &&
              (() => {
                const syncStatus = getConfigSyncStatus(target);
                const styles = {
                  synced: {
                    bg: "bg-emerald-500/5 border-emerald-500/20",
                    iconBg: "bg-emerald-500/10 text-emerald-400",
                    title: "text-emerald-300",
                    text: "text-emerald-300/70",
                  },
                  sdk: {
                    bg: "bg-violet-500/5 border-violet-500/20",
                    iconBg: "bg-violet-500/10 text-violet-400",
                    title: "text-violet-300",
                    text: "text-violet-300/70",
                  },
                  ui: {
                    bg: "bg-blue-500/5 border-blue-500/20",
                    iconBg: "bg-blue-500/10 text-blue-400",
                    title: "text-blue-300",
                    text: "text-blue-300/70",
                  },
                  unknown: {
                    bg: "bg-zinc-500/5 border-zinc-500/20",
                    iconBg: "bg-zinc-500/10 text-zinc-400",
                    title: "text-zinc-300",
                    text: "text-zinc-300/70",
                  },
                };
                const s = styles[syncStatus];
                const messages = {
                  synced: {
                    title: "Configuration Synced",
                    desc: "Server config matches SDK config. Changes here will override and desync from SDK.",
                  },
                  sdk: {
                    title: "Using SDK Configuration",
                    desc: "Profile settings are defined in the SDK code. Changes here will override the SDK config.",
                  },
                  ui: {
                    title: "Using Server Configuration (Manual Override)",
                    desc: "Profile settings were manually overridden from this UI. The SDK's code config is ignored.",
                  },
                  unknown: {
                    title: "Awaiting SDK Configuration",
                    desc: "No SDK config received yet. Using server defaults.",
                  },
                };
                const icons = {
                  synced: <CheckCircleIcon size={16} />,
                  sdk: <CodeBracketIcon size={16} />,
                  ui: <CogIcon size={16} />,
                  unknown: <CogIcon size={16} />,
                };

                return (
                  <div
                    className={`mb-6 flex items-start gap-3 px-4 py-3 rounded-lg border ${s.bg}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${s.iconBg}`}
                    >
                      {icons[syncStatus]}
                    </div>
                    <div className="flex-1">
                      <p className={`text-sm font-medium ${s.title}`}>
                        {messages[syncStatus].title}
                      </p>
                      <p className={`text-xs mt-0.5 ${s.text}`}>
                        {messages[syncStatus].desc}
                      </p>
                      {target.lastCodeConfig?.receivedAt && (
                        <p className="text-[10px] text-neutral-500 mt-1.5">
                          Last SDK config received:{" "}
                          {new Date(
                            target.lastCodeConfig.receivedAt,
                          ).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()}

            {}
            <div className="grid grid-cols-12 gap-6 items-start">
              {}
              <div className="col-span-7 space-y-6">
                {state.general.mode === "pull" && (
                  <PullModeContent
                    state={state}
                    actions={actions}
                    errors={errors}
                  />
                )}
                {state.general.mode === "push" && (
                  <PushModeContent
                    state={state}
                    actions={actions}
                    errors={errors}
                  />
                )}
              </div>

              {}
              <div className="col-span-5 space-y-6">
                <SecuritySection
                  headersJson={state.security.headersJson}
                  headersError={state.security.headersError}
                  insecureSkipVerify={state.security.insecureSkipVerify}
                  onHeadersJsonChange={actions.setHeadersJson}
                  onInsecureSkipVerifyChange={actions.setInsecureSkipVerify}
                />

                <StorageSection
                  retentionDays={state.storage.retentionDays}
                  storageLimitValue={state.storage.storageLimitValue}
                  storageLimitUnit={state.storage.storageLimitUnit}
                  onRetentionDaysChange={actions.setRetentionDays}
                  onStorageLimitValueChange={actions.setStorageLimitValue}
                  onStorageLimitUnitChange={actions.setStorageLimitUnit}
                  errors={{
                    retentionDays: errors.retentionDays?.message,
                  }}
                />

                <LabelsSection
                  entries={computed.labelEntries}
                  onAdd={actions.addLabelEntry}
                  onRemove={actions.removeLabelEntry}
                  onUpdate={actions.updateLabelEntry}
                />
              </div>
            </div>
          </div>
        </form>

        {}
        <div className="flex-shrink-0 flex items-center justify-end gap-3 px-6 py-4 border-t border-white/[0.08] bg-[#0a0d0b]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-lg text-sm font-medium bg-white/5 border border-white/[0.08] text-neutral-400 hover:text-white hover:border-white/[0.15] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="targetForm"
            disabled={
              state.ui.saving ||
              state.profiles.profileTypes.length === 0 ||
              hasErrors
            }
            className="h-10 px-5 rounded-lg text-sm font-medium bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            {state.ui.saving && (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            {target ? "Update Target" : "Create Target"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
