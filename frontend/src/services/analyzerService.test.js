import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSessionMock = vi.fn();
const refreshSessionMock = vi.fn();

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
    },
  },
}));

import { analyzePortfolio, getAnalyzerHistory } from './analyzerService.js';

describe('analyzerService auth retry', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    getSessionMock.mockReset();
    refreshSessionMock.mockReset();
    globalThis.fetch = vi.fn();
  });

  it('throws NO_TOKEN when no session and no local token', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } });
    await expect(getAnalyzerHistory({ limit: 1 })).rejects.toMatchObject({
      status: 401,
      code: 'NO_TOKEN',
    });
  });

  it('refreshes token and retries once on 401', async () => {
    getSessionMock
      .mockResolvedValueOnce({ data: { session: { access_token: 't1' } } })
      .mockResolvedValueOnce({ data: { session: { access_token: 't2' } } });
    refreshSessionMock.mockResolvedValueOnce({});

    globalThis.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Invalid token', code: 'INVALID_TOKEN' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });

    const file = new File(['hello'], 'portfolio.pdf', { type: 'application/pdf' });
    const res = await analyzePortfolio({ profession: 'developer-mern', file });
    expect(res).toEqual({ ok: true });
    expect(refreshSessionMock).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);

    const secondCallInit = globalThis.fetch.mock.calls[1][1];
    expect(secondCallInit.headers.Authorization).toBe('Bearer t2');
  });

  it('throws UNAUTHORIZED when refresh does not yield a new token', async () => {
    getSessionMock.mockResolvedValue({ data: { session: { access_token: 't1' } } });
    refreshSessionMock.mockResolvedValueOnce({});

    globalThis.fetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Token expired', code: 'TOKEN_EXPIRED' }),
    });

    await expect(getAnalyzerHistory({ limit: 1 })).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });
    expect(refreshSessionMock).toHaveBeenCalledTimes(1);
  });

  it('captures requestId from 401 responses when available', async () => {
    getSessionMock
      .mockResolvedValueOnce({ data: { session: { access_token: 't1' } } })
      .mockResolvedValueOnce({ data: { session: { access_token: 't1' } } });
    refreshSessionMock.mockResolvedValueOnce({});

    globalThis.fetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Invalid token', code: 'INVALID_TOKEN' }),
      headers: { get: (k) => (k === 'x-request-id' ? 'rid_abc' : '') },
    });

    await expect(getAnalyzerHistory({ limit: 1 })).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
      requestId: 'rid_abc',
    });
  });

  it('throws NETWORK_ERROR on fetch failure', async () => {
    getSessionMock.mockResolvedValue({ data: { session: { access_token: 't1' } } });
    globalThis.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(getAnalyzerHistory({ limit: 1 })).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });
});
