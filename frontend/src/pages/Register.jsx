import { useState } from 'react';
import './Register.css';
import '../styles/auth.css';
import registerShowcase from '../styles/images/auth-register-showcase.svg';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Button from '../components/Button.jsx';
import Input from '../components/Input.jsx';
import logo from '../assets/logo.png';
import defaultAvatar from '../assets/defaultAvatar.png';
import { getSupabaseDisabledReason, isSupabaseDisabled } from '../lib/supabaseClient.js';

export default function Register() {
	const [form, setForm] = useState({
		name: '',
		email: '',
		password: '',
		confirmPassword: '',
		terms: false,
	});
	const [showPassword, setShowPassword] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);
	const navigate = useNavigate();
	const { signup, loginWithGoogle, isSupabaseConfigured } = useAuth();
	const supabaseDisabled = isSupabaseDisabled();
	const supabaseDisabledReason = supabaseDisabled ? getSupabaseDisabledReason() : '';

	const handleChange = (e) => {
		const { name, value, type, checked } = e.target;
		setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
	};

	const [isSubmitting, setIsSubmitting] = useState(false);
	const [errorMessage, setErrorMessage] = useState('');

	const passwordStrength = (() => {
		const p = form.password || '';
		let score = 0;
		if (p.length >= 8) score++;
		if (/[A-Z]/.test(p)) score++;
		if (/[a-z]/.test(p)) score++;
		if (/\d/.test(p)) score++;
		if (/[^A-Za-z0-9]/.test(p)) score++;
		if (score <= 2) return 'weak';
		if (score === 3) return 'fair';
		if (score === 4) return 'good';
		return 'strong';
	})();

	const passwordsMatch = form.password && form.confirmPassword && form.password === form.confirmPassword;

	const handleSubmit = async (e) => {
		e.preventDefault();
		if (!passwordsMatch) {
			setErrorMessage('Passwords do not match.');
			return;
		}
		setErrorMessage('');
		setIsSubmitting(true);
		try {
			const { data } = await signup({ name: form.name, email: form.email, password: form.password });
			if (data?.session) {
				navigate('/dashboard', { replace: true });
				return;
			}
			setErrorMessage('Account created. Check your email to confirm, then sign in.');
		} catch (err) {
			setErrorMessage(err?.message || 'Unable to register.');
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<div className="auth-page auth-page--register">
			<div className="auth-shell">
				<div className="auth-left" aria-hidden="true">
					<div className="auth-brand">
						<img className="auth-brand__logo" src={logo} alt="" />
						<span className="auth-brand__name">Portfolio Builder</span>
					</div>
					<h1 className="auth-hero__title">Create once. Publish everywhere.</h1>
					<p className="auth-hero__subtitle">
						Your portfolio becomes a shareable link, a PDF, and a living project.
					</p>
					<div className="auth-badges">
						<span className="auth-badge">One link</span>
						<span className="auth-badge">Export PDF</span>
						<span className="auth-badge">Fast edits</span>
					</div>
					<div className="auth-preview">
						<div className="auth-preview__card auth-preview__card--primary">
							<div className="auth-preview__line auth-preview__line--lg" />
							<div className="auth-preview__line" />
							<div className="auth-preview__line auth-preview__line--sm" />
							<div className="auth-preview__chips">
								<span className="auth-chip" />
								<span className="auth-chip" />
								<span className="auth-chip" />
							</div>
						</div>
						<div className="auth-preview__card auth-preview__card--secondary" />
					</div>

					<div className="auth-showcase auth-showcase--register">
						<img
							className="auth-showcase__img"
							src={registerShowcase}
							alt="Portfolio onboarding showcase"
							loading="lazy"
							decoding="async"
						/>
					</div>
				</div>

				<div className="auth-right">
					<div className="auth-card">
						<div className="auth-card__header">
							<h2 className="auth-title">Create account</h2>
							<p className="auth-subtitle">Start designing your portfolio in minutes.</p>
							<div className="auth-inline">
								<div className="auth-avatars" aria-hidden="true">
									<img className="auth-avatar" src={defaultAvatar} alt="" />
									<img className="auth-avatar" src={defaultAvatar} alt="" />
									<img className="auth-avatar" src={defaultAvatar} alt="" />
								</div>
								<span className="auth-inline__text">You can link Google and password later.</span>
							</div>
						</div>

						<form className="auth-form" onSubmit={handleSubmit}>
							<div className="auth-field">
								<label className="auth-label" htmlFor="name">
									Name
								</label>
								<Input
									id="name"
									name="name"
									type="text"
									autoComplete="name"
									placeholder="Your name"
									fullWidth
									value={form.name}
									onChange={handleChange}
									required
								/>
							</div>

							<div className="auth-field">
								<label className="auth-label" htmlFor="email">
									Email
								</label>
								<Input
									id="email"
									name="email"
									type="email"
									autoComplete="email"
									placeholder="you@domain.com"
									fullWidth
									value={form.email}
									onChange={handleChange}
									required
								/>
							</div>

							<div className="auth-field">
								<label className="auth-label" htmlFor="password">
									Password
								</label>
								<div className="auth-password">
									<Input
										id="password"
										name="password"
										type={showPassword ? 'text' : 'password'}
										autoComplete="new-password"
										placeholder="Create a password"
										fullWidth
										value={form.password}
										onChange={handleChange}
										required
									/>
									<button
										type="button"
										className="auth-password__toggle"
										onClick={() => setShowPassword((s) => !s)}
										aria-label={showPassword ? 'Hide password' : 'Show password'}
									>
										{showPassword ? 'Hide' : 'Show'}
									</button>
								</div>
								<div className="auth-strength" data-strength={passwordStrength}>
									<div className="auth-strength__row">
										<span>Password strength</span>
										<span className="auth-strength__label">{passwordStrength}</span>
									</div>
									<div className="auth-strength__bar">
										<div className="auth-strength__fill" />
									</div>
								</div>
							</div>

							<div className="auth-field">
								<label className="auth-label" htmlFor="confirmPassword">
									Confirm password
								</label>
								<div className="auth-password">
									<Input
										id="confirmPassword"
										name="confirmPassword"
										type={showConfirm ? 'text' : 'password'}
										autoComplete="new-password"
										placeholder="Repeat your password"
										fullWidth
										value={form.confirmPassword}
										onChange={handleChange}
										invalid={Boolean(form.confirmPassword && !passwordsMatch)}
										required
									/>
									<button
										type="button"
										className="auth-password__toggle"
										onClick={() => setShowConfirm((s) => !s)}
										aria-label={showConfirm ? 'Hide password' : 'Show password'}
									>
										{showConfirm ? 'Hide' : 'Show'}
									</button>
								</div>
								{form.confirmPassword ? (
									<div className="auth-hint" data-variant={passwordsMatch ? 'success' : 'error'}>
										{passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
									</div>
								) : null}
							</div>

							<label className="auth-terms">
								<input
									id="terms"
									name="terms"
									type="checkbox"
									checked={form.terms}
									onChange={handleChange}
									required
								/>
								<span>
									I agree to the <Link className="auth-link" to="/terms">Terms</Link> and{' '}
									<Link className="auth-link" to="/privacy">Privacy</Link>.
								</span>
							</label>

							<Button type="submit" fullWidth loading={isSubmitting} disabled={!form.terms}>
								Create account
							</Button>

							{errorMessage ? (
								<div className="auth-error" role="alert" aria-live="polite">
									{errorMessage}
								</div>
							) : null}

							<div className="auth-social auth-social--bottom">
								<div className="auth-divider" role="separator">
									<span>or continue with</span>
								</div>
								<div className="auth-google-wrap">
									<button
										type="button"
										className="auth-google-fallback"
										disabled={isSubmitting}
										data-testid="google-auth-fallback"
										onClick={async () => {
											setErrorMessage('');
											if (!form.terms) {
												setErrorMessage('Please accept Terms and Privacy to continue with Google.');
												return;
											}
											setIsSubmitting(true);
											try {
												if (!isSupabaseConfigured) {
													throw new Error(
														'Google Sign-In not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env and restart npm run dev.'
													);
												}
												if (supabaseDisabled) {
													const extra = supabaseDisabledReason ? ` (${supabaseDisabledReason})` : '';
													throw new Error(
														`Supabase is temporarily offline${extra}. Fix DNS/network, then reload the page.`
													);
												}
												await loginWithGoogle();
											} catch (e) {
												setErrorMessage(e?.message || 'Unable to continue with Google.');
											} finally {
												setIsSubmitting(false);
											}
										}}
									>
										<svg
											className="auth-google-fallback__icon"
											width="18"
											height="18"
											viewBox="0 0 48 48"
											aria-hidden="true"
										>
											<path
												fill="#EA4335"
												d="M24 9.5c3.54 0 6.12 1.54 7.52 2.83l5.16-5.16C33.55 4.2 29.21 2 24 2 14.82 2 6.98 7.28 3.17 14.94l6.02 4.67C11.12 13.49 16.1 9.5 24 9.5z"
											/>
											<path
												fill="#4285F4"
												d="M46.5 24.5c0-1.58-.14-2.74-.45-3.95H24v7.48h12.74c-.26 2-1.68 5.01-4.83 7.03l5.9 4.57c3.54-3.27 5.69-8.08 5.69-14.13z"
											/>
											<path
												fill="#FBBC05"
												d="M9.19 28.61A14.73 14.73 0 0 1 8.4 24c0-1.6.28-3.14.77-4.61l-6.02-4.67A23.93 23.93 0 0 0 0 24c0 3.85.92 7.49 3.15 10.71l6.04-6.1z"
											/>
											<path
												fill="#34A853"
												d="M24 46c6.2 0 11.39-2.04 15.19-5.55l-5.9-4.57c-1.58 1.1-3.7 1.86-9.29 1.86-7.84 0-12.82-3.99-14.79-9.51l-6.04 6.1C6.95 41.73 14.8 46 24 46z"
											/>
										</svg>
										<span>Continue with Google</span>
									</button>
									{!form.terms ? (
										<button
											type="button"
											className="auth-google-overlay"
											onClick={() => setErrorMessage('Please accept Terms and Privacy to continue with Google.')}
											aria-label="Accept terms to continue with Google"
										/>
									) : null}
								</div>
								<div className="auth-social__hint">
									{!form.terms
										? 'Accept Terms and Privacy to continue with Google.'
										: !isSupabaseConfigured
											? 'Supabase needs configuration before Google Sign-In can work.'
											: supabaseDisabled
												? 'Supabase is temporarily offline. Fix network/DNS and reload.'
												: 'Choose the Google account you want to use.'}
								</div>
							</div>
						</form>

						<div className="auth-footer">
							<span>Already have an account?</span>
							<Link to="/login" className="auth-link auth-link--strong">
								Sign in
							</Link>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
