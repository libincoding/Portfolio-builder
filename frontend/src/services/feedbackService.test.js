import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../lib/supabaseClient.js', () => ({
	isSupabaseConfigured: false,
	isSupabaseDisabled: () => false,
	disableSupabase: () => {},
	enableSupabase: () => {},
	isSupabaseNetworkError: () => false,
	supabase: null,
}));

import { submitFeedback, listFeedback, updateFeedback } from './feedbackService.js';

describe('feedbackService', () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it('throws a validation error with fieldErrors for invalid submissions', async () => {
		await expect(submitFeedback({ email: 'nope' })).rejects.toMatchObject({
			code: 'VALIDATION_ERROR',
		});
		try {
			await submitFeedback({ email: 'nope' });
		} catch (e) {
			expect(e.fieldErrors).toBeTruthy();
			expect(e.fieldErrors.email).toBeTruthy();
		}
	});

	it('stores feedback locally when Supabase is not configured', async () => {
		const result = await submitFeedback({
			email: 'user@domain.com',
			issueType: 'bug',
			severity: 'medium',
			description: 'Steps: 1) Do this 2) Do that 3) It breaks.',
		});
		expect(result.ok).toBe(true);
		expect(result.stored).toBe('local');

		const list = await listFeedback();
		expect(list.length).toBe(1);
		expect(list[0].email).toBe('user@domain.com');
		expect(list[0].issueType).toBe('bug');
	});

	it('updates feedback locally when Supabase is not configured', async () => {
		const created = await submitFeedback({
			email: 'user@domain.com',
			issueType: 'feature',
			severity: 'low',
			description: 'Please add a keyboard shortcut for toggling preview mode.',
		});

		const updated = await updateFeedback(created.id, {
			status: 'in_review',
			adminResponse: 'Thanks, we are tracking this.',
			adminNotes: 'Prioritize for next sprint.',
			responseAt: new Date().toISOString(),
		});

		expect(updated.id).toBe(created.id);
		expect(updated.status).toBe('in_review');
		expect(updated.adminResponse).toMatch(/Thanks/);

		const list = await listFeedback();
		expect(list[0].status).toBe('in_review');
	});
});
