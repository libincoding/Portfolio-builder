import { disableSupabase, isSupabaseConfigured, isSupabaseDisabled, isSupabaseNetworkError, supabase } from '../lib/supabaseClient.js';
import { apiRequest } from './apiClient.js';

const SUPABASE_PORTFOLIOS_DISABLED_KEY = 'portfolioBuilder:supabasePortfoliosDisabled:v1';

const isSupabasePortfoliosDisabled = () => {
	try {
		return window.localStorage.getItem(SUPABASE_PORTFOLIOS_DISABLED_KEY) === '1';
	} catch {
		return false;
	}
};

const disableSupabasePortfolios = () => {
	try {
		window.localStorage.setItem(SUPABASE_PORTFOLIOS_DISABLED_KEY, '1');
	} catch (e) {
		void e;
	}
};

const requireUser = async () => {
	if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) throw new Error('Supabase is not available.');
	let data;
	let error;
	try {
		({ data, error } = await supabase.auth.getSession());
	} catch (e) {
		if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
		throw e;
	}
	if (error) {
		if (isSupabaseNetworkError(error)) disableSupabase('unreachable');
		throw error;
	}
	const sessionUser = data?.session?.user || null;
	if (!sessionUser) throw new Error('Not authenticated.');
	return sessionUser;
};

const normalizePortfolio = (row) => {
	if (!row) return null;
	return {
		_id: row.id,
		id: row.id,
		user_id: row.user_id,
		title: row.title,
		data: row.data,
		created_at: row.created_at,
	};
};

export const getPortfolios = async () => {
	// Always resolve with something so the dashboard can render an empty state when no data is available.
	try {
		if (!isSupabaseConfigured || !supabase || isSupabaseDisabled()) return [];
		if (typeof window !== 'undefined' && isSupabasePortfoliosDisabled()) return [];

		let user;
		try {
			user = await requireUser();
		} catch (authError) {
			console.debug('Supabase auth missing, returning an empty portfolio list', authError.message || authError);
			return [];
		}

		let data;
		let error;
		let status;
		try {
			({ data, error, status } = await supabase
				.from('portfolios')
				.select('id,user_id,title,data,created_at')
				.eq('user_id', user.id)
				.order('created_at', { ascending: false }));
		} catch (e) {
			if (isSupabaseNetworkError(e)) disableSupabase('unreachable');
			throw e;
		}

		// If the table is missing or auth fails, return an empty library list.
		if (error) {
			if (isSupabaseNetworkError(error)) {
				disableSupabase('unreachable');
				return [];
			}
			const code = error?.code || status;
			const message = String(error?.message || '').toLowerCase();
			const isMissing = code === '42P01' || code === 404 || message.includes('not found');
			const isAuth = code === 401 || code === 403 || message.includes('auth');
			if (isMissing || isAuth) {
				if (isMissing && typeof window !== 'undefined') disableSupabasePortfolios();
				console.debug('Portfolios fetch failed, returning an empty portfolio list', error.message || error);
				return [];
			}
			throw error;
		}

		return (data || []).map(normalizePortfolio);
	} catch (unknownError) {
		if (isSupabaseNetworkError(unknownError)) disableSupabase('unreachable');
		console.debug('Unexpected portfolio fetch error, returning an empty portfolio list', unknownError.message || unknownError);
		return [];
	}
};

export const createPortfolio = async (payload) => {
	const user = await requireUser();
	const title = String(payload?.title || '').trim() || 'Untitled Portfolio';
	const dataJson = payload?.data ?? {};
	const { data, error } = await supabase
		.from('portfolios')
		.insert({ user_id: user.id, title, data: dataJson })
		.select('id,user_id,title,data,created_at')
		.single();
	if (error) throw error;
	return normalizePortfolio(data);
};

export const updatePortfolio = async (id, payload) => {
	const user = await requireUser();
	const title = payload?.title != null ? String(payload.title).trim() : undefined;
	const dataJson = payload?.data;
	const update = {};
	if (title !== undefined) update.title = title || 'Untitled Portfolio';
	if (dataJson !== undefined) update.data = dataJson;
	const { data, error } = await supabase
		.from('portfolios')
		.update(update)
		.eq('id', id)
		.eq('user_id', user.id)
		.select('id,user_id,title,data,created_at')
		.single();
	if (error) throw error;
	return normalizePortfolio(data);
};

export const savePortfolioToDashboard = async ({ userId, portfolioData, timestamp, title }) => {
	const payload = {
		userId,
		portfolioData: portfolioData || {},
		timestamp: timestamp || new Date().toISOString(),
		title: String(title || '').trim() || undefined,
	};

	try {
		return await apiRequest(
			'/api/portfolio/save',
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload),
			},
			{ auth: true }
		);
	} catch (err) {
		const isNotFound = Number(err?.status) === 404 || /not found/i.test(String(err?.message || ''));
		if (!isNotFound) throw err;

		const fallbackPortfolio = await apiRequest(
			'/api/portfolios',
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: payload.title,
					data: payload.portfolioData,
					builderPortfolioId: String(payload.portfolioData?.id || '').trim() || undefined,
					status: 'draft',
				}),
			},
			{ auth: true }
		);

		return {
			success: true,
			message: 'Portfolio saved successfully',
			portfolio: fallbackPortfolio,
		};
	}
};

export const getUserDashboardPortfolios = async (userId) => {
	const id = encodeURIComponent(String(userId || '').trim() || 'me');
	try {
		return await apiRequest(`/api/portfolio/user/${id}`, { method: 'GET' }, { auth: true });
	} catch (err) {
		const isNotFound = Number(err?.status) === 404 || /not found/i.test(String(err?.message || ''));
		if (!isNotFound) throw err;
		const list = await apiRequest('/api/portfolios', { method: 'GET' }, { auth: true });
		const portfolios = Array.isArray(list) ? list : [];
		return {
			success: true,
			total: portfolios.length,
			portfolioCount: portfolios.length,
			portfolios,
		};
	}
};

export const deleteDashboardPortfolio = async (portfolioId) => {
	const id = encodeURIComponent(String(portfolioId || '').trim());
	if (!id) throw new Error('Portfolio id is required.');
	return apiRequest(`/api/portfolio/${id}`, { method: 'DELETE' }, { auth: true });
};
