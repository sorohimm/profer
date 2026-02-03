import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { profilesApi } from "@/api/profiling/api";
import type {
  ComparisonResult,
  FlameNode,
  Profile,
  SampleTypeInfo,
} from "@/api/profiling/types";
import {
  ArrowDownIcon,
  ArrowsSwapIcon,
  ArrowUpIcon,
  BroomIcon,
  XMarkIcon,
} from "@/components/ui/icons";
import { NumberInput } from "@/components/ui/NumberInput";

import type {
  FrameNode,
  TooltipState,
  ViewMode,
} from "@/components/features/flamegraph/types";
import { DEFAULT_CONFIG } from "@/components/features/flamegraph/types";
import { buildFrameTree } from "@/components/features/flamegraph/utils/layout";
import { FlameGraphFrame } from "@/components/features/flamegraph/FlameGraphFrame";
import { FlameGraphBreadcrumb } from "@/components/features/flamegraph/FlameGraphBreadcrumb";
import { FlameGraphSearch } from "@/components/features/flamegraph/FlameGraphSearch";
import { FlameGraphSampleTypeSelector } from "@/components/features/flamegraph/FlameGraphSampleTypeSelector";
import { useFlameGraphZoom } from "@/components/features/flamegraph/hooks/useFlameGraphZoom";
import { useFlameGraphSearch } from "@/components/features/flamegraph/hooks/useFlameGraphSearch";

interface DiffViewProps {
  baseId: string | null;
  targetId: string | null;
}

const CELL_HEIGHT = 24;

