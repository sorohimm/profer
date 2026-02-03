import { useCallback, useEffect, useMemo, useState } from "react";
import { ProfileChartsDashboard } from "./ProfileChartsDashboard.tsx";
import { AddPanelDialog } from "./AddPanelDialog.tsx";
import { ChartPanelContent } from "./ChartPanelContent.tsx";
import { profilesApi, type Profile, targetsApi, type Target } from "@/api";
import type {
  ChartData,
  ChartDataPoint,
} from "@/components/ui/Chart/Chart.tsx";
import type { DashboardPanel } from "@/types/dashboard.ts";
import { getProfileTypeLabel } from "@/lib/constants/profileTypes.ts";

interface ProfileChartsDashboardPageProps {
  targetId?: string;
  onNavigateToFlameGraph?: (profileId: string) => void;
}

function generatePanelId(): string {
  return `panel_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function profilesToChartData(
  profiles: Profile[],
  profileType: string,
): ChartData {
  const filteredProfiles = profiles.filter((p) => p.type === profileType);
  const sortedProfiles = [...filteredProfiles].sort(
    (a, b) =>
      new Date(a.collectedAt).getTime() - new Date(b.collectedAt).getTime(),
  );

  const points: ChartDataPoint[] = sortedProfiles.map((p) => ({
    time: new Date(p.collectedAt).getTime(),
    value: p.size || 0,
    unit: profileType === "goroutine" ? "count" : "bytes",
    id: p.id,
  }));

  let trend: "up" | "down" | "stable" = "stable";
  if (points.length >= 2) {
    const lastValue = points[points.length - 1].value;
    const prevValue = points[points.length - 2].value;
    const change = (lastValue - prevValue) / (prevValue || 1);
    if (change > 0.05) trend = "up";
    else if (change < -0.05) trend = "down";
  }

  return {
    type: profileType,
    points,
    trend,
  };
}

export function ProfileChartsDashboardPage({
  targetId,
  onNavigateToFlameGraph,
}: ProfileChartsDashboardPageProps) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddPanelOpen, setIsAddPanelOpen] = useState(false);
  const [panels, setPanels] = useState<DashboardPanel[]>([]);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [profilesRes, targetsRes] = await Promise.all([
          profilesApi.list({
            targetId,
            limit: 500,
          }),
          targetsApi.list(),
        ]);
        setProfiles(profilesRes.profiles);
        setTargets(targetsRes.targets);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load data");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [targetId]);

  const chartDataByType = useMemo(() => {
    const dataMap: Record<string, ChartData> = {};
    const types = ["heap", "goroutine", "cpu", "allocs", "block", "mutex"];

    types.forEach((type) => {
      dataMap[type] = profilesToChartData(profiles, type);
    });

    return dataMap;
  }, [profiles]);

  useEffect(() => {
    if (panels.length === 0 && !loading) {
      const availableTypes = Object.entries(chartDataByType)
        .filter(([_, data]) => data.points.length > 0)
        .map(([type]) => type)
        .slice(0, 4);

      const defaultPanels: DashboardPanel[] = availableTypes.map((type) => ({
        id: generatePanelId(),
        type: "chart",
        title: `${getProfileTypeLabel(type)} Chart`,
        profileType: type,
        targetId,
      }));

      setPanels(defaultPanels);
    }
  }, [chartDataByType, loading, panels.length, targetId]);

  const handleAddPanel = useCallback(
    (panelData: Omit<DashboardPanel, "id">) => {
      const newPanel: DashboardPanel = {
        ...panelData,
        id: generatePanelId(),
      };
      setPanels((prev) => [...prev, newPanel]);
    },
    [],
  );

  const handleSelectPoint = useCallback(
    (profileId: string) => {
      onNavigateToFlameGraph?.(profileId);
    },
    [onNavigateToFlameGraph],
  );

  const renderPanel = useCallback(
    (panel: DashboardPanel, isFullScreen = false) => {
      if (panel.type === "chart" && panel.profileType) {
        const chartData = chartDataByType[panel.profileType];

        if (!chartData || chartData.points.length < 2) {
          return (
            <div className="flex items-center justify-center h-full text-text-muted text-sm">
              Not enough data for {panel.profileType}
            </div>
          );
        }

        return (
          <ChartPanelContent
            panelId={panel.id}
            data={chartData}
            onSelectPoint={handleSelectPoint}
            isFullScreen={isFullScreen}
          />
        );
      }

      return (
        <div className="flex items-center justify-center h-full text-text-muted text-sm">
          Unknown panel type
        </div>
      );
    },
    [chartDataByType, handleSelectPoint],
  );

  const availableTargets = useMemo(
    () => targets.map((t) => ({ id: t.id, name: t.name })),
    [targets],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="loader mx-auto" />
          <p className="mt-4 text-text-muted text-sm">
            Loading profile data...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <p className="text-red-400 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="btn btn-secondary"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProfileChartsDashboard
        dashboardId={targetId ? `target_${targetId}` : "main"}
        initialPanels={panels}
        renderPanel={renderPanel}
        onAddPanel={() => setIsAddPanelOpen(true)}
      />

      <AddPanelDialog
        isOpen={isAddPanelOpen}
        onClose={() => setIsAddPanelOpen(false)}
        onAddPanel={handleAddPanel}
        availableTargets={availableTargets}
      />
    </div>
  );
}
