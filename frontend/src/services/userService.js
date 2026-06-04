import { disableSupabase, isSupabaseConfigured, isSupabaseDisabled, isSupabaseNetworkError, supabase } from '../lib/supabaseClient.js';
import { apiRequest } from './apiClient.js';

const normalizeUser = (u) => {
	if (!u) return null;
	const name = u.user_metadata?.name || u.user_metadata?.full_name || u.identities?.[0]?.identity_data?.name || '';
	return { id: u.id, email: u.email, name };
};

export const getMe = async () => {
	if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
	let data;
	let error;
	try {
		({ data, error } = await supabase.auth.getSession());
	} catch (e) {
		if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
		throw e;
	}
	if (error) {
		if (isSupabaseNetworkError(error)) disableSupabase('unreachable');
		throw error;
	}
	const sessionUser = data?.session?.user || null;
	if (!sessionUser) throw new Error('Not authenticated.');
	return normalizeUser(sessionUser);
};

export const updateMe = async (payload) => {
	if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
	const name = String(payload?.name || '').trim();
	const email = String(payload?.email || '').trim();
	let data;
	let error;
	try {
		({ data, error } = await supabase.auth.updateUser({
			email: email || undefined,
			data: { name: name || undefined },
		}));
	} catch (e) {
		if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
		throw e;
	}
	if (error) throw error;
	if (!data?.user) throw new Error('Unable to update user.');
	return normalizeUser(data.user);
};

export const getDbProfile = async () => {
	return apiRequest('/api/users/me', { method: 'GET' }, { auth: true });
};

export const updateDbProfile = async (payload) => {
	return apiRequest(
		'/api/users/me',
		{
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload || {}),
		},
		{ auth: true }
	);
};

export const uploadAvatar = async (file) => {
	const form = new FormData();
	form.append('avatar', file);
	return apiRequest('/api/users/upload-avatar', { method: 'POST', body: form }, { auth: true });
};
