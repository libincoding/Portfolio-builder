'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, Star, Users, Award, Briefcase, Mail, Phone, MapPin } from 'lucide-react'
import './premium-templates.css'
import usePortfolioData from '../hooks/usePortfolioData.js'
import { resolveTemplateTheme } from '../utils/templateThemes.js'
import { formatExternalLink } from '../utils/templateDefaults.js'

export default function TemplateModernMinimal({ userId, theme = 'blue', sectionConfig, includeAnalyzer = true } = {}) {
	const [activeFilter, setActiveFilter] = useState('all')
	const { portfolio, sections, missing, loading, error, isEmpty, requestId, refresh } = usePortfolioData({
		userId,
		includeAnalyzer,
	})

	const resolvedTheme = useMemo(() => resolveTemplateTheme(theme), [theme])
	const themeStyle = useMemo(() => resolvedTheme.cssVars, [resolvedTheme])

	const visible = useMemo(() => ({ ...sections, ...(sectionConfig || {}) }), [sectionConfig, sections])

	const data = portfolio || {}
	const contact = data.contact || {}
	const name = String(data.name || '').trim() || 'Your Name'
	const title = String(data.title || '').trim() || 'Your Title'
	const about = String(data.about || '').trim()

	const skills = useMemo(() => (Array.isArray(data.skills) ? data.skills : []), [data.skills])
	const projects = useMemo(() => (Array.isArray(data.projects) ? data.projects : []), [data.projects])
	const experience = Array.isArray(data.experience) ? data.experience : []
	const education = Array.isArray(data.education) ? data.education : []

	const sectionHighlightStyle = useMemo(() => {
		const highlighted = new Set(Array.isArray(missing?.highlighted) ? missing.highlighted : [])
		const base = {
			border: '1px solid rgba(239, 68, 68, 0.5)',
			boxShadow: '0 0 0 3px rgba(239, 68, 68, 0.12)',
			borderRadius: 16,
		}
		return {
			has: (key) => highlighted.has(key),
			style: base,
		}
	}, [missing])

	const projectCategories = useMemo(() => {
		const raw = projects
			.map((p) => String(p?.category || '').trim().toLowerCase())
			.filter(Boolean)
		const uniq = Array.from(new Set(raw)).slice(0, 6)
		return ['all', ...uniq]
	}, [projects])

	const filteredProjects = useMemo(() => {
		if (activeFilter === 'all') return projects
		return projects.filter((p) => String(p?.category || '').trim().toLowerCase() === activeFilter)
	}, [activeFilter, projects])

	const statCards = useMemo(
		() => [
			{ number: `${projects.length}`, label: 'Projects', icon: <Briefcase /> },
			{ number: `${skills.length}`, label: 'Skills', icon: <Star /> },
			{ number: `${experience.length}`, label: 'Experience', icon: <Users /> },
			{ number: `${education.length}`, label: 'Education', icon: <Award /> },
		],
		[education.length, experience.length, projects.length, skills.length]
	)

	const skillColumns = useMemo(() => {
		const cols = 4
		const list = skills.slice(0, 24)
		if (!list.length) return Array.from({ length: cols }, () => [])
		return Array.from({ length: cols }, (_, col) => list.filter((_, idx) => idx % cols === col))
	}, [skills])

	if (loading) {
		return (
			<div className="template-minimal min-h-screen" style={themeStyle}>
				<nav className="minimal-nav py-4">
					<div className="container">
						<div className="flex items-center justify-between">
							<div className="flex items-center gap-3">
								<div className="w-10 h-10 bg-primary-600 rounded-xl" style={{ opacity: 0.25 }} />
								<div style={{ display: 'grid', gap: 6 }}>
									<div style={{ height: 14, width: 140, background: 'var(--gray-200)', borderRadius: 8 }} />
									<div style={{ height: 12, width: 110, background: 'var(--gray-200)', borderRadius: 8 }} />
								</div>
							</div>
							<div style={{ height: 36, width: 120, background: 'var(--gray-200)', borderRadius: 12 }} />
						</div>
					</div>
				</nav>
				<section className="section">
					<div className="container">
						<div className="max-w-3xl mx-auto text-center" style={{ display: 'grid', gap: 14 }}>
							<div style={{ height: 18, width: 160, margin: '0 auto', background: 'var(--gray-200)', borderRadius: 999 }} />
							<div style={{ height: 56, width: '92%', margin: '0 auto', background: 'var(--gray-200)', borderRadius: 18 }} />
							<div style={{ height: 18, width: '78%', margin: '0 auto', background: 'var(--gray-200)', borderRadius: 12 }} />
							<div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
								<div style={{ height: 44, width: 140, background: 'var(--gray-200)', borderRadius: 14 }} />
								<div style={{ height: 44, width: 140, background: 'var(--gray-200)', borderRadius: 14 }} />
							</div>
						</div>
					</div>
				</section>
				<section className="section-sm">
					<div className="container">
						<div className="minimal-stats">
							{Array.from({ length: 4 }).map((_, idx) => (
								<div key={idx} className="stat-item" style={{ opacity: 0.8 }}>
									<div style={{ height: 18, width: 18, background: 'var(--gray-200)', borderRadius: 6, marginBottom: 10 }} />
									<div style={{ height: 26, width: 64, background: 'var(--gray-200)', borderRadius: 10, marginBottom: 8 }} />
									<div style={{ height: 14, width: 96, background: 'var(--gray-200)', borderRadius: 10 }} />
								</div>
							))}
						</div>
					</div>
				</section>
			</div>
		)
	}

	if (error) {
		return (
			<div className="template-minimal min-h-screen" style={themeStyle}>
				<section className="section">
					<div className="container">
						<div className="card p-6" role="alert" style={{ maxWidth: 720, margin: '0 auto' }}>
							<div className="text-2xl font-bold mb-4">Unable to load portfolio</div>
							<div className="text-gray-600 mb-6">{error}</div>
							{requestId ? <div className="text-sm text-gray-600 mb-6">Request: {requestId}</div> : null}
							<div className="flex gap-3 flex-wrap">
								<button className="btn btn-primary" type="button" onClick={refresh}>
									Try again
								</button>
							</div>
						</div>
					</div>
				</section>
			</div>
		)
	}

	return (
		<div className="template-minimal min-h-screen" style={themeStyle}>
			{/* Navigation */}
			<nav className="minimal-nav py-4">
				<div className="container">
					<div className="flex items-center justify-between">
						<div className="flex items-center gap-3">
							<div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center">
								<Award className="text-white" size={24} />
							</div>
							<div>
								<div className="text-xl font-bold">{name}</div>
								<div className="text-sm text-gray-600">{title}</div>
							</div>
						</div>

						<div className="hidden md:flex items-center gap-8">
							{[
								{ id: 'home', label: 'Home' },
								...(visible.projects ? [{ id: 'projects', label: 'Projects' }] : []),
								{ id: 'skills', label: 'Skills' },
								{ id: 'experience', label: 'Experience' },
								{ id: 'education', label: 'Education' },
								...(visible.contact ? [{ id: 'contact', label: 'Contact' }] : []),
								{ id: 'about', label: 'About' },
							].map((item) => (
								<a
									key={item.id}
									href={`#${item.id}`}
									className="text-gray-600 hover:text-gray-900 transition-colors font-medium"
								>
									{item.label}
								</a>
							))}
						</div>

						<button className="btn btn-primary">
							{visible.contact ? 'Contact' : 'Explore'}
						</button>
					</div>
				</div>
			</nav>

			{/* Hero Section */}
			<section
				id="home"
				className="minimal-hero section"
				style={missing?.missing?.name || missing?.missing?.title ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="max-w-3xl mx-auto text-center">
						<div className="badge badge-primary mb-6">
							{isEmpty ? 'Start building your portfolio' : 'Portfolio'}
						</div>
						<h1 className="text-5xl md:text-6xl font-bold mb-6">
							{name}
							<br />
							<span className="gradient-text">{title}</span>
						</h1>
						<p className="text-xl text-gray-600 mb-8 leading-relaxed">
							{about || 'Add an About section to introduce your work and focus.'}
						</p>
						<div className="flex flex-col sm:flex-row gap-4 justify-center">
							<button className="btn btn-primary">
								{visible.projects ? 'View Projects' : 'View Skills'}
								<ArrowRight className="ml-2" size={18} />
							</button>
							<button className="btn btn-outline">
								{visible.contact ? 'Get in Touch' : 'Learn More'}
							</button>
						</div>
					</div>
				</div>
			</section>

			{/* Stats */}
			<section className="section-sm">
				<div className="container">
					<div className="minimal-stats">
						{statCards.map((stat, i) => (
							<div key={i} className="stat-item hover-lift">
								<div className="text-primary-500 mb-3">{stat.icon}</div>
								<div className="stat-number">{stat.number}</div>
								<div className="stat-label">{stat.label}</div>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Services */}
			<section
				id="skills"
				className="section"
				style={sectionHighlightStyle.has('skills') ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="text-center mb-12">
						<h2 className="text-4xl font-bold mb-4">Skills</h2>
						<p className="text-lg text-gray-600 max-w-2xl mx-auto">
							{skills.length ? 'Core skills and tools used across projects.' : 'Add skills to showcase your strengths.'}
						</p>
					</div>

					<div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
						{skillColumns.map((column, idx) => (
							<div key={idx} className="card p-6 hover-lift">
								<div className="text-3xl mb-4">{idx === 0 ? '⚡' : idx === 1 ? '🧠' : idx === 2 ? '🧰' : '🚀'}</div>
								<h3 className="text-xl font-semibold mb-3">
									{idx === 0 ? 'Core' : idx === 1 ? 'Frameworks' : idx === 2 ? 'Tooling' : 'Extras'}
								</h3>
								{column.length ? (
									<div className="project-tags">
										{column.map((skill) => (
											<span key={skill} className="project-tag">
												{skill}
											</span>
										))}
									</div>
								) : (
									<p className="text-gray-600">No skills listed yet.</p>
								)}
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Portfolio */}
			{visible.projects ? (
				<section
					id="projects"
					className="section bg-gray-50"
					style={sectionHighlightStyle.has('projects') ? sectionHighlightStyle.style : undefined}
				>
				<div className="container">
					<div className="text-center mb-12">
						<h2 className="text-4xl font-bold mb-4">Featured Work</h2>
						<p className="text-lg text-gray-600 max-w-2xl mx-auto">
							{projects.length ? 'A selection of recent projects' : 'Add projects to showcase your work.'}
						</p>

						{/* Filter Buttons */}
						{projectCategories.length > 1 ? (
							<div className="flex gap-2 justify-center mt-6">
							{projectCategories.map((filter) => (
								<button
									key={filter}
									onClick={() => setActiveFilter(filter)}
									className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
										activeFilter === filter
											? 'bg-primary-600 text-white'
											: 'bg-white text-gray-700 hover:bg-gray-100'
									}`}
								>
									{filter.charAt(0).toUpperCase() + filter.slice(1)}
								</button>
							))}
						</div>
						) : null}
					</div>

					<div className="minimal-projects">
						{filteredProjects.length ? (
							filteredProjects.map((project) => (
								<div key={project.id} className="card overflow-hidden">
									<div className="project-card">
										<div className="project-image">
											<div className="w-full h-full flex items-center justify-center text-gray-400">
												{project.category ? project.category.toUpperCase() : 'PROJECT'}
											</div>
										</div>
										<div className="project-content">
											<div className="badge badge-primary mb-4">Case Study</div>
											<h3 className="text-2xl font-bold mb-4">{project.title}</h3>
											<p className="text-gray-600 mb-6">
												{project.description || 'Add a short description for this project.'}
											</p>
											<div className="project-tags">
												{Array.isArray(project.tags) && project.tags.length ? (
													project.tags.slice(0, 10).map((tag) => (
														<span key={tag} className="project-tag">
															{tag}
														</span>
													))
												) : (
													<span className="project-tag">Project</span>
												)}
											</div>
											{project.link ? (
												<a className="btn btn-primary mt-6" href={formatExternalLink(project.link)} target="_blank" rel="noreferrer">
													View Project
													<ArrowRight className="ml-2" size={16} />
												</a>
											) : (
												<button className="btn btn-primary mt-6" type="button" disabled>
													No link
												</button>
											)}
										</div>
									</div>
								</div>
							))
						) : (
							<div className="card p-6" style={{ textAlign: 'center' }}>
								<div className="text-xl font-bold mb-2">No projects yet</div>
								<div className="text-gray-600">Add projects in your portfolio to populate this section.</div>
							</div>
						)}
					</div>
				</div>
				</section>
			) : null}

			{/* Experience */}
			<section
				id="experience"
				className="section"
				style={sectionHighlightStyle.has('experience') ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="text-center mb-12">
						<h2 className="text-4xl font-bold mb-4">Experience</h2>
						<p className="text-lg text-gray-600 max-w-2xl mx-auto">
							{experience.length ? 'Professional history and roles.' : 'Add experience to strengthen your portfolio.'}
						</p>
					</div>

					{experience.length ? (
						<div className="grid md:grid-cols-2 gap-6">
							{experience.slice(0, 6).map((item) => (
								<div key={item.id} className="card p-6 hover-lift">
									<div className="flex items-center gap-3 mb-4">
										<div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center">
											<Briefcase className="text-primary-600" size={20} />
										</div>
										<div>
											<div className="font-semibold">{item.role}</div>
											<div className="text-sm text-gray-600">
												{[item.company, item.period].filter(Boolean).join(' • ') || '—'}
											</div>
										</div>
									</div>
									<p className="text-gray-700">{item.details || 'Add role details and impact.'}</p>
								</div>
							))}
						</div>
					) : (
						<div className="card p-6" style={{ textAlign: 'center' }}>
							<div className="text-xl font-bold mb-2">No experience yet</div>
							<div className="text-gray-600">Add experience entries to populate this section.</div>
						</div>
					)}
				</div>
			</section>

			{/* Education */}
			<section
				id="education"
				className="section bg-primary-50"
				style={sectionHighlightStyle.has('education') ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="max-w-2xl mx-auto text-center">
						<h2 className="text-4xl font-bold mb-6">Education</h2>
						<p className="text-lg text-gray-700 mb-8">
							{education.length ? 'Academic background and credentials.' : 'Add education to strengthen your profile.'}
						</p>
						{education.length ? (
							<div className="grid md:grid-cols-2 gap-6" style={{ textAlign: 'left' }}>
								{education.slice(0, 6).map((item) => (
									<div key={item.id} className="card p-6 hover-lift">
										<div className="font-semibold text-xl mb-1">{item.school}</div>
										<div className="text-sm text-gray-600 mb-3">
											{[item.degree, item.period].filter(Boolean).join(' • ') || '—'}
										</div>
										<div className="text-gray-700">{item.details || 'Add coursework, achievements, or focus.'}</div>
									</div>
								))}
							</div>
						) : (
							<button className="btn btn-primary" type="button" disabled>
								<Mail className="mr-2" size={18} />
								Add education to continue
							</button>
						)}
					</div>
				</div>
			</section>

			{/* About */}
			<section
				id="about"
				className="section"
				style={sectionHighlightStyle.has('about') ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="max-w-3xl mx-auto">
						<h2 className="text-4xl font-bold mb-4 text-center">About</h2>
						<p className="text-lg text-gray-600 leading-relaxed" style={{ textAlign: 'center' }}>
							{about || 'Add your About text to introduce yourself and your goals.'}
						</p>
					</div>
				</div>
			</section>

			{/* Contact */}
			{visible.contact ? (
				<section
					id="contact"
					className="section"
					style={sectionHighlightStyle.has('contact') ? sectionHighlightStyle.style : undefined}
				>
					<div className="container">
						<div className="text-center mb-12">
							<h2 className="text-4xl font-bold mb-4">Contact</h2>
							<p className="text-lg text-gray-600 max-w-2xl mx-auto">
								{contact.email || contact.phone ? 'Reach out for collaboration or opportunities.' : 'Add contact details to enable outreach.'}
							</p>
						</div>

						<div className="grid md:grid-cols-4 gap-6">
							<div className="card p-6 hover-lift">
								<div className="flex items-center gap-3 mb-3">
									<Mail className="text-primary-600" size={18} />
									<div className="font-semibold">Email</div>
								</div>
								{contact.email ? (
									<a className="text-gray-700" href={`mailto:${contact.email}`}>
										{contact.email}
									</a>
								) : (
									<div className="text-gray-600">Not provided</div>
								)}
							</div>

							<div className="card p-6 hover-lift">
								<div className="flex items-center gap-3 mb-3">
									<Phone className="text-primary-600" size={18} />
									<div className="font-semibold">Phone</div>
								</div>
								{contact.phone ? (
									<a className="text-gray-700" href={`tel:${contact.phone}`}>
										{contact.phone}
									</a>
								) : (
									<div className="text-gray-600">Not provided</div>
								)}
							</div>

							<div className="card p-6 hover-lift">
								<div className="flex items-center gap-3 mb-3">
									<MapPin className="text-primary-600" size={18} />
									<div className="font-semibold">LinkedIn</div>
								</div>
								{contact.linkedin ? (
									<a className="text-gray-700" href={formatExternalLink(contact.linkedin)} target="_blank" rel="noreferrer">
										{contact.linkedin}
									</a>
								) : (
									<div className="text-gray-600">Not provided</div>
								)}
							</div>

							<div className="card p-6 hover-lift">
								<div className="flex items-center gap-3 mb-3">
									<Users className="text-primary-600" size={18} />
									<div className="font-semibold">GitHub</div>
								</div>
								{contact.github ? (
									<a className="text-gray-700" href={formatExternalLink(contact.github)} target="_blank" rel="noreferrer">
										{contact.github}
									</a>
								) : (
									<div className="text-gray-600">Not provided</div>
								)}
							</div>
						</div>
					</div>
				</section>
			) : null}

			{/* Footer */}
			<footer className="bg-gray-900 text-white py-12">
				<div className="container">
					<div className="grid md:grid-cols-4 gap-8 mb-8">
						<div>
							<div className="flex items-center gap-3 mb-4">
								<div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center">
									<Award className="text-white" size={24} />
								</div>
								<div className="text-xl font-bold">{name}</div>
							</div>
							<p className="text-gray-400 text-sm">
								{title || 'Portfolio'}
							</p>
						</div>

						<div>
							<h4 className="font-bold mb-4">Sections</h4>
							<ul className="space-y-2 text-sm text-gray-400">
								<li>
									<a href="#home" className="hover:text-white transition-colors">
										Home
									</a>
								</li>
								{visible.projects ? (
									<li>
										<a href="#projects" className="hover:text-white transition-colors">
											Projects
										</a>
									</li>
								) : null}
								<li>
									<a href="#skills" className="hover:text-white transition-colors">
										Skills
									</a>
								</li>
								<li>
									<a href="#experience" className="hover:text-white transition-colors">
										Experience
									</a>
								</li>
								<li>
									<a href="#education" className="hover:text-white transition-colors">
										Education
									</a>
								</li>
							</ul>
						</div>

						<div>
							<h4 className="font-bold mb-4">Contact</h4>
							<ul className="space-y-2 text-sm text-gray-400">
								<li>
									{contact.email ? (
										<a className="hover:text-white transition-colors" href={`mailto:${contact.email}`}>
											{contact.email}
										</a>
									) : (
										'Email not set'
									)}
								</li>
								<li>
									{contact.phone ? (
										<a className="hover:text-white transition-colors" href={`tel:${contact.phone}`}>
											{contact.phone}
										</a>
									) : (
										'Phone not set'
									)}
								</li>
							</ul>
						</div>

						<div>
							<h4 className="font-bold mb-4">Social</h4>
							<ul className="space-y-2 text-sm text-gray-400">
								<li>
									{contact.github ? (
										<a className="hover:text-white transition-colors" href={formatExternalLink(contact.github)} target="_blank" rel="noreferrer">
											GitHub
										</a>
									) : (
										'GitHub not set'
									)}
								</li>
								<li>
									{contact.linkedin ? (
										<a className="hover:text-white transition-colors" href={formatExternalLink(contact.linkedin)} target="_blank" rel="noreferrer">
											LinkedIn
										</a>
									) : (
										'LinkedIn not set'
									)}
								</li>
							</ul>
						</div>
					</div>

					<div className="pt-8 border-t border-gray-800 flex flex-col md:flex-row justify-between items-center gap-4">
						<div className="text-sm text-gray-400">© 2024 {name}. All rights reserved.</div>

						<div className="flex items-center gap-4">
							<a href={contact.phone ? `tel:${contact.phone}` : '#'} className="text-gray-400 hover:text-white transition-colors">
								<Phone size={16} />
							</a>
							<a href={contact.email ? `mailto:${contact.email}` : '#'} className="text-gray-400 hover:text-white transition-colors">
								<Mail size={16} />
							</a>
							<a href={contact.linkedin ? formatExternalLink(contact.linkedin) : '#'} className="text-gray-400 hover:text-white transition-colors">
								<MapPin size={16} />
							</a>
						</div>
					</div>
				</div>
			</footer>
		</div>
	)
}
