import { apiClient } from "../core/axios-instance";
import { buildQuery } from "../core/query";
import type {
  ComparisonResult,
  ConnectionTestResult,
  ChartDataResponse,
  FlameGraphResponse,
  Profile,
  ProfileListParams,
  ProfileListResponse,
  SuggestionsResponse,
  Target,
  TargetListParams,
  TargetListResponse,
} from "./types";

export const targetsApi = {
  list: (params?: TargetListParams) => {
    if (!params) return apiClient.get<TargetListResponse>("/targets");
    const { status, labels, ...rest } = params;
    return apiClient.get<TargetListResponse>(
      "/targets" +
        buildQuery({
          ...rest,
          status: status && status !== "all" ? status : undefined,
          labels: labels && Object.keys(labels).length > 0 ? labels : undefined,
        }),
    );
  },

  get: (id: string) => apiClient.get<Target>(`/targets/${id}`),

  create: (data: Partial<Target>) => apiClient.post<Target>("/targets", data),

  update: (id: string, data: Partial<Target>) =>
    apiClient.put<Target>(`/targets/${id}`, data),

  archive: (id: string) =>
    apiClient.post<{ status: string }>(`/targets/${id}/archive`),

  unarchive: (id: string) =>
    apiClient.post<{ status: string }>(`/targets/${id}/unarchive`),

  enable: (id: string) =>
    apiClient.post<{ status: string }>(`/targets/${id}/enable`),

  disable: (id: string) =>
    apiClient.post<{ status: string }>(`/targets/${id}/disable`),

  testConnection: (id: string) =>
    apiClient.post<ConnectionTestResult>(`/targets/${id}/test`),

  testURL: (params: {
    url: string;
    headers?: Record<string, string>;
    insecureSkipVerify?: boolean;
  }) => apiClient.post<ConnectionTestResult>("/targets/test-url", params),

  suggestNames: (params: { q: string; projectId?: string; limit?: number }) =>
    apiClient.get<SuggestionsResponse>(
      "/targets/suggestions/names" + buildQuery(params),
    ),

  suggestLabels: (params: {
    q: string;
    type: "key" | "value";
    key?: string;
    projectId?: string;
    limit?: number;
  }) =>
    apiClient.get<SuggestionsResponse>(
      "/targets/suggestions/labels" + buildQuery(params),
    ),
};

export const profilesApi = {
  list: (params?: ProfileListParams) =>
    apiClient.get<ProfileListResponse>(
      "/profiles" + buildQuery(params as Record<string, unknown>),
    ),

  getChartData: (
    targetId: string,
    startTime?: string,
    endTime?: string,
    maxPoints?: number,
  ) =>
    apiClient.get<ChartDataResponse>(
      "/profiles/chart" +
        buildQuery({
          targetId,
          startTime,
          endTime,
          maxPoints,
        }),
    ),

  get: (id: string) => apiClient.get<Profile>(`/profiles/${id}`),

  collect: (data: {
    targetId: string;
    profileType: string;
    duration?: string;
  }) => apiClient.post<Profile>("/profiles/collect", data),

  delete: (id: string) => apiClient.delete<void>(`/profiles/${id}`),

  getFlameGraph: (id: string, sampleType?: string) => {
    const params = sampleType
      ? `?sampleType=${encodeURIComponent(sampleType)}`
      : "";
    return apiClient.get<FlameGraphResponse>(
      `/profiles/${id}/flamegraph${params}`,
    );
  },

  compare: (
    baseId: string,
    targetId: string,
    sampleType?: string,
    threshold?: number,
  ) =>
    apiClient.post<ComparisonResult>("/profiles/compare", {
      baseId,
      targetId,
      sampleType,
      threshold,
    }),

  getDiffFlameGraph: (
    baseId: string,
    targetId: string,
    sampleType?: string,
  ) => {
    const params = new URLSearchParams({ baseId, targetId });
    if (sampleType) params.set("sampleType", sampleType);
    return apiClient.get<FlameGraphResponse>(
      `/profiles/compare/flamegraph?${params}`,
    );
  },

  getDownloadUrl: (id: string) => `/api/v1/profiles/${id}/data`,
};
