import type { LabelEntry } from "@/types/targetForm";
import { PlusIcon, XMarkIcon } from "@/components/ui/icons";

interface LabelEditorProps {
  entries: LabelEntry[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onUpdate: (index: number, field: "key" | "value", value: string) => void;
}

export default function LabelEditor({
  entries,
  onAdd,
  onRemove,
  onUpdate,
}: LabelEditorProps) {
  return (
    <div className="space-y-2">
      {entries.map((entry, index) => (
        <div key={index} className="flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={entry.key}
            onChange={(e) => onUpdate(index, "key", e.target.value)}
            placeholder="Key"
            className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#0d1210] border border-white/[0.08] text-sm text-white font-mono placeholder-neutral-600 outline-none focus:border-emerald-500/50 transition-colors"
          />
          <span className="text-neutral-600 font-mono flex-shrink-0">=</span>
          <input
            type="text"
            value={entry.value}
            onChange={(e) => onUpdate(index, "value", e.target.value)}
            placeholder="Value"
            className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#0d1210] border border-white/[0.08] text-sm text-white font-mono placeholder-neutral-600 outline-none focus:border-emerald-500/50 transition-colors"
          />
          <button
            type="button"
            onClick={() => onRemove(index)}
            className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
            aria-label="Remove label"
          >
            <XMarkIcon size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={onAdd}
        className="flex items-center gap-1.5 text-sm text-emerald-400 hover:text-emerald-300 transition-colors mt-2"
      >
        <PlusIcon size={16} />
        Add Label
      </button>
    </div>
  );
}
