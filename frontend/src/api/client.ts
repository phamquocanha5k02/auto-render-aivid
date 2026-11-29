import type { components } from "@/api/types";
import { clearAuthSession, getAccessToken } from "@/lib/auth-storage";

export type ErrorResponse = components["schemas"]["ErrorResponse"];

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    retryAfterSeconds?: number | null;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.retryAfterSeconds = params.retryAfterSeconds ?? null;
  }
}

type UnauthorizedListener = () => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onSessionUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifySessionUnauthorized(): void {
  clearAuthSession();
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:8000";
  const normalized = raw.endsWith("/") ? raw.slice(0, -1) : raw;
  return `${normalized}/api/v1`;
}

function parseRetryAfterHeader(headers: Headers): number | null {
  const raw = headers.get("Retry-After");
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isErrorResponseShape(value: unknown): value is ErrorResponse {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }
  const errObj = value.error;
  return (
    typeof errObj === "object" &&
    errObj !== null &&
    "code" in errObj &&
    "message" in errObj &&
    typeof errObj.code === "string" &&
    typeof errObj.message === "string"
  );
}

export async function parseApiError(response: Response): Promise<ApiClientError> {
  const retryAfterSeconds = parseRetryAfterHeader(response.headers);
  let code = response.status >= 500 ? "internal_error" : "unexpected_error";
  let message = "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";

  try {
    const data: unknown = await response.json();
    if (isErrorResponseShape(data)) {
      code = data.error.code;
      message = data.error.message;
    }
  } catch {
    // Non-JSON error body; keep safe default code/message.
  }

  if (response.status === 401 && code === "unauthorized") {
    notifySessionUnauthorized();
  }

  return new ApiClientError({
    status: response.status,
    code,
    message,
    retryAfterSeconds,
  });
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  auth?: boolean;
  idempotencyKey?: string;
  query?: Record<string, string | number | undefined | null>;
  fetchImpl?: typeof fetch;
}

export async function apiRequest<TResponse>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<TResponse> {
  const {
    body,
    auth = true,
    idempotencyKey,
    query,
    headers: customHeaders,
    fetchImpl = fetch,
    ...restInit
  } = options;

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${getApiBaseUrl()}${normalizedPath}`);

  if (query) {
    for (const [key, val] of Object.entries(query)) {
      if (val !== undefined && val !== null && val !== "") {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const headers = new Headers(customHeaders);
  headers.set("Accept", "application/json");

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (auth) {
    const token = getAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }

  let response: Response;
  try {
    response = await fetchImpl(url.toString(), {
      ...restInit,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "network_error",
      message: "Không thể kết nối tới máy chủ. Kiểm tra mạng và thử lại.",
    });
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return (await response.json()) as TResponse;
}
