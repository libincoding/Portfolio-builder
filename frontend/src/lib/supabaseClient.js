import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const SUPABASE_DISABLED_REASON_KEY = 'supabase:disabledReason';

const isPlaceholderValue = (value) => {
	if (!value) return true;
	const v = String(value).trim().toLowerCase();
	return (
		v.includes('your-project-id') ||
		v.includes('your_anon_key') ||
		v.includes('sb_publishable_your_anon_key') ||
		v.includes('your-anon-key') ||
		v.includes('your anon key')
	);
};

export const isSupabaseConfigured = Boolean(
	supabaseUrl && supabaseAnonKey && !isPlaceholderValue(supabaseUrl) && !isPlaceholderValue(supabaseAnonKey)
);

const readStoredDisabledReason = () => {
	try {
		if (typeof window === 'undefined' || !window.localStorage) return '';
		const reason = String(window.localStorage.getItem(SUPABASE_DISABLED_REASON_KEY) || '').trim();
		if (reason === 'unreachable') {
			window.localStorage.removeItem(SUPABASE_DISABLED_REASON_KEY);
			return '';
		}
		return reason;
	} catch {
		return '';
	}
};

let supabaseDisabledReason = readStoredDisabledReason();

export const disableSupabase = (reason = 'disabled') => {
	supabaseDisabledReason = String(reason || 'disabled').trim() || 'disabled';
	try {
		if (typeof window !== 'undefined' && window.localStorage) {
			if (supabaseDisabledReason === 'unreachable') {
				window.localStorage.removeItem(SUPABASE_DISABLED_REASON_KEY);
			} else {
				window.localStorage.setItem(SUPABASE_DISABLED_REASON_KEY, supabaseDisabledReason);
			}
		}
	} catch {
		// ignore storage failures
	}
};

export const enableSupabase = () => {
	supabaseDisabledReason = '';
	try {
		if (typeof window !== 'undefined' && window.localStorage) {
			window.localStorage.removeItem(SUPABASE_DISABLED_REASON_KEY);
		}
	} catch {
		// ignore storage failures
	}
};

export const isSupabaseDisabled = () => Boolean(supabaseDisabledReason || readStoredDisabledReason());

export const getSupabaseDisabledReason = () => {
	const stored = readStoredDisabledReason();
	if (stored) return stored;
	return supabaseDisabledReason;
};

export const isSupabaseNetworkError = (error) => {
	if (!error) return false;
	const code = String(error?.code || error?.name || '').toLowerCase();
	const message = String(error?.message || '').toLowerCase();

	if (
		code.includes('network') ||
		code.includes('timeout') ||
		code.includes('fetch') ||
		code.includes('econnrefused') ||
		code.includes('enotfound') ||
		code.includes('eai_again')
	) {
		return true;
	}

	return (
		message.includes('failed to fetch') ||
		message.includes('load failed') ||
		message.includes('networkerror') ||
		message.includes('network request failed') ||
		message.includes('dns') ||
		message.includes('timed out') ||
		message.includes('timeout') ||
		message.includes('econnrefused') ||
		message.includes('enotfound')
	);
};

export const supabase = isSupabaseConfigured
	? createClient(supabaseUrl, supabaseAnonKey, {
			auth: {
				persistSession: true,
				autoRefreshToken: true,
				detectSessionInUrl: true,
			},
		})
	: null;
