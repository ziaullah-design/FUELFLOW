import { generateDemoCsv, handleDemoApiRequest, resetDemoState } from './demoBackend.ts';

const VITE_ENV =
  typeof import.meta !== 'undefined'
    ? (import.meta as { env?: Record<string, string> }).env
    : undefined;

const CONFIGURED_API_BASE = VITE_ENV?.VITE_API_BASE_URL;
const CONFIGURED_APP_ENV = VITE_ENV?.VITE_APP_ENV || 'development';

const API_BASE = CONFIGURED_API_BASE || '/api/v1';

export function getAppEnvironment(): string {
  return CONFIGURED_APP_ENV;
}

export function isStagingEnvironment(): boolean {
  return CONFIGURED_APP_ENV === 'staging';
}

export function isStaticPreviewWithoutBackend(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.endsWith('github.io') && !CONFIGURED_API_BASE;
}

let demoModeEnabled = false;

export function isDemoMode(): boolean {
  return demoModeEnabled;
}

export function enableDemoMode(): void {
  demoModeEnabled = true;
  resetDemoState();
}

export function disableDemoMode(): void {
  demoModeEnabled = false;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

async function tryRefreshSession(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        inMemoryAccessToken = null;
        return false;
      }
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken?: string };
      };
      if (json.success && json.data?.accessToken) {
        inMemoryAccessToken = json.data.accessToken;
        return true;
      }
      inMemoryAccessToken = null;
      return false;
    } catch {
      inMemoryAccessToken = null;
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function restoreSession(): Promise<boolean> {
  return tryRefreshSession();
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  if (demoModeEnabled) {
    return handleDemoApiRequest<T>(path, options);
  }

  const { skipAuthRefresh, headers, ...fetchOpts } = options;

  const buildHeaders = (): HeadersInit => ({
    'Content-Type': 'application/json',
    ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
    ...(headers || {}),
  });

  let res = await fetch(`${API_BASE}${path}`, {
    ...fetchOpts,
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (
    res.status === 401 &&
    !skipAuthRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      res = await fetch(`${API_BASE}${path}`, {
        ...fetchOpts,
        credentials: 'include',
        headers: buildHeaders(),
      });
    } else {
      sessionExpiredHandler?.();
      throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
    }
  }

  const text = await res.text();
  let parsed: {
    success?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: unknown };
  } = {};

  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      if (isStaticPreviewWithoutBackend()) {
        throw new ApiError(
          'Backend API is unavailable on static GitHub Pages hosting.',
          503,
          'BACKEND_UNAVAILABLE'
        );
      }
      throw new ApiError('Invalid server response.', res.status, 'INVALID_RESPONSE');
    }
  }

  if (!res.ok || !parsed.success) {
    throw new ApiError(
      parsed.error?.message || `Request failed (${res.status})`,
      res.status,
      parsed.error?.code || 'API_ERROR',
      parsed.error?.details
    );
  }

  return parsed.data as T;
}

export async function downloadAuthenticatedCsv(path: string, filename: string): Promise<void> {
  if (demoModeEnabled) {
    const csvText = generateDemoCsv(path);
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }

  const makeRequest = () =>
    fetch(`${API_BASE}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {},
    });

  let res = await makeRequest();
  if (res.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      res = await makeRequest();
    } else {
      sessionExpiredHandler?.();
      throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
    }
  }

  if (!res.ok) {
    throw new ApiError(`Failed to export CSV (${res.status})`, res.status, 'EXPORT_FAILED');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadAuthenticatedPdf(path: string, filename: string): Promise<void> {
  if (demoModeEnabled) {
    throw new ApiError('PDF invoice download requires the live backend server.', 400, 'DEMO_UNSUPPORTED');
  }

  const makeRequest = () =>
    fetch(`${API_BASE}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {},
    });

  let res = await makeRequest();
  if (res.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      res = await makeRequest();
    } else {
      sessionExpiredHandler?.();
      throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
    }
  }

  if (!res.ok) {
    throw new ApiError(`Failed to download PDF (${res.status})`, res.status, 'PDF_DOWNLOAD_FAILED');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
