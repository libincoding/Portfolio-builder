import { useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../components/Sidebar.jsx';
import useAuth from '../hooks/useAuth.js';
import { Github, Globe, Linkedin, Loader2, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { getDbProfile, getMe, updateDbProfile, updateMe, uploadAvatar } from '../services/userService.js';
import { getStorageNamespace, scopedKey } from '../utils/storageScope.js';
import './EditProfile.css';

export default function EditProfile() {
	const { user, refreshSession } = useAuth();
	const { theme, toggleTheme } = useTheme() || {};
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [avatarUploading, setAvatarUploading] = useState(false);
	const [toast, setToast] = useState(null);
	const [form, setForm] = useState({
		name: '',
		email: '',
		profileImage: '',
		bio: '',
		socialLinks: { github: '', linkedin: '', website: '' },
		themePreference: 'light',
	});
	const fileRef = useRef(null);
	const previewUrlRef = useRef('');
	const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

	const resolveProfileImageSrc = (value) => {
		const v = String(value || '').trim();
		if (!v) return '';
		if (/^https?:\/\//i.test(v) || v.startsWith('data:') || v.startsWith('blob:')) return v;
		if (v.startsWith('/uploads/')) return `${String(API_BASE).replace(/\/+$/, '')}${v}`;
		return v;
	};

	const sanitizeProfileImageForDb = (value) => {
		const v = String(value || '').trim();
		if (!v) return '';
		if (v.startsWith('blob:') || v.startsWith('data:')) return '';
		return v;
	};

	const persistLocalProfile = ({ name, email, profileImage }) => {
		try {
			const namespace = getStorageNamespace();
			const key = scopedKey('portfolioBuilder:profile:v1', namespace);
			const raw = window?.localStorage?.getItem(key);
			const parsed = raw ? JSON.parse(raw) : null;
			const next = { ...(parsed && typeof parsed === 'object' ? parsed : {}) };
			if (typeof name === 'string') next.name = name;
			if (typeof email === 'string') next.email = email;
			if (typeof profileImage === 'string') next.profileImage = profileImage;
			window?.localStorage?.setItem(key, JSON.stringify(next));
		} catch {
			// ignore
		}
	};

	useEffect(() => {
		if (!toast) return undefined;
		const t = window.setTimeout(() => setToast(null), 3000);
		return () => window.clearTimeout(t);
	}, [toast]);

	useEffect(() => {
		setForm((prev) => ({ ...prev, themePreference: theme === 'dark' ? 'dark' : 'light' }));
	}, [theme]);

	useEffect(() => {
		const load = async () => {
			setLoading(true);
			try {
				const [me, db] = await Promise.all([
					getMe().catch(() => null),
					getDbProfile().catch(() => null),
				]);

				setForm((prev) => ({
					...prev,
					name: me?.name || db?.name || user?.name || '',
					email: me?.email || db?.email || user?.email || '',
					profileImage: db?.profileImage || '',
					bio: db?.bio || '',
					socialLinks: {
						github: db?.socialLinks?.github || '',
						linkedin: db?.socialLinks?.linkedin || '',
						website: db?.socialLinks?.website || '',
					},
					themePreference: db?.themePreference === 'dark' ? 'dark' : db?.themePreference === 'light' ? 'light' : prev.themePreference,
				}));
			} catch (err) {
				setToast({ type: 'error', message: err?.message || 'Unable to load your profile.' });
			} finally {
				setLoading(false);
			}
		};
		load();
	}, [user?.email, user?.name]);

	const initials = useMemo(() => {
		const value = (form.name || 'Guest User').trim();
		const parts = value.split(' ').filter(Boolean);
		if (parts.length === 0) return 'GU';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
	}, [form.name]);

	const avatarSrc = resolveProfileImageSrc(form.profileImage);

	const onChange = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

	const onBioChange = (e) => {
		const next = String(e.target.value || '');
		setForm((prev) => ({ ...prev, bio: next.slice(0, 300) }));
	};

	const onSocialChange = (key) => (e) => {
		const next = e.target.value;
		setForm((prev) => ({ ...prev, socialLinks: { ...(prev.socialLinks || {}), [key]: next } }));
	};

	const handlePickAvatar = () => {
		if (loading || saving || avatarUploading) return;
		fileRef.current?.click?.();
	};

	const handleAvatarSelected = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		if (!String(file.type || '').toLowerCase().startsWith('image/')) {
			setToast({ type: 'error', message: 'Please select an image file.' });
			return;
		}
		if (file.size > 2 * 1024 * 1024) {
			setToast({ type: 'error', message: 'Max file size is 2MB.' });
			return;
		}

		if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
		const objectUrl = URL.createObjectURL(file);
		previewUrlRef.current = objectUrl;
		setForm((prev) => ({ ...prev, profileImage: objectUrl }));

		setAvatarUploading(true);
		try {
			const res = await uploadAvatar(file);
			const url = String(res?.profileImage || '').trim();
			if (url) {
				setForm((prev) => ({ ...prev, profileImage: url }));
				persistLocalProfile({ name: form.name, email: form.email, profileImage: resolveProfileImageSrc(url) });
			}
			setToast({ type: 'success', message: 'Profile photo updated.' });
		} catch (err) {
			setToast({ type: 'error', message: err?.message || 'Unable to upload photo.' });
		} finally {
			setAvatarUploading(false);
			try {
				e.target.value = '';
			} catch (err) {
				void err;
			}
		}
	};

	const onSubmit = async (e) => {
		e.preventDefault();
		if (avatarUploading) return;
		setSaving(true);
		try {
			await updateMe({ name: form.name, email: form.email });
			await updateDbProfile({
				name: form.name,
				email: form.email,
				profileImage: sanitizeProfileImageForDb(form.profileImage),
				bio: form.bio,
				socialLinks: form.socialLinks,
				themePreference: form.themePreference,
			});
			await refreshSession?.();
			persistLocalProfile({ name: form.name, email: form.email, profileImage: resolveProfileImageSrc(form.profileImage) });
			setToast({ type: 'success', message: 'Profile updated successfully' });
		} catch (err) {
			setToast({ type: 'error', message: err?.message || 'Unable to save profile.' });
		} finally {
			setSaving(false);
		}
	};

	useEffect(() => {
		return () => {
			if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
		};
	}, []);

	return (
		<div className="app-container">
			<Sidebar />
			<main className="main-content">
				<header className="header">
					<div className="user-welcome">
						<h1>Edit Profile</h1>
						<p>Update your name and email used across your portfolios.</p>
					</div>
				</header>
				{toast ? (
					<div className={['toast-banner', toast?.type === 'success' ? 'toast-banner--success' : 'toast-banner--error'].join(' ')}>
						{toast?.message || ''}
					</div>
				) : null}

				<section className="edit-profile">
					<div className="edit-profile__card">
						<div className="edit-profile__aside">
							<div className="edit-profile__avatarWrap">
								<button
									type="button"
									className="edit-profile__avatarBtn"
									onClick={handlePickAvatar}
									disabled={loading || saving || avatarUploading}
									aria-label="Change profile photo"
								>
									<div className={['edit-profile__avatarRing', avatarUploading ? 'is-loading' : ''].join(' ')}>
										{avatarSrc ? (
											<img
												className="edit-profile__avatarImg"
												src={avatarSrc}
												alt=""
												onError={() => setForm((prev) => ({ ...prev, profileImage: '' }))}
											/>
										) : (
											<div className="edit-profile__avatar" aria-hidden="true">
												{initials}
											</div>
										)}
									</div>
									<div className="edit-profile__avatarOverlay">
										<span className="edit-profile__avatarOverlayText">Change Photo</span>
									</div>
								</button>
								<input
									ref={fileRef}
									className="edit-profile__file"
									type="file"
									accept="image/*"
									onChange={handleAvatarSelected}
									disabled={loading || saving || avatarUploading}
								/>
							</div>
							<div className="edit-profile__asideText">
								<h2 className="edit-profile__name">
									{form.name || 'Your Name'}
								</h2>
								<p className="edit-profile__email">{form.email || 'you@email.com'}</p>
								<p className="edit-profile__hint">
									Changes save to your account.
								</p>
							</div>
						</div>

						<form className="edit-profile__form" onSubmit={onSubmit}>
							<div className="edit-profile__grid">
								<div className="edit-profile__field">
									<label className="edit-profile__label" htmlFor="name">
										Full name
									</label>
									<input
										id="name"
										className="edit-profile__input"
										value={form.name}
										onChange={onChange('name')}
										placeholder="e.g., Alex Johnson"
										disabled={loading || saving || avatarUploading}
										autoComplete="name"
									/>
								</div>

								<div className="edit-profile__field">
									<label className="edit-profile__label" htmlFor="email">
										Email
									</label>
									<input
										id="email"
										type="email"
										className="edit-profile__input"
										value={form.email}
										onChange={onChange('email')}
										placeholder="you@email.com"
										disabled={loading || saving || avatarUploading}
										autoComplete="email"
									/>
								</div>

								<div className="edit-profile__field edit-profile__field--full">
									<label className="edit-profile__label" htmlFor="bio">
										Bio <span className="edit-profile__labelHint">{String(form.bio || '').length}/300</span>
									</label>
									<textarea
										id="bio"
										className="edit-profile__textarea"
										value={form.bio}
										onChange={onBioChange}
										placeholder="Write a short ‘About Me’ (max 300 characters)."
										disabled={loading || saving || avatarUploading}
										rows={5}
									/>
								</div>

								<div className="edit-profile__field edit-profile__field--full">
									<div className="edit-profile__sectionTitle">Social links</div>
									<div className="edit-profile__socialGrid">
										<div className="edit-profile__socialField">
											<div className="edit-profile__socialIcon" aria-hidden="true"><Github size={18} /></div>
											<input
												className="edit-profile__input edit-profile__input--icon"
												value={form.socialLinks?.github || ''}
												onChange={onSocialChange('github')}
												placeholder="https://github.com/username"
												disabled={loading || saving || avatarUploading}
												autoComplete="url"
											/>
										</div>
										<div className="edit-profile__socialField">
											<div className="edit-profile__socialIcon" aria-hidden="true"><Linkedin size={18} /></div>
											<input
												className="edit-profile__input edit-profile__input--icon"
												value={form.socialLinks?.linkedin || ''}
												onChange={onSocialChange('linkedin')}
												placeholder="https://linkedin.com/in/username"
												disabled={loading || saving || avatarUploading}
												autoComplete="url"
											/>
										</div>
										<div className="edit-profile__socialField">
											<div className="edit-profile__socialIcon" aria-hidden="true"><Globe size={18} /></div>
											<input
												className="edit-profile__input edit-profile__input--icon"
												value={form.socialLinks?.website || ''}
												onChange={onSocialChange('website')}
												placeholder="https://yourwebsite.com"
												disabled={loading || saving || avatarUploading}
												autoComplete="url"
											/>
										</div>
									</div>
								</div>

								<div className="edit-profile__field edit-profile__field--full">
									<div className="edit-profile__row">
										<div>
											<div className="edit-profile__sectionTitle">Appearance</div>
											<div className="edit-profile__muted">Dark mode preference syncs across devices.</div>
										</div>
										<button
											type="button"
											className={['edit-profile__themeToggle', theme === 'dark' ? 'is-dark' : 'is-light'].join(' ')}
											onClick={() => {
												toggleTheme?.();
												setForm((prev) => ({ ...prev, themePreference: prev.themePreference === 'dark' ? 'light' : 'dark' }));
											}}
											disabled={loading || saving || avatarUploading}
											aria-label="Toggle dark mode"
										>
											<span className="edit-profile__themeKnob" aria-hidden="true" />
											<span className="edit-profile__themeIcon" aria-hidden="true">
												{theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
											</span>
										</button>
									</div>
								</div>
							</div>

							<div className="edit-profile__actions">
								<button
									type="submit"
									className="btn btn-primary edit-profile__saveBtn"
									disabled={loading || saving || avatarUploading}
								>
									<span className="edit-profile__saveBtnText">{saving ? 'Saving…' : 'Save Changes'}</span>
									{saving ? <Loader2 className="edit-profile__spinner" size={18} /> : null}
								</button>
								<div className="edit-profile__status" role="status">
									{loading ? 'Loading profile…' : ' '} 
								</div>
							</div>
						</form>
					</div>
				</section>
			</main>
		</div>
	);
}
