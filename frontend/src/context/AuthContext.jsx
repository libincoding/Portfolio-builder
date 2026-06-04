import { createContext, useCallback, useEffect, useMemo, useState, useContext } from 'react';
import { disableSupabase, isSupabaseConfigured, isSupabaseDisabled, isSupabaseNetworkError, supabase } from '../lib/supabaseClient.js';

const AuthContext = createContext(null);

const normalizeUser = (u) => {
	if (!u) return null;
	const name = u.user_metadata?.name || u.user_metadata?.full_name || u.identities?.[0]?.identity_data?.name || '';
	return { id: u.id, email: u.email, name };
};

export function AuthProvider({ children }) {
	const [session, setSession] = useState(null);
	const [user, setUser] = useState(null);
	const [loading, setLoading] = useState(true);
	const [authError, setAuthError] = useState('');

	const refreshSession = useCallback(async () => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) {
			setSession(null);
			setUser(null);
			setLoading(false);
			return;
		}
		setLoading(true);
		try {
			const { data, error } = await supabase.auth.getSession();
			if (error) throw error;
			setSession(data.session ?? null);
			setUser(normalizeUser(data.session?.user ?? null));
		} catch (e) {
			if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
			setAuthError(e?.message || 'Unable to restore session.');
			setSession(null);
			setUser(null);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		refreshSession();
	}, [refreshSession]);

	useEffect(() => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return;
		const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
			setSession(nextSession ?? null);
			setUser(normalizeUser(nextSession?.user ?? null));
			setLoading(false);
		});
		return () => data.subscription.unsubscribe();
	}, []);

	useEffect(() => {
		const handler = (event) => {
			if (event?.origin !== window.location.origin) return;
			if (event?.data?.type !== 'supabase-auth') return;
			refreshSession();
		};
		window.addEventListener('message', handler);
		return () => window.removeEventListener('message', handler);
	}, [refreshSession]);

	const login = useCallback(async ({ email, password }) => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
		setAuthError('');
		const { data, error } = await supabase.auth.signInWithPassword({
			email: String(email || '').trim(),
			password: String(password || ''),
		});
		if (error) throw error;
		setSession(data.session ?? null);
		setUser(normalizeUser(data.user ?? data.session?.user ?? null));
		return data;
	}, []);

	const signup = useCallback(async ({ name, email, password }) => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
		setAuthError('');
		const { data, error } = await supabase.auth.signUp({
			email: String(email || '').trim(),
			password: String(password || ''),
			options: {
				data: { name: String(name || '').trim() },
			},
		});
		if (error) throw error;
		setSession(data.session ?? null);
		setUser(normalizeUser(data.user ?? data.session?.user ?? null));
		return data;
	}, []);

	const logout = useCallback(async () => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) {
			setSession(null);
			setUser(null);
			return;
		}
		await supabase.auth.signOut();
		setSession(null);
		setUser(null);
	}, []);

	const loginWithGoogle = useCallback(async () => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
		setAuthError('');
		const redirectTo = `${window.location.origin}/auth/callback`;
		const { data, error } = await supabase.auth.signInWithOAuth({
			provider: 'google',
			options: {
				redirectTo,
				skipBrowserRedirect: true,
				queryParams: {
					prompt: 'select_account',
				},
			},
		});
		if (error) throw error;
		if (!data?.url) throw new Error('Unable to start Google Sign-In.');
		const width = 520;
		const height = 680;
		const left = Math.max(0, window.screenX + (window.outerWidth - width) / 2);
		const top = Math.max(0, window.screenY + (window.outerHeight - height) / 2);
		const popup = window.open(
			data.url,
			'supabase_oauth',
			`popup=yes,width=${width},height=${height},left=${left},top=${top}`
		);
		if (!popup) throw new Error('Popup blocked. Allow popups and try again.');
		popup.focus();
		return data;
	}, []);

	const resendSignupConfirmation = useCallback(async ({ email }) => {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
		setAuthError('');
		const redirectTo = `${window.location.origin}/auth/callback`;
		const { data, error } = await supabase.auth.resend({
			type: 'signup',
			email: String(email || '').trim(),
			options: {
				emailRedirectTo: redirectTo,
			},
		});
		if (error) throw error;
		return data;
	}, []);

	const value = useMemo(
		() => ({
			user,
			session,
			loading,
			authError,
			isAuthenticated: Boolean(session?.user),
			login,
			signup,
			logout,
			loginWithGoogle,
			resendSignupConfirmation,
			refreshSession,
			isSupabaseConfigured,
		}),
		[authError, login, loginWithGoogle, logout, refreshSession, resendSignupConfirmation, session, signup, user, loading]
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
