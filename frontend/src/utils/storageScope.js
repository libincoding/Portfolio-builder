const readToken = () => {
  try {
    return window?.localStorage?.getItem('token') || '';
  } catch {
    return '';
  }
};

const decodeBase64Url = (value) => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  // atob is available in browsers (Vite).
  return atob(padded);
};

export const getTokenPayload = () => {
  const token = readToken();
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const json = decodeBase64Url(parts[1]);
    const payload = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
};

export const getStorageNamespace = () => {
  const payload = getTokenPayload();
  const id = payload?.id || payload?._id || payload?.userId;
  const email = payload?.email;

  // If unauthenticated, keep a single shared namespace.
  if (!id && !email) return 'guest';

  const raw = String(id || email).trim();
  // Keep key-safe.
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
};

export const scopedKey = (baseKey, namespace = getStorageNamespace()) => {
  return `${baseKey}:${namespace}`;
};

export const scopedDocumentKey = (documentPrefix, portfolioId, namespace = getStorageNamespace()) => {
  return `${documentPrefix}:${namespace}:${portfolioId}`;
};
