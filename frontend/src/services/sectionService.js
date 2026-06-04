import { apiRequest } from './apiClient.js';

const CACHE_KEY = 'portfolioBuilder:sectionConfig:v1';

const readCache = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const writeCache = (items) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore cache failures
  }
};

export const getSections = async () => {
  try {
    const data = await apiRequest('/api/sections', { method: 'GET' }, { auth: true });
    if (Array.isArray(data)) writeCache(data);
    return data;
  } catch (error) {
    const cached = readCache();
    if (cached) return cached;
    throw error;
  }
};

export const saveSection = async (payload) => {
  try {
    const data = await apiRequest('/api/sections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, { auth: true });
    if (Array.isArray(data)) writeCache(data);
    return data;
  } catch (error) {
    // Offline / missing token fallback: keep a local copy so Dashboard controls still work.
    const current = readCache() || [];
    const sectionName = payload?.section;
    if (!sectionName) throw error;

    const next = [...current];
    const index = next.findIndex((s) => s && s.name === sectionName);
    const update = {
      name: sectionName,
      description: payload?.description,
      enabled: payload?.enabled,
      showPreview: payload?.showPreview,
      order: payload?.order,
    };

    if (index >= 0) {
      next[index] = {
        ...next[index],
        description: update.description ?? next[index].description,
        enabled: typeof update.enabled === 'boolean' ? update.enabled : next[index].enabled,
        showPreview: typeof update.showPreview === 'boolean' ? update.showPreview : next[index].showPreview,
        order: typeof update.order === 'number' ? update.order : next[index].order,
      };
    } else {
      next.push({
        name: sectionName,
        description: update.description ?? 'Manage the content that makes your portfolio feel alive.',
        enabled: typeof update.enabled === 'boolean' ? update.enabled : true,
        showPreview: typeof update.showPreview === 'boolean' ? update.showPreview : true,
        order: typeof update.order === 'number' ? update.order : next.length,
      });
    }

    next.sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0));
    writeCache(next);
    return next;
  }
};
