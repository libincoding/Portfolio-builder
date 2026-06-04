import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const apiRequestMock = vi.fn();
const getSectionsMock = vi.fn();
const getAnalyzerHistoryMock = vi.fn();

vi.mock('./useAuth.js', () => ({
  default: () => ({ user: { id: 'user_1' } }),
}));

vi.mock('../services/apiClient.js', () => ({
  apiRequest: (...args) => apiRequestMock(...args),
}));

vi.mock('../services/sectionService.js', () => ({
  getSections: (...args) => getSectionsMock(...args),
}));

vi.mock('../services/analyzerService.js', () => ({
  getAnalyzerHistory: (...args) => getAnalyzerHistoryMock(...args),
}));

const { default: usePortfolioData } = await import('./usePortfolioData.js');

function Harness({ userId }) {
  const { portfolio, sections, missing, loading, error } = usePortfolioData({ userId });
  return (
    <div>
      <div data-testid="loading">{loading ? 'yes' : 'no'}</div>
      <div data-testid="error">{error || ''}</div>
      <div data-testid="name">{portfolio?.name || ''}</div>
      <div data-testid="projects">{String(portfolio?.projects?.length ?? 0)}</div>
      <div data-testid="sections">{JSON.stringify(sections)}</div>
      <div data-testid="highlighted">{JSON.stringify(missing?.highlighted || [])}</div>
    </div>
  );
}

describe('usePortfolioData', () => {
  it('fetches, merges, highlights missing, and caches within TTL', async () => {
    apiRequestMock.mockResolvedValueOnce({
      name: 'Ada Lovelace',
      title: 'Software Engineer',
      about: '',
      skills: ['React'],
      projects: [{ id: 'p1', title: 'Project One', description: 'Desc', tags: ['React'], link: 'example.com' }],
      experience: [],
      education: [],
      contact: { email: 'ada@example.com', phone: '', linkedin: '', github: '' },
    });

    getSectionsMock.mockResolvedValueOnce([
      { name: 'Projects', enabled: true },
      { name: 'Testimonials', enabled: false },
      { name: 'Services', enabled: true },
      { name: 'Contact', enabled: true },
    ]);

    getAnalyzerHistoryMock.mockResolvedValueOnce([
      { id: 'a1', missingKeywords: [{ keyword: 'About section', weight: 9 }], suggestions: [], improvementTips: [] },
    ]);

    const { unmount } = render(<Harness userId="user_1" />);

    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('no'));
    expect(screen.getByTestId('error').textContent).toBe('');
    expect(screen.getByTestId('name').textContent).toBe('Ada Lovelace');
    expect(screen.getByTestId('projects').textContent).toBe('1');
    expect(screen.getByTestId('sections').textContent).toContain('"testimonials":false');
    expect(screen.getByTestId('highlighted').textContent).toContain('about');

    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(getSectionsMock).toHaveBeenCalledTimes(1);
    expect(getAnalyzerHistoryMock).toHaveBeenCalledTimes(1);

    unmount();

    render(<Harness userId="user_1" />);
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('no'));

    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(getSectionsMock).toHaveBeenCalledTimes(1);
    expect(getAnalyzerHistoryMock).toHaveBeenCalledTimes(1);
  });
});

