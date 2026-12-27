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
  activeClients: number;
  deactivatedClients: number;
  mrrPkr: number;
  pendingInvoices: number;
  overdueInvoices: number;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    details: unknown;
    createdAt: string;
    actorName: string;
  }>;
  totalStations: number;
  totalRegisteredUsers: number;
  pendingClientRequests: number;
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
  latestBackup: {
    id: string;
    status: string;
    fileName?: string | null;
    sizeBytes?: number | null;
    locationLabel: string;
    verifiedAt?: string | null;
    createdAt: string;
  } | null;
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

export async function downloadDevBackup(backupIdOrLatest: string, fallbackName: string): Promise<void> {
  const makeRequest = () =>
    fetch(`${DEV_API_BASE}/backups/${encodeURIComponent(backupIdOrLatest)}/download`, {
      method: 'GET',
      credentials: 'include',
      headers: devAccessToken ? { Authorization: `Bearer ${devAccessToken}` } : {},
    });

  let res = await makeRequest();
  if (res.status === 401) {
    const ok = await tryRefreshDevSession();
    if (ok) {
      res = await makeRequest();
    } else {
      onDevSessionExpired?.();
      throw new Error('Developer session expired. Please sign in again.');
    }
  }

  if (!res.ok) {
    let msg = `Could not download backup (${res.status}).`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) msg = errJson.error.message;
    } catch {
      // ignore non-json
    }
    throw new Error(msg);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackName;

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filenameOrDefault(fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function filenameOrDefault(name: string): string {
  return name || 'download.bin';
}

export async function downloadDevInvoicePdf(invoiceId: string, fallbackName: string): Promise<void> {
  const makeRequest = () =>
    fetch(`${DEV_API_BASE}/invoices/${encodeURIComponent(invoiceId)}/pdf`, {
      method: 'GET',
      credentials: 'include',
      headers: devAccessToken ? { Authorization: `Bearer ${devAccessToken}` } : {},
    });

  let res = await makeRequest();
  if (res.status === 401) {
    const ok = await tryRefreshDevSession();
    if (ok) {
      res = await makeRequest();
    } else {
      onDevSessionExpired?.();
      throw new Error('Developer session expired. Please sign in again.');
    }
  }

  if (!res.ok) {
    throw new Error(`Could not download invoice PDF (${res.status}).`);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackName;

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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
  onboardStation: (payload: {
    clientId: string;
    stationCode: string;
    stationName: string;
    city?: string;
    adminUsername: string;
    adminFullName: string;
    adminPassword: string;
  }) =>
    devRequest<{
      station: { id: string; code: string; name: string };
      adminUser: { id: string; username: string; fullName: string };
    }>('/stations/onboard', { method: 'POST', body: JSON.stringify(payload) }),
  clients: () =>
    devRequest<
      Array<{
        id: string;
        name: string;
        contactName: string;
        contactPhone: string;
        contactEmail: string | null;
        city: string | null;
        notes: string | null;
        status: string;
        createdAt: string;
        installations: Array<{
          id: string;
          installationCode: string;
          name: string;
          isActive: boolean;
          subscriptionStatus: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
          station: { id: string; code: string; name: string; city: string | null; isActive: boolean } | null;
          subscription: {
            id: string;
            status: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
            billingCycle: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
            customMonthlyPricePkr: string | number | null;
            nextBillingDate: string | null;
            currentPeriodEnd: string;
            plan: { code: 'BASIC' | 'STANDARD' | 'PREMIUM'; name: string; monthlyPricePkr: string | number };
          } | null;
          invoices: Array<{
            id: string;
            invoiceNo: string;
            billingMonth: string;
            amountPkr: string | number;
            status: 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'OVERDUE' | 'VOID';
            dueDate: string;
          }>;
        }>;
      }>
    >('/clients'),
  clientDetails: (id: string) =>
    devRequest<{
      id: string;
      name: string;
      contactName: string;
      contactPhone: string;
      contactEmail: string | null;
      city: string | null;
      notes: string | null;
      status: string;
      createdAt: string;
      installations: Array<{
        id: string;
        installationCode: string;
        name: string;
        isActive: boolean;
        subscriptionStatus: string;
        station: {
          id: string;
          code: string;
          name: string;
          city: string | null;
          isActive: boolean;
          _count: { users: number; tanks: number; sales: number; invoices: number };
        } | null;
        subscription: {
          id: string;
          status: string;
          billingCycle: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
          customMonthlyPricePkr: string | number | null;
          billingDay: number;
          dueDays: number;
          reminderDaysBefore: number;
          reminderDaysAfter: number;
          nextBillingDate: string | null;
          currentPeriodStart: string;
          currentPeriodEnd: string;
          plan: { code: string; name: string; monthlyPricePkr: string | number; maxUsers: number };
        } | null;
        invoices: Array<{
          id: string;
          invoiceNo: string;
          billingMonth: string;
          amountPkr: string | number;
          status: string;
          issueDate: string;
          dueDate: string;
          paidAt: string | null;
        }>;
      }>;
    }>(`/clients/${id}`),
  createClient: (payload: {
    name: string;
    contactName: string;
    contactPhone: string;
    contactEmail?: string;
    city?: string;
    notes?: string;
  }) => devRequest('/clients', { method: 'POST', body: JSON.stringify(payload) }),
  updateClient: (
    id: string,
    payload: {
      name?: string;
      contactName?: string;
      contactPhone?: string;
      contactEmail?: string | null;
      city?: string | null;
      notes?: string | null;
    }
  ) => devRequest(`/clients/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deactivateClient: (id: string, reason?: string) =>
    devRequest(`/clients/${id}/deactivate`, { method: 'POST', body: JSON.stringify({ reason }) }),
  reactivateClient: (id: string) =>
    devRequest(`/clients/${id}/reactivate`, { method: 'POST', body: JSON.stringify({}) }),
  deleteClient: (id: string, confirmStationName: string, confirmDelete: boolean) =>
    devRequest<{ deletedClientId: string; deletedClientName: string; financialRecordsPreserved: boolean }>(`/clients/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ confirmStationName, confirmDelete }),
    }),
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
        fileName: string | null;
        uploadsFileName: string | null;
        checksumSha256: string | null;
        includesFiles: boolean;
        sizeBytes: number | null;
        locationLabel: string;
        storageProvider: string;
        offsiteKey: string | null;
        isEncrypted: boolean;
        restoreTestStatus: 'UNTESTED' | 'PASSED' | 'FAILED';
        restoreTestedAt: string | null;
        restoreTestNotes: string | null;
        notes: string | null;
        verifiedAt: string | null;
        createdAt: string;
        installation: { installationCode: string; name: string } | null;
      }>
    >('/backups'),
  backupConfig: () =>
    devRequest<{
      storageProvider: 'LOCAL' | 'S3' | 'R2';
      encryptionEnabled: boolean;
      retentionDays: number;
      retentionCount: number;
      autoBackupEnabled: boolean;
      autoBackupIntervalHours: number;
      offsiteBucketConfigured: boolean;
    }>('/backups/config'),
  runBackup: (payload: { installationId?: string; notes?: string } = {}) =>
    devRequest<{ id: string; fileName: string; sizeBytes: number; status: string }>('/backups/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyBackup: (id: string) =>
    devRequest<{ id: string; status: string; fileName: string }>(`/backups/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  testRestoreBackup: (id: string) =>
    devRequest<{ id: string; restoreTestStatus: string; restoreTestNotes: string | null }>(
      `/backups/${id}/test-restore`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    ),
  runBackupRetentionCleanup: () =>
    devRequest<{ removedFilesCount: number; retentionDays: number; retentionCount: number }>(
      '/backups/retention-cleanup',
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    ),
  restoreBackup: (id: string, confirmPhrase: string) =>
    devRequest<{ restoredFile: string; safetyBackupFile: string; message: string }>(
      `/backups/${id}/restore`,
      {
        method: 'POST',
        body: JSON.stringify({ confirmPhrase }),
      }
    ),
  createBackup: (payload: {
    installationId?: string;
    status: 'VERIFIED' | 'FAILED' | 'PENDING';
    locationLabel: string;
    notes?: string;
  }) => devRequest('/backups', { method: 'POST', body: JSON.stringify(payload) }),
  updateInstallationConfig: (
    installationId: string,
    payload: {
      customExpenseCategories?: string[];
      employeeProfileFields?: {
        showCnic: boolean;
        requireCnic: boolean;
        showShiftPreference: boolean;
      };
      reportOptions?: {
        allowCsvExport: boolean;
        includeAuditSummary: boolean;
        defaultCurrencyLabel: string;
      };
      businessSettings?: {
        stationName?: string;
        city?: string;
        lowStockAlertDefault: number;
        receiptFooter: string;
      };
    }
  ) =>
    devRequest(`/installations/${installationId}/config`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  requests: () =>
    devRequest<
      Array<{
        id: string;
        title: string;
        category: 'FEATURE' | 'SUPPORT' | 'BUG';
        description: string;
        status: 'PENDING' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
        developerNotes: string | null;
        implementedVersion: string | null;
        createdAt: string;
        station: { id: string; code: string; name: string };
        submittedBy: { id: string; fullName: string; username: string };
      }>
    >('/requests'),
  updateRequest: (
    id: string,
    payload: {
      status?: 'PENDING' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
      developerNotes?: string | null;
      implementedVersion?: string | null;
    }
  ) => devRequest(`/requests/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  updates: () =>
    devRequest<{
      installedVersion: string;
      currentRelease: { id: string; version: string; releaseNotes: string; publishedAt: string } | null;
      availableRelease: { id: string; version: string; releaseNotes: string; publishedAt: string } | null;
      releases: Array<{ id: string; version: string; releaseNotes: string; isCurrent: boolean; publishedAt: string }>;
      githubDeploymentConfigured: boolean;
      latestVerifiedBackup: { id: string; fileName: string | null; createdAt: string } | null;
    }>('/updates'),
  checkUpdates: () =>
    devRequest<{
      installedVersion: string;
      availableRelease: { id: string; version: string; releaseNotes: string } | null;
    }>('/updates/check', { method: 'POST', body: JSON.stringify({}) }),
  installUpdate: (payload: { targetVersion: string; installationId?: string }) =>
    devRequest<{ version: string; safetyBackupFile: string; deploymentTriggered: boolean; message: string }>(
      '/updates/install',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  rollbackUpdate: (payload: {
    backupId: string;
    previousVersion: string;
    installationId?: string;
    confirmPhrase: string;
  }) =>
    devRequest<{ restoredFile: string; version: string; message: string }>('/updates/rollback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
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
  plans: () =>
    devRequest<
      Array<{
        id: string;
        code: 'BASIC' | 'STANDARD' | 'PREMIUM';
        name: string;
        description: string;
        monthlyPricePkr: string | number;
        maxUsers: number;
        includedFeatures: string[];
      }>
    >('/plans'),
  subscriptions: () =>
    devRequest<
      Array<{
        id: string;
        installationId: string;
        status: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
        billingCycle: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
        customMonthlyPricePkr: string | number | null;
        billingDay: number;
        dueDays: number;
        reminderDaysBefore: number;
        reminderDaysAfter: number;
        nextBillingDate: string | null;
        currentPeriodStart: string;
        currentPeriodEnd: string;
        graceDays: number;
        autoSuspend: boolean;
        plan: { id: string; code: 'BASIC' | 'STANDARD' | 'PREMIUM'; name: string; monthlyPricePkr: string | number };
        installation: {
          id: string;
          name: string;
          installationCode: string;
          isActive: boolean;
          client: { id: string; name: string; contactName: string; contactPhone: string; contactEmail: string | null };
        };
      }>
    >('/subscriptions'),
  assignPlan: (
    installationId: string,
    payload: {
      planCode: 'BASIC' | 'STANDARD' | 'PREMIUM';
      status?: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
      periodDays?: number;
      graceDays?: number;
      autoSuspend?: boolean;
      customMonthlyPricePkr?: number | null;
      billingCycle?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
    }
  ) =>
    devRequest(`/installations/${installationId}/plan`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateBillingConfig: (
    installationId: string,
    payload: {
      customMonthlyPricePkr?: number | null;
      billingCycle?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
      billingDay?: number;
      dueDays?: number;
      reminderDaysBefore?: number;
      reminderDaysAfter?: number;
      nextBillingDate?: string | null;
      currentPeriodStart?: string;
      autoSuspend?: boolean;
    }
  ) =>
    devRequest(`/installations/${installationId}/billing-config`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  invoices: (filters?: { clientId?: string; month?: string; year?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.clientId) params.set('clientId', filters.clientId);
    if (filters?.month) params.set('month', filters.month);
    if (filters?.year) params.set('year', filters.year);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString();
    return devRequest<
      Array<{
        id: string;
        invoiceNo: string;
        billingMonth: string;
        issueDate: string;
        billingPeriodStart: string | null;
        billingPeriodEnd: string | null;
        amountPkr: string | number;
        creditAdjustmentPkr: string | number;
        dueDate: string;
        paidAt: string | null;
        paymentMethod: string | null;
        paymentReference: string | null;
        notes: string | null;
        voidReason: string | null;
        emailStatus: 'PENDING' | 'SENT' | 'FAILED';
        emailSentAt: string | null;
        emailError: string | null;
        archivedClientName: string | null;
        archivedStationCode: string | null;
        status: 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'OVERDUE' | 'VOID';
        plan: { code: string; name: string };
        installation: {
          id: string;
          name: string;
          installationCode: string;
          client: { id: string; name: string; contactEmail: string | null };
        } | null;
        payments: Array<{
          id: string;
          paymentMethod: string;
          referenceNo: string;
          status: 'PENDING' | 'VERIFIED' | 'REJECTED';
          createdAt: string;
        }>;
      }>
    >(`/invoices${qs ? `?${qs}` : ''}`);
  },
  createInvoice: (payload: {
    installationId: string;
    billingMonth: string;
    dueDays?: number;
    notes?: string;
    amountPkr?: number;
    creditAdjustmentPkr?: number;
  }) => devRequest('/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  updateInvoice: (
    id: string,
    payload: {
      status?: 'UNPAID' | 'PAID' | 'OVERDUE' | 'VOID';
      amountPkr?: number;
      creditAdjustmentPkr?: number;
      dueDate?: string;
      paidAt?: string | null;
      paymentMethod?: string | null;
      paymentReference?: string | null;
      notes?: string | null;
    }
  ) => devRequest(`/invoices/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  voidInvoice: (id: string, reason: string) =>
    devRequest(`/invoices/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
  sendInvoiceEmail: (id: string) =>
    devRequest<{ sent: boolean; messageId?: string; error?: string }>(`/invoices/${id}/send-email`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  billingSettings: () =>
    devRequest<{
      id: string;
      defaultDueDays: number;
      defaultReminderDaysBefore: number;
      defaultReminderDaysAfter: number;
      autoGenerateEnabled: boolean;
      paymentInstructions: string;
      supportEmail: string | null;
      supportPhone: string | null;
    }>('/billing-settings'),
  updateBillingSettings: (payload: {
    defaultDueDays?: number;
    defaultReminderDaysBefore?: number;
    defaultReminderDaysAfter?: number;
    autoGenerateEnabled?: boolean;
    paymentInstructions?: string;
    supportEmail?: string | null;
    supportPhone?: string | null;
  }) => devRequest('/billing-settings', { method: 'PUT', body: JSON.stringify(payload) }),
  runBillingCycle: () =>
    devRequest<{
      generatedCount: number;
      overdueMarkedCount: number;
      emailsSentCount: number;
      emailsFailedCount: number;
      remindersSentCount: number;
    }>('/billing/run-cycle', { method: 'POST', body: JSON.stringify({}) }),
  verifyPayment: (paymentId: string, decision: 'VERIFIED' | 'REJECTED', rejectionReason?: string) =>
    devRequest(`/payments/${paymentId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ decision, rejectionReason }),
    }),
  runExpirySweep: () =>
    devRequest<{ checked: number; markedPastDue: number; suspendedCount: number }>(
      '/subscriptions/sweep',
      { method: 'POST', body: JSON.stringify({}) }
    ),
  revenueReport: () =>
    devRequest<{
      mrrPkr: number;
      totalCollectedPkr: number;
      unpaidPkr: number;
      pendingVerifications: number;
      counts: { active: number; trial: number; pastDue: number; suspended: number };
    }>('/revenue-report'),
};
