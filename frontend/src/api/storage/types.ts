export interface AccountStorage {
  totalStorageLimitBytes: number;
  totalStorageUsedBytes: number;
  usagePercent: number;
}

export interface ProjectStorage {
  id: string;
  name: string;
  slug: string;
  storageUsedBytes: number;
  storageLimitBytes: number;
}

export interface StorageInfoResponse {
  account: AccountStorage;
  topProjects: ProjectStorage[];
}
