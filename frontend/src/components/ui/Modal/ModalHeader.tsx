import { ReactNode } from "react";
import { XMarkIcon } from "@/components/ui/icons";

interface ModalHeaderProps {
  children: ReactNode;
  onClose?: () => void;
}

export function ModalHeader({ children, onClose }: ModalHeaderProps) {
  return (
    <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)]">
      <div>{children}</div>
      {onClose && (
        <button
          onClick={onClose}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-300 hover:bg-white/5 transition-colors"
          aria-label="Close"
        >
          <XMarkIcon size={16} />
        </button>
      )}
    </div>
  );
}
