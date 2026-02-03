import { useEffect, useRef, useState } from "react";
import { profilesApi } from "@/api/profiling/api";
import type { FlameGraphData, Profile } from "@/api/profiling/types";
import {
  formatBytes,
  formatValueWithUnit,
  profileTypeLabels,
} from "@/lib/utils/formatters";
import { SidePanel } from "@/components/ui";
import { FireIcon } from "@/components/ui/icons";
import * as d3 from "d3";

interface ProfileDrawerProps {
  profile: Profile;
  targetName: string;
  onClose: () => void;
  onViewFullGraph: (id: string) => void;
}

interface TooltipData {
  name: string;
  value: number;
  percent: number;
  x: number;
  y: number;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ProfileDrawer({
  profile,
  targetName,
  onClose,
  onViewFullGraph,
}: ProfileDrawerProps) {
  const [flameData, setFlameData] = useState<FlameGraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const miniChartEl = useRef<HTMLDivElement>(null);

  function formatValue(value: number): string {
    const type = profile.type;
    if (type === "heap" || type === "allocs") {
      if (value >= 1024 * 1024 * 1024)
        return (value / (1024 * 1024 * 1024)).toFixed(2) + " GB";
      if (value >= 1024 * 1024)
        return (value / (1024 * 1024)).toFixed(2) + " MB";
      if (value >= 1024) return (value / 1024).toFixed(2) + " KB";
      return value + " B";
    }
    if (type === "cpu") {
      if (value >= 1e9) return (value / 1e9).toFixed(2) + " s";
      if (value >= 1e6) return (value / 1e6).toFixed(2) + " ms";
      if (value >= 1e3) return (value / 1e3).toFixed(2) + " us";
      return value + " ns";
    }
    if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
    if (value >= 1e3) return (value / 1e3).toFixed(2) + "K";
    return value.toLocaleString();
  }

  async function loadFlameGraph() {
    setLoading(true);
    setError(null);
    try {
      const response = await profilesApi.getFlameGraph(profile.id);
      setFlameData(response.root);
    } catch (e) {
      console.error("Failed to load flame graph", e);
      setError(e instanceof Error ? e.message : "Failed to load");
      setFlameData(null);
    } finally {
      setLoading(false);
    }
  }

  function renderMiniChart() {
    if (!miniChartEl.current || !flameData) return;

    miniChartEl.current.innerHTML = "";

    const width = miniChartEl.current.clientWidth || 350;
    const height = 180;

    if (width <= 0) return;

    const svg = d3
      .select(miniChartEl.current)
      .append("svg")
      .attr("width", width)
      .attr("height", height);

    const root = d3
      .hierarchy(flameData)
      .sum((d) => (d.children?.length ? 0 : d.value))
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const partition = d3
      .partition<FlameGraphData>()
      .size([width, height])
      .padding(1);

    partition(root);

    const totalValue = flameData.value || 1;

    const maxDepth = root.height || 1;
    const colorScale = d3
      .scaleSequential()
      .domain([0, maxDepth])
      .interpolator(d3.interpolateInferno);

    svg
      .selectAll("rect")
      .data(root.descendants())
      .join("rect")
      .attr("x", (d) => (d as unknown as { x0: number }).x0)
      .attr("y", (d) => (d as unknown as { y0: number }).y0)
      .attr("width", (d) =>
        Math.max(
          0,
          (d as unknown as { x1: number }).x1 -
            (d as unknown as { x0: number }).x0,
        ),
      )
      .attr("height", (d) =>
        Math.max(
          0,
          (d as unknown as { y1: number }).y1 -
            (d as unknown as { y0: number }).y0,
        ),
      )
      .attr("fill", (d) => colorScale(d.depth))
      .attr("rx", 2)
      .attr("ry", 2)
      .attr("opacity", 0.9)
      .style("cursor", "pointer")
      .on("mouseenter", function (_event, d) {
        const rect = (this as SVGRectElement).getBoundingClientRect();
        const containerRect = miniChartEl.current!.getBoundingClientRect();

        d3.select(this)
          .attr("opacity", 1)
          .attr("stroke", "#3ecf8e")
          .attr("stroke-width", 1.5);

        setTooltip({
          name: d.data.name,
          value: d.value || 0,
          percent: ((d.value || 0) / totalValue) * 100,
          x: rect.left - containerRect.left + rect.width / 2,
          y: rect.top - containerRect.top - 8,
        });
      })
      .on("mouseleave", function () {
        d3.select(this).attr("opacity", 0.9).attr("stroke", "none");

        setTooltip(null);
      });
  }

  useEffect(() => {
    loadFlameGraph();
  }, []);

  useEffect(() => {
    if (flameData && miniChartEl.current) {
      renderMiniChart();
    }
  }, [flameData]);

  const footerContent = (
    <a
      href={`#flamegraph?profileId=${profile.id}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        onViewFullGraph(profile.id);
      }}
      className="btn btn-primary w-full"
    >
      <FireIcon size={16} className="w-4 h-4" />
      View Full Flame Graph
    </a>
  );

  return (
    <SidePanel
      isOpen={true}
      title="Quick View"
      subtitle={targetName}
      onClose={onClose}
      footer={footerContent}
    >
      <div className="space-y-5">
        {}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className={`badge badge-${profile.type}`}>
              {profileTypeLabels[profile.type] || profile.type}
            </span>
            <span className="text-xs text-text-muted">
              {formatDate(profile.collectedAt)}
            </span>
          </div>
          <span className="font-mono text-xs text-text-secondary">
            {profile.totalValue > 0 && profile.unit
              ? formatValueWithUnit(profile.totalValue, profile.unit)
              : formatBytes(profile.size)}
          </span>
        </div>

        {}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Total</div>
            <div className="stat-value">
              {profile.totalValue > 0 && profile.unit
                ? formatValueWithUnit(profile.totalValue, profile.unit)
                : formatBytes(profile.size)}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Duration</div>
            <div className="stat-value">{profile.duration || "N/A"}</div>
          </div>
          {profile.metadata?.goVersion && (
            <div className="stat-card">
              <div className="stat-label">Go Version</div>
              <div className="stat-value text-sm">
                {profile.metadata.goVersion}
              </div>
            </div>
          )}
          {profile.metadata?.numGoroutine && (
            <div className="stat-card">
              <div className="stat-label">Goroutines</div>
              <div className="stat-value">{profile.metadata.numGoroutine}</div>
            </div>
          )}
        </div>

        {}
        <div>
          <h3 className="text-xs font-medium text-text-secondary uppercase tracking-wider mb-2">
            Profile Preview
          </h3>
          <div className="mini-flamegraph relative" ref={miniChartEl}>
            {loading && (
              <div className="flex items-center justify-center h-full">
                <div className="loader"></div>
              </div>
            )}
            {error && !loading && (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">
                Failed to load preview
              </div>
            )}

            {}
            {tooltip && (
              <div
                className="mini-tooltip"
                style={{
                  left: tooltip.x,
                  top: tooltip.y,
                }}
              >
                <div className="mini-tooltip-percent">
                  {tooltip.percent.toFixed(1)}%
                </div>
                <div className="mini-tooltip-name">{tooltip.name}</div>
                <div className="mini-tooltip-value">
                  {formatValue(tooltip.value)}
                </div>
              </div>
            )}
          </div>
        </div>

        {}
        {profile.metadata && (
          <div>
            <h3 className="text-xs font-medium text-text-secondary uppercase tracking-wider mb-2">
              Metadata
            </h3>
            <div className="space-y-2">
              {profile.metadata.runtimeOs && (
                <div className="flex justify-between text-sm">
                  <span className="text-text-muted">OS</span>
                  <span className="font-mono text-text-secondary">
                    {profile.metadata.runtimeOs}
                  </span>
                </div>
              )}
              {profile.metadata.runtimeArch && (
                <div className="flex justify-between text-sm">
                  <span className="text-text-muted">Architecture</span>
                  <span className="font-mono text-text-secondary">
                    {profile.metadata.runtimeArch}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <style>{`
        .mini-tooltip {
          position: absolute;
          transform: translate(-50%, -100%);
          background: #0d1210;
          border: 1px solid rgba(120, 160, 140, 0.2);
          border-radius: 6px;
          padding: 8px 12px;
          pointer-events: none;
          z-index: 100;
          min-width: 120px;
          max-width: 280px;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
          animation: tooltipIn 100ms ease-out;
        }

        @keyframes tooltipIn {
          from {
            opacity: 0;
            transform: translate(-50%, -100%) translateY(4px);
          }
          to {
            opacity: 1;
            transform: translate(-50%, -100%) translateY(0);
          }
        }

        .mini-tooltip::after {
          content: '';
          position: absolute;
          bottom: -5px;
          left: 50%;
          transform: translateX(-50%);
          border-left: 5px solid transparent;
          border-right: 5px solid transparent;
          border-top: 5px solid #0d1210;
        }

        .mini-tooltip-percent {
          font-size: 13px;
          font-weight: 600;
          font-family: 'JetBrains Mono', monospace;
          color: #3ecf8e;
          margin-bottom: 4px;
        }

        .mini-tooltip-name {
          font-size: 10px;
          font-family: 'JetBrains Mono', monospace;
          color: #e8ede9;
          word-break: break-all;
          line-height: 1.3;
          margin-bottom: 4px;
          max-height: 2.6em;
          overflow: hidden;
        }

        .mini-tooltip-value {
          font-size: 10px;
          font-family: 'JetBrains Mono', monospace;
          color: #888888;
        }
      `}</style>
    </SidePanel>
  );
}
