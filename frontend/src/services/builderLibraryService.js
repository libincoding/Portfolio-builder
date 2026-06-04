import { disableSupabase, isSupabaseConfigured, isSupabaseDisabled, isSupabaseNetworkError, supabase } from '../lib/supabaseClient.js';
import { scopedDocumentKey } from '../utils/storageScope.js';

const TEMPLATE_KEY = 'portfolioBuilder:templates:v1';
const VERSION_PREFIX = 'portfolioBuilder:versions:v1:';
const DOCUMENT_PREFIX = 'portfolioBuilder:document:v1';

const safeRead = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const safeWrite = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const getAuthenticatedUser = async () => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    return data?.session?.user || null;
  } catch {
    return null;
  }
};

export const checkSupabaseStatus = async () => {
  const configured = Boolean(isSupabaseConfigured && supabase && !isSupabaseDisabled());
  if (!configured) {
    return { configured: false, ok: false, reason: 'Supabase env not configured; using local storage.' };
  }

  // Check if user is authenticated first
  const user = await getAuthenticatedUser();
  if (!user) {
    return { configured: true, ok: false, reason: 'Not authenticated; using local storage.' };
  }

  try {
    const { error } = await supabase.from('portfolio_templates').select('id', { head: true, count: 'exact' }).limit(1);
    if (error) {
      // Handle expected errors silently (table doesn't exist, no permissions, etc.)
      const isExpectedError = error.code === '42P01' || error.code === 'PGRST116' || error.message?.includes('relation') || error.message?.includes('permission');
      if (isExpectedError) {
        return { configured: true, ok: false, reason: 'Tables not set up; using local storage.' };
      }
      throw error;
    }
    return { configured: true, ok: true, reason: 'Supabase reachable.' };
  } catch (err) {
    if (isSupabaseNetworkError(err)) disableSupabase('unreachable');
    return { configured: true, ok: false, reason: err?.message || 'Supabase unreachable.' };
  }
};

export const listTemplates = async () => {
  const local = safeRead(TEMPLATE_KEY, []);
  if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return local;

  // Check authentication before querying
  const user = await getAuthenticatedUser();
  if (!user) return local;

  try {
    const { data, error } = await supabase.from('portfolio_templates').select('id,name,data,created_at').order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((row) => ({ id: row.id, name: row.name, createdAt: row.created_at, doc: row.data }));
  } catch (err) {
    if (isSupabaseNetworkError(err)) disableSupabase('unreachable');
    // Use debug instead of warn for expected auth failures
    console.debug('listTemplates falling back to local storage', err.message || err);
    return local;
  }
};

export const saveTemplate = async ({ name, doc }) => {
  const trimmed = String(name || '').trim() || 'Untitled template';
  const payload = { id: `tmpl_${Date.now()}`, name: trimmed, createdAt: new Date().toISOString(), doc };
  const local = [payload, ...safeRead(TEMPLATE_KEY, [])].slice(0, 25);
  safeWrite(TEMPLATE_KEY, local);

  if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return local;
  try {
    await supabase.from('portfolio_templates').insert({ name: trimmed, data: doc }).select('id');
  } catch (err) {
    if (isSupabaseNetworkError(err)) disableSupabase('unreachable');
    console.warn('saveTemplate supabase insert failed, kept local copy', err);
  }
  return local;
};

export const listVersions = async (portfolioId) => {
  if (!portfolioId) return [];
  const localKey = `${VERSION_PREFIX}${portfolioId}`;
  const local = safeRead(localKey, []);
  if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return local;

  // Check authentication before querying
  const user = await getAuthenticatedUser();
  if (!user) return local;

  try {
    const { data, error } = await supabase
      .from('portfolio_versions')
      .select('id,label,data,created_at')
      .eq('portfolio_id', portfolioId)
      .order('created_at', { ascending: false })
      .limit(25);
    if (error) throw error;
    return (data || []).map((row) => ({ id: row.id, label: row.label || 'Version', createdAt: row.created_at, doc: row.data }));
  } catch (err) {
    if (isSupabaseNetworkError(err)) disableSupabase('unreachable');
    // Use debug instead of warn for expected auth failures
    console.debug('listVersions falling back to local storage', err.message || err);
    return local;
  }
};

export const saveVersion = async ({ portfolioId, doc, label = 'Autosave' }) => {
  if (!portfolioId || !doc) return safeRead(`${VERSION_PREFIX}${portfolioId}`, []);
  const entry = {
    id: `ver_${Date.now()}`,
    label,
    createdAt: new Date().toISOString(),
    doc,
  };
  const localKey = `${VERSION_PREFIX}${portfolioId}`;
  const local = [entry, ...safeRead(localKey, [])].slice(0, 20);
  safeWrite(localKey, local);

  if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return local;
  const user = await getAuthenticatedUser();
  if (!user) return local;
  try {
    await supabase.from('portfolio_versions').insert({ portfolio_id: portfolioId, label, data: doc }).select('id');
  } catch (err) {
    if (isSupabaseNetworkError(err)) disableSupabase('unreachable');
    console.warn('saveVersion supabase insert failed, kept local copy', err);
  }
  return local;
};

export const createShareToken = async (doc, namespace = 'guest') => {
  if (!doc) throw new Error('Missing document');
  const token = `share_${Date.now().toString(36)}`;
  const storageKey = scopedDocumentKey(DOCUMENT_PREFIX, token, namespace);
  safeWrite(storageKey, doc);
  if (isSupabaseConfigured && supabase && !isSupabaseDisabled()) {
    try {
      await supabase.from('portfolio_shares').insert({ token, data: doc }).select('token');
    } catch (err) {
      if (isSupabaseNetworkError(err)) disableSupabase('unreachable');
      console.warn('createShareToken supabase insert failed, using local only', err);
    }
  }
  return token;
};
