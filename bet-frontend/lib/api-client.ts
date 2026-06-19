/**
 * API client for backend.
 * - Browser: NEXT_PUBLIC_API_URL (optional). Empty = same-origin `/api/v1/...` (Next rewrites to backend in dev; nginx in prod).
 * - Do not set NEXT_PUBLIC_API_URL=/api — that duplicates the `/api` in `/api/v1`.
 * - Server (SSR): INTERNAL_API_URL when the public URL is empty or relative (e.g. http://backend:8000 in Docker).
 */

const trimTrailingSlash = (url: string) => url.replace(/\/$/, '');

const getBaseUrl = (): string => {
  let publicBase = trimTrailingSlash(process.env.NEXT_PUBLIC_API_URL ?? '');
  if (publicBase === '/api') {
    publicBase = '';
  }

  if (globalThis.window !== undefined) {
    return publicBase;
  }

  const internal = process.env.INTERNAL_API_URL?.trim();
  if (internal) {
    return trimTrailingSlash(internal);
  }

  if (publicBase.startsWith('http://') || publicBase.startsWith('https://')) {
    return publicBase;
  }

  return 'http://localhost:8000';
};

const API_PREFIX = '/api/v1';

export type ApiOptions = {
  token?: string | null;
};

function getDetailMessage(detail: unknown): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const first = detail[0];
    if (first && typeof first === 'object' && 'msg' in first) return String((first as { msg: string }).msg);
  }
  if (typeof detail === 'object' && detail !== null && 'detail' in detail) {
    return String((detail as { detail: unknown }).detail);
  }
  return 'Request failed';
}

export async function apiRequest<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  options: ApiOptions = {}
): Promise<T> {
  let fullPath: string;
  if (path.startsWith(API_PREFIX)) {
    fullPath = path;
  } else if (path.startsWith('/')) {
    fullPath = `${API_PREFIX}${path}`;
  } else {
    fullPath = `${API_PREFIX}/${path}`;
  }
  const base = getBaseUrl().replace(/\/$/, '');
  const url = `${base}${fullPath}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const init: RequestInit = {
    method,
    headers,
    cache: 'no-store', // Always get fresh data (e.g. cab slots list after assign)
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = getDetailMessage(data.detail ?? data) || res.statusText;
    const err = new Error(message) as Error & { status?: number; detail?: unknown };
    err.status = res.status;
    err.detail = data.detail;
    throw err;
  }
  return data as T;
}

export const api = {
  get: <T = unknown>(path: string, options?: ApiOptions) =>
    apiRequest<T>('GET', path, undefined, options),
  post: <T = unknown>(path: string, body?: unknown, options?: ApiOptions) =>
    apiRequest<T>('POST', path, body, options),
  put: <T = unknown>(path: string, body?: unknown, options?: ApiOptions) =>
    apiRequest<T>('PUT', path, body, options),
  delete: <T = unknown>(path: string, options?: ApiOptions) =>
    apiRequest<T>('DELETE', path, undefined, options),
  /** DELETE with JSON body (e.g. admin delete endpoints). */
  deleteWithBody: <T = unknown>(path: string, body: unknown, options?: ApiOptions) =>
    apiRequest<T>('DELETE', path, body, options),
};

export const getApiBaseUrl = getBaseUrl;
