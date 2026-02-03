import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { profilesApi } from "@/api/profiling/api";
import type { FlameGraphResponse, FlameNode } from "@/api/profiling/types";
import { FireIcon } from "@/components/ui/icons";
import { NumberInput } from "@/components/ui/NumberInput";
import { StatCard } from "@/components/ui/StatCard";
import { FunctionListCard } from "@/components/ui/FunctionListCard";

import type {
  ColorScheme,
  ContextMenuState,
  FrameNode,
  TooltipState,
  ViewMode,
} from "@/components/features/flamegraph/types";
import { DEFAULT_CONFIG } from "@/components/features/flamegraph/types";
import { buildFrameTree } from "@/components/features/flamegraph/utils/layout";
import {
  formatValue,
  getProfileTypeLabel,
} from "@/components/features/flamegraph/utils/format";
import { FlameGraphFrame } from "@/components/features/flamegraph/FlameGraphFrame";
import { FlameGraphTooltip } from "@/components/features/flamegraph/FlameGraphTooltip";
import { FlameGraphSearch } from "@/components/features/flamegraph/FlameGraphSearch";
import { FlameGraphBreadcrumb } from "@/components/features/flamegraph/FlameGraphBreadcrumb";
import { FlameGraphControls } from "@/components/features/flamegraph/FlameGraphControls";
import { FlameGraphSampleTypeSelector } from "@/components/features/flamegraph/FlameGraphSampleTypeSelector";
import { FlameGraphContextMenu } from "@/components/features/flamegraph/FlameGraphContextMenu";
import { useFlameGraphZoom } from "@/components/features/flamegraph/hooks/useFlameGraphZoom";
import { useFlameGraphSearch } from "@/components/features/flamegraph/hooks/useFlameGraphSearch";
import { useFlameGraphKeyboard } from "@/components/features/flamegraph/hooks/useFlameGraphKeyboard";

interface FlameGraphViewProps {
  profileId: string | null;
}

const CELL_HEIGHT = 24;

