import { apiClient } from "../core/axios-instance";
import type {
  DashboardSettings,
  DashboardSettingsUpdateRequest,
} from "./types";

export const dashboardSettingsApi = {
  get: (targetId: string) =>
    apiClient.get<DashboardSettings>(`/targets/${targetId}/dashboard-settings`),

  update: (targetId: string, data: DashboardSettingsUpdateRequest) =>
    apiClient.put<DashboardSettings>(
      `/targets/${targetId}/dashboard-settings`,
      data,
    ),

  delete: (targetId: string) =>
    apiClient.delete<{ status: string }>(
      `/targets/${targetId}/dashboard-settings`,
    ),
};
