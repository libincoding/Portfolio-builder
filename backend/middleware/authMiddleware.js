import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import https from 'https';

const AUTH_ALERT_WINDOW_MS = 5 * 60 * 1000;
const AUTH_ALERT_THRESHOLD = 25;
const AUTH_RATE_THRESHOLD = 0.001;
const AUTH_RATE_MIN_ATTEMPTS = 1000;
const authFailureBuckets = new Map();
const authRouteAttempts = new Map();
const authRouteFailures = new Map();

const getRouteKey = (req) => {
  const method = String(req.method || '');
  const base = String(req.baseUrl || '');
  const path = String(req.path || req.url || '');
  return `${method}:${base}${path}`;
};

const pruneWindow = (times, now) => {
  if (!Array.isArray(times) || !times.length) return [];
  return times.filter((t) => now - t <= AUTH_ALERT_WINDOW_MS);
};

const recordAuthAttempt = (req) => {
  const key = getRouteKey(req);
  const now = Date.now();
  const existing = authRouteAttempts.get(key) || [];
  const next = [...pruneWindow(existing, now), now];
  authRouteAttempts.set(key, next);
};

const recordAuthFailure = (req, code) => {
  const key = `${String(code || 'UNKNOWN')}:${String(req.method || '')}:${String(req.originalUrl || req.url || '')}`;
  const now = Date.now();
  const existing = authFailureBuckets.get(key) || [];
  const next = [...pruneWindow(existing, now), now];
  authFailureBuckets.set(key, next);
  if (next.length === AUTH_ALERT_THRESHOLD) {
    console.error('[alert][auth] high 401 rate', { key, count: next.length, windowMs: AUTH_ALERT_WINDOW_MS });
  }

  const routeKey = getRouteKey(req);
  const routeExisting = authRouteFailures.get(routeKey) || {};
  const bucket = routeExisting[String(code || 'UNKNOWN')] || [];
  const bucketNext = [...pruneWindow(bucket, now), now];
  const updated = { ...routeExisting, [String(code || 'UNKNOWN')]: bucketNext };
  authRouteFailures.set(routeKey, updated);

  const attempts = pruneWindow(authRouteAttempts.get(routeKey) || [], now).length;
  const failures = Object.values(updated).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
  if (attempts >= AUTH_RATE_MIN_ATTEMPTS && failures / attempts >= AUTH_RATE_THRESHOLD) {
    console.error('[alert][auth] error rate exceeded', {
      routeKey,
      failures,
      attempts,
      rate: failures / attempts,
      windowMs: AUTH_ALERT_WINDOW_MS,
    });
  }
};

const respond401 = (req, res, message, code) => {
  const requestId = typeof req.requestId === 'string' && req.requestId.trim() ? req.requestId.trim() : undefined;
  recordAuthFailure(req, code);
  console.warn('[auth] 401', { requestId, code, path: req.originalUrl || req.url });
  const payload = { message, code };
  if (requestId) payload.requestId = requestId;
  return res.status(401).json(payload);
};

const getBearer = (req) => {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
};

const getSupabaseConfig = () => {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return { url, key, ok: Boolean(url && key) };
};

const isInsecureSupabaseDecodeEnabled = () => {
  const raw = String(process.env.ALLOW_INSECURE_SUPABASE_DECODE || '').trim().toLowerCase();
  if (raw === 'false' || raw === '0' || raw === 'off') return false;
  if (raw === 'true' || raw === '1' || raw === 'on') return String(process.env.NODE_ENV || '').trim() !== 'production';
  return String(process.env.NODE_ENV || '').trim() !== 'production';
};

