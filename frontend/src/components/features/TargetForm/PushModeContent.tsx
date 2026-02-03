import type { TargetFormActions, TargetFormState } from "@/types/targetForm";
import type { FieldErrors } from "react-hook-form";
import type { TargetFormValues } from "@/lib/validation/targetFormSchema";
import GeneralSection from "./sections/GeneralSection";
import ProfilingStrategy from "./sections/ProfilingStrategy";

interface PushModeContentProps {
  state: TargetFormState;
  actions: TargetFormActions;
  errors: FieldErrors<TargetFormValues>;
}

export default function PushModeContent({
  state,
  actions,
  errors,
}: PushModeContentProps) {
  return (
    <>
      <GeneralSection
        mode="push"
        name={state.general.name}
        targetUid={state.general.targetUid}
        projectId={state.general.projectId}
        projects={state.general.projects}
        onNameChange={actions.setName}
        onTargetUidChange={actions.setTargetUid}
        onProjectIdChange={actions.setProjectId}
        errors={{
          name: errors.name?.message,
        }}
      />

      <ProfilingStrategy
        mode="push"
        interval={state.timing.interval}
        profileTypes={state.profiles.profileTypes}
        profileConfigs={state.profiles.profileConfigs}
        hoveredProfileType={state.profiles.hoveredProfileType}
        popoverProfile={state.profiles.popoverProfile}
        bulkIntervalValue={state.profiles.bulkIntervalValue}
        bulkIntervalUnit={state.profiles.bulkIntervalUnit}
        cpuProfileDuration={state.profiling.cpuProfileDuration}
        cpuProfileRate={state.profiling.cpuProfileRate}
        blockProfileRate={state.profiling.blockProfileRate}
        mutexProfileFraction={state.profiling.mutexProfileFraction}
        memProfileRate={state.profiling.memProfileRate}
        forceGCBeforeHeap={state.profiling.forceGCBeforeHeap}
        onToggleProfileType={actions.toggleProfileType}
        onUpdateProfileConfig={actions.updateProfileConfig}
        onSetHoveredProfileType={actions.setHoveredProfileType}
        onSetPopoverProfile={actions.setPopoverProfile}
        onSetBulkIntervalValue={actions.setBulkIntervalValue}
        onSetBulkIntervalUnit={actions.setBulkIntervalUnit}
        onApplyBulkInterval={actions.applyBulkInterval}
        onCpuProfileDurationChange={actions.setCpuProfileDuration}
        onCpuProfileRateChange={actions.setCpuProfileRate}
        onBlockProfileRateChange={actions.setBlockProfileRate}
        onMutexProfileFractionChange={actions.setMutexProfileFraction}
        onMemProfileRateChange={actions.setMemProfileRate}
        onForceGCBeforeHeapChange={actions.setForceGCBeforeHeap}
        errors={{
          profileTypes: errors.profileTypes?.message,
          cpuProfileDuration: errors.cpuProfileDuration?.message,
          cpuProfileRate: errors.cpuProfileRate?.message,
          blockProfileRate: errors.blockProfileRate?.message,
          mutexProfileFraction: errors.mutexProfileFraction?.message,
          memProfileRate: errors.memProfileRate?.message,
        }}
      />
    </>
  );
}
