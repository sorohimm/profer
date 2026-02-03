import { useCallback, useEffect, useState } from "react";
import { targetsApi } from "@/api/profiling/api";
import type { Target, TargetListParams } from "@/api/profiling/types";

interface UseTargetsOptions {
  enabled?: boolean;
  search?: string;
  limit?: number;
  autoFetch?: boolean;
}

interface UseTargetsResult {
  targets: Target[];
  total: number;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  create: (data: Partial<Target>) => Promise<Target>;
  update: (id: string, data: Partial<Target>) => Promise<Target>;
  remove: (id: string) => Promise<void>;
  enable: (id: string) => Promise<void>;
  disable: (id: string) => Promise<void>;
}

export function useTargets(options: UseTargetsOptions = {}): UseTargetsResult {
  const { enabled, search, limit = 100, autoFetch = true } = options;

  const [targets, setTargets] = useState<Target[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTargets = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params: TargetListParams = { limit };
      if (enabled !== undefined) params.enabled = enabled;
      if (search) params.search = search;

      const response = await targetsApi.list(params);
      setTargets(response.targets);
      setTotal(response.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load targets");
    } finally {
      setLoading(false);
    }
  }, [enabled, search, limit]);

  useEffect(() => {
    if (autoFetch) {
      fetchTargets();
    }
  }, [fetchTargets, autoFetch]);

  const create = useCallback(async (data: Partial<Target>): Promise<Target> => {
    const newTarget = await targetsApi.create(data);
    setTargets((prev) => [...prev, newTarget]);
    setTotal((prev) => prev + 1);
    return newTarget;
  }, []);

  const update = useCallback(
    async (id: string, data: Partial<Target>): Promise<Target> => {
      const updated = await targetsApi.update(id, data);
      setTargets((prev) => prev.map((t) => (t.id === id ? updated : t)));
      return updated;
    },
    [],
  );

  const remove = useCallback(async (id: string): Promise<void> => {
    await targetsApi.archive(id);
    setTargets((prev) => prev.filter((t) => t.id !== id));
    setTotal((prev) => prev - 1);
  }, []);

  const enable = useCallback(async (id: string): Promise<void> => {
    await targetsApi.enable(id);
    setTargets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, enabled: true } : t)),
    );
  }, []);

  const disable = useCallback(async (id: string): Promise<void> => {
    await targetsApi.disable(id);
    setTargets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, enabled: false } : t)),
    );
  }, []);

  return {
    targets,
    total,
    loading,
    error,
    refetch: fetchTargets,
    create,
    update,
    remove,
    enable,
    disable,
  };
}

interface UseTargetResult {
  target: Target | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useTarget(id: string | null): UseTargetResult {
  const [target, setTarget] = useState<Target | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTarget = useCallback(async () => {
    if (!id) {
      setTarget(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await targetsApi.get(id);
      setTarget(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load target");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchTarget();
  }, [fetchTarget]);

  return { target, loading, error, refetch: fetchTarget };
}
