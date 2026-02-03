import { useCallback, useEffect } from "react";
import type { FrameNode } from "../types";

interface KeyboardActions {
  onOpenSearch: () => void;
  onResetZoom: () => void;
  onZoomIn: (frame: FrameNode) => void;
  onNavigateParent: () => void;
  onNavigateChild: () => void;
  onNavigatePrevSibling: () => void;
  onNavigateNextSibling: () => void;
  selectedFrame: FrameNode | null;
  onSelectFrame: (frame: FrameNode | null) => void;
  isSearchFocused: boolean;
}

export function useFlameGraphKeyboard({
  onOpenSearch,
  onResetZoom,
  onZoomIn,
  onNavigateParent,
  onNavigateChild,
  onNavigatePrevSibling,
  onNavigateNextSibling,
  selectedFrame,
  onSelectFrame,
  isSearchFocused,
}: KeyboardActions) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (isSearchFocused && e.key !== "Escape") return;

      switch (e.key) {
        case "/":
          e.preventDefault();
          onOpenSearch();
          break;
        case "Escape":
          e.preventDefault();
          onResetZoom();
          break;
        case "ArrowUp":
          e.preventDefault();
          onNavigateParent();
          break;
        case "ArrowDown":
          e.preventDefault();
          onNavigateChild();
          break;
        case "ArrowLeft":
          e.preventDefault();
          onNavigatePrevSibling();
          break;
        case "ArrowRight":
          e.preventDefault();
          onNavigateNextSibling();
          break;
        case "Enter":
          if (selectedFrame) {
            e.preventDefault();
            onZoomIn(selectedFrame);
          }
          break;
      }
    },
    [
      isSearchFocused,
      onOpenSearch,
      onResetZoom,
      onZoomIn,
      onNavigateParent,
      onNavigateChild,
      onNavigatePrevSibling,
      onNavigateNextSibling,
      selectedFrame,
    ],
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const navigateToParent = useCallback(() => {
    if (selectedFrame?.parent) {
      onSelectFrame(selectedFrame.parent);
    }
  }, [selectedFrame, onSelectFrame]);

  const navigateToChild = useCallback(() => {
    if (selectedFrame?.children && selectedFrame.children.length > 0) {
      onSelectFrame(selectedFrame.children[0]);
    }
  }, [selectedFrame, onSelectFrame]);

  const navigateToPrevSibling = useCallback(() => {
    if (!selectedFrame?.parent) return;
    const siblings = selectedFrame.parent.children;
    const idx = siblings.indexOf(selectedFrame);
    if (idx > 0) {
      onSelectFrame(siblings[idx - 1]);
    }
  }, [selectedFrame, onSelectFrame]);

  const navigateToNextSibling = useCallback(() => {
    if (!selectedFrame?.parent) return;
    const siblings = selectedFrame.parent.children;
    const idx = siblings.indexOf(selectedFrame);
    if (idx < siblings.length - 1) {
      onSelectFrame(siblings[idx + 1]);
    }
  }, [selectedFrame, onSelectFrame]);

  return {
    navigateToParent,
    navigateToChild,
    navigateToPrevSibling,
    navigateToNextSibling,
  };
}
