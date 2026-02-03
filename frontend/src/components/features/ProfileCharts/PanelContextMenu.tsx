import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExpandIcon, SettingsIcon } from "@/components/ui/icons";

interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface PanelContextMenuProps {
  isOpen: boolean;

  anchorRect: AnchorRect | null;
  onClose: () => void;
  onView: () => void;
  onEdit?: () => void;
}

const MENU_OFFSET = 8;

export function PanelContextMenu({
  isOpen,
  anchorRect,
  onClose,
  onView,
  onEdit,
}: PanelContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    x: number;
    y: number;
    flipped: boolean;
  }>({ x: 0, y: 0, flipped: false });

  useEffect(() => {
    if (!isOpen || !anchorRect) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }

      const { clientX, clientY } = e;
      const isInsideTrigger =
        clientX >= anchorRect.left &&
        clientX <= anchorRect.right &&
        clientY >= anchorRect.top &&
        clientY <= anchorRect.bottom;

      if (isInsideTrigger) {
        return;
      }

      onClose();
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    const timeoutId = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 0);
    document.addEventListener("keydown", handleEscape);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, anchorRect, onClose]);

  useLayoutEffect(() => {
    if (!isOpen || !anchorRect || !menuRef.current) return;

    const menu = menuRef.current;
    const menuRect = menu.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    let x = anchorRect.right - menuRect.width;
    let y = anchorRect.bottom + MENU_OFFSET;
    let flipped = false;

    const spaceBelow = viewportHeight - anchorRect.bottom - MENU_OFFSET;
    const spaceAbove = anchorRect.top - MENU_OFFSET;

    if (spaceBelow < menuRect.height && spaceAbove > menuRect.height) {
      y = anchorRect.top - menuRect.height - MENU_OFFSET;
      flipped = true;
    }

    if (x < 8) {
      x = 8;
    } else if (x + menuRect.width > viewportWidth - 8) {
      x = viewportWidth - menuRect.width - 8;
    }

    if (y < 8) {
      y = 8;
    } else if (y + menuRect.height > viewportHeight - 8) {
      y = viewportHeight - menuRect.height - 8;
    }

    setPosition({ x, y, flipped });
  }, [isOpen, anchorRect]);

  if (!isOpen || !anchorRect) return null;

  const menuItems = [
    {
      icon: <ExpandIcon size={14} />,
      label: "View Full Screen",
      onClick: onView,
      shortcut: "V",
    },
    ...(onEdit
      ? [
          {
            icon: <SettingsIcon size={14} />,
            label: "Chart Settings",
            onClick: onEdit,
            shortcut: "S",
          },
        ]
      : []),
  ];

  const transformOrigin = position.flipped ? "bottom right" : "top right";

  const menu = (
    <div
      ref={menuRef}
      className="panel-context-menu"
      style={{
        left: position.x,
        top: position.y,
        transformOrigin,
      }}
    >
      {menuItems.map((item, index) => {
        if ("type" in item && item.type === "divider") {
          return (
            <div
              key={`divider-${index}`}
              className="my-1 border-t border-linear-border"
            />
          );
        }

        const menuItem = item as {
          icon: React.ReactNode;
          label: string;
          onClick: () => void;
          shortcut: string;
          danger?: boolean;
        };

        return (
          <button
            key={menuItem.label}
            className={`
                            w-full flex items-center gap-3 px-3 py-2 text-sm text-left
                            transition-colors
                            ${
                              menuItem.danger
                                ? "text-red-400 hover:bg-red-500/10"
                                : "text-text-secondary hover:bg-linear-surface-hover hover:text-text-primary"
                            }
                        `}
            onClick={() => {
              menuItem.onClick();
              onClose();
            }}
          >
            <span className="flex-shrink-0 opacity-70">{menuItem.icon}</span>
            <span className="flex-1">{menuItem.label}</span>
            <span className="text-xs text-text-muted opacity-60">
              {menuItem.shortcut}
            </span>
          </button>
        );
      })}
    </div>
  );

  return createPortal(menu, document.body);
}
