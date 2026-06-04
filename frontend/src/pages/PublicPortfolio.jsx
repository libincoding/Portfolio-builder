import React, { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import { getQuickCreateTemplateByType } from '../templates/quickCreateTemplates.js';
import '../styles/quick-create.css';
import { getStorageNamespace, scopedDocumentKey, scopedKey } from '../utils/storageScope.js';
import { normalizeExternalUrl } from '../utils/url.js';

const STORAGE_PREFIX = 'portfolioBuilder:document:v1';
const storageKeyForPortfolioId = (portfolioId) => scopedDocumentKey(STORAGE_PREFIX, portfolioId);
const legacyProjectStudioProjectsKey = 'portfolioBuilderProjects';
const legacyProjectStudioProfileKey = 'portfolioBuilderProfile';

const readJson = (key) => {
	if (typeof window === 'undefined') return null;
	const raw = window.localStorage.getItem(key);
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		return null;
	}
};

const sortBlocks = (blocks) => [...(blocks || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

const readStudioProjects = () => {
	const namespace = getStorageNamespace();
	const raw =
		readJson(scopedKey('portfolioBuilder:projects:v1', namespace)) ??
		(namespace === 'guest' ? readJson(legacyProjectStudioProjectsKey) : null);
	if (!Array.isArray(raw)) return [];
	return raw
		.filter((p) => p && typeof p === 'object')
		.map((p) => ({
			id: p.id,
			title: (p.title || '').toString().trim(),
			description: (p.description || '').toString().trim(),
			link: (p.liveUrl || p.githubUrl || p.link || '').toString().trim(),
			techStack: Array.isArray(p.technologies)
				? p.technologies
				: typeof p.technologies === 'string'
					? p.technologies.split(',').map((t) => t.trim()).filter(Boolean)
					: Array.isArray(p.techStack)
						? p.techStack
						: [],
		}))
		.filter((p) => p.title || p.description || p.link || (p.techStack && p.techStack.length));
};

const readStudioProfileImage = () => {
	const namespace = getStorageNamespace();
	const profile =
		readJson(scopedKey('portfolioBuilder:profile:v1', namespace)) ??
		(namespace === 'guest' ? readJson(legacyProjectStudioProfileKey) : null);
	if (!profile || typeof profile !== 'object') return '';
	return profile.profileImage || '';
};

export default function PublicPortfolio() {
	const { id } = useParams();
	const navigate = useNavigate();

	const doc = useMemo(() => {
		if (!id) return null;
		return readJson(storageKeyForPortfolioId(id));
	}, [id]);

	const quickTemplate = useMemo(() => {
		const type = doc?.quickCreateTemplate;
		return type ? getQuickCreateTemplateByType(type) : null;
	}, [doc]);

	const blocks = useMemo(() => sortBlocks(doc?.blocks), [doc]);
	const hero = useMemo(() => blocks.find((b) => b.type === 'hero'), [blocks]);
	const profileImage = useMemo(() => readStudioProfileImage(), []);
	const avatarUrl = hero?.props?.avatarUrl || profileImage;
	const studioProjects = useMemo(() => readStudioProjects(), []);
	const projectBlocks = useMemo(() => blocks.filter((b) => b.type === 'projects'), [blocks]);
	const fallbackProjects = useMemo(() => {
		if (projectBlocks.length) return [];
		return studioProjects;
	}, [projectBlocks.length, studioProjects]);

	const heroBackground = quickTemplate?.previewImage
		? `linear-gradient(145deg, rgba(0,0,0,0.72), rgba(0,0,0,0.10)), url(${quickTemplate.previewImage})`
		: 'var(--luxury-gradient-2)';

	if (!id) {
		return (
			<div className="page-container quick-create-page">
				<Navbar />
				<div className="page-content">
					<section className="card-surface" style={{ padding: 18 }}>
						<h2 style={{ marginTop: 0 }}>Missing portfolio id</h2>
						<button className="btn btn-secondary" type="button" onClick={() => navigate('/quick-create')}>
							Go to Quick Create
						</button>
					</section>
				</div>
			</div>
		);
	}

	if (!doc) {
		return (
			<div className="page-container quick-create-page">
				<Navbar />
				<div className="page-content">
					<section className="card-surface" style={{ padding: 18 }}>
						<h2 style={{ marginTop: 0 }}>Portfolio not found</h2>
						<p style={{ color: 'var(--luxury-text-secondary)' }}>
							This public portfolio is not available locally yet.
						</p>
						<div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
							<button className="btn btn-secondary" type="button" onClick={() => navigate('/quick-create')}>
								Go to Quick Create
							</button>
							<button className="btn btn-outline" type="button" onClick={() => navigate(`/portfolio/${id}/edit`)}>
								Open Builder
							</button>
						</div>
					</section>
				</div>
			</div>
		);
	}

	return (
		<div className="page-container quick-create-page">
			<Navbar />

			<div className="page-content" style={{ maxWidth: 980 }}>
				<section className="portfolio-viewer card-surface" style={{ padding: 0, overflow: 'hidden' }}>
					<div className="viewer-hero" style={{ backgroundImage: heroBackground }}>
						<p className="eyebrow">Public Portfolio</p>
						{avatarUrl ? (
							<div style={{ marginTop: 12 }}>
								<img
									src={avatarUrl}
									alt="Profile"
									style={{
										width: 84,
										height: 84,
										borderRadius: 999,
										objectFit: 'cover',
										border: '1px solid rgba(255,255,255,0.25)',
										background: 'rgba(0,0,0,0.22)',
									}}
								/>
							</div>
						) : null}
						<h1 className="page-title">{hero?.props?.title || 'Portfolio'}</h1>
						<p className="page-subtitle">{hero?.props?.tagline || 'Welcome'}</p>
					</div>

					<div style={{ padding: 'var(--luxury-lg)' }}>
						<div className="viewer-grid">
							<div className="viewer-panel">
								<h3>Primary focus</h3>
								<p>{hero?.props?.focus || '—'}</p>
							</div>
							<div className="viewer-panel">
								<h3>Template</h3>
								<p>{quickTemplate?.name || doc.quickCreateTemplate}</p>
							</div>
							<div className="viewer-panel">
								<h3>Summary</h3>
								<p>{hero?.props?.summary || '—'}</p>
							</div>
							<div className="viewer-panel">
								<h3>Updated</h3>
								<p>{doc.updatedAt ? new Date(doc.updatedAt).toLocaleString() : '—'}</p>
							</div>
						</div>

						<div style={{ display: 'grid', gap: 18, marginTop: 20 }}>
							{[
								...blocks.filter((b) => b.type !== 'hero'),
								...(fallbackProjects.length
									? [
										{
											id: 'projects_fallback',
											type: 'projects',
											order: 999,
											props: { projects: fallbackProjects },
										},
									]
									: []),
							].map((block) => {
									if (block.type === 'about') {
										return (
											<div key={block.id} className="card-surface" style={{ padding: 18 }}>
												<h2 style={{ marginTop: 0 }}>About</h2>
												<p style={{ color: 'var(--luxury-text-secondary)' }}>{block.props.bio}</p>
											</div>
										);
									}

									if (block.type === 'skills') {
										return (
											<div key={block.id} className="card-surface" style={{ padding: 18 }}>
												<h2 style={{ marginTop: 0 }}>Skills</h2>
												<div className="preview-tiles">
													{(Array.isArray(block.props.skills) ? block.props.skills : []).map((s, idx) => (
														<span className="tile" key={`${s}_${idx}`}>
															{s}
														</span>
													))}
												</div>
											</div>
										);
									}

									if (block.type === 'projects') {
										const projects = Array.isArray(block.props.projects) ? block.props.projects : [];
										return (
											<div key={block.id} className="card-surface" style={{ padding: 18 }}>
												<h2 style={{ marginTop: 0 }}>Projects</h2>
												<div style={{ display: 'grid', gap: 12 }}>
													{projects.map((p, idx) => (
														<div
															key={p.id || idx}
															style={{
																border: '1px solid var(--luxury-border)',
																borderRadius: 18,
																padding: 14,
																background: 'rgba(255,255,255,0.02)',
																display: 'grid',
																gap: 8,
															}}
														>
															<strong style={{ fontSize: 16 }}>{p.title}</strong>
															<p style={{ margin: 0, color: 'var(--luxury-text-secondary)' }}>{p.description}</p>
															{normalizeExternalUrl(p.link) ? (
																<a
																	href={normalizeExternalUrl(p.link)}
																	target="_blank"
																	rel="noopener noreferrer"
																	style={{ color: 'var(--luxury-accent-light)' }}
																>
																	{p.link}
																</a>
															) : null}
														</div>
													))}
												</div>
											</div>
										);
									}

									if (block.type === 'education') {
										return (
											<div key={block.id} className="card-surface" style={{ padding: 18 }}>
												<h2 style={{ marginTop: 0 }}>Education</h2>
												<p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--luxury-text-secondary)' }}>
													{block.props.text || '—'}
												</p>
											</div>
										);
									}

									if (block.type === 'experience') {
										return (
											<div key={block.id} className="card-surface" style={{ padding: 18 }}>
												<h2 style={{ marginTop: 0 }}>Experience</h2>
												<p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--luxury-text-secondary)' }}>
													{block.props.text || '—'}
												</p>
											</div>
										);
									}

									if (block.type === 'contact') {
										const items = [
											{ label: 'Email', value: block.props.email },
											{ label: 'LinkedIn', value: block.props.linkedin },
											{ label: 'GitHub', value: block.props.github },
											{ label: 'Website', value: block.props.website },
											{ label: 'Resume', value: block.props.resumeUrl },
										].filter((i) => i.value);

										return (
											<div key={block.id} className="card-surface" style={{ padding: 18 }}>
												<h2 style={{ marginTop: 0 }}>Contact</h2>
												<div style={{ display: 'grid', gap: 8 }}>
													{items.length
														? items.map((i) => (
																<div key={i.label} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
																	<strong style={{ minWidth: 80 }}>{i.label}:</strong>
																	<span style={{ color: 'var(--luxury-text-secondary)' }}>{i.value}</span>
																</div>
															))
														: '—'}
												</div>
											</div>
										);
									}

									return null;
								})}
						</div>
					</div>
				</section>

				<div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
					<button className="btn btn-outline" type="button" onClick={() => navigate(`/portfolio/${id}/edit`)}>
						Edit in Builder
					</button>
					<button className="btn btn-secondary" type="button" onClick={() => navigate('/quick-create')}>
						Back to Quick Create
					</button>
				</div>
			</div>
		</div>
	);
}
