import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js';
import { scopedKey } from '../utils/storageScope.js';
import { clampStringLength, safeTrim, validateFeedbackDraft } from '../utils/validators.js';

/**
 * Supabase table expected by this module: feedback_submissions
 *
 * Suggested columns:
 * - id uuid primary key default gen_random_uuid()
 * - created_at timestamptz not null default now()
 * - updated_at timestamptz not null default now()
 * - response_at timestamptz null
 * - user_id uuid null
 * - email text not null
 * - issue_type text not null -- 'bug' | 'feature'
 * - severity text not null -- 'low' | 'medium' | 'high' | 'critical'
 * - description text not null
 * - status text not null default 'new' -- 'new' | 'in_review' | 'needs_info' | 'resolved' | 'closed'
 * - page_url text null
 * - user_agent text null
 * - admin_response text null
 * - admin_notes text null
 *
 * This module is production-safe even when the table is missing: it falls back to localStorage.
 */
const FEEDBACK_LOCAL_KEY = scopedKey('portfolioBuilder:feedback:v1');
const FEEDBACK_TABLE = 'feedback_submissions';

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

const normalizeRow = (row) => {
	if (!row) return null;
	return {
		id: row.id,
		email: row.email,
		userId: row.user_id || null,
		issueType: row.issue_type,
		severity: row.severity,
		description: row.description,
		status: row.status || 'new',
		pageUrl: row.page_url || '',
		userAgent: row.user_agent || '',
		adminResponse: row.admin_response || '',
		adminNotes: row.admin_notes || '',
		createdAt: row.created_at || null,
		updatedAt: row.updated_at || null,
		responseAt: row.response_at || null,
	};
};

const normalizeLocalEntry = (entry) => {
	if (!entry) return null;
	return {
		id: entry.id,
		email: entry.email,
		userId: entry.userId || null,
		issueType: entry.issueType,
		severity: entry.severity,
		description: entry.description,
		status: entry.status || 'new',
		pageUrl: entry.pageUrl || '',
		userAgent: entry.userAgent || '',
		adminResponse: entry.adminResponse || '',
		adminNotes: entry.adminNotes || '',
		createdAt: entry.createdAt || null,
		updatedAt: entry.updatedAt || null,
		responseAt: entry.responseAt || null,
	};
};

/**
 * Submits a new feedback entry.
 *
 * - Validates input, normalizes values, and attempts to persist into Supabase.
 * - If Supabase is not configured, the table is missing, or insert fails, it falls back to localStorage.
 *
 * Returns:
 * - { ok: true, id, stored: 'supabase' | 'local' }
 */
