import axios from "axios";
import type { AxiosError, AxiosRequestConfig } from "axios";
import { transformAxiosError } from "./errors";

export interface ApiClient {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
  delete<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
}

function createInstance(baseURL: string) {
  const instance = axios.create({
    baseURL,
    headers: { "Content-Type": "application/json" },
  });

  instance.interceptors.response.use((response) => {
    if (response.status === 204) {
      response.data = {};
    }
    return response;
  });

  instance.interceptors.response.use(
    (response) => response,
    (error: AxiosError) =>
      Promise.reject(
        transformAxiosError(
          error as AxiosError<{ message?: string; code?: string }>,
        ),
      ),
  );

  return instance;
}

function wrap(instance: ReturnType<typeof axios.create>): ApiClient {
  return {
    get: <T>(url: string, config?: AxiosRequestConfig) =>
      instance.get<T>(url, config).then((r) => r.data),
    post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
      instance.post<T>(url, data, config).then((r) => r.data),
    put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
      instance.put<T>(url, data, config).then((r) => r.data),
    delete: <T>(url: string, config?: AxiosRequestConfig) =>
      instance.delete<T>(url, config).then((r) => r.data),
  };
}

export const apiClient = wrap(createInstance("/api/v1"));
