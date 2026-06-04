'use client'

import {
	Sparkles,
	Palette,
	Target,
	Users,
	Award,
	Rocket,
	Star,
	Heart,
	Coffee,
	Mail,
	ArrowRight,
	Code,
	Camera,
	Music,
	Terminal,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import './premium-templates.css'
import usePortfolioData from '../hooks/usePortfolioData.js'
import { resolveTemplateTheme } from '../utils/templateThemes.js'
import { formatExternalLink } from '../utils/templateDefaults.js'

export default function TemplateCreativeVibrant({ userId, theme = 'pink', sectionConfig, includeAnalyzer = true } = {}) {
	const [activeFilter, setActiveFilter] = useState('all')
	const [hoveredProject, setHoveredProject] = useState(null)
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
	const testimonials = Array.isArray(data.testimonials) ? data.testimonials : []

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

	const categoryOptions = useMemo(() => {
		const cats = projects
			.map((p) => String(p?.category || '').trim().toLowerCase())
			.filter(Boolean)
		return ['all', ...Array.from(new Set(cats)).slice(0, 7)]
	}, [projects])

	const filteredProjects = useMemo(() => {
		if (activeFilter === 'all') return projects
		return projects.filter((p) => String(p?.category || '').trim().toLowerCase() === activeFilter)
	}, [activeFilter, projects])

	const projectColors = useMemo(
		() => [
			'from-pink-500 to-rose-500',
			'from-purple-500 to-indigo-500',
			'from-blue-500 to-cyan-500',
			'from-amber-500 to-orange-500',
			'from-emerald-500 to-teal-500',
			'from-violet-500 to-fuchsia-500',
		],
		[]
	)

	const statCards = useMemo(
		() => [
			{ number: `${projects.length}`, label: 'Projects', icon: <Target />, color: 'from-pink-500 to-rose-500' },
			{ number: `${skills.length}`, label: 'Skills', icon: <Star />, color: 'from-purple-500 to-indigo-500' },
			{ number: `${experience.length}`, label: 'Experience', icon: <Users />, color: 'from-blue-500 to-cyan-500' },
			{ number: `${education.length}`, label: 'Education', icon: <Award />, color: 'from-emerald-500 to-teal-500' },
		],
		[education.length, experience.length, projects.length, skills.length]
	)

	const skillCards = useMemo(() => {
		const list = skills.slice(0, 18)
		if (!list.length) return []
		const cols = 6
		return Array.from({ length: Math.min(cols, Math.ceil(list.length / 3)) }, (_, idx) => ({
			id: `skills_${idx}`,
			title: idx === 0 ? 'Core Skills' : idx === 1 ? 'Frameworks' : idx === 2 ? 'Tooling' : `Skills ${idx + 1}`,
			items: list.filter((_, i) => i % Math.min(cols, Math.ceil(list.length / 3)) === idx).slice(0, 6),
		})).filter((c) => c.items.length)
	}, [skills])

	if (loading) {
		return (
			<div className="template-creative min-h-screen" style={themeStyle}>
				<section className="section">
					<div className="container">
						<div className="card p-6" style={{ maxWidth: 980, margin: '0 auto' }}>
							<div style={{ height: 18, width: 180, background: 'var(--gray-200)', borderRadius: 999, marginBottom: 14 }} />
							<div style={{ height: 56, width: '90%', background: 'var(--gray-200)', borderRadius: 18, marginBottom: 12 }} />
							<div style={{ height: 18, width: '70%', background: 'var(--gray-200)', borderRadius: 12, marginBottom: 22 }} />
							<div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
								<div style={{ height: 44, width: 160, background: 'var(--gray-200)', borderRadius: 14 }} />
								<div style={{ height: 44, width: 160, background: 'var(--gray-200)', borderRadius: 14 }} />
							</div>
						</div>
					</div>
				</section>
			</div>
		)
	}

	if (error) {
		return (
			<div className="template-creative min-h-screen" style={themeStyle}>
				<section className="section">
					<div className="container">
						<div className="card p-6" role="alert" style={{ maxWidth: 720, margin: '0 auto' }}>
							<div className="text-2xl font-bold mb-4">Unable to load portfolio</div>
							<div className="text-gray-600 mb-6">{error}</div>
							{requestId ? <div className="text-sm text-gray-600 mb-6">Request: {requestId}</div> : null}
							<button className="btn btn-primary" type="button" onClick={refresh}>
								Try again
							</button>
						</div>
					</div>
				</section>
			</div>
		)
	}

	return (
		<div className="template-creative min-h-screen" style={themeStyle}>
			{/* Navigation */}
			<nav className="creative-nav">
				<div className="container">
					<div className="flex items-center justify-between py-4">
						<div className="flex items-center gap-3">
							<div className="w-10 h-10 bg-gradient-to-br from-pink-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
								<Sparkles className="text-white" size={22} />
							</div>
							<div>
								<div className="text-xl font-bold gradient-text">{name}</div>
								<div className="text-sm text-gray-600">{title}</div>
							</div>
						</div>

						<div className="flex items-center gap-6">
							{[
								{ id: 'home', label: 'Home' },
								...(visible.projects ? [{ id: 'projects', label: 'Work' }] : []),
								...(visible.services ? [{ id: 'skills', label: 'Skills' }] : []),
								{ id: 'experience', label: 'Experience' },
								{ id: 'education', label: 'Education' },
								{ id: 'about', label: 'About' },
								...(visible.contact ? [{ id: 'contact', label: 'Contact' }] : []),
							].map((item) => (
								<a
									key={item.id}
									href={`#${item.id}`}
									className="text-gray-700 hover:text-purple-600 transition-colors font-medium"
								>
									{item.label}
								</a>
							))}
						</div>

						{visible.contact ? (
							<a
								className="btn bg-gradient-to-r from-pink-500 to-purple-500 text-white border-0"
								href="#contact"
							>
								<Coffee className="mr-2" size={16} />
								Let&apos;s Chat
							</a>
						) : (
							<button className="btn bg-gradient-to-r from-pink-500 to-purple-500 text-white border-0" type="button" disabled>
								<Coffee className="mr-2" size={16} />
								Portfolio
							</button>
						)}
					</div>
				</div>
			</nav>

			{/* Hero */}
			<section
				id="home"
				className="section creative-hero"
				style={missing?.missing?.name || missing?.missing?.title ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="max-w-3xl mx-auto text-center">
						<div className="badge badge-primary mb-6">
							<Sparkles className="mr-2" size={14} />
							{isEmpty ? 'Start building your portfolio' : 'Portfolio'}
						</div>
						<h1 className="text-5xl font-bold mb-6 leading-tight">
							{name}
							<br />
							<span className="gradient-text">{title}</span>
						</h1>
						<p className="text-lg text-gray-700 mb-8 leading-relaxed">
							{about || 'Add an About section to introduce your work and focus.'}
						</p>
						<div className="flex flex-wrap gap-4 justify-center">
							<a className="btn bg-gradient-to-r from-pink-500 to-purple-500 text-white border-0" href={visible.projects ? '#projects' : '#skills'}>
								<Rocket className="mr-2" size={16} />
								{visible.projects ? 'View Projects' : 'View Skills'}
							</a>
							<a className="btn btn-outline" href="#about">
								<Palette className="mr-2" size={16} />
								About
							</a>
						</div>
					</div>
				</div>
			</section>

			{/* Stats */}
			<section className="section-sm">
				<div className="container">
					<div className="grid grid-cols-4 gap-6">
						{statCards.map((stat) => (
							<div key={stat.label} className="card p-6">
								<div
									className={`w-12 h-12 bg-gradient-to-br ${stat.color} rounded-xl flex items-center justify-center mb-4`}
								>
									<div className="text-white">{stat.icon}</div>
								</div>
								<div className="text-3xl font-bold mb-1">{stat.number}</div>
								<div className="text-sm text-gray-600 font-medium">{stat.label}</div>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Portfolio */}
			{visible.projects ? (
				<section
					id="projects"
					className="section"
					style={sectionHighlightStyle.has('projects') ? sectionHighlightStyle.style : undefined}
				>
				<div className="container">
					<div className="text-center mb-12">
						<h2 className="text-4xl font-bold mb-4">Featured Work</h2>
						<p className="text-lg text-gray-700 max-w-2xl mx-auto">
							{projects.length ? 'A showcase of your work' : 'Add projects to showcase your work.'}
						</p>

						<div className="flex flex-wrap gap-3 justify-center mt-8">
							{categoryOptions.map((filter) => (
								<button
									key={filter}
									onClick={() => setActiveFilter(filter)}
									className={`btn ${
										activeFilter === filter
											? 'bg-gradient-to-r from-pink-500 to-purple-500 text-white border-0'
											: 'btn-outline'
									}`}
								>
									{filter === 'all' ? 'All Projects' : filter.charAt(0).toUpperCase() + filter.slice(1)}
								</button>
							))}
						</div>
					</div>

					<div className="creative-grid">
						{filteredProjects.length ? (
							filteredProjects.map((project, idx) => (
								<div
									key={project.id || idx}
									className="creative-card"
									onMouseEnter={() => setHoveredProject(project.id || String(idx))}
									onMouseLeave={() => setHoveredProject(null)}
								>
									<div className={`creative-image bg-gradient-to-br ${projectColors[idx % projectColors.length]}`}>
										<div className="absolute top-0 left-0 right-0 bottom-0 flex items-center justify-center">
											<div className="text-white/80 text-3xl font-bold">{idx + 1}</div>
										</div>
										<div className="absolute top-0 right-0 m-4">
											{project.category ? <span className="badge badge-success">{project.category}</span> : null}
										</div>
										{hoveredProject === (project.id || String(idx)) && (
											<div className="absolute top-0 left-0 right-0 bottom-0 flex items-center justify-center bg-white/20">
												<span className="text-white font-semibold">{project.link ? 'View Project →' : 'No Link'}</span>
											</div>
										)}
									</div>
									<div className="creative-content">
										<h3 className="text-xl font-bold mb-2">{project.title}</h3>
										<p className="text-gray-600">
											{project.description || 'Add a short description for this project.'}
										</p>
										<div className="creative-tags">
											{Array.isArray(project.tags) && project.tags.length ? (
												project.tags.slice(0, 10).map((tag) => (
													<span key={tag} className="creative-tag">
														{tag}
													</span>
												))
											) : (
												<span className="creative-tag">Project</span>
											)}
										</div>
										{project.link ? (
											<a
												className="btn btn-outline"
												style={{ marginTop: 12, display: 'inline-flex', justifyContent: 'center' }}
												href={formatExternalLink(project.link)}
												target="_blank"
												rel="noreferrer"
											>
												View
												<ArrowRight className="ml-2" size={16} />
											</a>
										) : null}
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

			{/* Services */}
			{visible.services ? (
				<section
					id="skills"
					className="section"
					style={sectionHighlightStyle.has('skills') ? sectionHighlightStyle.style : undefined}
				>
				<div className="container">
					<div className="text-center mb-12">
						<div className="badge badge-warning mb-4">Our Expertise</div>
						<h2 className="text-4xl font-bold mb-4">Skills</h2>
						<p className="text-lg text-gray-700 max-w-2xl mx-auto">
							{skills.length ? 'Core skills and tools used across projects.' : 'Add skills to showcase your strengths.'}
						</p>
					</div>

					<div className="grid grid-cols-3 gap-6">
						{skillCards.length ? (
							skillCards.slice(0, 6).map((card) => (
								<div key={card.id} className="card p-6 hover-lift">
									<div className="text-3xl mb-4">✨</div>
									<h3 className="text-xl font-bold mb-2">{card.title}</h3>
									<div className="creative-tags">
										{card.items.map((skill) => (
											<span key={skill} className="creative-tag">
												{skill}
											</span>
										))}
									</div>
								</div>
							))
						) : (
							<div className="card p-6" style={{ gridColumn: '1 / -1', textAlign: 'center' }}>
								<div className="text-xl font-bold mb-2">No skills yet</div>
								<div className="text-gray-600">Add skills in your portfolio to populate this section.</div>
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
						<div className="badge badge-primary mb-4">Work</div>
						<h2 className="text-4xl font-bold mb-4">Experience</h2>
						<p className="text-lg text-gray-700 max-w-2xl mx-auto">
							{experience.length ? 'Roles, responsibilities, and impact.' : 'Add experience to strengthen your portfolio.'}
						</p>
					</div>

					{experience.length ? (
						<div className="grid grid-cols-2 gap-6">
							{experience.slice(0, 6).map((item) => (
								<div key={item.id} className="card p-6 hover-lift">
									<div className="flex items-center gap-3 mb-3">
										<Terminal className="text-purple-600" size={18} />
										<div className="font-bold">{item.role}</div>
									</div>
									<div className="text-sm text-gray-600 mb-3">
										{[item.company, item.period].filter(Boolean).join(' • ') || '—'}
									</div>
									<div className="text-gray-700">{item.details || 'Add role details and impact.'}</div>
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
				className="section bg-gray-50"
				style={sectionHighlightStyle.has('education') ? sectionHighlightStyle.style : undefined}
			>
				<div className="container">
					<div className="text-center mb-12">
						<div className="badge badge-warning mb-4">Credentials</div>
						<h2 className="text-4xl font-bold mb-4">Education</h2>
						<p className="text-lg text-gray-700 max-w-2xl mx-auto">
							{education.length ? 'Academic background and certifications.' : 'Add education to complete your profile.'}
						</p>
					</div>

					{education.length ? (
						<div className="grid grid-cols-2 gap-6">
							{education.slice(0, 6).map((item) => (
								<div key={item.id} className="card p-6 hover-lift">
									<div className="flex items-center gap-3 mb-3">
										<Award className="text-purple-600" size={18} />
										<div className="font-bold">{item.school}</div>
									</div>
									<div className="text-sm text-gray-600 mb-3">
										{[item.degree, item.period].filter(Boolean).join(' • ') || '—'}
									</div>
									<div className="text-gray-700">{item.details || 'Add focus, achievements, or coursework.'}</div>
								</div>
							))}
						</div>
					) : (
						<div className="card p-6" style={{ textAlign: 'center' }}>
							<div className="text-xl font-bold mb-2">No education yet</div>
							<div className="text-gray-600">Add education entries to populate this section.</div>
						</div>
					)}
				</div>
			</section>

			{/* Testimonials */}
			{visible.testimonials ? (
				<section
					id="testimonials"
					className="section bg-gray-50"
					style={sectionHighlightStyle.has('testimonials') ? sectionHighlightStyle.style : undefined}
				>
				<div className="container">
					<div className="text-center mb-12">
						<div className="badge badge-success mb-4">
							<Heart className="mr-2" size={14} />
							Testimonials
						</div>
						<h2 className="text-4xl font-bold mb-4">What People Say</h2>
						<p className="text-lg text-gray-700 max-w-2xl mx-auto">
							{testimonials.length ? 'Feedback from teammates and clients.' : 'Add testimonials to boost credibility.'}
						</p>
					</div>

					<div className="creative-testimonials">
						{testimonials.length ? (
							testimonials.slice(0, 6).map((testimonial, idx) => (
								<div key={testimonial.id || testimonial.name || idx} className="testimonial-card">
									<div className="flex mb-4">
										{Array.from({ length: Number(testimonial.rating || 5) || 5 }).slice(0, 5).map((_, starIdx) => (
											<Star key={starIdx} size={16} className="text-accent-orange" />
										))}
									</div>
									<p className="testimonial-text">&quot;{String(testimonial.content || '').trim() || 'Add testimonial content.'}&quot;</p>
									<div className="testimonial-author">
										<div className="author-avatar" />
										<div className="author-info">
											<h4>{String(testimonial.name || '').trim() || 'Anonymous'}</h4>
											<p>
												{[testimonial.role, testimonial.company].filter(Boolean).join(' • ') || '—'}
											</p>
										</div>
									</div>
								</div>
							))
						) : (
							<div className="card p-6" style={{ textAlign: 'center' }}>
								<div className="text-xl font-bold mb-2">No testimonials yet</div>
								<div className="text-gray-600">Add testimonials in your portfolio to populate this section.</div>
							</div>
						)}
					</div>
				</div>
				</section>
			) : null}

			{/* CTA */}
			<section className="section">
				<div className="container">
					<div className="bg-gradient-to-br from-pink-500 to-cyan-500 rounded-3xl px-8 py-12 shadow-2xl text-center">
						<h2 className="text-4xl font-bold text-white mb-4">Let&apos;s Work Together</h2>
						<p className="text-lg text-white/80 mb-8 max-w-2xl mx-auto">
							{about ? about : 'Use the contact section to share how people can reach you.'}
						</p>
						<div className="flex flex-wrap gap-4 justify-center">
							{visible.contact && contact.email ? (
								<a className="btn bg-white text-gray-900 hover:bg-gray-100" href={`mailto:${contact.email}`}>
								<Mail className="mr-2" size={16} />
								Start Conversation
								</a>
							) : (
								<button className="btn bg-white text-gray-900 hover:bg-gray-100" type="button" disabled>
									<Mail className="mr-2" size={16} />
									Add email to enable contact
								</button>
							)}
							{visible.projects ? (
								<a className="btn bg-white/10 text-white border-white/20 hover:bg-white/20" href="#projects">
									View Projects
								</a>
							) : null}
						</div>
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
					<div className="text-center mb-10">
						<div className="badge badge-primary mb-4">
							<Sparkles className="mr-2" size={14} />
							About
						</div>
						<h2 className="text-4xl font-bold mb-4">A bit about me</h2>
						<p className="text-lg text-gray-700 max-w-2xl mx-auto">
							{about || 'Add your About text to introduce yourself and your goals.'}
						</p>
					</div>
				</div>
			</section>

			{/* Contact */}
			{visible.contact ? (
				<section
					id="contact"
					className="section bg-gray-50"
					style={sectionHighlightStyle.has('contact') ? sectionHighlightStyle.style : undefined}
				>
					<div className="container">
						<div className="text-center mb-12">
							<div className="badge badge-success mb-4">Contact</div>
							<h2 className="text-4xl font-bold mb-4">Let&apos;s connect</h2>
							<p className="text-lg text-gray-700 max-w-2xl mx-auto">
								{contact.email || contact.phone ? 'Reach out for collaboration or opportunities.' : 'Add contact details to enable outreach.'}
							</p>
						</div>
						<div className="grid grid-cols-4 gap-6">
							<div className="card p-6 hover-lift">
								<div className="flex items-center gap-3 mb-3">
									<Mail className="text-purple-600" size={18} />
									<div className="font-bold">Email</div>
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
									<PhoneFallbackIcon />
									<div className="font-bold">Phone</div>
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
									<Code className="text-purple-600" size={18} />
									<div className="font-bold">GitHub</div>
								</div>
								{contact.github ? (
									<a className="text-gray-700" href={formatExternalLink(contact.github)} target="_blank" rel="noreferrer">
										{contact.github}
									</a>
								) : (
									<div className="text-gray-600">Not provided</div>
								)}
							</div>
							<div className="card p-6 hover-lift">
								<div className="flex items-center gap-3 mb-3">
									<Users className="text-purple-600" size={18} />
									<div className="font-bold">LinkedIn</div>
								</div>
								{contact.linkedin ? (
									<a className="text-gray-700" href={formatExternalLink(contact.linkedin)} target="_blank" rel="noreferrer">
										{contact.linkedin}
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
					<div className="grid grid-cols-4 gap-8 mb-8">
						<div>
							<div className="flex items-center gap-3 mb-4">
								<div className="w-12 h-12 bg-gradient-to-br from-pink-500 to-purple-600 rounded-xl flex items-center justify-center">
									<Sparkles className="text-white" size={22} />
								</div>
								<div className="text-2xl font-bold">{name}</div>
							</div>
							<p className="text-gray-400 text-sm max-w-md">
								{title || 'Portfolio'}
							</p>
						</div>

						<div>
							<h4 className="font-bold text-white mb-4">Sections</h4>
							<ul className="space-y-2 text-sm text-gray-400">
								{visible.projects ? (
									<li>
										<a href="#projects" className="hover:text-white transition-colors">
											Projects
										</a>
									</li>
								) : null}
								{visible.services ? (
									<li>
										<a href="#skills" className="hover:text-white transition-colors">
											Skills
										</a>
									</li>
								) : null}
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
							<h4 className="font-bold text-white mb-4">Contact</h4>
							<ul className="space-y-2 text-sm text-gray-400">
								<li>{contact.email ? <a className="hover:text-white transition-colors" href={`mailto:${contact.email}`}>{contact.email}</a> : 'Email not set'}</li>
								<li>{contact.phone ? <a className="hover:text-white transition-colors" href={`tel:${contact.phone}`}>{contact.phone}</a> : 'Phone not set'}</li>
							</ul>
						</div>

						<div>
							<h4 className="font-bold text-white mb-4">Social</h4>
							<ul className="space-y-2 text-sm text-gray-400">
								<li>{contact.github ? <a className="hover:text-white transition-colors" href={formatExternalLink(contact.github)} target="_blank" rel="noreferrer">GitHub</a> : 'GitHub not set'}</li>
								<li>{contact.linkedin ? <a className="hover:text-white transition-colors" href={formatExternalLink(contact.linkedin)} target="_blank" rel="noreferrer">LinkedIn</a> : 'LinkedIn not set'}</li>
							</ul>
						</div>
					</div>

					<div className="pt-8 border-t border-gray-800 flex items-center justify-between">
						<div className="text-gray-500 text-sm">© 2024 {name}. All rights reserved.</div>
						<div className="flex items-center gap-4">
							<a
								href={contact.github ? formatExternalLink(contact.github) : '#'}
								className="text-gray-400 hover:text-white transition-colors"
								aria-label="Code"
								target={contact.github ? '_blank' : undefined}
								rel={contact.github ? 'noreferrer' : undefined}
							>
								<Code size={18} />
							</a>
							<a
								href={contact.linkedin ? formatExternalLink(contact.linkedin) : '#'}
								className="text-gray-400 hover:text-white transition-colors"
								aria-label="Camera"
								target={contact.linkedin ? '_blank' : undefined}
								rel={contact.linkedin ? 'noreferrer' : undefined}
							>
								<Camera size={18} />
							</a>
							<a href={visible.contact ? '#contact' : '#about'} className="text-gray-400 hover:text-white transition-colors" aria-label="Music">
								<Music size={18} />
							</a>
							<a href={visible.projects ? '#projects' : '#experience'} className="text-gray-400 hover:text-white transition-colors" aria-label="Terminal">
								<Terminal size={18} />
							</a>
						</div>
					</div>
				</div>
			</footer>
		</div>
	)
}

function PhoneFallbackIcon() {
	return (
		<div
			aria-hidden="true"
			style={{
				width: 18,
				height: 18,
				borderRadius: 6,
				background: 'rgba(147, 51, 234, 0.12)',
				border: '1px solid rgba(147, 51, 234, 0.28)',
				display: 'inline-flex',
				alignItems: 'center',
				justifyContent: 'center',
				color: 'var(--purple-600)',
				fontWeight: 900,
				fontSize: 12,
				lineHeight: 1,
			}}
		>
			☎
		</div>
	)
}
