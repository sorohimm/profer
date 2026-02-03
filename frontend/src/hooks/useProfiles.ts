import { useCallback, useEffect, useState } from "react";
import {
  type ChartSeries,
  type FlameGraphData,
  type FlameGraphResponse,
  type Profile,
  type ProfileListParams,
  profilesApi,
} from "@/api";

interface UseProfilesOptions {
  targetId?: string;
  types?: string[];
  limit?: number;
  startTime?: string;
  endTime?: string;
  autoFetch?: boolean;
}

interface UseProfilesResult {
  profiles: Profile[];
  total: number;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  loadMore: (offset: number) => Promise<void>;
}

export function useProfiles(
  options: UseProfilesOptions = {},
): UseProfilesResult {
  const {
    targetId,
    types,
    limit = 50,
    startTime,
    endTime,
    autoFetch = true,
  } = options;

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProfiles = useCallback(
    async (offset = 0) => {
      setLoading(true);
      setError(null);

      try {
        const params: ProfileListParams = { limit, offset };
        if (targetId) params.targetId = targetId;
        if (types && types.length > 0) params.types = types.join(",");
        if (startTime) params.startTime = startTime;
        if (endTime) params.endTime = endTime;

        const response = await profilesApi.list(params);

        if (offset === 0) {
          setProfiles(response.profiles);
        } else {
          setProfiles((prev) => [...prev, ...response.profiles]);
        }
        setTotal(response.total);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load profiles");
      } finally {
        setLoading(false);
      }
    },
    [targetId, types, limit, startTime, endTime],
  );

  useEffect(() => {
    if (autoFetch) {
      fetchProfiles(0);
    }
  }, [fetchProfiles, autoFetch]);

  const refetch = useCallback(() => fetchProfiles(0), [fetchProfiles]);
  const loadMore = useCallback(
    (offset: number) => fetchProfiles(offset),
    [fetchProfiles],
  );

  return { profiles, total, loading, error, refetch, loadMore };
}

interface UseChartDataResult {
  data: ChartSeries[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useChartData(
  targetId: string | null,
  startTime?: string,
  endTime?: string,
): UseChartDataResult {
  const [data, setData] = useState<ChartSeries[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!targetId) {
      setData([]);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await profilesApi.getChartData(
        targetId,
        startTime,
        endTime,
      );
      setData(response.series);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load chart data");
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [targetId, startTime, endTime]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

interface UseFlameGraphResult {
  data: FlameGraphData | null;
  response: FlameGraphResponse | null;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useFlameGraph(profileId: string | null): UseFlameGraphResult {
  const [response, setResponse] = useState<FlameGraphResponse | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!profileId) {
      setResponse(null);
      setProfile(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [flameResponse, profileData] = await Promise.all([
        profilesApi.getFlameGraph(profileId),
        profilesApi.get(profileId),
      ]);
      setResponse(flameResponse);
      setProfile(profileData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load flame graph");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    data: response?.root || null,
    response,
    profile,
    loading,
    error,
    refetch: fetchData,
  };
}

export function useProfileComparison(
  baseId: string | null,
  targetId: string | null,
) {
  const [data, setData] = useState<FlameGraphData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!baseId || !targetId) {
      setData(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const diffResponse = await profilesApi.getDiffFlameGraph(
        baseId,
        targetId,
      );
      setData(diffResponse.root);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load comparison");
    } finally {
      setLoading(false);
    }
  }, [baseId, targetId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
