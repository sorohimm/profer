import React, { memo, useEffect, useRef } from "react";
import type { FrameNode } from "./types";

interface FlameGraphContextMenuProps {
  frame: FrameNode;
  x: number;
  y: number;
  onClose: () => void;
  onZoomIn: (frame: FrameNode) => void;
  onCopyName: (name: string) => void;
  onHighlight: (name: string) => void;
}

interface MenuItem {
  label: string;
  action: () => void;
  disabled?: boolean;
}

const FlameGraphContextMenuComponent: React.FC<FlameGraphContextMenuProps> = ({
  frame,
  x,
  y,
  onClose,
  onZoomIn,
  onCopyName,
  onHighlight,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  const items: MenuItem[] = [
    {
      label: "Zoom into this frame",
      action: () => {
        onZoomIn(frame);
        onClose();
      },
      disabled: !frame.children || frame.children.length === 0,
    },
    {
      label: "Copy function name",
      action: () => {
        onCopyName(frame.name);
        onClose();
      },
    },
    {
      label: "Highlight all instances",
      action: () => {
        onHighlight(frame.name);
        onClose();
      },
    },
  ];

  useEffect(() => {
    function handleClose(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleClose);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClose);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="absolute z-[60] bg-surface-primary border border-border-primary rounded-lg shadow-2xl overflow-hidden"
      style={{ left: x, top: y, minWidth: 200 }}
      role="menu"
    >
      <div className="px-3 py-1.5 border-b border-border-primary">
        <p className="font-mono text-[10px] text-text-muted truncate max-w-[250px]">
          {frame.name}
        </p>
      </div>
      {items.map((item, idx) => (
        <button
          key={idx}
          onClick={item.action}
          disabled={item.disabled}
          className="flex items-center w-full px-3 py-2 text-xs text-text-secondary hover:bg-surface-secondary hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          role="menuitem"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};

export const FlameGraphContextMenu = memo(FlameGraphContextMenuComponent);
FlameGraphContextMenu.displayName = "FlameGraphContextMenu";
