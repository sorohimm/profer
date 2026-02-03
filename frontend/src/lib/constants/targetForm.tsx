import type { TimeUnit } from "@/types/targetForm";
import type { IconProps } from "@/components/ui/icons";
import {
  HeapIcon,
  GoroutineIcon,
  CpuProfileIcon,
  AllocsIcon,
  BlockIcon,
  MutexIcon,
} from "@/components/ui/icons";

export const TIME_UNITS: TimeUnit[] = ["sec", "min", "hours"];

export const DURATION_PROFILE_TYPES = ["cpu"];

export const PROFILE_TYPE_ICONS: Record<
  string,
  React.ComponentType<IconProps>
> = {
  heap: HeapIcon,
  goroutine: GoroutineIcon,
  cpu: CpuProfileIcon,
  allocs: AllocsIcon,
  block: BlockIcon,
  mutex: MutexIcon,
};
