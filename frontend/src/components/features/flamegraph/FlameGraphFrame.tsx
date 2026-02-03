import React, { memo, useCallback } from "react";
import type { ColorScheme, FrameNode } from "./types";
import { getFrameColors } from "./utils/colors";
import { truncateName } from "./utils/layout";

const CELL_HEIGHT = 24;
const MIN_WIDTH_FOR_TEXT = 40;
const MIN_VISIBLE_WIDTH = 3;

interface FlameGraphFrameProps {
  frame: FrameNode;
  totalValue: number;
  maxDepth: number;
  inverted: boolean;
  isSearchMatch: boolean;
  isSearching: boolean;
  isHovered: boolean;
  isSelected: boolean;
  colorScheme: ColorScheme;
  diffThreshold?: number;

  minSelfThreshold?: number;

  minTotalThreshold?: number;
  onClick: (frame: FrameNode, e: React.MouseEvent) => void;
  onContextMenu: (frame: FrameNode, e: React.MouseEvent) => void;
  onMouseEnter: (frame: FrameNode) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
}

const FlameGraphFrameComponent: React.FC<FlameGraphFrameProps> = ({
  frame,
  totalValue,
  maxDepth,
  inverted,
  isSearchMatch,
  isSearching,
  isHovered,
  isSelected,
  colorScheme,
  diffThreshold,
  minSelfThreshold,
  minTotalThreshold,
  onClick,
  onContextMenu,
  onMouseEnter,
  onMouseMove,
  onMouseLeave,
}) => {
  const colors = getFrameColors(frame, totalValue, colorScheme, diffThreshold);

  const isBelowSelfThreshold =
    minSelfThreshold && minSelfThreshold > 0 && frame.self < minSelfThreshold;
  const isBelowTotalThreshold =
    minTotalThreshold &&
    minTotalThreshold > 0 &&
    frame.value < minTotalThreshold;
  const shouldDim =
    (isSearching && !isSearchMatch) ||
    isBelowSelfThreshold ||
    isBelowTotalThreshold;

  const y = inverted
    ? frame.depth * CELL_HEIGHT
    : (maxDepth - 1 - frame.depth) * CELL_HEIGHT;

  const rectWidth = Math.max(MIN_VISIBLE_WIDTH - 1, frame.width - 1);
  const rectHeight = CELL_HEIGHT - 2;
  const isSmallFrame = frame.width < MIN_WIDTH_FOR_TEXT;
  const displayName = truncateName(frame.name, frame.width);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      onClick(frame, e);
    },
    [frame, onClick],
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      onContextMenu(frame, e);
    },
    [frame, onContextMenu],
  );

  const handleMouseEnter = useCallback(() => {
    onMouseEnter(frame);
  }, [frame, onMouseEnter]);

  return (
    <g
      transform={`translate(${frame.x}, ${y})`}
      style={{ cursor: "pointer" }}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onMouseEnter={handleMouseEnter}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      role="button"
      tabIndex={0}
      aria-label={`${frame.name}: ${((frame.value / totalValue) * 100).toFixed(1)}% of total`}
    >
      <rect
        width={rectWidth}
        height={rectHeight}
        rx={isSmallFrame ? 1 : 2}
        fill={colors.bg}
        stroke={
          isSearchMatch
            ? "#6ee7b7"
            : isHovered || isSelected
              ? "#ffffff"
              : isSmallFrame
                ? "#666"
                : colors.stroke
        }
        strokeWidth={
          isSearchMatch || isHovered || isSelected
            ? 1.5
            : isSmallFrame
              ? 0.5
              : 0.5
        }
        opacity={shouldDim ? 0.2 : 1}
        style={{
          filter: isSearchMatch
            ? "drop-shadow(0 0 3px rgba(110, 231, 183, 0.6))"
            : undefined,
        }}
      />
      {}
      {isSmallFrame && rectWidth >= MIN_VISIBLE_WIDTH && (
        <line
          x1={rectWidth / 2}
          y1={4}
          x2={rectWidth / 2}
          y2={rectHeight - 4}
          stroke={colors.text}
          strokeWidth={1}
          opacity={shouldDim ? 0.1 : 0.4}
        />
      )}
      {}
      {!isSmallFrame && displayName && (
        <text
          x={4}
          y={rectHeight / 2 + 1}
          dominantBaseline="middle"
          fill={colors.text}
          opacity={shouldDim ? 0.2 : 1}
          style={{
            fontSize: "11px",
            fontFamily: "'JetBrains Mono', 'Consolas', monospace",
            pointerEvents: "none",
          }}
        >
          {displayName}
        </text>
      )}
    </g>
  );
};

export const FlameGraphFrame = memo(FlameGraphFrameComponent);
FlameGraphFrame.displayName = "FlameGraphFrame";
