import { disableSupabase, isSupabaseConfigured, isSupabaseDisabled, isSupabaseNetworkError, supabase } from '../lib/supabaseClient.js';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const AUTH_WINDOW_MS = 5 * 60 * 1000;
const INVALID_TOKEN_SUSPICIOUS_THRESHOLD = 8;

let sessionCache = { token: '', expiresAtMs: 0 };
let inflightSession = null;
let inflightRefresh = null;
let invalidTokenEvents = [];

const now = () => Date.now();

const stableRandomId = () => {
  try {
    const existing = localStorage.getItem('authRecovery:deviceId');
    if (existing) return existing;
    const v = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `d_${Math.random().toString(16).slice(2)}_${Date.now()}`;
    localStorage.setItem('authRecovery:deviceId', v);
    return v;
  } catch {
    return `d_${Math.random().toString(16).slice(2)}_${Date.now()}`;
  }
};

const hash32 = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const isEnabled = () => {
  const forced = (() => {
    try {
      const v = localStorage.getItem('authRecovery:force');
      if (v === 'on') return 'on';
      if (v === 'off') return 'off';
      return '';
    } catch {
      return '';
    }
  })();
  if (forced === 'on') return true;
  if (forced === 'off') return false;

  const mode = String(import.meta.env.VITE_AUTH_RECOVERY_MODE || 'on').toLowerCase();
  if (mode === 'off') return false;
  if (mode === 'on') return true;

  const percent = Number(import.meta.env.VITE_AUTH_RECOVERY_CANARY_PERCENT || 1);
  const bucket = hash32(stableRandomId()) % 100;
  return bucket < Math.max(0, Math.min(100, percent));
};

const buildRequestId = () => {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `rid_${Math.random().toString(16).slice(2)}_${Date.now()}`;
};

const readPayloadSafe = async (response) => {
  if (!response) return { json: null, text: '' };
  try {
    if (typeof response.json === 'function') return { json: await response.json(), text: '' };
    return { json: null, text: '' };
  } catch (e) {
    void e;
    try {
      if (typeof response.text !== 'function') return { json: null, text: '' };
      const text = await response.text();
      return { json: null, text: String(text || '').slice(0, 800) };
    } catch (err) {
      void err;
      return { json: null, text: '' };
    }
  }
};

const makeError = (message, extra) => {
  const err = new Error(message);
  if (extra && typeof extra === 'object') Object.assign(err, extra);
  return err;
};

const parseErrorResponse = async (response, fallbackMessage) => {
  const requestId = response?.headers?.get?.('x-request-id') || '';
  const { json, text } = await readPayloadSafe(response);
  const payload = json || {};
  const message = payload?.message || (text ? text : '') || response?.statusText || fallbackMessage;
  return makeError(message, {
    status: response?.status,
    code: payload?.code,
    requestId: requestId || undefined,
    responseText: text || undefined,
  });
};

const recordInvalidToken = () => {
  const t = now();
  invalidTokenEvents = [...invalidTokenEvents.filter((x) => t - x <= AUTH_WINDOW_MS), t];
  return invalidTokenEvents.length;
};

const clearLegacyToken = () => {
  try {
    localStorage.removeItem('token');
  } catch (e) {
    void e;
  }
};

const readSupabaseAccessToken = async ({ force } = {}) => {
  if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return '';

  const skewMs = 30 * 1000;
  if (!force && sessionCache.token && sessionCache.expiresAtMs && now() + skewMs < sessionCache.expiresAtMs) {
    return sessionCache.token;
  }

  if (inflightSession) return inflightSession;

  inflightSession = (async () => {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) return '';
      const token = data?.session?.access_token || '';
      const expiresAtSec = Number(data?.session?.expires_at) || 0;
      const expiresAtMs = expiresAtSec ? expiresAtSec * 1000 : 0;
      sessionCache = { token, expiresAtMs };
      if (token) clearLegacyToken();

      if (token && expiresAtMs && now() + skewMs >= expiresAtMs) {
        const next = await refreshSupabaseSession();
        return next || token;
      }

      return token;
    } catch (e) {
      if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
      return '';
    } finally {
      inflightSession = null;
    }
  })();

  return inflightSession;
};

