import React, { memo, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FrameNode } from "./types";
import { formatValue, formatPercent } from "./utils/format";

interface FlameGraphTooltipProps {
  frame: FrameNode;
  clientX: number;
  clientY: number;
  profileType?: string;
  unit?: string;
}

const TOOLTIP_WIDTH = 300;
const TOOLTIP_HEIGHT_ESTIMATE = 140;
const SAFE_GAP = 14;
const VIEWPORT_PADDING = 8;

const FlameGraphTooltipComponent: React.FC<FlameGraphTooltipProps> = ({
  frame,
  clientX,
  clientY,
  profileType,
  unit,
}) => {
  const totalPercent = frame.valuePercent;
  const selfPercent = frame.selfPercent;
  const packageName = frame.package;

  const tooltipRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [isPositioned, setIsPositioned] = useState(false);

  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!tooltip) return;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const tooltipRect = tooltip.getBoundingClientRect();
    const tooltipHeight = tooltipRect.height || TOOLTIP_HEIGHT_ESTIMATE;

    let left = clientX - TOOLTIP_WIDTH / 2;
    let top = clientY - tooltipHeight - SAFE_GAP;

    if (top < VIEWPORT_PADDING) {
      top = clientY + SAFE_GAP;
    }

    if (top + tooltipHeight > viewportHeight - VIEWPORT_PADDING) {
      top = viewportHeight - tooltipHeight - VIEWPORT_PADDING;
    }

    if (left < VIEWPORT_PADDING) {
      left = VIEWPORT_PADDING;
    } else if (left + TOOLTIP_WIDTH > viewportWidth - VIEWPORT_PADDING) {
      left = viewportWidth - TOOLTIP_WIDTH - VIEWPORT_PADDING;
    }

    setPosition({ left, top });
    setIsPositioned(true);
  }, [clientX, clientY]);

  const tooltipContent = (
    <div
      ref={tooltipRef}
      className="fixed pointer-events-none z-[9999]"
      style={{
        left: position.left,
        top: position.top,
        opacity: isPositioned ? 1 : 0,
        transition: "opacity 0.1s ease-out",
      }}
      role="tooltip"
    >
      <div
        className="bg-gray-900/95 border border-gray-600 rounded-lg shadow-2xl text-xs backdrop-blur-sm"
        style={{ width: TOOLTIP_WIDTH }}
      >
        {}
        <div className="px-3 py-2 border-b border-gray-700">
          <p className="font-mono text-gray-100 break-all leading-relaxed text-[11px]">
            {frame.name}
          </p>
        </div>

        {}
        <div className="px-3 py-2 space-y-1 border-b border-gray-700">
          <div className="flex justify-between items-center">
            <span className="text-gray-400">Self:</span>
            <span className="font-mono">
              <span
                className={
                  selfPercent > 20
                    ? "text-red-400"
                    : selfPercent > 5
                      ? "text-amber-400"
                      : "text-gray-200"
                }
              >
                {formatValue(frame.self, profileType, unit)}
              </span>
              <span className="text-gray-500 ml-2">
                ({formatPercent(selfPercent)})
              </span>
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-400">Total:</span>
            <span className="font-mono">
              <span
                className={
                  totalPercent > 50
                    ? "text-red-400"
                    : totalPercent > 20
                      ? "text-amber-400"
                      : "text-emerald-400"
                }
              >
                {formatValue(frame.value, profileType, unit)}
              </span>
              <span className="text-gray-500 ml-2">
                ({formatPercent(totalPercent)})
              </span>
            </span>
          </div>
        </div>

        {}
        <div className="px-3 py-1.5">
          <div className="flex justify-between items-center">
            <span className="text-gray-500">Package:</span>
            <span
              className="font-mono text-gray-300 truncate max-w-[180px]"
              title={packageName}
            >
              {packageName}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(tooltipContent, document.body);
};

export const FlameGraphTooltip = memo(FlameGraphTooltipComponent);
FlameGraphTooltip.displayName = "FlameGraphTooltip";
