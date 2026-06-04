import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../lib/supabaseClient.js', () => ({
	isSupabaseConfigured: false,
	isSupabaseDisabled: () => false,
	disableSupabase: () => {},
	enableSupabase: () => {},
	isSupabaseNetworkError: () => false,
	supabase: null,
}));

const { AuthProvider } = await import('../context/AuthContext.jsx');
const { default: Login } = await import('./Login.jsx');

describe('Login page', () => {
	it('renders Google button inside form at the bottom', () => {
		const { container } = render(
			<AuthProvider>
				<MemoryRouter initialEntries={['/login']}>
					<Login />
				</MemoryRouter>
			</AuthProvider>
		);

		const submit = screen.getByRole('button', { name: 'Continue' });
		const form = container.querySelector('form.auth-form');
		expect(form).toBeTruthy();

		const googleNode = screen.getByTestId('google-auth-fallback');
		expect(form.contains(googleNode)).toBe(true);
		expect(submit.compareDocumentPosition(googleNode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('shows configuration message when Supabase is not configured', async () => {
		const user = userEvent.setup();
		render(
			<AuthProvider>
				<MemoryRouter initialEntries={['/login']}>
					<Login />
				</MemoryRouter>
			</AuthProvider>
		);

		await user.click(screen.getByTestId('google-auth-fallback'));
		expect(await screen.findByRole('alert')).toHaveTextContent('VITE_SUPABASE_URL');
	});
});
