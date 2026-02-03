import type { ReactNode } from "react";

interface CodePreviewProps {
  children: ReactNode;
  fileName?: string;
}

export default function CodePreview({ children, fileName }: CodePreviewProps) {
  return (
    <div className="relative rounded-lg bg-[#050706] border border-emerald-500/10 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.05]">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
        </div>
        {fileName && (
          <span className="text-xs text-neutral-600 font-mono">{fileName}</span>
        )}
      </div>
      <div className="p-4 font-mono text-xs">{children}</div>
    </div>
  );
}