export default function DiffView({ baseId, targetId }: DiffViewProps) {
  const svgContainerRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [diffRoot, setDiffRoot] = useState<FlameNode | null>(null);
  const [baseProfile, setBaseProfile] = useState<Profile | null>(null);
  const [targetProfile, setTargetProfile] = useState<Profile | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const [viewMode, setViewMode] = useState<ViewMode>("icicle");
  const [selectedFrame, setSelectedFrame] = useState<FrameNode | null>(null);
  const [hoveredFrame, setHoveredFrame] = useState<FrameNode | null>(null);
  const [tooltipState, setTooltipState] = useState<TooltipState | null>(null);

  const [sampleType, setSampleType] = useState<string>("");
  const [availableSampleTypes, setAvailableSampleTypes] = useState<
    SampleTypeInfo[]
  >([]);
  const [currentSampleType, setCurrentSampleType] = useState<string>("");
  const [currentUnit, setCurrentUnit] = useState<string>("bytes");

  const [thresholdInput, setThresholdInput] = useState<string>("");
  const threshold = thresholdInput === "" ? 0 : parseInt(thresholdInput) || 0;

  // Raw comparison data (unfiltered) - filtering happens locally
  const [rawComparison, setRawComparison] = useState<ComparisonResult | null>(
    null,
  );

  const inverted = viewMode === "icicle";

  const { displayData, zoomIn, zoomTo, resetZoom, breadcrumbs, isZoomed } =
    useFlameGraphZoom(diffRoot);

  const {
    query: searchQuery,
    results: searchResults,
    isSearching,
    isMatch: isSearchMatch,
    matchedCount,
    matchedPercent,
    updateQuery,
    clearSearch,
  } = useFlameGraphSearch(diffRoot);

  const comparison = useMemo(() => {
    if (!rawComparison) return null;
    if (threshold <= 0) return rawComparison;

    const passesThreshold = (hs: { selfDelta: number }) =>
      Math.abs(hs.selfDelta) >= threshold;

    return {
      ...rawComparison,
      newFunctions: rawComparison.newFunctions.filter(passesThreshold),
      removedFunctions: rawComparison.removedFunctions.filter(passesThreshold),
      topGrowers: rawComparison.topGrowers.filter(passesThreshold),
      topShrinkers: rawComparison.topShrinkers.filter(passesThreshold),
    };
  }, [rawComparison, threshold]);

  const { frames, maxDepth } = useMemo(() => {
    if (!displayData || containerWidth <= 0) {
      return { frames: [], maxDepth: 0 };
    }
    return buildFrameTree(
      displayData,
      containerWidth,
      "proportional",
      DEFAULT_CONFIG,
    );
  }, [displayData, containerWidth]);

  const svgHeight = Math.max(maxDepth * CELL_HEIGHT + 4, 200);

  function formatValue(value: number): string {
    if (currentUnit === "bytes") {
      if (Math.abs(value) >= 1024 * 1024 * 1024)
        return (value / (1024 * 1024 * 1024)).toFixed(2) + " GB";
      if (Math.abs(value) >= 1024 * 1024)
        return (value / (1024 * 1024)).toFixed(2) + " MB";
      if (Math.abs(value) >= 1024) return (value / 1024).toFixed(2) + " KB";
      return value + " B";
    }

    if (Math.abs(value) >= 1e9) return (value / 1e9).toFixed(2) + "B";
    if (Math.abs(value) >= 1e6) return (value / 1e6).toFixed(2) + "M";
    if (Math.abs(value) >= 1e3) return (value / 1e3).toFixed(2) + "K";
    return value.toLocaleString();
  }

  function formatPercent(value: number): string {
    const sign = value >= 0 ? "+" : "";
    return sign + value.toFixed(1) + "%";
  }

  function formatDelta(value: number): string {
    const sign = value > 0 ? "+" : value < 0 ? "-" : "";
    return sign + formatValue(Math.abs(value));
  }

  function getProfileTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      heap: "Heap Memory",
      profile: "CPU Profile",
      goroutine: "Goroutines",
      block: "Block Profile",
      mutex: "Mutex Contention",
      allocs: "Allocations",
    };
    return labels[type] || type;
  }

  function renderDeltaLabel(frame: FrameNode) {
    const deltaType = frame.data?.deltaType;
    const delta = frame.data?.delta ?? 0;
    const deltaPercent = frame.data?.deltaPercent;

    switch (deltaType) {
      case "new":
        return (
          <span className="text-yellow-500 font-mono">
            NEW +{formatValue(Math.abs(delta))}
          </span>
        );
      case "removed":
        return <span className="text-blue-400 font-mono">REMOVED</span>;
      case "increased":
        return (
          <span className="text-orange-400 font-mono">
            +{(deltaPercent ?? 0).toFixed(1)}% ({formatDelta(delta)})
          </span>
        );
      case "decreased":
        return (
          <span className="text-green-400 font-mono">
            {(deltaPercent ?? 0).toFixed(1)}% ({formatDelta(delta)})
          </span>
        );
      default:
        return <span className="text-text-disabled font-mono">unchanged</span>;
    }
  }

  const handleFrameClick = useCallback(
    (frame: FrameNode, e: React.MouseEvent) => {
      e.stopPropagation();
      if (frame.children.length > 0) {
        zoomIn(frame);
      }
      setSelectedFrame(frame);
    },
    [zoomIn],
  );

  const handleContextMenu = useCallback(
    (_frame: FrameNode, e: React.MouseEvent) => {
      e.preventDefault();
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

  const handleSampleTypeChange = useCallback((type: string) => {
    setSampleType(type);
  }, []);

  async function loadData() {
    if (!baseId || !targetId) {
      setError("Select two profiles to compare");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [comparisonResult, flameResponse, base, target] = await Promise.all(
        [
          profilesApi.compare(baseId, targetId, sampleType || undefined),
          profilesApi.getDiffFlameGraph(
            baseId,
            targetId,
            sampleType || undefined,
          ),
          profilesApi.get(baseId),
          profilesApi.get(targetId),
        ],
      );

      setRawComparison(comparisonResult);
      setDiffRoot(flameResponse.root);
      setBaseProfile(base);
      setTargetProfile(target);

      if (flameResponse.profile.availableSampleTypes) {
        setAvailableSampleTypes(flameResponse.profile.availableSampleTypes);
      }
      if (flameResponse.profile.sampleType) {
        setCurrentSampleType(flameResponse.profile.sampleType);
      }
      if (flameResponse.profile.unit) {
        setCurrentUnit(flameResponse.profile.unit);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load comparison");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [baseId, targetId, sampleType]);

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
  }, [diffRoot]);

  return (
    <div className="space-y-4">
      {}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-semibold text-text-primary">
            Profile Comparison
          </h2>
          {baseProfile && targetProfile && (
            <p className="text-sm text-text-muted mt-1">
              {getProfileTypeLabel(baseProfile.type)} -{" "}
              {new Date(baseProfile.collectedAt).toLocaleTimeString()} vs{" "}
              {new Date(targetProfile.collectedAt).toLocaleTimeString()}
            </p>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <span className="text-text-secondary">{error}</span>
        </div>
      )}

      {}
      {loading && !diffRoot ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-center">
            <div className="loader mx-auto"></div>
            <p className="mt-4 text-text-muted text-sm">
              Analyzing profiles...
            </p>
          </div>
        </div>
      ) : !baseId || !targetId ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <ArrowsSwapIcon className="w-6 h-6" size={24} />
          </div>
          <h3 className="text-base font-medium text-text-primary mb-1">
            Select Profiles
          </h3>
          <p className="text-sm text-text-muted">
            Select two profiles from the Profiles page to compare
          </p>
        </div>
      ) : (
        comparison &&
        diffRoot && (
          <>
            {}
            {(() => {
              const targetTotal = diffRoot.value;
              const delta = diffRoot.delta ?? 0;
              const baseTotal = targetTotal - delta;
              const deltaPercent =
                baseTotal > 0 ? (delta / baseTotal) * 100 : 0;

              return (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="card p-4 summary-card">
                    <p className="text-xs text-text-disabled uppercase tracking-wider mb-1 font-mono">
                      Base
                    </p>
                    <p className="text-lg font-mono text-text-primary">
                      {formatValue(baseTotal)}
                    </p>
                  </div>
                  <div className="card p-4 summary-card">
                    <p className="text-xs text-text-disabled uppercase tracking-wider mb-1 font-mono">
                      Target
                    </p>
                    <p className="text-lg font-mono text-text-primary">
                      {formatValue(targetTotal)}
                    </p>
                  </div>
                  <div
                    className={`card p-4 summary-card-delta ${delta >= 0 ? "growth" : "reduction"}`}
                  >
                    <p className="text-xs text-text-disabled uppercase tracking-wider mb-1 font-mono">
                      Delta
                    </p>
                    <p
                      className={`text-lg font-mono ${delta >= 0 ? "text-amber-400" : "text-emerald-400"}`}
                    >
                      {formatDelta(delta)}
                    </p>
                  </div>
                  <div
                    className={`card p-4 summary-card-delta ${deltaPercent >= 0 ? "growth" : "reduction"}`}
                  >
                    <p className="text-xs text-text-disabled uppercase tracking-wider mb-1 font-mono">
                      Change
                    </p>
                    <p
                      className={`text-lg font-mono ${deltaPercent >= 0 ? "text-amber-400" : "text-emerald-400"}`}
                    >
                      {formatPercent(deltaPercent)}
                    </p>
                  </div>
                </div>
              );
            })()}

            {}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {}
              <div className="space-y-4">
                {comparison.newFunctions.length > 0 && (
                  <div className="card p-4 top-changes-card growth">
                    <h4 className="text-sm font-medium text-yellow-500 mb-3 flex items-center gap-2">
                      <ArrowUpIcon className="w-4 h-4" size={16} />
                      New Functions
                    </h4>
                    <div className="space-y-2">
                      {comparison.newFunctions.slice(0, 5).map((hotspot, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-white/[0.02] transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            <p
                              className="font-mono text-[10px] text-text-secondary truncate"
                              title={hotspot.functionName}
                            >
                              {hotspot.functionName}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-yellow-500">
                            NEW +{formatValue(hotspot.selfDelta)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {comparison.topGrowers.length > 0 && (
                  <div className="card p-4 top-changes-card growth">
                    <h4 className="text-sm font-medium text-orange-400 mb-3 flex items-center gap-2">
                      <ArrowUpIcon className="w-4 h-4" size={16} />
                      Growing Functions
                    </h4>
                    <div className="space-y-2">
                      {comparison.topGrowers.slice(0, 5).map((hotspot, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-white/[0.02] transition-colors"
                        >
                          <span className="text-xs text-text-disabled w-4 font-mono">
                            {i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p
                              className="font-mono text-[10px] text-text-secondary truncate"
                              title={hotspot.functionName}
                            >
                              {hotspot.functionName}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-orange-400">
                            {hotspot.selfDeltaPercent != null
                              ? formatPercent(hotspot.selfDeltaPercent)
                              : `+${formatValue(hotspot.selfDelta)}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {comparison.newFunctions.length === 0 &&
                  comparison.topGrowers.length === 0 && (
                    <div className="card p-4">
                      <h4 className="text-sm font-medium text-text-muted mb-3">
                        Growing Functions
                      </h4>
                      <p className="text-xs text-text-disabled text-center py-4 font-mono">
                        No growing functions found
                      </p>
                    </div>
                  )}
              </div>

              {}
              <div className="space-y-4">
                {comparison.removedFunctions.length > 0 && (
                  <div className="card p-4 top-changes-card reduction">
                    <h4 className="text-sm font-medium text-blue-400 mb-3 flex items-center gap-2">
                      <BroomIcon className="w-4 h-4" size={16} />
                      Removed Functions
                    </h4>
                    <div className="space-y-2">
                      {comparison.removedFunctions
                        .slice(0, 5)
                        .map((hotspot, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-white/[0.02] transition-colors"
                          >
                            <div className="flex-1 min-w-0">
                              <p
                                className="font-mono text-[10px] text-text-secondary truncate"
                                title={hotspot.functionName}
                              >
                                {hotspot.functionName}
                              </p>
                            </div>
                            <span className="text-xs font-mono text-blue-400">
                              REMOVED {formatValue(Math.abs(hotspot.selfDelta))}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                {comparison.topShrinkers.length > 0 && (
                  <div className="card p-4 top-changes-card reduction">
                    <h4 className="text-sm font-medium text-green-400 mb-3 flex items-center gap-2">
                      <ArrowDownIcon className="w-4 h-4" size={16} />
                      Shrinking Functions
                    </h4>
                    <div className="space-y-2">
                      {comparison.topShrinkers.slice(0, 5).map((hotspot, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-white/[0.02] transition-colors"
                        >
                          <span className="text-xs text-text-disabled w-4 font-mono">
                            {i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p
                              className="font-mono text-[10px] text-text-secondary truncate"
                              title={hotspot.functionName}
                            >
                              {hotspot.functionName}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-green-400">
                            {hotspot.selfDeltaPercent != null
                              ? formatPercent(hotspot.selfDeltaPercent)
                              : formatValue(hotspot.selfDelta)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {comparison.removedFunctions.length === 0 &&
                  comparison.topShrinkers.length === 0 && (
                    <div className="card p-4">
                      <h4 className="text-sm font-medium text-text-muted mb-3">
                        Shrinking Functions
                      </h4>
                      <p className="text-xs text-text-disabled text-center py-4 font-mono">
                        No shrinking functions found
                      </p>
                    </div>
                  )}
              </div>
            </div>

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
                {}
                {loading && diffRoot && (
                  <div className="w-4 h-4 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
                )}
                <DiffViewControls
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  isZoomed={isZoomed}
                  onResetZoom={() => {
                    resetZoom();
                    setSelectedFrame(null);
                  }}
                />

                {}
                <div className="flex items-center gap-2">
                  <label className="text-xs text-text-muted whitespace-nowrap">
                    Min delta:
                  </label>
                  <NumberInput
                    value={thresholdInput}
                    onChange={setThresholdInput}
                    integer
                    min={0}
                    size="sm"
                    placeholder="0"
                    className="w-20 h-7 px-2 text-xs bg-[#0d1210] border border-white/[0.08] rounded-md text-white font-mono placeholder-neutral-600 outline-none focus:border-emerald-500/50"
                  />
                  <span className="text-xs text-text-disabled">
                    {currentUnit === "bytes" ? "bytes" : "units"}
                  </span>
                </div>

                {}
                <div className="flex flex-wrap gap-3 text-xs ml-auto">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="legend-swatch"
                      style={{ background: "#eab308" }}
                    ></div>
                    <span className="text-text-disabled font-mono">New</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div
                      className="legend-swatch"
                      style={{ background: "#f97316" }}
                    ></div>
                    <span className="text-text-disabled font-mono">
                      Increased
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div
                      className="legend-swatch"
                      style={{ background: "#4ade80" }}
                    ></div>
                    <span className="text-text-disabled font-mono">
                      Decreased
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div
                      className="legend-swatch"
                      style={{ background: "#3b82f6" }}
                    ></div>
                    <span className="text-text-disabled font-mono">
                      Removed
                    </span>
                  </div>
                </div>
              </div>

              {}
              <FlameGraphSearch
                query={searchQuery}
                results={searchResults}
                matchedCount={matchedCount}
                matchedPercent={matchedPercent}
                isSearching={isSearching}
                onQueryChange={updateQuery}
                onSelect={() => {}}
                onClear={clearSearch}
              />
            </div>

            {}
            {selectedFrame && (
              <div className="alert alert-info">
                <div className="flex-1 min-w-0">
                  <p className="font-mono text-[10px] text-accent-primary break-all">
                    {selectedFrame.name}
                  </p>
                  <div className="flex flex-wrap gap-4 mt-2 text-xs">
                    <span className="text-text-secondary font-mono">
                      Value:{" "}
                      <span className="text-text-primary">
                        {formatValue(selectedFrame.value)}
                      </span>
                    </span>
                    {renderDeltaLabel(selectedFrame)}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedFrame(null)}
                  className="text-text-muted hover:text-text-secondary ml-4"
                >
                  <XMarkIcon className="w-4 h-4" size={16} />
                </button>
              </div>
            )}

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
            <div className="card p-0 overflow-hidden relative diff-wrapper">
              <div className="px-4 py-2 border-b border-linear-border flex items-center justify-between">
                <span className="text-xs text-text-disabled font-mono">
                  Click to zoom &middot; Colors indicate change direction
                </span>
                <span className="text-xs font-mono text-text-secondary">
                  Total:{" "}
                  <span className="text-accent-primary">
                    {formatValue(diffRoot.value)}
                  </span>
                </span>
              </div>

              <div
                ref={svgContainerRef}
                className="relative w-full overflow-x-auto"
                style={{ minHeight: "500px", background: "#080c0a" }}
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
                        totalValue={diffRoot.value}
                        maxDepth={maxDepth}
                        inverted={inverted}
                        isSearchMatch={isSearchMatch(frame.name)}
                        isSearching={isSearching}
                        isHovered={hoveredFrame?.id === frame.id}
                        isSelected={selectedFrame?.id === frame.id}
                        colorScheme="diff"
                        diffThreshold={threshold}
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
                  <DiffTooltip
                    frame={tooltipState.frame}
                    clientX={tooltipState.clientX}
                    clientY={tooltipState.clientY}
                    formatValue={formatValue}
                    formatDelta={formatDelta}
                    formatPercent={formatPercent}
                  />
                )}
              </div>
            </div>
          </>
        )
      )}

      <style>{`
                .summary-card {
                    background: #0d1210;
                    border: 1px solid rgba(120, 160, 140, 0.08);
                }
                .summary-card-delta {
                    position: relative;
                    background: #0d1210;
                    border: 1px solid rgba(120, 160, 140, 0.08);
                }
                .summary-card-delta.growth::before {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; right: 0;
                    height: 2px;
                    background: #f59e0b;
                    border-radius: 8px 8px 0 0;
                }
                .summary-card-delta.reduction::before {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; right: 0;
                    height: 2px;
                    background: #10b981;
                    border-radius: 8px 8px 0 0;
                }
                .top-changes-card {
                    position: relative;
                    background: #0d1210;
                }
                .top-changes-card.growth::before {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; bottom: 0;
                    width: 2px;
                    background: #f59e0b;
                    border-radius: 8px 0 0 8px;
                }
                .top-changes-card.reduction::before {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; bottom: 0;
                    width: 2px;
                    background: #10b981;
                    border-radius: 8px 0 0 8px;
                }
                .legend-swatch {
                    width: 12px;
                    height: 12px;
                    border-radius: 2px;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                }
            `}</style>
    </div>
  );
}

interface DiffViewControlsProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  isZoomed: boolean;
  onResetZoom: () => void;
}

interface SegmentOption<T> {
  value: T;
  label: string;
  title?: string;
}

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      className="flex rounded-md overflow-hidden"
      style={{ border: "1px solid rgba(120, 160, 140, 0.15)" }}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          title={opt.title}
          className={`px-2.5 py-1 text-xs font-medium transition-colors ${
            value === opt.value
              ? "bg-accent-primary/20 text-accent-primary"
              : "bg-surface-primary text-text-muted hover:text-text-secondary hover:bg-surface-secondary"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const viewOptions: SegmentOption<ViewMode>[] = [
  { value: "icicle", label: "Icicle", title: "Top-down: root at top" },
  { value: "flame", label: "Flame", title: "Bottom-up: root at bottom" },
];

function DiffViewControls({
  viewMode,
  onViewModeChange,
  isZoomed,
  onResetZoom,
}: DiffViewControlsProps) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <SegmentedControl
        options={viewOptions}
        value={viewMode}
        onChange={onViewModeChange}
      />
      {isZoomed && (
        <button
          onClick={onResetZoom}
          className="px-2.5 py-1 text-xs font-medium rounded-md bg-surface-primary text-text-muted hover:text-text-secondary hover:bg-surface-secondary transition-colors"
          style={{ border: "1px solid rgba(120, 160, 140, 0.15)" }}
        >
          Reset
        </button>
      )}
    </div>
  );
}

const DIFF_TOOLTIP_WIDTH = 280;
const DIFF_TOOLTIP_HEIGHT_ESTIMATE = 120;
const SAFE_GAP = 14;
const VIEWPORT_PADDING = 8;

interface DiffTooltipProps {
  frame: FrameNode;
  clientX: number;
  clientY: number;
  formatValue: (v: number) => string;
  formatDelta: (v: number) => string;
  formatPercent: (v: number) => string;
}

function DiffTooltip({
  frame,
  clientX,
  clientY,
  formatValue,
  formatDelta,
  formatPercent,
}: DiffTooltipProps) {
  const delta = frame.data?.delta ?? 0;
  const deltaPercent = frame.data?.deltaPercent;
  const deltaType = frame.data?.deltaType;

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
    const tooltipHeight = tooltipRect.height || DIFF_TOOLTIP_HEIGHT_ESTIMATE;

    let left = clientX - DIFF_TOOLTIP_WIDTH / 2;
    let top = clientY - tooltipHeight - SAFE_GAP;

    if (top < VIEWPORT_PADDING) {
      top = clientY + SAFE_GAP;
    }

    if (top + tooltipHeight > viewportHeight - VIEWPORT_PADDING) {
      top = viewportHeight - tooltipHeight - VIEWPORT_PADDING;
    }

    if (left < VIEWPORT_PADDING) {
      left = VIEWPORT_PADDING;
    } else if (left + DIFF_TOOLTIP_WIDTH > viewportWidth - VIEWPORT_PADDING) {
      left = viewportWidth - DIFF_TOOLTIP_WIDTH - VIEWPORT_PADDING;
    }

    setPosition({ left, top });
    setIsPositioned(true);
  }, [clientX, clientY]);

  function getDeltaColor(): string {
    switch (deltaType) {
      case "new":
        return "#eab308";
      case "removed":
        return "#3b82f6";
      case "increased":
        return "#f97316";
      case "decreased":
        return "#4ade80";
      default:
        return "#6b7280";
    }
  }

  function getDeltaBorderColor(): string {
    switch (deltaType) {
      case "new":
        return "rgba(234,179,8,0.3)";
      case "removed":
        return "rgba(59,130,246,0.3)";
      case "increased":
        return "rgba(249,115,22,0.3)";
      case "decreased":
        return "rgba(74,222,128,0.3)";
      default:
        return "rgba(120,160,140,0.15)";
    }
  }

  function getDeltaHeader(): string {
    switch (deltaType) {
      case "new":
        return "NEW";
      case "removed":
        return "REMOVED";
      case "increased":
        return formatPercent(deltaPercent ?? 0);
      case "decreased":
        return formatPercent(deltaPercent ?? 0);
      default:
        return "unchanged";
    }
  }

  const color = getDeltaColor();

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
    >
      <div
        className="rounded-lg shadow-2xl text-xs backdrop-blur-sm"
        style={{
          width: DIFF_TOOLTIP_WIDTH,
          background: "#0d1210",
          border: `1px solid ${getDeltaBorderColor()}`,
        }}
      >
        {}
        <div
          className="px-3 py-2 border-b"
          style={{ borderColor: "rgba(255,255,255,0.05)" }}
        >
          <span className="text-sm font-semibold font-mono" style={{ color }}>
            {getDeltaHeader()}
          </span>
        </div>

        {}
        <div
          className="px-3 py-2 border-b"
          style={{ borderColor: "rgba(255,255,255,0.05)" }}
        >
          <p className="font-mono text-[11px] text-white break-all leading-relaxed">
            {frame.name}
          </p>
        </div>

        {}
        <div
          className="px-3 py-2 flex gap-4 font-mono text-[10px]"
          style={{ color: "#888" }}
        >
          <span>Value: {formatValue(frame.value)}</span>
          {deltaType !== "removed" && (
            <span style={{ color }}>Delta: {formatDelta(delta)}</span>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(tooltipContent, document.body);
}
