import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useParams } from 'react-router-dom';
import '../styles/preview-portfolio.css';

const API_BASE = String(import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
const FALLBACK_AVATAR =
	'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=600&q=80';

const asText = (value) => String(value ?? '').trim();
const asArray = (value) => (Array.isArray(value) ? value : []);
const asObject = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

const firstNonEmpty = (...values) => {
	for (const value of values) {
		const text = asText(value);
		if (text) return text;
	}
	return '';
};

const normalizeExternalLink = (value) => {
	const raw = asText(value);
	if (!raw) return '';
	if (/^(https?:\/\/|mailto:|tel:)/i.test(raw)) return raw;
	return `https://${raw}`;
};

const normalizeTechStack = (value) => {
	if (Array.isArray(value)) return value.map((item) => asText(item)).filter(Boolean);
	const text = asText(value);
	if (!text) return [];
	return text
		.split(/[,|/]/)
		.map((item) => item.trim())
		.filter(Boolean);
};

const extractPayload = (rawData) => {
	if (Array.isArray(rawData)) return rawData[0] || null;
	const root = asObject(rawData);
	if (!Object.keys(root).length) return null;

	if (Array.isArray(root.data)) return root.data[0] || null;
	if (root.data && typeof root.data === 'object') {
		const nested = asObject(root.data);
		if (nested.portfolio) return asObject(nested.portfolio);
		return nested;
	}

	if (Array.isArray(root.portfolio)) return root.portfolio[0] || null;
	if (root.portfolio && typeof root.portfolio === 'object') return asObject(root.portfolio);

	return root;
};

const normalizePortfolio = (raw) => {
	const source = asObject(raw);
	const personal = asObject(source.personal || source.personalInfo || source.profile);
	const contact = asObject(source.contact || source.contactInfo);
	const social = asObject(source.social || source.socialLinks);

	const name = firstNonEmpty(source.name, source.fullName, personal.name, personal.fullName, source.title, source.heading);
	const role = firstNonEmpty(source.title, source.role, source.headline, personal.title, personal.role);
	const bio = firstNonEmpty(
		source.bio,
		source.about,
		source.summary,
		source.description,
		personal.bio,
		personal.about,
		source.tagline
	);
	const profileImage = firstNonEmpty(source.profileImage, source.avatar, source.image, personal.profileImage, personal.avatar);

	const skills = asArray(source.skills || source.skillset)
		.map((item) => (typeof item === 'string' ? asText(item) : firstNonEmpty(item?.name, item?.title, item?.skill, item?.label)))
		.filter(Boolean);

	const education = asArray(source.education).map((item, index) => {
		const row = asObject(item);
		return {
			id: firstNonEmpty(row.id, row._id, `education_${index}`),
			institution: firstNonEmpty(row.institution, row.school, row.university),
			degree: firstNonEmpty(row.degree, row.program, row.course),
			year: firstNonEmpty(row.year, row.period, row.duration),
			description: firstNonEmpty(row.description, row.details, row.summary),
		};
	}).filter((item) => item.institution || item.degree || item.year || item.description);

	const experience = asArray(source.experience).map((item, index) => {
		const row = asObject(item);
		return {
			id: firstNonEmpty(row.id, row._id, `experience_${index}`),
			company: firstNonEmpty(row.company, row.organization, row.org),
			position: firstNonEmpty(row.position, row.role, row.title),
			duration: firstNonEmpty(row.duration, row.period, row.dates),
			description: firstNonEmpty(row.description, row.details, row.summary),
		};
	}).filter((item) => item.company || item.position || item.duration || item.description);

	let projects = asArray(source.projects).map((item, index) => {
		const row = asObject(item);
		return {
			id: firstNonEmpty(row.id, row._id, `project_${index}`),
			title: firstNonEmpty(row.title, row.name, `Project ${index + 1}`),
			description: firstNonEmpty(row.description, row.summary),
			technologies: normalizeTechStack(row.technologies || row.techStack || row.tags || row.tech),
			projectLink: firstNonEmpty(row.projectLink, row.link, row.url, row.liveUrl),
			githubLink: firstNonEmpty(row.githubLink, row.github, row.githubUrl, row.sourceCode),
		};
	}).filter((item) => item.title || item.description || item.projectLink || item.githubLink);

	if (!projects.length && Array.isArray(source.items)) {
		projects = source.items.map((item, index) => {
			const row = asObject(item);
			return {
				id: firstNonEmpty(row.id, row._id, `project_item_${index}`),
				title: firstNonEmpty(row.title, row.name, `Project ${index + 1}`),
				description: firstNonEmpty(row.description, row.summary),
				technologies: normalizeTechStack(row.technologies || row.techStack || row.tags || row.tech),
				projectLink: firstNonEmpty(row.projectLink, row.link, row.url),
				githubLink: firstNonEmpty(row.githubLink, row.github, row.githubUrl),
			};
		}).filter((item) => item.title || item.description || item.projectLink || item.githubLink);
	}

	const socialLinks = {
		linkedin: firstNonEmpty(social.linkedin, social.linkedIn, contact.linkedin, source.linkedin),
		github: firstNonEmpty(social.github, contact.github, source.github),
		twitter: firstNonEmpty(social.twitter, social.x, contact.twitter, source.twitter),
		website: firstNonEmpty(social.website, social.portfolio, contact.website, source.website, source.portfolioWebsite),
	};

	return {
		name: name || 'Portfolio Preview',
		role,
		profileImage,
		bio,
		about: firstNonEmpty(source.about, source.bio, source.summary, source.description, bio),
		contact: {
			email: firstNonEmpty(contact.email, source.email),
			phone: firstNonEmpty(contact.phone, source.phone),
			location: firstNonEmpty(contact.location, source.location),
			website: firstNonEmpty(contact.website, source.website, source.portfolioWebsite, socialLinks.website),
		},
		skills,
		education,
		experience,
		projects,
		socialLinks,
	};
};

const Section = ({ id, title, children }) => (
	<section id={id} className="ppv-section">
		<h2>{title}</h2>
		{children}
	</section>
);

const Timeline = ({ items, type }) => (
	<div className="ppv-timeline">
		{items.map((item) => (
			<article key={item.id} className="ppv-timeline-card">
				<div className="ppv-timeline-dot" />
				<div className="ppv-timeline-content">
					<h3>{type === 'education' ? item.institution : item.position || item.company}</h3>
					<p className="ppv-timeline-meta">
						{type === 'education' ? item.degree : item.company}
						{item.year || item.duration ? <span>{type === 'education' ? item.year : item.duration}</span> : null}
					</p>
					{item.description ? <p>{item.description}</p> : null}
				</div>
			</article>
		))}
	</div>
);

const SocialAnchor = ({ href, label }) => {
	const safeHref = normalizeExternalLink(href);
	if (!safeHref) return null;
	return (
		<a href={safeHref} target="_blank" rel="noreferrer" className="ppv-link-chip">
			{label}
		</a>
	);
};

export default function PreviewPortfolio({ userId: userIdProp = '' }) {
	const params = useParams();
	const resolvedUserId = asText(userIdProp || params.userId || params.id);

	const [portfolio, setPortfolio] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [reloadTick, setReloadTick] = useState(0);

	useEffect(() => {
		let cancelled = false;
		const controller = new AbortController();

		const fetchPortfolio = async () => {
			if (!resolvedUserId) {
				setError('Missing user id in URL. Please open this page with a valid user id.');
				setLoading(false);
				return;
			}

			setLoading(true);
			setError('');

			const pathUserId = encodeURIComponent(resolvedUserId);
			const legacyToken = typeof window !== 'undefined' ? asText(window.localStorage.getItem('token')) : '';
			const requestConfig = {
				withCredentials: true,
				signal: controller.signal,
				headers: legacyToken ? { Authorization: `Bearer ${legacyToken}` } : undefined,
			};

			const candidates = [
				`${API_BASE}/api/portfolio/${pathUserId}`,
				`${API_BASE}/api/portfolios/${pathUserId}`,
				`${API_BASE}/api/portfolios?userId=${pathUserId}`,
				`${API_BASE}/api/portfolios`,
			];

			let rawPayload = null;
			let lastErr = null;

			for (const url of candidates) {
				try {
					const response = await axios.get(url, requestConfig);
					const extracted = extractPayload(response?.data);
					if (extracted) {
						rawPayload = extracted;
						break;
					}
				} catch (err) {
					lastErr = err;
				}
			}

			if (!rawPayload) {
				const status = Number(lastErr?.response?.status || 0);
				const reason = status
					? `API request failed with status ${status}.`
					: (lastErr?.message || 'Unable to fetch portfolio right now.');
				throw new Error(reason);
			}

			if (!cancelled) {
				setPortfolio(normalizePortfolio(rawPayload));
				setLoading(false);
			}
		};

		fetchPortfolio().catch((err) => {
			if (cancelled || controller.signal.aborted) return;
			setError(asText(err?.message) || 'Unable to load portfolio preview.');
			setLoading(false);
		});

		return () => {
			cancelled = true;
			controller.abort();
		};
	}, [resolvedUserId, reloadTick]);

	const sections = useMemo(() => {
		if (!portfolio) return [];
		return [
			{ id: 'hero', label: 'Hero', show: Boolean(portfolio.name || portfolio.role || portfolio.bio) },
			{ id: 'about', label: 'About', show: Boolean(portfolio.about) },
			{ id: 'skills', label: 'Skills', show: portfolio.skills.length > 0 },
			{ id: 'education', label: 'Education', show: portfolio.education.length > 0 },
			{ id: 'experience', label: 'Experience', show: portfolio.experience.length > 0 },
			{ id: 'projects', label: 'Projects', show: portfolio.projects.length > 0 },
			{
				id: 'contact',
				label: 'Contact',
				show: Boolean(
					portfolio.contact.email ||
						portfolio.contact.phone ||
						portfolio.contact.location ||
						portfolio.contact.website ||
						portfolio.socialLinks.linkedin ||
						portfolio.socialLinks.github ||
						portfolio.socialLinks.twitter ||
						portfolio.socialLinks.website
				),
			},
		].filter((item) => item.show);
	}, [portfolio]);

	const scrollToSection = (id) => {
		const target = document.getElementById(id);
		if (!target) return;
		target.scrollIntoView({ behavior: 'smooth', block: 'start' });
	};

	if (loading) {
		return (
			<main className="ppv-page">
				<div className="ppv-shell ppv-loading">
					<div className="ppv-skeleton ppv-skeleton-hero" />
					<div className="ppv-skeleton-grid">
						<div className="ppv-skeleton" />
						<div className="ppv-skeleton" />
						<div className="ppv-skeleton" />
					</div>
				</div>
			</main>
		);
	}

	if (error) {
		return (
			<main className="ppv-page">
				<div className="ppv-shell ppv-state-card">
					<h1>Unable to load portfolio preview</h1>
					<p>{error}</p>
					<button type="button" className="ppv-primary-btn" onClick={() => setReloadTick((value) => value + 1)}>
						Retry
					</button>
				</div>
			</main>
		);
	}

	if (!portfolio) {
		return (
			<main className="ppv-page">
				<div className="ppv-shell ppv-state-card">
					<h1>No portfolio data found</h1>
					<p>There is no portfolio content to preview for this user yet.</p>
				</div>
			</main>
		);
	}

	const shortBio = portfolio.bio && portfolio.bio.length > 180 ? `${portfolio.bio.slice(0, 177)}...` : portfolio.bio;

	return (
		<main className="ppv-page">
			<div className="ppv-shell">
				{/* Sticky nav gives smooth section jumps like a real portfolio site */}
				<header className="ppv-nav-wrap">
					<div className="ppv-nav-brand">
						<span>Portfolio Preview</span>
						<strong>{portfolio.name || 'Professional Portfolio'}</strong>
					</div>
					<nav className="ppv-nav" aria-label="Preview sections">
						{sections.map((section) => (
							<button key={section.id} type="button" onClick={() => scrollToSection(section.id)}>
								{section.label}
							</button>
						))}
					</nav>
				</header>

				<section id="hero" className="ppv-hero">
					<img src={portfolio.profileImage || FALLBACK_AVATAR} alt={`${portfolio.name || 'Portfolio'} profile`} className="ppv-avatar" />
					<div>
						<p className="ppv-kicker">Hello, I am</p>
						<h1>{portfolio.name}</h1>
						{portfolio.role ? <h2>{portfolio.role}</h2> : null}
						{shortBio ? <p>{shortBio}</p> : null}
					</div>
				</section>

				{portfolio.about ? (
					<Section id="about" title="About">
						<p className="ppv-body-text">{portfolio.about}</p>
					</Section>
				) : null}

				{portfolio.skills.length ? (
					<Section id="skills" title="Skills">
						<div className="ppv-skill-grid">
							{portfolio.skills.map((skill, index) => (
								<span key={`${skill}_${index}`} className="ppv-skill-chip">
									{skill}
								</span>
							))}
						</div>
					</Section>
				) : null}

				{portfolio.education.length ? (
					<Section id="education" title="Education">
						<Timeline items={portfolio.education} type="education" />
					</Section>
				) : null}

				{portfolio.experience.length ? (
					<Section id="experience" title="Experience">
						<Timeline items={portfolio.experience} type="experience" />
					</Section>
				) : null}

				{portfolio.projects.length ? (
					<Section id="projects" title="Projects">
						<div className="ppv-project-grid">
							{portfolio.projects.map((project) => (
								<article key={project.id} className="ppv-project-card">
									<h3>{project.title}</h3>
									{project.description ? <p>{project.description}</p> : null}
									{project.technologies.length ? (
										<div className="ppv-tech-stack">
											{project.technologies.map((tech, idx) => (
												<span key={`${project.id}_${tech}_${idx}`}>{tech}</span>
											))}
										</div>
									) : null}
									<div className="ppv-project-links">
										{project.projectLink ? (
											<a href={normalizeExternalLink(project.projectLink)} target="_blank" rel="noreferrer">
												Live Project
											</a>
										) : null}
										{project.githubLink ? (
											<a href={normalizeExternalLink(project.githubLink)} target="_blank" rel="noreferrer">
												GitHub
											</a>
										) : null}
									</div>
								</article>
							))}
						</div>
					</Section>
				) : null}

				{(portfolio.contact.email ||
					portfolio.contact.phone ||
					portfolio.contact.location ||
					portfolio.contact.website ||
					portfolio.socialLinks.linkedin ||
					portfolio.socialLinks.github ||
					portfolio.socialLinks.twitter ||
					portfolio.socialLinks.website) ? (
					<Section id="contact" title="Contact">
						<div className="ppv-contact-grid">
							<div className="ppv-contact-card">
								<h3>Reach me</h3>
								{portfolio.contact.email ? <p>Email: <a href={`mailto:${portfolio.contact.email}`}>{portfolio.contact.email}</a></p> : null}
								{portfolio.contact.phone ? <p>Phone: <a href={`tel:${portfolio.contact.phone}`}>{portfolio.contact.phone}</a></p> : null}
								{portfolio.contact.location ? <p>Location: {portfolio.contact.location}</p> : null}
								{portfolio.contact.website ? (
									<p>
										Website:{' '}
										<a href={normalizeExternalLink(portfolio.contact.website)} target="_blank" rel="noreferrer">
											{portfolio.contact.website}
										</a>
									</p>
								) : null}
							</div>

							<div className="ppv-contact-card">
								<h3>Social links</h3>
								<div className="ppv-social-list">
									<SocialAnchor href={portfolio.socialLinks.linkedin} label="LinkedIn" />
									<SocialAnchor href={portfolio.socialLinks.github} label="GitHub" />
									<SocialAnchor href={portfolio.socialLinks.twitter} label="Twitter" />
									<SocialAnchor href={portfolio.socialLinks.website} label="Portfolio" />
								</div>
							</div>
						</div>
					</Section>
				) : null}
			</div>
		</main>
	);
}