const httpsJson = (url, { headers } = {}) =>
  new Promise((resolve, reject) => {
    const req = https.request(
      url,
      { method: 'GET', headers: headers || {} },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          const status = Number(res.statusCode || 0);
          const ok = status >= 200 && status < 300;
          try {
            const data = JSON.parse(raw || '{}');
            resolve({ ok, status, data });
          } catch (e) {
            resolve({ ok, status, data: null });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });

const getSupabaseUser = async (token) => {
  const { url, key, ok } = getSupabaseConfig();
  if (!ok) return { ok: false, user: null, code: 'SUPABASE_NOT_CONFIGURED' };
  try {
    const endpoint = `${url.replace(/\/+$/, '')}/auth/v1/user`;
    const headers = { Authorization: `Bearer ${token}`, apikey: key };
    const fetchFn = globalThis.fetch;
    if (typeof fetchFn === 'function') {
      const res = await fetchFn(endpoint, { headers });
      if (!res.ok) {
        let body = null;
        try {
          body = await res.json();
        } catch (e) {
          void e;
          body = null;
        }
        const desc = String(body?.error_description || body?.msg || body?.message || '').toLowerCase();
        const expired = res.status === 401 && (desc.includes('expired') || desc.includes('jwt expired'));
        return { ok: false, user: null, code: expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN' };
      }
      const data = await res.json();
      return { ok: true, user: data || null, code: 'OK' };
    }

    const { ok: ok2, status, data } = await httpsJson(endpoint, { headers });
    if (!ok2) {
      const desc = String(data?.error_description || data?.msg || data?.message || '').toLowerCase();
      const expired = status === 401 && (desc.includes('expired') || desc.includes('jwt expired'));
      return { ok: false, user: null, code: expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN' };
    }
    return { ok: true, user: data || null, code: 'OK' };
  } catch (e) {
    void e;
    return { ok: false, user: null, code: 'AUTH_UNAVAILABLE' };
  }
};

export const protect = (req, res, next) => {
  recordAuthAttempt(req);
  const token = getBearer(req);
  if (!token) return respond401(req, res, 'No token', 'NO_TOKEN');
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    return next();
  } catch (e) {
    const isExpired = e?.name === 'TokenExpiredError';
    if (isExpired) return respond401(req, res, 'Token expired', 'TOKEN_EXPIRED');
    // Fall back to Supabase access token if provided.
    (async () => {
      try {
        const supaRes = await getSupabaseUser(token);
        if (!supaRes?.ok) {
          const code = supaRes?.code || 'INVALID_TOKEN';

          if (code === 'AUTH_UNAVAILABLE' && isInsecureSupabaseDecodeEnabled()) {
            const decoded = jwt.decode(token) || null;
            const email = String(decoded?.email || '').trim().toLowerCase();
            if (email) {
              let user = await User.findOne({ email });
              if (!user) {
                const name =
                  decoded?.user_metadata?.name ||
                  decoded?.user_metadata?.full_name ||
                  (email.includes('@') ? email.split('@')[0] : '') ||
                  'User';
                user = await User.create({ name, email, authProviders: ['google'] });
              }
              req.userId = user._id.toString();
              return next();
            }
          }

          const message =
            code === 'SUPABASE_NOT_CONFIGURED'
              ? 'Auth not configured'
              : code === 'AUTH_UNAVAILABLE'
                ? 'Auth unavailable'
                : code === 'TOKEN_EXPIRED'
                  ? 'Token expired'
                  : 'Invalid token';
          return respond401(req, res, message, code);
        }
        const supaUser = supaRes.user;
        if (!supaUser?.email) return respond401(req, res, 'Invalid token', 'INVALID_TOKEN');
        const email = String(supaUser.email).trim().toLowerCase();
        const name =
          supaUser.user_metadata?.name ||
          supaUser.user_metadata?.full_name ||
          supaUser.identities?.[0]?.identity_data?.name ||
          email.split('@')[0] ||
          'User';

        let user = await User.findOne({ email });
        if (!user) {
          user = await User.create({
            name,
            email,
            authProviders: ['google'],
            picture: supaUser.user_metadata?.avatar_url || supaUser.user_metadata?.picture || '',
          });
        }
        req.userId = user._id.toString();
        next();
      } catch {
        respond401(req, res, 'Invalid token', 'INVALID_TOKEN');
      }
    })();
  }
};

export const getAuthMetricsSnapshot = () => {
  const now = Date.now();
  const routes = [];

  for (const [routeKey, attemptsTimes] of authRouteAttempts.entries()) {
    const attempts = pruneWindow(attemptsTimes, now).length;
    const failuresByCode = authRouteFailures.get(routeKey) || {};
    const failures = Object.values(failuresByCode).reduce((sum, arr) => sum + pruneWindow(arr, now).length, 0);
    const codes = Object.entries(failuresByCode)
      .map(([code, times]) => ({ code, failures: pruneWindow(times, now).length }))
      .filter((x) => x.failures > 0)
      .sort((a, b) => b.failures - a.failures);

    routes.push({
      routeKey,
      attempts,
      failures,
      failureRate: attempts ? failures / attempts : 0,
      codes,
    });
  }

  routes.sort((a, b) => b.failureRate - a.failureRate || b.failures - a.failures);

  const totals = routes.reduce(
    (acc, r) => ({
      attempts: acc.attempts + r.attempts,
      failures: acc.failures + r.failures,
    }),
    { attempts: 0, failures: 0 }
  );

  return {
    windowMs: AUTH_ALERT_WINDOW_MS,
    rateThreshold: AUTH_RATE_THRESHOLD,
    routes,
    totals: { ...totals, failureRate: totals.attempts ? totals.failures / totals.attempts : 0 },
  };
};

export const resetAuthMetrics = () => {
  authFailureBuckets.clear();
  authRouteAttempts.clear();
  authRouteFailures.clear();
};
