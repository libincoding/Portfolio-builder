export function normalizeExternalUrl(rawUrl) {
  const value = (rawUrl ?? '').toString().trim();
  if (!value) return null;

  // If the user already provided a scheme, only allow http/https.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    if (/^https?:/i.test(value)) return value;
    return null;
  }

  // Protocol-relative URL.
  if (value.startsWith('//')) return `https:${value}`;

  // Assume https if scheme is missing.
  return `https://${value}`;
}