export default function FlameGraphView({ profileId }: FlameGraphViewProps) {
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<FlameGraphResponse | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const [viewMode, setViewMode] = useState<ViewMode>("icicle");
  const [colorScheme, setColorScheme] = useState<ColorScheme>("percentage");
  const [sampleType, setSampleType] = useState<string>("");
  const [selectedFrame, setSelectedFrame] = useState<FrameNode | null>(null);
  const [hoveredFrame, setHoveredFrame] = useState<FrameNode | null>(null);
  const [tooltipState, setTooltipState] = useState<TooltipState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // Min value filters - string for input UX
  const [minSelfInput, setMinSelfInput] = useState<string>("");
  const [minTotalInput, setMinTotalInput] = useState<string>("");
  const minSelf = minSelfInput === "" ? 0 : parseInt(minSelfInput) || 0;
  const minTotal = minTotalInput === "" ? 0 : parseInt(minTotalInput) || 0;

  // Derived data from response
  const data: FlameNode | null = response?.root || null;
  const totalValue = response?.stats.totalValue || 1;
  const rawTopFunctions = response?.topFunctions || [];
  const stats = response?.stats || null;
  const profileType = response?.profile.type;
  const availableSampleTypes = response?.profile.availableSampleTypes || [];
  const currentSampleType = response?.profile.sampleType || "";
  const currentUnit = response?.profile.unit || "";

  // Filter topFunctions based on minSelf and minTotal
  const topFunctions = useMemo(() => {
    let filtered = rawTopFunctions;
    if (minSelf > 0) {
      filtered = filtered.filter((fn) => fn.self >= minSelf);
    }
    if (minTotal > 0) {
      filtered = filtered.filter((fn) => fn.total >= minTotal);
    }
    return filtered;
  }, [rawTopFunctions, minSelf, minTotal]);

  // Zoom management
  const { displayData, zoomIn, zoomTo, resetZoom, breadcrumbs, isZoomed } =
    useFlameGraphZoom(data);

  // Search management
  const {
    query: searchQuery,
    results: searchResults,
    isSearching,
    isMatch: isSearchMatch,
    matchedCount,
    matchedPercent,
    updateQuery,
    clearSearch,
  } = useFlameGraphSearch(data);

  const inverted = viewMode === "icicle";

  const { frames, maxDepth } = useMemo(() => {
    if (!displayData || containerWidth <= 0) {
      return { frames: [], maxDepth: 0 };
    }
    const result = buildFrameTree(
      displayData,
      containerWidth,
      "proportional",
      DEFAULT_CONFIG,
    );
    return { frames: result.frames, maxDepth: result.maxDepth };
  }, [displayData, containerWidth]);

  const svgHeight = Math.max(maxDepth * CELL_HEIGHT + 4, 200);

  const handleFrameClick = useCallback(
    (frame: FrameNode, e: React.MouseEvent) => {
      e.stopPropagation();
      setContextMenu(null);

      if (frame.children.length > 0) {
        zoomIn(frame);
      }
      setSelectedFrame(frame);
    },
    [zoomIn],
  );

  const handleContextMenu = useCallback(
    (frame: FrameNode, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const container = svgContainerRef.current?.getBoundingClientRect();
      if (container) {
        setContextMenu({
          frame,
          x: e.clientX - container.left,
          y: e.clientY - container.top,
        });
      }
    },
    [],
  );

  const handleMouseEnter = useCallback((frame: FrameNode) => {
    setHoveredFrame(frame);
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (hoveredFrame) {
        setTooltipState({
          frame: hoveredFrame,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      }
    },
    [hoveredFrame],
  );

  const handleMouseLeave = useCallback(() => {
    setHoveredFrame(null);
    setTooltipState(null);
  }, []);

  const handleCopyName = useCallback((name: string) => {
    navigator.clipboard.writeText(name);
  }, []);

  const handleHighlight = useCallback(
    (name: string) => {
      updateQuery(name);
      setContextMenu(null);
    },
    [updateQuery],
  );

  const handleSearchSelect = useCallback(() => {}, []);

  const handleSampleTypeChange = useCallback((type: string) => {
    setSampleType(type);
  }, []);

  const handleTopFunctionClick = useCallback(
    (name: string) => {
      if (searchQuery === name) {
        clearSearch();
      } else {
        updateQuery(name);
      }
    },
    [updateQuery, clearSearch, searchQuery],
  );

  const {
    navigateToParent,
    navigateToChild,
    navigateToPrevSibling,
    navigateToNextSibling,
  } = useFlameGraphKeyboard({
    onOpenSearch: () => {
      const container = searchContainerRef.current;
      if (container) {
        (container as any).__focusInput?.();
      }
    },
    onResetZoom: () => {
      if (isSearching) {
        clearSearch();
      } else {
        resetZoom();
      }
    },
    onZoomIn: (frame) => {
      if (frame.children.length > 0) zoomIn(frame);
    },
    onNavigateParent: () => navigateToParent(),
    onNavigateChild: () => navigateToChild(),
    onNavigatePrevSibling: () => navigateToPrevSibling(),
    onNavigateNextSibling: () => navigateToNextSibling(),
    selectedFrame,
    onSelectFrame: setSelectedFrame,
    isSearchFocused,
  });

  useEffect(() => {
    async function loadData() {
      if (!profileId) {
        setError("No profile selected");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      resetZoom();
      setSelectedFrame(null);
      clearSearch();

      try {
        const flameResponse = await profilesApi.getFlameGraph(
          profileId,
          sampleType || undefined,
        );
        setResponse(flameResponse);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load flame graph");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [profileId, sampleType]);

  useEffect(() => {
    const container = svgContainerRef.current;
    if (!container) return;

    const updateWidth = () => {
      const width = container.clientWidth;
      if (width > 0) setContainerWidth(width);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => observer.disconnect();
  }, [data]);

  useEffect(() => {
    if (!contextMenu) return;
    const handleScroll = () => setContextMenu(null);
    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, [contextMenu]);

  const currentFrame = hoveredFrame || selectedFrame;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="loader mx-auto"></div>
          <p className="mt-4 text-text-muted text-sm">Loading flame graph...</p>
        </div>
      </div>
    );
  }

  if (!profileId) {
    return (
      <div className="card empty-state">
        <div className="empty-state-icon">
          <FireIcon size={24} />
        </div>
        <h3 className="text-base font-medium text-text-primary mb-1">
          No Profile Selected
        </h3>
        <p className="text-sm text-text-muted">
          Select a profile from the Profiles page to visualize
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-error">
        <span className="text-text-secondary">{error}</span>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-3">
      {}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-semibold text-text-primary">
            Flame Graph
          </h2>
          {response?.profile && (
            <p className="text-sm text-text-muted mt-0.5">
              {getProfileTypeLabel(response.profile.type)} &mdash;{" "}
              {new Date(response.profile.capturedAt).toLocaleString()}
            </p>
          )}
        </div>
      </div>

      {}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard
          label="Total"
          value={formatValue(stats?.totalValue || 0, profileType, currentUnit)}
        />
        <StatCard
          label="Unique Funcs"
          value={(stats?.uniqueFunctions || 0).toLocaleString()}
        />
        <StatCard label="Max Depth" value={(stats?.maxDepth || 0).toString()} />
        <StatCard label="Type" value={getProfileTypeLabel(profileType || "")} />
        <StatCard label="Unit" value={currentUnit || "units"} />
      </div>

      {}
      <FunctionListCard
        title="Top Functions"
        functions={topFunctions}
        formatValue={(v) => formatValue(v, profileType, currentUnit)}
        formatPercent={(v) => `${v.toFixed(1)}%`}
        onFunctionClick={handleTopFunctionClick}
        maxItems={10}
      />

      {}
      <div className="card p-4 space-y-3">
        {}
        <div className="flex items-center gap-3 flex-wrap">
          <FlameGraphSampleTypeSelector
            availableTypes={availableSampleTypes}
            selectedType={currentSampleType}
            onChange={handleSampleTypeChange}
            disabled={loading}
          />
          <FlameGraphControls
            viewMode={viewMode}
            colorScheme={colorScheme}
            onViewModeChange={setViewMode}
            onColorSchemeChange={setColorScheme}
            isZoomed={isZoomed}
            onResetZoom={resetZoom}
          />

          {}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-xs text-text-muted whitespace-nowrap">
                Min self:
              </label>
              <NumberInput
                value={minSelfInput}
                onChange={setMinSelfInput}
                integer
                min={0}
                size="sm"
                placeholder="0"
                className="w-20 h-7 px-2 text-xs bg-[#0d1210] border border-white/[0.08] rounded-md text-white font-mono placeholder-neutral-600 outline-none focus:border-emerald-500/50"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-text-muted whitespace-nowrap">
                Min total:
              </label>
              <NumberInput
                value={minTotalInput}
                onChange={setMinTotalInput}
                integer
                min={0}
                size="sm"
                placeholder="0"
                className="w-20 h-7 px-2 text-xs bg-[#0d1210] border border-white/[0.08] rounded-md text-white font-mono placeholder-neutral-600 outline-none focus:border-emerald-500/50"
              />
            </div>
            <span className="text-xs text-text-disabled">
              {currentUnit === "bytes" ? "bytes" : "units"}
            </span>
          </div>
        </div>

        {}
        <div ref={searchContainerRef}>
          <FlameGraphSearch
            query={searchQuery}
            results={searchResults}
            matchedCount={matchedCount}
            matchedPercent={matchedPercent}
            isSearching={isSearching}
            onQueryChange={updateQuery}
            onSelect={handleSearchSelect}
            onClear={clearSearch}
            onFocusChange={setIsSearchFocused}
          />
        </div>
      </div>

      {}
      <div className="space-y-3">
        {}
        <div className="card p-3 h-[60px]">
          {currentFrame ? (
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p
                  className="font-mono text-xs text-accent-primary truncate"
                  title={currentFrame.name}
                >
                  {currentFrame.name}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs">
                  <span className="text-text-muted">
                    Total:{" "}
                    <span className="text-text-primary font-mono">
                      {formatValue(
                        currentFrame.value,
                        profileType,
                        currentUnit,
                      )}
                    </span>
                  </span>
                  <span className="text-text-muted">
                    Self:{" "}
                    <span className="text-text-primary font-mono">
                      {formatValue(currentFrame.self, profileType, currentUnit)}
                    </span>
                  </span>
                  <span className="text-accent-primary font-mono">
                    {currentFrame.valuePercent.toFixed(2)}%
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center h-full text-text-disabled text-xs">
              Hover over a frame to see details &middot; Click to zoom &middot;
              Right-click for menu &middot; Press / to search
            </div>
          )}
        </div>

        {}
        {isZoomed && (
          <div className="card px-3 py-1.5">
            <FlameGraphBreadcrumb
              breadcrumbs={breadcrumbs}
              onNavigate={zoomTo}
            />
          </div>
        )}

        {}
        <div className="card p-0 overflow-hidden">
          <div className="px-4 py-1.5 flex items-center justify-between bg-surface-secondary">
            <span className="text-[11px] text-text-muted">
              {inverted ? "Icicle (top-down)" : "Flame (bottom-up)"}
            </span>
            <div className="text-[11px] text-text-muted">
              {isZoomed ? (
                <>
                  Viewing:{" "}
                  <span className="text-accent-primary font-mono">
                    {formatValue(
                      displayData?.value || 0,
                      profileType,
                      currentUnit,
                    )}
                  </span>
                  <span className="text-text-disabled mx-1">&middot;</span>
                  <span className="text-text-disabled">
                    {(((displayData?.value || 0) / totalValue) * 100).toFixed(
                      1,
                    )}
                    % of total
                  </span>
                </>
              ) : (
                <>
                  Total:{" "}
                  <span className="text-accent-primary font-mono">
                    {formatValue(totalValue, profileType, currentUnit)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div
            ref={svgContainerRef}
            className="relative w-full overflow-x-auto"
            style={{ background: "#080c0a" }}
          >
            {containerWidth > 0 && (
              <svg
                width={containerWidth}
                height={svgHeight}
                style={{ display: "block" }}
              >
                {frames.map((frame) => (
                  <FlameGraphFrame
                    key={frame.id}
                    frame={frame}
                    totalValue={totalValue}
                    maxDepth={maxDepth}
                    inverted={inverted}
                    isSearchMatch={isSearchMatch(frame.name)}
                    isSearching={isSearching}
                    isHovered={hoveredFrame?.id === frame.id}
                    isSelected={selectedFrame?.id === frame.id}
                    colorScheme={colorScheme}
                    minSelfThreshold={minSelf}
                    minTotalThreshold={minTotal}
                    onClick={handleFrameClick}
                    onContextMenu={handleContextMenu}
                    onMouseEnter={handleMouseEnter}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={handleMouseLeave}
                  />
                ))}
              </svg>
            )}

            {}
            {tooltipState && (
              <FlameGraphTooltip
                frame={tooltipState.frame}
                clientX={tooltipState.clientX}
                clientY={tooltipState.clientY}
                profileType={profileType}
                unit={currentUnit}
              />
            )}

            {}
            {contextMenu && (
              <FlameGraphContextMenu
                frame={contextMenu.frame}
                x={contextMenu.x}
                y={contextMenu.y}
                onClose={() => setContextMenu(null)}
                onZoomIn={(frame) => {
                  zoomIn(frame);
                  setContextMenu(null);
                }}
                onCopyName={handleCopyName}
                onHighlight={handleHighlight}
              />
            )}
          </div>
        </div>

        {}
        <div className="text-[10px] text-text-disabled flex flex-wrap gap-x-4 gap-y-0.5">
          <span>
            <kbd className="font-mono">/</kbd> Search
          </span>
          <span>
            <kbd className="font-mono">Esc</kbd> Reset
          </span>
          <span>
            <kbd className="font-mono">&uarr;&darr;</kbd> Parent/Child
          </span>
          <span>
            <kbd className="font-mono">&larr;&rarr;</kbd> Siblings
          </span>
          <span>
            <kbd className="font-mono">Enter</kbd> Zoom in
          </span>
        </div>
      </div>
    </div>
  );
}
