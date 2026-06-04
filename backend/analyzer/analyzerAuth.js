import jwt from 'jsonwebtoken';
import https from 'https';

const getBearer = (req) => {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
};

const isInsecureAnalyzerAuthEnabled = () => {
  const raw = String(process.env.ALLOW_INSECURE_ANALYZER_AUTH || '').trim().toLowerCase();
  if (raw === 'false' || raw === '0' || raw === 'off') return false;
  if (raw === 'true' || raw === '1' || raw === 'on') return String(process.env.NODE_ENV || '').trim() !== 'production';
  return String(process.env.NODE_ENV || '').trim() !== 'production';
};

const verifyLegacyJwt = (token) => {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const id = decoded?.id || decoded?._id || decoded?.userId;
    return id ? { ok: true, userId: String(id), code: 'OK' } : { ok: false, userId: null, code: 'INVALID_TOKEN' };
  } catch (e) {
    const isExpired = e?.name === 'TokenExpiredError';
    return { ok: false, userId: null, code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN' };
  }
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
          } catch {
            resolve({ ok, status, data: null });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });

const fetchSupabaseUserId = async (accessToken) => {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anon = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anon || !accessToken) return { ok: false, userId: null, code: 'SUPABASE_NOT_CONFIGURED' };

  try {
    const endpoint = `${url.replace(/\/+$/, '')}/auth/v1/user`;
    const headers = { apikey: anon, Authorization: `Bearer ${accessToken}` };
    const fetchFn = globalThis.fetch;

    const out =
      typeof fetchFn === 'function'
        ? await (async () => {
            const res = await fetchFn(endpoint, { method: 'GET', headers });
            let body = null;
            try {
              body = await res.json();
            } catch {
              body = null;
            }
            return { ok: res.ok, status: res.status, data: body };
          })()
        : await httpsJson(endpoint, { headers });

    if (!out.ok) {
      const desc = String(out.data?.error_description || out.data?.msg || out.data?.message || '').toLowerCase();
      const expired = out.status === 401 && (desc.includes('expired') || desc.includes('jwt expired'));
      return { ok: false, userId: null, code: expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN' };
    }

    const id = out.data?.id || out.data?.sub;
    return id ? { ok: true, userId: String(id), code: 'OK' } : { ok: false, userId: null, code: 'INVALID_TOKEN' };
  } catch (e) {
    return { ok: false, userId: null, code: 'AUTH_UNAVAILABLE' };
  }
};

export const analyzerProtect = async (req, res, next) => {
  const token = getBearer(req);
  if (!token) {
    console.warn('[analyzer][auth] missing token', { requestId: req.requestId });
    return res.status(401).json({ message: 'No token', code: 'NO_TOKEN', requestId: req.requestId });
  }

  const legacy = verifyLegacyJwt(token);
  if (legacy?.ok && legacy.userId) {
    req.userId = legacy.userId;
    return next();
  }

  const supabase = await fetchSupabaseUserId(token);
  if (supabase?.ok && supabase.userId) {
    req.userId = supabase.userId;
    return next();
  }

  if (supabase?.code === 'SUPABASE_NOT_CONFIGURED' && isInsecureAnalyzerAuthEnabled()) {
    const decoded = jwt.decode(token) || null;
    const email = String(decoded?.email || '').trim().toLowerCase();
    const sub = String(decoded?.sub || decoded?.user_id || '').trim();
    if (email) {
      try {
        const { default: User } = await import('../models/User.js');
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
      } catch {
        // fall through to rejected response
      }
    }
    if (sub) {
      req.userId = sub;
      return next();
    }
  }

  const code =
    supabase?.code === 'SUPABASE_NOT_CONFIGURED'
      ? legacy?.code || 'INVALID_TOKEN'
      : supabase?.code || legacy?.code || 'INVALID_TOKEN';

  const message =
    code === 'TOKEN_EXPIRED'
      ? 'Token expired'
      : code === 'AUTH_UNAVAILABLE'
        ? 'Auth unavailable'
        : code === 'SUPABASE_NOT_CONFIGURED'
          ? 'Auth not configured'
          : 'Invalid token';

  console.warn('[analyzer][auth] rejected', { requestId: req.requestId, code });
  return res.status(401).json({ message, code, requestId: req.requestId });
};
