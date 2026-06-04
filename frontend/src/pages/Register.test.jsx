import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';

const { default: Register } = await import('./Register.jsx');

describe('Register page', () => {
	it('renders Google button inside form at the bottom', () => {
		const { container } = render(
			<AuthProvider>
				<MemoryRouter initialEntries={['/register']}>
					<Register />
				</MemoryRouter>
			</AuthProvider>
		);

		const submit = screen.getByRole('button', { name: 'Create account' });
		const form = container.querySelector('form.auth-form');
		expect(form).toBeTruthy();

		const googleNode = screen.getByTestId('google-auth-fallback');
		expect(form.contains(googleNode)).toBe(true);
		expect(submit.compareDocumentPosition(googleNode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('requires accepting terms before continuing with Google', async () => {
		const user = userEvent.setup();
		render(
			<AuthProvider>
				<MemoryRouter initialEntries={['/register']}>
					<Register />
				</MemoryRouter>
			</AuthProvider>
		);

		await user.click(screen.getByTestId('google-auth-fallback'));
		expect(await screen.findByRole('alert')).toHaveTextContent('Please accept Terms and Privacy');
	});
});
