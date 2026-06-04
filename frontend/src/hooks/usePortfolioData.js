import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useAuth from './useAuth.js'
import { apiRequest } from '../services/apiClient.js'
import { getSections } from '../services/sectionService.js'
import { getAnalyzerHistory } from '../services/analyzerService.js'
import { mergePortfolioData, deriveSectionVisibility, deriveMissingSections } from '../utils/templateDefaults.js'

const CACHE_TTL_MS = 5 * 60 * 1000

const cache = new Map()
const inflight = new Map()

const now = () => Date.now()

const normalizeKey = (value) => String(value || '').trim() || 'unknown'

const readJson = (key) => {
	try {
		const raw = window?.localStorage?.getItem(key)
		if (!raw) return null
		return JSON.parse(raw)
	} catch {
		return null
	}
}

const buildLocalFallback = () => {
	const profile =
		readJson('portfolioBuilder:profile:v1') ??
		readJson('portfolioBuilderProfile') ??
		readJson('portfolioBuilder:profile') ??
		null

	const projects =
		readJson('portfolioBuilder:projects:v1') ??
		readJson('portfolioBuilderProjects') ??
		readJson('portfolioBuilder:projects') ??
		[]

	const skills = readJson('portfolioBuilder:skills:v1') ?? readJson('portfolioBuilderSkills') ?? []

	const experience = readJson('portfolioBuilder:experience:v1') ?? readJson('portfolioBuilderExperience') ?? []
	const education = readJson('portfolioBuilder:education:v1') ?? readJson('portfolioBuilderEducation') ?? []

	const name =
		String(profile?.name || profile?.fullName || profile?.displayName || '').trim() ||
		String(profile?.username || '').trim()

	const title = String(profile?.title || profile?.headline || profile?.role || '').trim()
	const about = String(profile?.about || profile?.bio || profile?.summary || '').trim()

	const contact = {
		email: String(profile?.email || profile?.contactEmail || '').trim(),
		phone: String(profile?.phone || profile?.contactPhone || '').trim(),
		linkedin: String(profile?.linkedin || profile?.linkedIn || '').trim(),
		github: String(profile?.github || '').trim(),
	}

	const normalizeProject = (p, index) => {
		if (!p || typeof p !== 'object') return null
		const titleValue = String(p.title || p.name || '').trim() || `Project ${index + 1}`
		const descriptionValue = String(p.description || p.summary || '').trim()
		const linkValue = String(p.link || p.liveUrl || p.githubUrl || '').trim()
		const tagsValue = Array.isArray(p.tags)
			? p.tags.filter(Boolean).map((t) => String(t).trim()).filter(Boolean)
			: Array.isArray(p.technologies)
				? p.technologies.filter(Boolean).map((t) => String(t).trim()).filter(Boolean)
				: typeof p.technologies === 'string'
					? p.technologies.split(',').map((t) => t.trim()).filter(Boolean)
					: Array.isArray(p.techStack)
						? p.techStack.filter(Boolean).map((t) => String(t).trim()).filter(Boolean)
						: []

		return {
			id: String(p.id || p._id || `${Date.now()}_${index}`).trim(),
			title: titleValue,
			description: descriptionValue,
			tags: tagsValue,
			link: linkValue,
			category: String(p.category || p.type || '').trim(),
		}
	}

	const normalizeItem = (raw, index) => {
		if (!raw || typeof raw !== 'object') return null
		const role = String(raw.role || raw.position || raw.title || '').trim() || `Role ${index + 1}`
		const company = String(raw.company || raw.org || raw.organization || '').trim()
		const period = String(raw.period || raw.dates || raw.duration || '').trim()
		const details = String(raw.details || raw.description || raw.summary || '').trim()
		return {
			id: String(raw.id || raw._id || `${Date.now()}_${index}`).trim(),
			role,
			company,
			period,
			details,
		}
	}

	const normalizeEducation = (raw, index) => {
		if (!raw || typeof raw !== 'object') return null
		const school = String(raw.school || raw.institution || raw.university || '').trim() || `School ${index + 1}`
		const degree = String(raw.degree || raw.program || raw.course || '').trim()
		const period = String(raw.period || raw.dates || raw.duration || '').trim()
		const details = String(raw.details || raw.description || '').trim()
		return {
			id: String(raw.id || raw._id || `${Date.now()}_${index}`).trim(),
			school,
			degree,
			period,
			details,
		}
	}

	return {
		name,
		title,
		about,
		skills: Array.isArray(skills) ? skills.filter(Boolean).map((s) => String(s).trim()).filter(Boolean) : [],
		projects: Array.isArray(projects) ? projects.map(normalizeProject).filter(Boolean) : [],
		experience: Array.isArray(experience) ? experience.map(normalizeItem).filter(Boolean) : [],
		education: Array.isArray(education) ? education.map(normalizeEducation).filter(Boolean) : [],
		contact,
	}
}

const fetchPortfolio = async ({ userId }) => {
	const id = normalizeKey(userId)
	try {
		const data = await apiRequest(`/api/portfolio/${encodeURIComponent(id)}`, { method: 'GET' }, { auth: true })
		return { ok: true, data }
	} catch (error) {
		const message = String(error?.message || '').toLowerCase()
		const code = String(error?.code || '').toLowerCase()
		const requestId = error?.requestId || error?.meta?.requestId || ''
		const status = Number(error?.status || error?.meta?.status || 0)
		const notFound = status === 404 || code.includes('not_found') || message.includes('not found')
		const unauthorized = status === 401 || status === 403 || code.includes('unauthorized') || message.includes('unauthorized')
		return { ok: false, error, meta: { notFound, unauthorized, requestId } }
	}
}

