export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryAccessToken: string | null = null;
let refreshHandler: (() => Promise<string | null>) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function registerRefreshHandler(handler: () => Promise<string | null>): void {
  refreshHandler = handler;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  retryOn401?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuth = false, retryOn401 = true, headers: customHeaders, ...rest } = options;

  const headers: Record<string, string> = {
    'X-Requested-With': 'RoboTrust',
    ...(customHeaders as Record<string, string> | undefined),
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth && inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  const response = await fetch(path, {
    ...rest,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && !skipAuth && retryOn401 && refreshHandler) {
    if (!refreshPromise) {
      refreshPromise = refreshHandler().finally(() => {
        refreshPromise = null;
      });
    }
    const newToken = await refreshPromise;
    if (newToken) {
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
  }

  const text = await response.text();
  let parsed: { success?: boolean; data?: T; error?: { code?: string; message?: string; details?: unknown } } = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ApiClientError('Malformed server response', response.status, 'PARSE_ERROR');
    }
  }

  if (!response.ok || parsed.success === false) {
    throw new ApiClientError(
      parsed.error?.message || `Request failed with status ${response.status}`,
      response.status,
      parsed.error?.code || 'API_ERROR',
      parsed.error?.details
    );
  }

  return parsed.data as T;
}
