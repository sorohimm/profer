import type { AxiosError } from "axios";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isValidationError(): boolean {
    return this.status === 422;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }
}

export function transformAxiosError(
  error: AxiosError<{ message?: string; code?: string }>,
): ApiError {
  if (error.response) {
    const data = error.response.data;
    return new ApiError(
      data?.message || `HTTP ${error.response.status}`,
      error.response.status,
      data?.code,
      data,
    );
  }
  return new ApiError(error.message || "Network error", 0);
}
