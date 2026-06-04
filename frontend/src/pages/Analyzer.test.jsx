import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../components/Sidebar.jsx', () => ({
  default: () => <div data-testid="sidebar" />,
}));

const analyzePortfolioMock = vi.fn();
const getAnalyzerHistoryMock = vi.fn();

vi.mock('../services/analyzerService.js', () => ({
  analyzePortfolio: (...args) => analyzePortfolioMock(...args),
  getAnalyzerHistory: (...args) => getAnalyzerHistoryMock(...args),
}));

const { default: Analyzer } = await import('./Analyzer.jsx');

describe('Analyzer page', () => {
  it('disables Analyze until profession and file are selected', async () => {
    const user = userEvent.setup();
    getAnalyzerHistoryMock.mockResolvedValueOnce([]);

    const { container } = render(<Analyzer />);

    const analyzeBtn = screen.getByRole('button', { name: 'Analyze' });
    expect(analyzeBtn).toBeDisabled();

    await user.selectOptions(screen.getByRole('combobox'), 'developer-mern');
    expect(analyzeBtn).toBeDisabled();

    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
    const file = new File(['hello'], 'portfolio.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, file);

    expect(analyzeBtn).toBeEnabled();
  });

  it('renders result score after analyzing', async () => {
    const user = userEvent.setup();
    getAnalyzerHistoryMock.mockResolvedValue([]);
    analyzePortfolioMock.mockResolvedValueOnce({
      id: '1',
      profession: 'developer-mern',
      score: 77,
      matchedKeywords: [{ keyword: 'React', weight: 10 }],
      missingKeywords: [],
      suggestions: [],
      improvementTips: [],
      fileQualityWarnings: [],
      fileName: 'portfolio.pdf',
      createdAt: new Date().toISOString(),
    });

    const { container } = render(<Analyzer />);

    await user.selectOptions(screen.getByRole('combobox'), 'developer-mern');
    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['hello'], 'portfolio.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('button', { name: 'Analyze' }));

    await waitFor(() => expect(analyzePortfolioMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('77')).toBeInTheDocument();
  });
});

