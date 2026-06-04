import { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import './Login.css';
import '../styles/auth.css';
import loginShowcase from '../styles/images/auth-login-showcase.svg';
import { useAuth } from '../context/AuthContext.jsx';
import Button from '../components/Button.jsx';
import Input from '../components/Input.jsx';
import logo from '../assets/logo.png';
import defaultAvatar from '../assets/defaultAvatar.png';
import { getSupabaseDisabledReason, isSupabaseDisabled } from '../lib/supabaseClient.js';

const Login = () => {
	const [formData, setFormData] = useState({
		email: '',
		password: '',
		rememberMe: false,
	});
	const [showPassword, setShowPassword] = useState(false);
	const [errorMessage, setErrorMessage] = useState('');
	const [infoMessage, setInfoMessage] = useState('');
	const [isSubmitting, setIsSubmitting] = useState(false);
	const navigate = useNavigate();
	const location = useLocation();
	const { login, loginWithGoogle, resendSignupConfirmation, isSupabaseConfigured } = useAuth();
	const supabaseDisabled = isSupabaseDisabled();
	const supabaseDisabledReason = supabaseDisabled ? getSupabaseDisabledReason() : '';

	const isEmailNotConfirmed = /email not confirmed/i.test(errorMessage);

	const handleChange = (e) => {
		const { name, value, type, checked } = e.target;
		setFormData((prev) => ({
			...prev,
			[name]: type === 'checkbox' ? checked : value,
		}));
	};

	const handleSubmit = async (e) => {
		e.preventDefault();
		setErrorMessage('');
		setInfoMessage('');
		setIsSubmitting(true);
		try {
			await login({ email: formData.email, password: formData.password });
			const nextPath = location?.state?.from?.pathname || '/dashboard';
			navigate(nextPath, { replace: true });
		} catch (err) {
			setErrorMessage(err?.message || 'Unable to sign in.');
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<div className="auth-page auth-page--login">
			<div className="auth-shell">
				<div className="auth-left" aria-hidden="true">
					<div className="auth-brand">
						<img className="auth-brand__logo" src={logo} alt="" />
						<span className="auth-brand__name">Portfolio Builder</span>
					</div>
					<h1 className="auth-hero__title">Design, refine, publish.</h1>
					<p className="auth-hero__subtitle">
						A Canva-inspired workspace for building a portfolio that feels crafted.
					</p>
					<div className="auth-badges">
						<span className="auth-badge">Drag & Drop</span>
						<span className="auth-badge">Templates</span>
						<span className="auth-badge">Live Preview</span>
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

					<div className="auth-showcase auth-showcase--login">
						<img
							className="auth-showcase__img"
							src={loginShowcase}
							alt="Portfolio cover showcase"
							loading="lazy"
							decoding="async"
						/>
					</div>
				</div>

				<div className="auth-right">
					<div className="auth-card">
						<div className="auth-card__header">
							<h2 className="auth-title">Sign in</h2>
							<p className="auth-subtitle">Pick up where you left off.</p>
							<div className="auth-inline">
								<div className="auth-avatars" aria-hidden="true">
									<img className="auth-avatar" src={defaultAvatar} alt="" />
									<img className="auth-avatar" src={defaultAvatar} alt="" />
									<img className="auth-avatar" src={defaultAvatar} alt="" />
								</div>
								<span className="auth-inline__text">Continue editing your portfolio in seconds.</span>
							</div>
						</div>

						<form className="auth-form" onSubmit={handleSubmit}>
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
									value={formData.email}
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
										autoComplete="current-password"
										placeholder="Enter your password"
										fullWidth
										value={formData.password}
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
							</div>

							<div className="auth-row">
								<label className="auth-remember">
									<input
										type="checkbox"
										name="rememberMe"
										checked={formData.rememberMe}
										onChange={handleChange}
									/>
									Remember me
								</label>

							</div>

							<Button type="submit" fullWidth loading={isSubmitting}>
								Continue
							</Button>

							{infoMessage ? (
								<div className="auth-info" role="status" aria-live="polite">
									{infoMessage}
								</div>
							) : null}

							{errorMessage ? (
								<div className="auth-error" role="alert" aria-live="polite">
									<div>{errorMessage}</div>
									{isEmailNotConfirmed && isSupabaseConfigured && formData.email ? (
										<div style={{ marginTop: 8, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
											<button
												type="button"
												className="auth-link auth-link--button"
												disabled={isSubmitting}
												onClick={async () => {
													setErrorMessage('');
													setInfoMessage('');
													setIsSubmitting(true);
													try {
														await resendSignupConfirmation({ email: formData.email });
														setInfoMessage(
															'Confirmation email sent. Check your inbox (and spam), then click the link and come back here.'
														);
													} catch (e) {
														setErrorMessage(e?.message || 'Unable to resend confirmation email.');
													} finally {
														setIsSubmitting(false);
													}
												}}
											>
												Resend confirmation email
											</button>
											<span style={{ color: 'rgba(15, 23, 42, 0.7)', fontWeight: 600 }}>
												Or disable email confirmation in Supabase Auth settings for local dev.
											</span>
										</div>
									) : null}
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
												setErrorMessage(e?.message || 'Unable to sign in with Google.');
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
								</div>
								<div className="auth-social__hint">
									{!isSupabaseConfigured
										? 'Supabase needs configuration before Google Sign-In can work.'
										: supabaseDisabled
											? 'Supabase is temporarily offline. Fix network/DNS and reload.'
											: 'Choose the Google account you want to use.'}
								</div>
							</div>
						</form>

						<div className="auth-legal">
							<Link to="/terms" className="auth-link">
								Terms
							</Link>
							<span className="auth-legal__dot">•</span>
							<Link to="/privacy" className="auth-link">
								Privacy
							</Link>
						</div>

						<div className="auth-footer">
							<span>New here?</span>
							<Link to="/register" className="auth-link auth-link--strong">
								Create an account
							</Link>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};

export default Login;