const refreshSupabaseSession = async () => {
  if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return '';
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error) return '';
      const token = data?.session?.access_token || '';
      const expiresAtSec = Number(data?.session?.expires_at) || 0;
      sessionCache = { token, expiresAtMs: expiresAtSec ? expiresAtSec * 1000 : 0 };
      if (token) clearLegacyToken();
      return token;
    } catch (e) {
      if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
      return '';
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
};

const getAuthToken = async ({ forceRefresh } = {}) => {
  if (isSupabaseConfigured && supabase) {
    return await readSupabaseAccessToken({ force: forceRefresh });
  }
  const allowLegacy = String(import.meta.env.VITE_ALLOW_LEGACY_JWT || '').toLowerCase() === 'true';
  if (!allowLegacy) return '';
  return localStorage.getItem('token') || '';
};

const revokeAuthState = async () => {
  sessionCache = { token: '', expiresAtMs: 0 };
  invalidTokenEvents = [];
  clearLegacyToken();
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      void e;
    }
  }
};

export const apiRequest = async (path, init = {}, { auth = true } = {}) => {
  const enabled = isEnabled();
  const url = `${BASE}${path}`;

  const requestId = buildRequestId();
  const baseHeaders = { ...(init?.headers || {}), 'x-request-id': requestId };

  const doFetch = async (token) => {
    const headers = auth ? { ...baseHeaders, Authorization: `Bearer ${token || ''}` } : baseHeaders;
    try {
      return await fetch(url, { ...init, headers });
    } catch (e) {
      throw makeError('Backend not reachable', { code: 'NETWORK_ERROR', cause: e, requestId });
    }
  };

  if (!auth) {
    const res = await doFetch('');
    if (!res.ok) throw await parseErrorResponse(res, 'Request failed');
    const { json } = await readPayloadSafe(res);
    return json;
  }

  if (!enabled) {
    const token = await getAuthToken({ forceRefresh: false });
    if (!token) throw makeError('No token', { status: 401, code: 'NO_TOKEN', requestId });
    const res = await doFetch(token);
    if (!res.ok) throw await parseErrorResponse(res, 'Request failed');
    const { json } = await readPayloadSafe(res);
    return json;
  }

  if (inflightRefresh) await inflightRefresh;

  const token1 = await getAuthToken({ forceRefresh: false });
  if (!token1) throw makeError('No token', { status: 401, code: 'NO_TOKEN', requestId });

  let res = await doFetch(token1);
  if (res.status !== 401 && res.status !== 403) {
    if (!res.ok) throw await parseErrorResponse(res, 'Request failed');
    const { json } = await readPayloadSafe(res);
    return json;
  }

  const firstErr = await parseErrorResponse(res, res.status === 403 ? 'Forbidden' : 'Unauthorized');
  const code1 = firstErr?.code || '';
  if (res.status === 403) throw firstErr;

  const canRefresh = Boolean(isSupabaseConfigured && supabase && !isSupabaseDisabled());
  if (!canRefresh) throw firstErr;

  await refreshSupabaseSession();

  const token2 = await getAuthToken({ forceRefresh: true });
  if (!token2 || token2 === token1) {
    if (code1 === 'TOKEN_EXPIRED') await revokeAuthState();
    if (code1 === 'INVALID_TOKEN') {
      const n = recordInvalidToken();
      if (n >= INVALID_TOKEN_SUSPICIOUS_THRESHOLD) await revokeAuthState();
    }
    throw firstErr?.code ? firstErr : makeError('Unauthorized', { status: 401, code: 'UNAUTHORIZED', requestId });
  }

  res = await doFetch(token2);
  if (res.status === 401) {
    const err = await parseErrorResponse(res, 'Unauthorized');
    if (err?.code === 'TOKEN_EXPIRED') await revokeAuthState();
    if (err?.code === 'INVALID_TOKEN') {
      const n = recordInvalidToken();
      if (n >= INVALID_TOKEN_SUSPICIOUS_THRESHOLD) await revokeAuthState();
    }
    throw err;
  }
  if (!res.ok) throw await parseErrorResponse(res, 'Request failed');
  const { json } = await readPayloadSafe(res);
  return json;
};

export const __resetApiClientForTests = () => {
  sessionCache = { token: '', expiresAtMs: 0 };
  inflightSession = null;
  inflightRefresh = null;
  invalidTokenEvents = [];
};
