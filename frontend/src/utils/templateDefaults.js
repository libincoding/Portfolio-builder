const safeString = (value) => String(value ?? '').trim()

const safeArray = (value) => (Array.isArray(value) ? value : [])

const safeObject = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : null)

export const DEFAULT_PORTFOLIO = {
	name: '',
	title: '',
	about: '',
	skills: [],
	projects: [],
	education: [],
	experience: [],
	contact: {
		email: '',
		phone: '',
		linkedin: '',
		github: '',
	},
}

const normalizeSkill = (s) => safeString(s)

const normalizeProject = (p, index) => {
	const obj = safeObject(p)
	if (!obj) return null
	const id = safeString(obj.id || obj._id || `${index}`)
	const title = safeString(obj.title || obj.name) || `Project ${index + 1}`
	const description = safeString(obj.description || obj.summary)
	const link = safeString(obj.link || obj.url || obj.liveUrl || obj.githubUrl)
	const tags = safeArray(obj.tags || obj.techStack || obj.technologies)
		.map((t) => safeString(t))
		.filter(Boolean)
	const category = safeString(obj.category || obj.type)
	return { id, title, description, link, tags, category }
}

const normalizeExperience = (raw, index) => {
	const obj = safeObject(raw)
	if (!obj) return null
	const id = safeString(obj.id || obj._id || `${index}`)
	const role = safeString(obj.role || obj.position || obj.title) || `Role ${index + 1}`
	const company = safeString(obj.company || obj.org || obj.organization)
	const period = safeString(obj.period || obj.dates || obj.duration)
	const details = safeString(obj.details || obj.description || obj.summary)
	return { id, role, company, period, details }
}

const normalizeEducation = (raw, index) => {
	const obj = safeObject(raw)
	if (!obj) return null
	const id = safeString(obj.id || obj._id || `${index}`)
	const school = safeString(obj.school || obj.institution || obj.university) || `School ${index + 1}`
	const degree = safeString(obj.degree || obj.program || obj.course)
	const period = safeString(obj.period || obj.dates || obj.duration)
	const details = safeString(obj.details || obj.description || obj.summary)
	return { id, school, degree, period, details }
}

const normalizeContact = (value) => {
	const obj = safeObject(value) || {}
	return {
		email: safeString(obj.email),
		phone: safeString(obj.phone),
		linkedin: safeString(obj.linkedin || obj.linkedIn),
		github: safeString(obj.github),
	}
}

const unwrapResponse = (raw) => {
	const obj = safeObject(raw)
	if (!obj) return null
	const nested = safeObject(obj.data)
	if (nested) return nested
	return obj
}

export const mergePortfolioData = (apiData, localFallback) => {
	const fallback = safeObject(localFallback) || {}
	const raw = unwrapResponse(apiData) || {}

	const merged = {
		...DEFAULT_PORTFOLIO,
		...fallback,
		...raw,
		contact: {
			...DEFAULT_PORTFOLIO.contact,
			...(safeObject(fallback.contact) || {}),
			...(safeObject(raw.contact) || {}),
		},
	}

	return {
		name: safeString(merged.name),
		title: safeString(merged.title),
		about: safeString(merged.about),
		skills: safeArray(merged.skills).map(normalizeSkill).filter(Boolean),
		projects: safeArray(merged.projects).map(normalizeProject).filter(Boolean),
		experience: safeArray(merged.experience).map(normalizeExperience).filter(Boolean),
		education: safeArray(merged.education).map(normalizeEducation).filter(Boolean),
		contact: normalizeContact(merged.contact),
	}
}

const normalizeSectionName = (value) => safeString(value).toLowerCase().replace(/[^a-z0-9]+/g, '')

const SECTION_KEYS = {
	projects: ['projects', 'work', 'portfolio', 'case studies', 'casestudies'],
	testimonials: ['testimonials', 'reviews', 'clientlove', 'clients'],
	services: ['services', 'offerings', 'whatwedo', 'expertise'],
	contact: ['contact', 'getintouch', 'reachme', 'reachout'],
}

