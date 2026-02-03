import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "./icons";

interface SidePanelProps {
  isOpen: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;

  subtitle?: string;

  width?: number;

  footer?: ReactNode;
}

export function SidePanel({
  isOpen,
  title,
  children,
  onClose,
  subtitle,
  width = 420,
  footer,
}: SidePanelProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const panel = (
    <div className="side-panel-root">
      {}
      <div
        className="side-panel-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      />

      {}
      <aside
        className="side-panel"
        style={{ width, maxWidth: `calc(100vw - 32px)` }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="side-panel-title"
      >
        {}
        <header className="side-panel-header">
          <div>
            <h2
              id="side-panel-title"
              className="text-base font-semibold text-text-primary"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/[0.06] text-text-muted hover:text-text-primary transition-colors"
            aria-label="Close panel"
          >
            <XMarkIcon size={20} />
          </button>
        </header>

        {}
        <div className="side-panel-content">{children}</div>

        {}
        {footer && <footer className="side-panel-footer">{footer}</footer>}
      </aside>
    </div>
  );

  return createPortal(panel, document.body);
}
