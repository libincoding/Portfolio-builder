import { useEffect, useMemo, useRef, useState } from 'react';
import Button from './Button.jsx';
import Input from './Input.jsx';
import Select from './Select.jsx';
import TextArea from './TextArea.jsx';
import { FEEDBACK_ISSUE_TYPES, safeTrim, validateFeedbackDraft } from '../utils/validators.js';
import { submitFeedback } from '../services/feedbackService.js';

const ISSUE_TYPE_OPTIONS = [
	{ value: '', label: 'Select…', disabled: true },
	{ value: 'bug', label: 'Bug' },
	{ value: 'feature', label: 'Feature request' },
];

const SEVERITY_OPTIONS = [
	{ value: '', label: 'Select…', disabled: true },
	{ value: 'low', label: 'Low' },
	{ value: 'medium', label: 'Medium' },
	{ value: 'high', label: 'High' },
	{ value: 'critical', label: 'Critical' },
];

const overlayStyle = {
	position: 'fixed',
	inset: 0,
	background: 'rgba(0, 0, 0, 0.75)',
	backdropFilter: 'blur(10px)',
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	zIndex: 9999,
	padding: 16,
};

const contentStyle = {
	background: 'linear-gradient(145deg, rgba(26, 26, 40, 0.95), rgba(10, 10, 15, 0.98))',
	border: '1px solid rgba(255, 255, 255, 0.1)',
	borderRadius: 20,
	padding: 22,
	maxWidth: 760,
	width: '100%',
	maxHeight: '90vh',
	overflowY: 'auto',
	position: 'relative',
	boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6)',
	color: 'var(--luxury-text, #f8fafc)',
};

const closeStyle = {
	position: 'absolute',
	top: 12,
	right: 12,
	background: 'rgba(255, 255, 255, 0.06)',
	border: '1px solid rgba(255, 255, 255, 0.12)',
	color: 'var(--luxury-text, #f8fafc)',
	borderRadius: 999,
	width: 36,
	height: 36,
	cursor: 'pointer',
	fontSize: 18,
	display: 'grid',
	placeItems: 'center',
};

/**
 * FeedbackModal
 *
 * Collects bug reports / feature requests and persists them in Supabase when available.
 * Falls back to localStorage when Supabase is unavailable or insert fails.
 */
