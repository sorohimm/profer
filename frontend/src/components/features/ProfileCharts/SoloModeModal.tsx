import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon, MinimizeIcon } from "@/components/ui/icons";

interface SoloModeModalProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function SoloModeModal({
  isOpen,
  title,
  onClose,
  children,
}: SoloModeModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-linear-bg"
      style={{ animation: "fadeIn 150ms ease-out" }}
    >
      {}
      <div className="flex-shrink-0 flex items-center justify-between h-14 px-6 border-b border-linear-border bg-linear-surface">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
          <span className="px-2 py-0.5 text-xs rounded bg-accent-primary/10 text-accent-primary">
            Solo View
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onClose}
            className="btn btn-ghost btn-sm gap-2"
            title="Exit Solo Mode (Esc)"
          >
            <MinimizeIcon size={16} />
            <span>Exit Solo</span>
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-linear-surface-hover transition-colors"
            title="Close (Esc)"
          >
            <CloseIcon size={20} />
          </button>
        </div>
      </div>

      {}
      <div ref={modalRef} className="flex-1 p-6 overflow-auto">
        <div className="h-full w-full">{children}</div>
      </div>
    </div>
  );
}
