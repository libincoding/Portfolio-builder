import { describe, expect, it } from 'vitest';
import { isEmail, validateFeedbackDraft } from './validators.js';

describe('validators', () => {
	it('validates email addresses', () => {
		expect(isEmail('')).toBe(false);
		expect(isEmail('nope')).toBe(false);
		expect(isEmail('a@b.c')).toBe(true);
		expect(isEmail(' user@domain.com ')).toBe(true);
	});

	it('validates feedback drafts with helpful errors', () => {
		const r1 = validateFeedbackDraft({});
		expect(r1.ok).toBe(false);
		expect(r1.errors.email).toBeTruthy();
		expect(r1.errors.issueType).toBeTruthy();
		expect(r1.errors.severity).toBeTruthy();
		expect(r1.errors.description).toBeTruthy();

		const r2 = validateFeedbackDraft({
			email: 'user@domain.com',
			issueType: 'bug',
			severity: 'low',
			description: 'Too short',
		});
		expect(r2.ok).toBe(false);
		expect(r2.errors.description).toMatch(/at least/i);

		const r3 = validateFeedbackDraft({
			email: 'user@domain.com',
			issueType: 'feature',
			severity: 'high',
			description: 'This is long enough to pass validation.',
		});
		expect(r3.ok).toBe(true);
		expect(r3.errors).toEqual({});
		expect(r3.values.issueType).toBe('feature');
	});
});

