import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSessionMock = vi.fn();
const refreshSessionMock = vi.fn();
const signOutMock = vi.fn();

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  isSupabaseDisabled: () => false,
  disableSupabase: () => {},
  enableSupabase: () => {},
  isSupabaseNetworkError: () => false,
  supabase: {
    auth: {
      getSession: (...args) => getSessionMock(...args),
      refreshSession: (...args) => refreshSessionMock(...args),
      signOut: (...args) => signOutMock(...args),
    },
  },
}));

import { __resetApiClientForTests, apiRequest } from './apiClient.js';

describe('apiClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    __resetApiClientForTests();
    getSessionMock.mockReset();
    refreshSessionMock.mockReset();
    signOutMock.mockReset();
    globalThis.fetch = vi.fn();
    localStorage.setItem('authRecovery:force', 'on');
  });

  it('retries once after refresh on 401 and replays with new token', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    getSessionMock
      .mockResolvedValueOnce({ data: { session: { access_token: 't1', expires_at: nowSec + 3600 } } })
      .mockResolvedValueOnce({ data: { session: { access_token: 't2', expires_at: nowSec + 3600 } } });
    refreshSessionMock.mockResolvedValueOnce({ data: { session: { access_token: 't2', expires_at: nowSec + 3600 } } });

    globalThis.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Token expired', code: 'TOKEN_EXPIRED' }),
        headers: { get: () => '' },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
        headers: { get: () => '' },
      });

    const res = await apiRequest('/api/analyzer/history?limit=1', { method: 'GET' }, { auth: true });
    expect(res).toEqual({ ok: true });
    expect(refreshSessionMock).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);

    const secondHeaders = globalThis.fetch.mock.calls[1][1].headers;
    expect(secondHeaders.Authorization).toBe('Bearer t2');
  });

  it('coalesces refresh and avoids 401 storms under concurrency', async () => {
    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    getSessionMock.mockResolvedValue({ data: { session: { access_token: 't1', expires_at: nowSec } } });
    refreshSessionMock.mockResolvedValueOnce({ data: { session: { access_token: 't2', expires_at: nowSec + 3600 } } });

    globalThis.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
      headers: { get: () => '' },
    });

    const calls = Array.from({ length: 1000 }, () =>
      apiRequest('/api/analyzer/history?limit=1', { method: 'GET' }, { auth: true })
    );
    const results = await Promise.all(calls);
    expect(results.length).toBe(1000);
    expect(refreshSessionMock).toHaveBeenCalledTimes(1);

    const firstHeaders = globalThis.fetch.mock.calls[0][1].headers;
    expect(firstHeaders.Authorization).toBe('Bearer t2');
  });
});
