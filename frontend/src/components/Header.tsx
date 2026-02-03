import { LayersIcon } from "@/components/ui/icons";

export default function Header() {
  return (
    <header className="h-14 px-4 flex items-center justify-between border-b border-linear-border bg-linear-bg/80 backdrop-blur-sm">
      <div className="flex items-center gap-3">
        {}
        <div className="flex items-center gap-2">
          <LayersIcon className="w-6 h-6 text-accent-primary" />
          <span className="font-semibold text-text-primary">Profer</span>
        </div>

        <span className="text-text-disabled">/</span>

        <span className="text-sm text-text-muted font-mono">go profiler</span>
      </div>
    </header>
  );
}
