import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { getSupabaseDisabledReason, isSupabaseConfigured, isSupabaseDisabled, supabase } from '../lib/supabaseClient.js';

export default function AuthCallback() {
	const [status, setStatus] = useState('Completing sign-in…');
	const [error, setError] = useState('');
	const navigate = useNavigate();
	const [params] = useSearchParams();

	useEffect(() => {
		if (!isSupabaseConfigured || !supabase) {
			setError('Supabase is not configured.');
			setStatus('');
			return;
		}
		if (isSupabaseDisabled()) {
			const reason = getSupabaseDisabledReason();
			const extra = reason ? ` (${reason})` : '';
			setError(`Supabase is temporarily offline${extra}. Fix DNS/network and reload.`);
			setStatus('');
			return;
		}
		const run = async () => {
			const errorDescription = params.get('error_description') || params.get('error');
			if (errorDescription) {
				setError(decodeURIComponent(errorDescription));
				setStatus('');
				return;
			}
			try {
				await supabase.auth.exchangeCodeForSession(window.location.href);
				if (window.opener) {
					window.opener.postMessage({ type: 'supabase-auth' }, window.location.origin);
				}
				if (window.opener) {
					setStatus('Signed in. You can close this window.');
					setTimeout(() => window.close(), 350);
					return;
				}
				navigate('/dashboard', { replace: true });
			} catch (e) {
				setError(e?.message || 'Unable to complete sign-in.');
				setStatus('');
			}
		};
		run();
	}, [navigate, params]);

	if (!isSupabaseConfigured) return <Navigate to="/login" replace />;

	return (
		<div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
			<div style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}>
				{status ? <h1 style={{ margin: 0, fontSize: 22 }}>{status}</h1> : null}
				{error ? (
					<div style={{ marginTop: 14, color: '#b91c1c', fontWeight: 700 }}>{error}</div>
				) : null}
			</div>
		</div>
	);
}
