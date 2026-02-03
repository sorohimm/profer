import { apiClient } from "../core/axios-instance";
import type {
  APIKeyListResponse,
  CreateAPIKeyResponse,
  Project,
  ProjectListResponse,
} from "./types";

export const projectsApi = {
  list: () => apiClient.get<ProjectListResponse>("/projects"),

  get: (id: string) => apiClient.get<Project>(`/projects/${id}`),

  create: (data: { name: string; slug?: string }) =>
    apiClient.post<Project>("/projects", data),

  update: (id: string, data: { name?: string; slug?: string }) =>
    apiClient.put<Project>(`/projects/${id}`, data),

  delete: (id: string) => apiClient.delete<void>(`/projects/${id}`),

  listAPIKeys: (projectId: string) =>
    apiClient.get<APIKeyListResponse>(`/projects/${projectId}/apikeys`),

  createAPIKey: (projectId: string, data: { name: string }) =>
    apiClient.post<CreateAPIKeyResponse>(
      `/projects/${projectId}/apikeys`,
      data,
    ),

  revokeAPIKey: (projectId: string, keyId: string) =>
    apiClient.post<{ status: string }>(
      `/projects/${projectId}/apikeys/${keyId}/revoke`,
    ),

  deleteAPIKey: (projectId: string, keyId: string) =>
    apiClient.delete<void>(`/projects/${projectId}/apikeys/${keyId}`),

  updateStorageLimit: (projectId: string, limitBytes: number) =>
    apiClient.put<{ status: string }>(`/projects/${projectId}/storage/limit`, {
      limitBytes,
    }),

  clearStorageData: (projectId: string) =>
    apiClient.post<{ status: string }>(`/projects/${projectId}/storage/clear`),
};
