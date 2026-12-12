import { auth } from '../config/firebase';
import { APP_CONFIG } from '../config/env';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message?: string, public extra?: Record<string, unknown>) {
    super(message ?? code);
    this.name = 'ApiError';
  }

  /** Field issues of a 422 content_invalid response as [field, code] pairs. */
  get issues(): [string, string][] {
    const v = this.extra?.issues;
    return Array.isArray(v) ? (v as [string, string][]) : [];
  }
}

type ApiInit = RequestInit & { timeoutMs?: number; auth?: boolean };

/**
 * Fetch wrapper for the FastAPI backend. `path` starts with '/', e.g. '/api/layout' (dev mock)
 * or '/v1/me'. Adds the Firebase ID token when a user is signed in.
 */
export async function apiFetch<T = unknown>(path: string, init: ApiInit = {}): Promise<T> {
  const { timeoutMs = 8000, auth: useAuth = true, headers, ...rest } = init;
  const hdrs: Record<string, string> = { ...((headers as Record<string, string>) || {}) };

  const user = useAuth ? auth?.currentUser : null;
  if (user) {
    hdrs.Authorization = `Bearer ${await user.getIdToken()}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${APP_CONFIG.BACKEND_URL}${path}`, { ...rest, headers: hdrs, signal: controller.signal });
  } catch (err: any) {
    throw err?.name === 'AbortError' ? new ApiError(0, 'timeout') : new ApiError(0, 'network', err?.message);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let code = 'http_error';
    let extra: Record<string, unknown> | undefined;
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') code = body.detail;
      if (body && typeof body === 'object') {
        const { detail: _detail, ...rest } = body as Record<string, unknown>;
        if (Object.keys(rest).length) extra = rest;
      }
    } catch {
      // keep default code
    }
    throw new ApiError(res.status, code, undefined, extra);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
