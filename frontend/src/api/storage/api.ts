import { apiClient } from "../core/axios-instance";
import type { StorageInfoResponse } from "./types";

export const storageApi = {
  getInfo: () => apiClient.get<StorageInfoResponse>("/storage"),

  updateAccountLimit: (limitBytes: number) =>
    apiClient.put<{ status: string }>("/storage/limit", { limitBytes }),
};
