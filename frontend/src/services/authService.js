const BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000';

const handleResponse = async (response) => {
	const data = await response.json();
	if (!response.ok) {
		const message = data?.message || 'Request failed';
		throw new Error(message);
	}
	return data;
};

const createRequest = (path, payload) =>
	fetch(`${BASE}${path}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(payload),
	}).then(handleResponse);

export const login = (payload) => createRequest('/api/auth/login', payload);
export const register = (payload) => createRequest('/api/auth/register', payload);
export const googleLogin = (payload) => createRequest('/api/auth/google', payload);
