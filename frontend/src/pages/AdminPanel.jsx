import { useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/Sidebar.jsx';
import Button from '../components/Button.jsx';
import Input from '../components/Input.jsx';
import Select from '../components/Select.jsx';
import TextArea from '../components/TextArea.jsx';
import { listFeedback, updateFeedback } from '../services/feedbackService.js';
import { FEEDBACK_ISSUE_TYPES, FEEDBACK_STATUSES, safeTrim } from '../utils/validators.js';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const STATUS_OPTIONS = [
	{ value: '', label: 'All statuses' },
	...FEEDBACK_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ') })),
];

const TYPE_OPTIONS = [
	{ value: '', label: 'All types' },
	...FEEDBACK_ISSUE_TYPES.map((t) => ({ value: t, label: t === 'bug' ? 'Bug' : 'Feature request' })),
];

const toLabel = (value) => String(value || '').replace(/_/g, ' ');

export default function AdminPanel() {
	const [items, setItems] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [toast, setToast] = useState('');

	const metricsToken = String(import.meta.env.VITE_AUTH_METRICS_TOKEN || '').trim();
	const metricsEnabled = Boolean(metricsToken);
	const [authMetrics, setAuthMetrics] = useState(null);
	const [authMetricsLoading, setAuthMetricsLoading] = useState(false);
	const [authMetricsError, setAuthMetricsError] = useState('');

	const [statusFilter, setStatusFilter] = useState('');
	const [typeFilter, setTypeFilter] = useState('');
	const [search, setSearch] = useState('');

	const [selectedId, setSelectedId] = useState('');
	const selected = useMemo(() => items.find((i) => i.id === selectedId) || null, [items, selectedId]);

	const [draftStatus, setDraftStatus] = useState('');
	const [draftResponse, setDraftResponse] = useState('');
	const [draftNotes, setDraftNotes] = useState('');
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		const run = async () => {
			setLoading(true);
			setError('');
			try {
				const data = await listFeedback({
					limit: 200,
					status: statusFilter || undefined,
					issueType: typeFilter || undefined,
					search: search || undefined,
				});
				setItems(Array.isArray(data) ? data : []);
				setSelectedId((prev) => (prev && data?.some((d) => d.id === prev) ? prev : data?.[0]?.id || ''));
			} catch (e) {
				console.warn('Admin feedback list failed', e);
				setError(e?.message || 'Unable to load feedback submissions.');
				setItems([]);
				setSelectedId('');
			} finally {
				setLoading(false);
			}
		};
		run();
	}, [statusFilter, typeFilter, search]);

	useEffect(() => {
		if (!selected) {
			setDraftStatus('');
			setDraftResponse('');
			setDraftNotes('');
			return;
		}
		setDraftStatus(selected.status || 'new');
		setDraftResponse(selected.adminResponse || '');
		setDraftNotes(selected.adminNotes || '');
	}, [selected]);

	useEffect(() => {
		if (!metricsEnabled) return;
		let alive = true;
		const load = async () => {
			setAuthMetricsLoading(true);
			setAuthMetricsError('');
			try {
				const res = await fetch(`${BASE}/api/auth/metrics`, {
					headers: { 'x-metrics-token': metricsToken },
				});
				if (!res.ok) {
					const text = await res.text();
					throw new Error(text || 'Unable to load auth metrics.');
				}
				const json = await res.json();
				if (!alive) return;
				setAuthMetrics(json || null);
			} catch (e) {
				if (!alive) return;
				setAuthMetrics(null);
				setAuthMetricsError(e?.message || 'Unable to load auth metrics.');
			} finally {
				if (alive) setAuthMetricsLoading(false);
			}
		};
		load();
		const timer = window.setInterval(load, 10000);
		return () => {
			alive = false;
			window.clearInterval(timer);
		};
	}, [metricsEnabled, metricsToken]);

	const refresh = async () => {
		setLoading(true);
		setError('');
		try {
			const data = await listFeedback({
				limit: 200,
				status: statusFilter || undefined,
				issueType: typeFilter || undefined,
				search: search || undefined,
			});
			setItems(Array.isArray(data) ? data : []);
		} catch (e) {
			console.warn('Admin feedback refresh failed', e);
			setError(e?.message || 'Unable to refresh feedback submissions.');
		} finally {
			setLoading(false);
		}
	};

	const onSave = async () => {
		if (!selected?.id) return;
		setSaving(true);
		setToast('');
		setError('');
		try {
			const nextStatus = safeTrim(draftStatus) || selected.status || 'new';
			const isKnownStatus = FEEDBACK_STATUSES.includes(nextStatus);
			if (!isKnownStatus) throw new Error('Invalid status.');

			const nextResponse = safeTrim(draftResponse);
			const nextNotes = safeTrim(draftNotes);
			const nextResponseAt = nextResponse ? new Date().toISOString() : null;

			const updated = await updateFeedback(selected.id, {
				status: nextStatus,
				adminResponse: nextResponse,
				adminNotes: nextNotes,
				responseAt: nextResponseAt,
			});

			setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
			setToast('Saved.');
			window.setTimeout(() => setToast(''), 2200);
		} catch (e) {
			console.warn('Admin feedback update failed', e);
			setError(e?.message || 'Unable to update feedback submission.');
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="app-container">
			<Sidebar />
			<main className="main-content">
				<header className="header">
					<div className="user-welcome">
						<h1>Admin</h1>
						<p>Review and respond to user feedback submissions.</p>
					</div>
					<div className="hero-actions" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
						<Button variant="secondary" type="button" onClick={refresh} disabled={loading || saving}>
							Refresh
						</Button>
					</div>
				</header>

				{toast ? <div className="toast-banner">{toast}</div> : null}
				{error ? (
					<div
						role="alert"
						style={{
							color: '#fff',
							background: '#EF4444',
							padding: '10px 14px',
							borderRadius: 10,
							fontWeight: 800,
							marginBottom: 14,
						}}
					>
						{error}
					</div>
				) : null}

				<section className="card-surface" style={{ padding: 18, marginBottom: 18 }}>
					<div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
						<div>
							<div style={{ fontWeight: 900 }}>Authentication Analyser</div>
							<div style={{ marginTop: 4, color: 'var(--luxury-text-secondary)', fontWeight: 800, fontSize: 12 }}>
								{metricsEnabled ? 'Live auth failure metrics (5m rolling window).' : 'Set VITE_AUTH_METRICS_TOKEN to enable metrics.'}
							</div>
						</div>
						<div style={{ color: 'var(--luxury-text-secondary)', fontWeight: 900, fontSize: 12 }}>
							{authMetricsLoading ? 'Refreshing…' : authMetricsError ? 'Unavailable' : 'OK'}
						</div>
					</div>

					{authMetricsError ? (
						<div style={{ marginTop: 12, color: '#fff', background: '#EF4444', padding: '10px 14px', borderRadius: 10, fontWeight: 900 }}>
							{authMetricsError}
						</div>
					) : null}

					{authMetrics?.totals ? (
						<div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
							<div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--luxury-border)' }}>
								<div style={{ color: 'var(--luxury-text-secondary)', fontWeight: 900, fontSize: 12 }}>Attempts</div>
								<div style={{ marginTop: 6, fontWeight: 900, fontSize: 18 }}>{authMetrics.totals.attempts}</div>
							</div>
							<div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--luxury-border)' }}>
								<div style={{ color: 'var(--luxury-text-secondary)', fontWeight: 900, fontSize: 12 }}>Failures</div>
								<div style={{ marginTop: 6, fontWeight: 900, fontSize: 18 }}>{authMetrics.totals.failures}</div>
							</div>
							<div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--luxury-border)' }}>
								<div style={{ color: 'var(--luxury-text-secondary)', fontWeight: 900, fontSize: 12 }}>Failure rate</div>
								<div style={{ marginTop: 6, fontWeight: 900, fontSize: 18 }}>
									{`${((Number(authMetrics.totals.failureRate) || 0) * 100).toFixed(3)}%`}
								</div>
							</div>
							<div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--luxury-border)' }}>
								<div style={{ color: 'var(--luxury-text-secondary)', fontWeight: 900, fontSize: 12 }}>Window</div>
								<div style={{ marginTop: 6, fontWeight: 900, fontSize: 18 }}>{Math.round((Number(authMetrics.windowMs) || 0) / 60000)}m</div>
							</div>
						</div>
					) : null}

					{Array.isArray(authMetrics?.routes) && authMetrics.routes.length ? (
						<div style={{ marginTop: 14, overflow: 'auto' }}>
							<table style={{ width: '100%', borderCollapse: 'collapse' }}>
								<thead>
									<tr>
										<th style={{ textAlign: 'left', padding: 10, fontSize: 12, color: 'var(--luxury-text-secondary)' }}>Route</th>
										<th style={{ textAlign: 'right', padding: 10, fontSize: 12, color: 'var(--luxury-text-secondary)' }}>Attempts</th>
										<th style={{ textAlign: 'right', padding: 10, fontSize: 12, color: 'var(--luxury-text-secondary)' }}>Failures</th>
										<th style={{ textAlign: 'right', padding: 10, fontSize: 12, color: 'var(--luxury-text-secondary)' }}>Rate</th>
										<th style={{ textAlign: 'left', padding: 10, fontSize: 12, color: 'var(--luxury-text-secondary)' }}>Top codes</th>
									</tr>
								</thead>
								<tbody>
									{authMetrics.routes.slice(0, 8).map((r) => (
										<tr key={r.routeKey} style={{ borderTop: '1px solid var(--luxury-border)' }}>
											<td style={{ padding: 10, fontWeight: 900, fontSize: 12 }}>{r.routeKey}</td>
											<td style={{ padding: 10, textAlign: 'right', fontWeight: 900, fontSize: 12 }}>{r.attempts}</td>
											<td style={{ padding: 10, textAlign: 'right', fontWeight: 900, fontSize: 12 }}>{r.failures}</td>
											<td style={{ padding: 10, textAlign: 'right', fontWeight: 900, fontSize: 12 }}>
												{`${((Number(r.failureRate) || 0) * 100).toFixed(3)}%`}
											</td>
											<td style={{ padding: 10, fontSize: 12, color: 'var(--luxury-text-secondary)', fontWeight: 800 }}>
												{Array.isArray(r.codes) && r.codes.length ? r.codes.slice(0, 3).map((c) => `${c.code} (${c.failures})`).join(', ') : '—'}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					) : null}
				</section>

				<section className="card-surface" style={{ padding: 18 }}>
					<div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
						<div style={{ minWidth: 220 }}>
							<Select
								aria-label="Status filter"
								fullWidth
								options={STATUS_OPTIONS}
								value={statusFilter}
								onValueChange={(v) => setStatusFilter(v)}
							/>
						</div>
						<div style={{ minWidth: 220 }}>
							<Select
								aria-label="Type filter"
								fullWidth
								options={TYPE_OPTIONS}
								value={typeFilter}
								onValueChange={(v) => setTypeFilter(v)}
							/>
						</div>
						<div style={{ flex: 1, minWidth: 260 }}>
							<Input
								aria-label="Search"
								fullWidth
								placeholder="Search email or description…"
								value={search}
								onValueChange={(v) => setSearch(v)}
							/>
						</div>
					</div>
				</section>

				<section style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 18, alignItems: 'start' }}>
					<div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
						<div style={{ padding: 14, borderBottom: '1px solid var(--luxury-border)', display: 'flex', justifyContent: 'space-between' }}>
							<div style={{ fontWeight: 900 }}>Submissions</div>
							<div style={{ color: 'var(--luxury-text-secondary)', fontWeight: 800 }}>{items.length}</div>
						</div>
						<div style={{ maxHeight: '60vh', overflow: 'auto' }}>
							{loading ? (
								<div style={{ padding: 14, color: 'var(--luxury-text-secondary)' }}>Loading…</div>
							) : items.length ? (
								items.map((i) => {
									const isActive = i.id === selectedId;
									return (
										<button
											key={i.id}
											type="button"
											onClick={() => setSelectedId(i.id)}
											style={{
												width: '100%',
												textAlign: 'left',
												padding: 14,
												background: isActive ? 'rgba(255,255,255,0.06)' : 'transparent',
												border: 'none',
												borderBottom: '1px solid var(--luxury-border)',
												color: 'var(--luxury-text)',
												cursor: 'pointer',
											}}
										>
											<div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
												<div style={{ fontWeight: 900, fontSize: 13 }}>{i.email}</div>
												<div style={{ fontSize: 12, color: 'var(--luxury-text-secondary)', fontWeight: 800 }}>{toLabel(i.status)}</div>
											</div>
											<div style={{ marginTop: 6, fontSize: 12, color: 'var(--luxury-text-secondary)' }}>
												{toLabel(i.issueType)} · {toLabel(i.severity)}
											</div>
											<div style={{ marginTop: 8, fontSize: 12, lineHeight: 1.4, color: 'var(--luxury-text-secondary)' }}>
												{String(i.description || '').slice(0, 120)}
												{String(i.description || '').length > 120 ? '…' : ''}
											</div>
										</button>
									);
								})
							) : (
								<div style={{ padding: 14, color: 'var(--luxury-text-secondary)' }}>No submissions.</div>
							)}
						</div>
					</div>

					<div className="card-surface" style={{ padding: 18 }}>
						{!selected ? (
							<div style={{ color: 'var(--luxury-text-secondary)' }}>Select a submission to review.</div>
						) : (
							<div style={{ display: 'grid', gap: 14 }}>
								<div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
									<div>
										<div style={{ fontWeight: 900, fontSize: 16 }}>{selected.email}</div>
										<div style={{ marginTop: 6, color: 'var(--luxury-text-secondary)', fontWeight: 800, fontSize: 12 }}>
											{toLabel(selected.issueType)} · {toLabel(selected.severity)}
											{selected.createdAt ? ` · ${new Date(selected.createdAt).toLocaleString()}` : ''}
										</div>
									</div>
									<div style={{ minWidth: 200 }}>
										<Select
											aria-label="Status"
											fullWidth
											options={FEEDBACK_STATUSES.map((s) => ({ value: s, label: toLabel(s) }))}
											value={draftStatus}
											onValueChange={(v) => setDraftStatus(v)}
											disabled={saving}
										/>
									</div>
								</div>

								<div style={{ color: 'var(--luxury-text)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
									{selected.description}
								</div>

								<div style={{ display: 'grid', gap: 8 }}>
									<div style={{ fontWeight: 900 }}>Admin response</div>
									<TextArea
										aria-label="Admin response"
										rows={6}
										fullWidth
										placeholder="Write a response to the user…"
										value={draftResponse}
										onValueChange={(v) => setDraftResponse(v)}
										disabled={saving}
									/>
								</div>

								<div style={{ display: 'grid', gap: 8 }}>
									<div style={{ fontWeight: 900 }}>Internal notes</div>
									<TextArea
										aria-label="Admin notes"
										rows={4}
										fullWidth
										placeholder="Add internal-only notes…"
										value={draftNotes}
										onValueChange={(v) => setDraftNotes(v)}
										disabled={saving}
									/>
								</div>

								<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, alignItems: 'center' }}>
									<Button type="button" variant="secondary" onClick={() => setSelectedId('')} disabled={saving}>
										Clear
									</Button>
									<Button type="button" onClick={onSave} loading={saving}>
										Save
									</Button>
								</div>
							</div>
						)}
					</div>
				</section>
			</main>
		</div>
	);
}