const resolveSectionKey = (name) => {
	const normalized = normalizeSectionName(name)
	for (const [key, aliases] of Object.entries(SECTION_KEYS)) {
		if (aliases.some((a) => normalized === normalizeSectionName(a))) return key
	}
	return ''
}

export const deriveSectionVisibility = (sectionsList) => {
	const base = { projects: true, testimonials: true, services: true, contact: true }
	const list = safeArray(sectionsList)
	if (!list.length) return base

	const next = { ...base }
	for (const item of list) {
		const key = resolveSectionKey(item?.name || item?.section || item?.id || '')
		if (!key) continue
		if (typeof item?.enabled === 'boolean') next[key] = item.enabled
	}
	return next
}

const missingIfEmpty = (value) => !safeString(value)

const missingIfArrayEmpty = (value) => safeArray(value).length === 0

const textIncludes = (text, needle) => {
	const hay = safeString(text).toLowerCase()
	return hay.includes(String(needle).toLowerCase())
}

const detectKeysFromText = (text) => {
	const hay = safeString(text).toLowerCase()
	if (!hay) return []

	const keys = []
	const push = (k) => {
		if (!keys.includes(k)) keys.push(k)
	}

	if (/(project|portfolio|case study|case-study)/.test(hay)) push('projects')
	if (/(skill|stack|tool|technology)/.test(hay)) push('skills')
	if (/(experience|work history|employment)/.test(hay)) push('experience')
	if (/(education|degree|university|college|school)/.test(hay)) push('education')
	if (/(contact|email|phone|linkedin|github)/.test(hay)) push('contact')
	if (/(about|summary|bio)/.test(hay)) push('about')
	if (/(title|headline|role)/.test(hay)) push('title')
	if (/(name|full name)/.test(hay)) push('name')
	return keys
}

export const deriveMissingSections = ({ portfolio, analyzer }) => {
	const p = safeObject(portfolio) || DEFAULT_PORTFOLIO

	const missing = {
		name: missingIfEmpty(p.name),
		title: missingIfEmpty(p.title),
		about: missingIfEmpty(p.about),
		skills: missingIfArrayEmpty(p.skills),
		projects: missingIfArrayEmpty(p.projects),
		experience: missingIfArrayEmpty(p.experience),
		education: missingIfArrayEmpty(p.education),
		contact: missingIfEmpty(p.contact?.email) && missingIfEmpty(p.contact?.phone) && missingIfEmpty(p.contact?.linkedin) && missingIfEmpty(p.contact?.github),
	}

	const weights = {}
	const fromAnalyzerKeys = []

	const missingKeywords = safeArray(analyzer?.missingKeywords)
	for (const k of missingKeywords) {
		const keyword = safeString(k?.keyword)
		const weight = Number(k?.weight || 0) || 0
		const detected = detectKeysFromText(keyword)
		for (const key of detected) {
			weights[key] = Math.max(weights[key] || 0, weight)
			if (!fromAnalyzerKeys.includes(key)) fromAnalyzerKeys.push(key)
		}
	}

	for (const s of safeArray(analyzer?.suggestions)) {
		for (const key of detectKeysFromText(s)) {
			if (!fromAnalyzerKeys.includes(key)) fromAnalyzerKeys.push(key)
		}
	}

	for (const t of safeArray(analyzer?.improvementTips)) {
		for (const key of detectKeysFromText(t)) {
			if (!fromAnalyzerKeys.includes(key)) fromAnalyzerKeys.push(key)
		}
	}

	const keys = Object.entries(missing)
		.filter(([, v]) => Boolean(v))
		.map(([k]) => k)

	const analyzerKeys = fromAnalyzerKeys.filter((k) => keys.includes(k))

	const highlighted = Array.from(new Set([...keys, ...analyzerKeys]))

	return {
		missing,
		keys,
		analyzerKeys,
		weights,
		highlighted,
	}
}

export const formatExternalLink = (value) => {
	const raw = safeString(value)
	if (!raw) return ''
	if (textIncludes(raw, 'mailto:') || textIncludes(raw, 'tel:')) return raw
	if (/^https?:\/\//i.test(raw)) return raw
	return `https://${raw}`
}