export default function FeedbackModal({ open, onClose, defaultEmail, defaultIssueType, user }) {
	const emailRef = useRef(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [success, setSuccess] = useState('');
	const [fieldErrors, setFieldErrors] = useState({});

	const initialForm = useMemo(
		() => ({
			email: safeTrim(defaultEmail),
			issueType: FEEDBACK_ISSUE_TYPES.includes(safeTrim(defaultIssueType)) ? safeTrim(defaultIssueType) : '',
			severity: '',
			description: '',
		}),
		[defaultEmail, defaultIssueType]
	);

	const [form, setForm] = useState(initialForm);

	useEffect(() => {
		if (!open) return;
		setForm(initialForm);
		setSaving(false);
		setError('');
		setSuccess('');
		setFieldErrors({});
	}, [open, initialForm]);

	useEffect(() => {
		if (!open) return;
		const prevOverflow = document?.body?.style?.overflow;
		if (document?.body?.style) document.body.style.overflow = 'hidden';
		const onKeyDown = (e) => {
			if (e.key === 'Escape') onClose?.();
		};
		window.addEventListener('keydown', onKeyDown);
		const t = window.setTimeout(() => emailRef.current?.focus?.(), 0);
		return () => {
			window.clearTimeout(t);
			window.removeEventListener('keydown', onKeyDown);
			if (document?.body?.style) document.body.style.overflow = prevOverflow || '';
		};
	}, [open, onClose]);

	if (!open) return null;

	const onSubmit = async (e) => {
		e.preventDefault();
		setError('');
		setSuccess('');
		setFieldErrors({});

		const { errors, ok } = validateFeedbackDraft(form);
		if (!ok) {
			setFieldErrors(errors);
			return;
		}

		setSaving(true);
		try {
			const result = await submitFeedback(form, { user });
			setSuccess(result?.stored === 'supabase' ? 'Submitted. Thanks for the feedback.' : 'Saved locally. Thanks for the feedback.');
			setForm((s) => ({ ...s, description: '' }));
		} catch (err) {
			if (err?.code === 'VALIDATION_ERROR' && err?.fieldErrors) {
				setFieldErrors(err.fieldErrors);
				return;
			}
			console.warn('Feedback submission failed', err);
			setError(err?.message || 'Unable to submit feedback.');
		} finally {
			setSaving(false);
		}
	};

	return (
		<div
			className="template-modal"
			role="dialog"
			aria-modal="true"
			aria-label="Report an issue"
			style={overlayStyle}
			onMouseDown={(e) => {
				if (e.target === e.currentTarget) onClose?.();
			}}
		>
			<div className="modal-content" style={contentStyle}>
				<button
					className="modal-close"
					style={closeStyle}
					onClick={onClose}
					aria-label="Close feedback form"
					type="button"
				>
					×
				</button>

				<div className="modal-header" style={{ marginBottom: 18 }}>
					<div
						className="template-accent-large"
						style={{ background: 'var(--luxury-gradient-2, linear-gradient(135deg,#4facfe,#00f2fe,#43e97b))', width: 80, height: 6, borderRadius: 999 }}
					/>
					<div>
						<h2 style={{ margin: 0 }}>Report a bug / request a feature</h2>
						<p className="modal-subtitle" style={{ color: 'var(--luxury-text-secondary, #cbd5e1)', margin: '6px 0 0 0' }}>
							Share details so we can improve the editor.
						</p>
					</div>
				</div>

				<form onSubmit={onSubmit} style={{ display: 'grid', gap: 14 }}>
					<div style={{ display: 'grid', gap: 6 }}>
						<label htmlFor="feedback-email" style={{ fontWeight: 700, color: 'var(--luxury-text-secondary)' }}>
							Email
						</label>
						<Input
							id="feedback-email"
							ref={emailRef}
							type="email"
							autoComplete="email"
							placeholder="you@domain.com"
							fullWidth
							value={form.email}
							invalid={Boolean(fieldErrors.email)}
							onValueChange={(v) => setForm((s) => ({ ...s, email: v }))}
							disabled={saving}
						/>
						{fieldErrors.email ? (
							<div role="alert" style={{ color: '#ef4444', fontWeight: 700, fontSize: 12 }}>
								{fieldErrors.email}
							</div>
						) : null}
					</div>

					<div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
						<div style={{ display: 'grid', gap: 6 }}>
							<label htmlFor="feedback-type" style={{ fontWeight: 700, color: 'var(--luxury-text-secondary)' }}>
								Issue type
							</label>
							<Select
								id="feedback-type"
								fullWidth
								options={ISSUE_TYPE_OPTIONS}
								value={form.issueType}
								invalid={Boolean(fieldErrors.issueType)}
								onValueChange={(v) => setForm((s) => ({ ...s, issueType: v }))}
								disabled={saving}
							/>
							{fieldErrors.issueType ? (
								<div role="alert" style={{ color: '#ef4444', fontWeight: 700, fontSize: 12 }}>
									{fieldErrors.issueType}
								</div>
							) : null}
						</div>

						<div style={{ display: 'grid', gap: 6 }}>
							<label htmlFor="feedback-severity" style={{ fontWeight: 700, color: 'var(--luxury-text-secondary)' }}>
								Severity
							</label>
							<Select
								id="feedback-severity"
								fullWidth
								options={SEVERITY_OPTIONS}
								value={form.severity}
								invalid={Boolean(fieldErrors.severity)}
								onValueChange={(v) => setForm((s) => ({ ...s, severity: v }))}
								disabled={saving}
							/>
							{fieldErrors.severity ? (
								<div role="alert" style={{ color: '#ef4444', fontWeight: 700, fontSize: 12 }}>
									{fieldErrors.severity}
								</div>
							) : null}
						</div>
					</div>

					<div style={{ display: 'grid', gap: 6 }}>
						<label htmlFor="feedback-description" style={{ fontWeight: 700, color: 'var(--luxury-text-secondary)' }}>
							Description
						</label>
						<TextArea
							id="feedback-description"
							fullWidth
							rows={7}
							placeholder="What happened? What did you expect? Steps to reproduce?"
							value={form.description}
							invalid={Boolean(fieldErrors.description)}
							onValueChange={(v) => setForm((s) => ({ ...s, description: v }))}
							disabled={saving}
						/>
						<div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
							{fieldErrors.description ? (
								<div role="alert" style={{ color: '#ef4444', fontWeight: 700, fontSize: 12 }}>
									{fieldErrors.description}
								</div>
							) : (
								<div style={{ color: 'var(--luxury-text-secondary)', fontSize: 12 }}>
									Minimum 20 characters.
								</div>
							)}
							<div style={{ color: 'var(--luxury-text-secondary)', fontSize: 12 }}>
								{safeTrim(form.description).length}/5000
							</div>
						</div>
					</div>

					{error ? (
						<div role="alert" style={{ color: '#fff', background: '#ef4444', padding: '10px 12px', borderRadius: 10, fontWeight: 800 }}>
							{error}
						</div>
					) : null}
					{success ? (
						<div role="status" aria-live="polite" style={{ color: '#0f172a', background: '#a7f3d0', padding: '10px 12px', borderRadius: 10, fontWeight: 900 }}>
							{success}
						</div>
					) : null}

					<div className="modal-actions" style={{ marginTop: 6 }}>
						<Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
							Close
						</Button>
						<Button type="submit" loading={saving}>
							Submit
						</Button>
					</div>
				</form>
			</div>
		</div>
	);
}
