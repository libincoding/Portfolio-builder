/**
 * Lightweight email validation for UI forms.
 * Intentionally permissive (RFC-complete validation is not needed client-side).
 */
export const isEmail = (s) => {
	const value = String(s || '').trim();
	if (!value) return false;
	if (value.length > 254) return false;
	return /.+@.+\..+/.test(value);
};

export const safeTrim = (value) => String(value ?? '').trim();

export const clampStringLength = (value, maxLen) => {
	const s = String(value ?? '');
	const limit = Number(maxLen);
	if (!Number.isFinite(limit) || limit <= 0) return s;
	return s.length > limit ? s.slice(0, limit) : s;
};

export const parseCsvList = (value) =>
	String(value || '')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);

export const FEEDBACK_ISSUE_TYPES = ['bug', 'feature'];
export const FEEDBACK_SEVERITIES = ['low', 'medium', 'high', 'critical'];
export const FEEDBACK_STATUSES = ['new', 'in_review', 'needs_info', 'resolved', 'closed'];

/**
 * Validates and normalizes feedback submission form input.
 * Returns normalized values and a field error map.
 */
export const validateFeedbackDraft = (draft) => {
	const errors = {};

	const email = safeTrim(draft?.email);
	const issueType = safeTrim(draft?.issueType);
	const severity = safeTrim(draft?.severity);
	const description = safeTrim(draft?.description);

	if (!email) errors.email = 'Email is required.';
	else if (!isEmail(email)) errors.email = 'Enter a valid email.';

	if (!issueType) errors.issueType = 'Issue type is required.';
	else if (!FEEDBACK_ISSUE_TYPES.includes(issueType)) errors.issueType = 'Choose a valid issue type.';

	if (!severity) errors.severity = 'Severity is required.';
	else if (!FEEDBACK_SEVERITIES.includes(severity)) errors.severity = 'Choose a valid severity.';

	if (!description) errors.description = 'Description is required.';
	else if (description.length < 20) errors.description = 'Description must be at least 20 characters.';
	else if (description.length > 5000) errors.description = 'Description must be 5000 characters or fewer.';

	const values = {
		email,
		issueType,
		severity,
		description,
	};

	return { values, errors, ok: Object.keys(errors).length === 0 };
};
