import { apiRequest } from './apiClient.js';

export const analyzePortfolio = async ({ profession, file }) => {
  const form = new FormData();
  form.append('profession', profession);
  form.append('file', file);

  return apiRequest('/api/analyzer/analyze', { method: 'POST', body: form }, { auth: true });
};

export const getAnalyzerHistory = async ({ limit = 20 } = {}) => {
  return apiRequest(`/api/analyzer/history?limit=${encodeURIComponent(String(limit))}`, { method: 'GET' }, { auth: true });
};

export const deleteAnalyzerHistoryItem = async (id) => {
  const safeId = encodeURIComponent(String(id || '').trim());
  return apiRequest(`/api/analyzer/history/${safeId}`, { method: 'DELETE' }, { auth: true });
};