const fetchSections = async () => {
	try {
		const list = await getSections()
		return { ok: true, data: list }
	} catch (error) {
		return { ok: false, error }
	}
}

const fetchAnalyzer = async () => {
	try {
		const history = await getAnalyzerHistory({ limit: 1 })
		const item = Array.isArray(history) ? history[0] : null
		return { ok: true, data: item || null }
	} catch (error) {
		return { ok: false, error }
	}
}

const loadWithCache = async ({ userId, includeAnalyzer }) => {
	const key = normalizeKey(userId)
	const cached = cache.get(key)
	if (cached && now() - cached.fetchedAtMs < CACHE_TTL_MS) return cached

	const existing = inflight.get(key)
	if (existing) return existing

	const promise = (async () => {
		const [portfolioRes, sectionsRes, analyzerRes] = await Promise.all([
			fetchPortfolio({ userId: key }),
			fetchSections(),
			includeAnalyzer ? fetchAnalyzer() : Promise.resolve({ ok: true, data: null }),
		])

		const merged = mergePortfolioData(portfolioRes.ok ? portfolioRes.data : null, buildLocalFallback())
		const sectionVisibility = deriveSectionVisibility(sectionsRes.ok ? sectionsRes.data : null)
		const analyzer = analyzerRes.ok ? analyzerRes.data : null
		const missing = deriveMissingSections({ portfolio: merged, analyzer })

		const entry = {
			key,
			fetchedAtMs: now(),
			portfolio: merged,
			sections: sectionVisibility,
			analyzer,
			missing,
			meta: {
				portfolioOk: portfolioRes.ok,
				portfolioNotFound: portfolioRes.ok ? false : Boolean(portfolioRes?.meta?.notFound),
				portfolioUnauthorized: portfolioRes.ok ? false : Boolean(portfolioRes?.meta?.unauthorized),
				requestId: portfolioRes.ok ? '' : portfolioRes?.meta?.requestId || '',
			},
		}

		cache.set(key, entry)
		return entry
	})()
		.finally(() => {
			inflight.delete(key)
		})

	inflight.set(key, promise)
	return promise
}

export default function usePortfolioData(options = {}) {
	const { user } = useAuth()
	const userId = options?.userId || user?.id || ''
	const includeAnalyzer = options?.includeAnalyzer !== false
	const stableOptions = useRef({ includeAnalyzer })
	stableOptions.current.includeAnalyzer = includeAnalyzer

	const [state, setState] = useState(() => ({
		loading: true,
		error: null,
		data: null,
		sections: deriveSectionVisibility(null),
		analyzer: null,
		missing: deriveMissingSections({ portfolio: null, analyzer: null }),
		meta: { requestId: '' },
	}))

	const refresh = useCallback(async () => {
		const id = normalizeKey(userId)
		setState((prev) => ({ ...prev, loading: true, error: null }))
		try {
			cache.delete(id)
			const entry = await loadWithCache({ userId: id, includeAnalyzer: stableOptions.current.includeAnalyzer })
			setState({
				loading: false,
				error: null,
				data: entry.portfolio,
				sections: entry.sections,
				analyzer: entry.analyzer,
				missing: entry.missing,
				meta: entry.meta,
			})
		} catch (error) {
			setState((prev) => ({
				...prev,
				loading: false,
				error: error?.message || 'Unable to load portfolio.',
				meta: { requestId: error?.requestId || '' },
			}))
		}
	}, [userId])

	useEffect(() => {
		let alive = true
		const run = async () => {
			const id = normalizeKey(userId)
			if (!id || id === 'unknown') {
				const merged = mergePortfolioData(null, buildLocalFallback())
				const missing = deriveMissingSections({ portfolio: merged, analyzer: null })
				if (!alive) return
				setState({
					loading: false,
					error: null,
					data: merged,
					sections: deriveSectionVisibility(null),
					analyzer: null,
					missing,
					meta: { requestId: '' },
				})
				return
			}

			try {
				const entry = await loadWithCache({ userId: id, includeAnalyzer })
				if (!alive) return
				setState({
					loading: false,
					error: null,
					data: entry.portfolio,
					sections: entry.sections,
					analyzer: entry.analyzer,
					missing: entry.missing,
					meta: entry.meta,
				})
			} catch (error) {
				if (!alive) return
				const merged = mergePortfolioData(null, buildLocalFallback())
				const missing = deriveMissingSections({ portfolio: merged, analyzer: null })
				setState({
					loading: false,
					error: error?.message || 'Unable to load portfolio.',
					data: merged,
					sections: deriveSectionVisibility(null),
					analyzer: null,
					missing,
					meta: { requestId: error?.requestId || '' },
				})
			}
		}

		run()
		return () => {
			alive = false
		}
	}, [includeAnalyzer, userId])

	const isEmpty = useMemo(() => {
		const d = state.data
		if (!d) return true
		const hasBasics = Boolean(String(d.name || '').trim() || String(d.title || '').trim() || String(d.about || '').trim())
		const hasList =
			(Array.isArray(d.skills) && d.skills.length > 0) ||
			(Array.isArray(d.projects) && d.projects.length > 0) ||
			(Array.isArray(d.experience) && d.experience.length > 0) ||
			(Array.isArray(d.education) && d.education.length > 0)
		return !(hasBasics || hasList)
	}, [state.data])

	return {
		portfolio: state.data,
		sections: state.sections,
		analyzer: state.analyzer,
		missing: state.missing,
		loading: state.loading,
		error: state.error,
		isEmpty,
		requestId: state.meta?.requestId || '',
		refresh,
	}
}

