export interface Project {
  id: string;
  name: string;
  slug: string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectListResponse {
  projects: Project[];
}

export interface APIKey {
  id: string;
  projectId: string;
  name: string;
  plainKey?: string;
  keyPrefix: string;
  lastUsedAt?: string;
  createdAt: string;
  isRevoked: boolean;
}

export interface APIKeyListResponse {
  apiKeys: APIKey[];
}

export interface CreateAPIKeyResponse {
  id: string;
  name: string;
  plainKey: string;
  keyPrefix: string;
}
