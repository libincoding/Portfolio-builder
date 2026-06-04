import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import FeedbackModal from './FeedbackModal.jsx';

vi.mock('../services/feedbackService.js', () => ({
	submitFeedback: vi.fn(async () => ({ ok: true, id: 'fb_1', stored: 'supabase' })),
}));

import { submitFeedback } from '../services/feedbackService.js';

describe('FeedbackModal', () => {
	it('validates required fields and does not submit when invalid', async () => {
		const user = userEvent.setup();
		render(<FeedbackModal open onClose={() => {}} defaultEmail="" />);

		await user.click(screen.getByRole('button', { name: /submit/i }));
		expect(await screen.findByText(/email is required/i)).toBeInTheDocument();
		expect(submitFeedback).not.toHaveBeenCalled();
	});

	it('submits feedback and shows success message', async () => {
		const user = userEvent.setup();
		render(<FeedbackModal open onClose={() => {}} defaultEmail="user@domain.com" />);

		await user.selectOptions(screen.getByLabelText(/issue type/i), 'bug');
		await user.selectOptions(screen.getByLabelText(/severity/i), 'low');
		await user.type(screen.getByLabelText(/description/i), 'This is long enough to submit feedback successfully.');

		await user.click(screen.getByRole('button', { name: /submit/i }));

		expect(submitFeedback).toHaveBeenCalledTimes(1);
		expect(await screen.findByText(/submitted/i)).toBeInTheDocument();
	});
});