export const submitFeedback = async (draft, options = {}) => {
	const { values, errors, ok } = validateFeedbackDraft(draft);
	if (!ok) {
		const message = Object.values(errors)[0] || 'Invalid feedback submission.';
		const err = new Error(message);
		err.code = 'VALIDATION_ERROR';
		err.fieldErrors = errors;
		throw err;
	}

	const providedUser = options?.user ?? null;
	const authedUser = providedUser || (await getAuthenticatedUser());

	const entry = {
		id: `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
		email: clampStringLength(values.email, 254),
		userId: authedUser?.id || null,
		issueType: values.issueType,
		severity: values.severity,
		description: clampStringLength(values.description, 5000),
		status: 'new',
		pageUrl: clampStringLength(safeTrim(typeof window !== 'undefined' ? window.location.href : ''), 2000),
		userAgent: clampStringLength(safeTrim(typeof navigator !== 'undefined' ? navigator.userAgent : ''), 512),
		adminResponse: '',
		adminNotes: '',
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		responseAt: null,
	};

	if (!isSupabaseConfigured || !supabase) {
		const local = [entry, ...(safeRead(FEEDBACK_LOCAL_KEY, []) || [])].slice(0, 200);
		safeWrite(FEEDBACK_LOCAL_KEY, local);
		console.debug('Feedback saved locally (Supabase not configured).');
		return { ok: true, id: entry.id, stored: 'local' };
	}

	try {
		const { data, error } = await supabase
			.from(FEEDBACK_TABLE)
			.insert({
				email: entry.email,
				user_id: entry.userId,
				issue_type: entry.issueType,
				severity: entry.severity,
				description: entry.description,
				status: entry.status,
				page_url: entry.pageUrl,
				user_agent: entry.userAgent,
			})
			.select(
				'id,email,user_id,issue_type,severity,description,status,page_url,user_agent,admin_response,admin_notes,created_at,updated_at,response_at'
			)
			.single();

		if (error) throw error;
		const normalized = normalizeRow(data);
		if (!normalized?.id) throw new Error('Feedback submission failed.');
		console.info('Feedback submitted to Supabase', normalized.id);
		return { ok: true, id: normalized.id, stored: 'supabase' };
	} catch (err) {
		const local = [entry, ...(safeRead(FEEDBACK_LOCAL_KEY, []) || [])].slice(0, 200);
		safeWrite(FEEDBACK_LOCAL_KEY, local);
		console.warn('Feedback insert failed; saved locally', err?.message || err);
		return { ok: true, id: entry.id, stored: 'local' };
	}
};

/**
 * Lists feedback entries.
 * Intended for admin use; falls back to local storage when Supabase is unavailable.
 */
export const listFeedback = async ({ limit = 100, status, issueType, search } = {}) => {
	const local = (safeRead(FEEDBACK_LOCAL_KEY, []) || []).map(normalizeLocalEntry).filter(Boolean);
	const resolvedLimit = Math.max(1, Math.min(Number(limit) || 100, 500));

	if (!isSupabaseConfigured || !supabase) return local.slice(0, resolvedLimit);

	try {
		let q = supabase
			.from(FEEDBACK_TABLE)
			.select(
				'id,email,user_id,issue_type,severity,description,status,page_url,user_agent,admin_response,admin_notes,created_at,updated_at,response_at'
			)
			.order('created_at', { ascending: false })
			.limit(resolvedLimit);

		if (status) q = q.eq('status', String(status));
		if (issueType) q = q.eq('issue_type', String(issueType));

		const trimmedSearch = safeTrim(search);
		if (trimmedSearch) {
			const s = clampStringLength(trimmedSearch, 128);
			q = q.or(`email.ilike.%${s}%,description.ilike.%${s}%`);
		}

		const { data, error } = await q;
		if (error) throw error;
		return (data || []).map(normalizeRow).filter(Boolean);
	} catch (err) {
		console.debug('listFeedback falling back to local storage', err?.message || err);
		return local.slice(0, resolvedLimit);
	}
};

/**
 * Updates a feedback entry (status/response/notes).
 * Intended for admin use.
 */
export const updateFeedback = async (id, patch) => {
	const feedbackId = safeTrim(id);
	if (!feedbackId) throw new Error('Missing feedback id.');

	const payload = {
		status: patch?.status != null ? safeTrim(patch.status) : undefined,
		admin_response: patch?.adminResponse != null ? clampStringLength(safeTrim(patch.adminResponse), 5000) : undefined,
		admin_notes: patch?.adminNotes != null ? clampStringLength(safeTrim(patch.adminNotes), 5000) : undefined,
		response_at: patch?.responseAt != null ? patch.responseAt : undefined,
	};

	if (!isSupabaseConfigured || !supabase) {
		const local = safeRead(FEEDBACK_LOCAL_KEY, []) || [];
		const idx = local.findIndex((e) => e && e.id === feedbackId);
		if (idx < 0) throw new Error('Feedback entry not found.');
		const next = [...local];
		next[idx] = {
			...next[idx],
			status: payload.status ?? next[idx].status,
			adminResponse: payload.admin_response ?? next[idx].adminResponse,
			adminNotes: payload.admin_notes ?? next[idx].adminNotes,
			responseAt: payload.response_at ?? next[idx].responseAt,
			updatedAt: new Date().toISOString(),
		};
		safeWrite(FEEDBACK_LOCAL_KEY, next);
		return normalizeLocalEntry(next[idx]);
	}

	const { data, error } = await supabase
		.from(FEEDBACK_TABLE)
		.update(payload)
		.eq('id', feedbackId)
		.select(
			'id,email,user_id,issue_type,severity,description,status,page_url,user_agent,admin_response,admin_notes,created_at,updated_at,response_at'
		)
		.single();
	if (error) throw error;
	return normalizeRow(data);
};
