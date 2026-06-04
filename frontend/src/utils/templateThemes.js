const BLUE = {
	'--primary-50': '#eff6ff',
	'--primary-100': '#dbeafe',
	'--primary-200': '#bfdbfe',
	'--primary-300': '#93c5fd',
	'--primary-400': '#60a5fa',
	'--primary-500': '#3b82f6',
	'--primary-600': '#2563eb',
	'--primary-700': '#1d4ed8',
	'--primary-800': '#1e40af',
	'--primary-900': '#1e3a8a',
}

const PINK = {
	'--primary-50': '#fdf2f8',
	'--primary-100': '#fce7f3',
	'--primary-200': '#fbcfe8',
	'--primary-300': '#f9a8d4',
	'--primary-400': '#f472b6',
	'--primary-500': '#ec4899',
	'--primary-600': '#db2777',
	'--primary-700': '#be185d',
	'--primary-800': '#9d174d',
	'--primary-900': '#831843',
	'--accent-pink': '#ec4899',
	'--accent-purple': '#a855f7',
}

const DARK = {
	'--gray-50': '#0b1120',
	'--gray-100': '#0f172a',
	'--gray-200': '#111827',
	'--gray-300': '#1f2937',
	'--gray-400': '#334155',
	'--gray-500': '#64748b',
	'--gray-600': '#94a3b8',
	'--gray-700': '#cbd5e1',
	'--gray-800': '#e2e8f0',
	'--gray-900': '#f8fafc',
	'--gray-950': '#ffffff',
}

export const TEMPLATE_THEMES = {
	blue: { id: 'blue', label: 'Blue', cssVars: BLUE },
	pink: { id: 'pink', label: 'Pink', cssVars: PINK },
	dark: { id: 'dark', label: 'Dark', cssVars: { ...BLUE, ...DARK } },
	custom: { id: 'custom', label: 'Custom', cssVars: {} },
}

const pickThemeId = (theme) => {
	if (typeof theme === 'string') return theme
	if (theme && typeof theme === 'object') return theme.id || theme.name || ''
	return ''
}

const pickCustomVars = (theme) => {
	if (!theme || typeof theme !== 'object') return null
	const vars = theme.cssVars || theme.vars || theme.custom || null
	if (!vars || typeof vars !== 'object') return null
	return vars
}

export const resolveTemplateTheme = (theme) => {
	const idRaw = String(pickThemeId(theme) || '').trim().toLowerCase()
	const id = idRaw && TEMPLATE_THEMES[idRaw] ? idRaw : 'blue'

	const base = TEMPLATE_THEMES[id]?.cssVars || {}
	const customVars = pickCustomVars(theme)
	const merged = customVars ? { ...base, ...customVars } : base

	return { id, cssVars: merged }
}

