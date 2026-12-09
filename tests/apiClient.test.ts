import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  apiRequest,
  getAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from '../src/api/client.ts';

test('apiRequest attaches in-memory access token and refreshes automatically on 401', async () => {
  setAccessToken('old-token');
  let callCount = 0;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    callCount += 1;
    const url = String(input);
    const headers = init?.headers as Record<string, string>;

    if (url.endsWith('/auth/refresh')) {
      assert.equal(init?.credentials, 'include');
      return new Response(
        JSON.stringify({ success: true, data: { accessToken: 'new-token' } }),
        { status: 200 }
      );
    }

    if (callCount === 1) {
      assert.equal(headers.Authorization, 'Bearer old-token');
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_TOKEN', message: 'Expired' } }),
        { status: 401 }
      );
    }

    assert.equal(headers.Authorization, 'Bearer new-token');
    return new Response(
      JSON.stringify({ success: true, data: { ok: true } }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const data = await apiRequest<{ ok: boolean }>('/station');
    assert.deepEqual(data, { ok: true });
    assert.equal(getAccessToken(), 'new-token');
    assert.equal(callCount, 3);
  } finally {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
  }
});

test('apiRequest invokes sessionExpiredHandler when refresh fails on 401', async () => {
  setAccessToken('expired-token');
  let expiredTriggered = false;
  setSessionExpiredHandler(() => {
    expiredTriggered = true;
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Denied' } }),
      { status: 401 }
    )) as typeof fetch;

  try {
    await assert.rejects(
      () => apiRequest('/station'),
      (err: unknown) => err instanceof ApiError && err.status === 401 && err.code === 'SESSION_EXPIRED'
    );
    assert.equal(expiredTriggered, true);
    assert.equal(getAccessToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    setSessionExpiredHandler(null);
    setAccessToken(null);
  }
});

test('apiRequest surfaces 403 FORBIDDEN errors cleanly without triggering refresh', async () => {
  setAccessToken('cashier-token');
  let refreshCalled = false;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/auth/refresh')) {
      refreshCalled = true;
    }
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Insufficient permissions for this action.' },
      }),
      { status: 403 }
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => apiRequest('/users'),
      (err: unknown) => err instanceof ApiError && err.status === 403 && err.code === 'FORBIDDEN'
    );
    assert.equal(refreshCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
  }
});
