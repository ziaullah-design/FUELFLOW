const CONFIGURED_API_BASE =
  typeof import.meta !== 'undefined'
    ? (import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL
    : undefined;

const DEV_API_BASE = `${CONFIGURED_API_BASE || '/api/v1'}/dev`;

let devAccessToken: string | null = null;
let devRefreshPromise: Promise<boolean> | null = null;
let onDevSessionExpired: (() => void) | null = null;

export function setDevAccessToken(token: string | null): void {
  devAccessToken = token;
}

export function setDevSessionExpiredHandler(handler: (() => void) | null): void {
  onDevSessionExpired = handler;
}

async function tryRefreshDevSession(): Promise<boolean> {
  if (devRefreshPromise) return devRefreshPromise;

  devRefreshPromise = (async () => {
    try {
      const res = await fetch(`${DEV_API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        devAccessToken = null;
        return false;
      }
      const json = (await res.json()) as { success?: boolean; data?: { accessToken?: string } };
      if (json.success && json.data?.accessToken) {
        devAccessToken = json.data.accessToken;
        return true;
      }
      devAccessToken = null;
      return false;
    } catch {
      devAccessToken = null;
      return false;
    } finally {
      devRefreshPromise = null;
    }
  })();

  return devRefreshPromise;
}

export async function restoreDevSession(): Promise<boolean> {
  return tryRefreshDevSession();
}

export async function devRequest<T>(
  path: string,
  options: RequestInit & { skipRefresh?: boolean } = {}
): Promise<T> {
  const { skipRefresh, headers, ...fetchOpts } = options;

  const makeHeaders = (): HeadersInit => ({
    'Content-Type': 'application/json',
    ...(devAccessToken ? { Authorization: `Bearer ${devAccessToken}` } : {}),
    ...(headers || {}),
  });

  let res = await fetch(`${DEV_API_BASE}${path}`, {
    ...fetchOpts,
    credentials: 'include',
    headers: makeHeaders(),
  });

  if (
    res.status === 401 &&
    !skipRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const ok = await tryRefreshDevSession();
    if (ok) {
      res = await fetch(`${DEV_API_BASE}${path}`, {
        ...fetchOpts,
        credentials: 'include',
        headers: makeHeaders(),
      });
    } else {
      onDevSessionExpired?.();
      throw new Error('Developer session expired. Please sign in again.');
    }
  }

  const json = (await res.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };

  if (!res.ok || !json.success) {
    throw new Error(json.error?.message || `Developer API failed (${res.status})`);
  }

  return json.data as T;
}

export interface DevProfile {
  id: string;
  username: string;
  fullName: string;
  email: string;
}

export interface DevDashboardData {
  totalClients: number;
  totalStations: number;
  totalInstallations: number;
  activeInstallations: number;
  inactiveInstallations: number;
  currentSoftwareVersion: string;
  versionsBreakdown: Record<string, number>;
  systemHealth: {
    apiStatus: string;
    databaseConnected: boolean;
    databaseLatencyMs: number;
    uptimeSeconds: number;
    memoryRssMb: number;
  };
  recentErrors: Array<{ id: string; source: string; severity: string; message: string; createdAt: string }>;
  recentBackups: Array<{ id: string; status: string; locationLabel: string; createdAt: string }>;
  recentMaintenance: Array<{
    id: string;
    title: string;
    notes: string;
    performedAt: string;
    developer: { fullName: string };
    installation: { installationCode: string; name: string } | null;
  }>;
}

export const devApi = {
  login: (username: string, password: string) =>
    devRequest<{ accessToken: string; developer: DevProfile }>('/auth/login', {
      method: 'POST',
      skipRefresh: true,
      body: JSON.stringify({ username, password }),
    }),
  me: () => devRequest<DevProfile>('/auth/me'),
  logout: () =>
    devRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      skipRefresh: true,
      body: JSON.stringify({}),
    }),
  dashboard: () => devRequest<DevDashboardData>('/dashboard'),
  stations: () =>
    devRequest<Array<{ id: string; code: string; name: string; city: string | null }>>('/stations'),
  clients: () =>
    devRequest<
      Array<{
        id: string;
        name: string;
        contactName: string;
        contactPhone: string;
        contactEmail: string | null;
        city: string | null;
        status: string;
      }>
    >('/clients'),
  createClient: (payload: {
    name: string;
    contactName: string;
    contactPhone: string;
    contactEmail?: string;
    city?: string;
    notes?: string;
  }) => devRequest('/clients', { method: 'POST', body: JSON.stringify(payload) }),
  installations: () =>
    devRequest<
      Array<{
        id: string;
        clientId: string;
        stationId: string | null;
        installationCode: string;
        name: string;
        currentVersion: string;
        targetVersion: string | null;
        subscriptionStatus: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
        isActive: boolean;
        supportNotes: string | null;
        client: { id: string; name: string; contactName: string; contactPhone: string };
        station: { id: string; code: string; name: string } | null;
        featureFlags: Array<{ id: string; featureKey: string; isEnabled: boolean }>;
      }>
    >('/installations'),
  createInstallation: (payload: {
    clientId: string;
    stationId?: string;
    installationCode: string;
    name: string;
    currentVersion: string;
    subscriptionStatus: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
    supportNotes?: string;
  }) => devRequest('/installations', { method: 'POST', body: JSON.stringify(payload) }),
  updateInstallation: (
    id: string,
    payload: {
      isActive?: boolean;
      subscriptionStatus?: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
      currentVersion?: string;
      targetVersion?: string | null;
      supportNotes?: string | null;
    }
  ) => devRequest(`/installations/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  setFeatureFlag: (installationId: string, featureKey: string, isEnabled: boolean) =>
    devRequest(`/installations/${installationId}/features`, {
      method: 'PUT',
      body: JSON.stringify({ featureKey, isEnabled }),
    }),
  releases: () =>
    devRequest<
      Array<{
        id: string;
        version: string;
        releaseNotes: string;
        isCurrent: boolean;
        publishedAt: string;
      }>
    >('/releases'),
  createRelease: (payload: { version: string; releaseNotes: string; isCurrent?: boolean }) =>
    devRequest('/releases', { method: 'POST', body: JSON.stringify(payload) }),
  errors: () =>
    devRequest<Array<{ id: string; source: string; severity: string; message: string; createdAt: string }>>(
      '/errors'
    ),
  backups: () =>
    devRequest<
      Array<{
        id: string;
        status: 'VERIFIED' | 'FAILED' | 'PENDING';
        sizeBytes: number | null;
        locationLabel: string;
        notes: string | null;
        verifiedAt: string | null;
        createdAt: string;
        installation: { installationCode: string; name: string } | null;
      }>
    >('/backups'),
  createBackup: (payload: {
    installationId?: string;
    status: 'VERIFIED' | 'FAILED' | 'PENDING';
    locationLabel: string;
    notes?: string;
  }) => devRequest('/backups', { method: 'POST', body: JSON.stringify(payload) }),
  maintenance: () =>
    devRequest<
      Array<{
        id: string;
        title: string;
        notes: string;
        performedAt: string;
        developer: { fullName: string };
        installation: { installationCode: string; name: string } | null;
      }>
    >('/maintenance'),
  createMaintenance: (payload: { installationId?: string; title: string; notes: string }) =>
    devRequest('/maintenance', { method: 'POST', body: JSON.stringify(payload) }),
  auditLogs: () =>
    devRequest<
      Array<{
        id: string;
        action: string;
        entityType: string;
        entityId: string;
        details: unknown;
        createdAt: string;
        developer: { username: string; fullName: string };
      }>
    >('/audit-logs'),
};
