import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ThemeSwitcher from './ThemeSwitcher.jsx';

describe('ThemeSwitcher', () => {
  it('toggles uncontrolled theme and updates aria-pressed', async () => {
    const user = userEvent.setup();
    render(<ThemeSwitcher defaultTheme="light" />);
    const btn = screen.getByRole('button', { name: /mode/i });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    await user.click(btn);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  it('calls onThemeChange with next theme', async () => {
    const user = userEvent.setup();
    const onThemeChange = vi.fn();
    render(<ThemeSwitcher defaultTheme="dark" onThemeChange={onThemeChange} />);
    await user.click(screen.getByRole('button', { name: /mode/i }));
    expect(onThemeChange).toHaveBeenCalledWith('light');
  });

  it('supports controlled theme', async () => {
    const user = userEvent.setup();
    const onThemeChange = vi.fn();
    render(<ThemeSwitcher theme="dark" onThemeChange={onThemeChange} />);
    const btn = screen.getByRole('button', { name: /mode/i });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    await user.click(btn);
    expect(onThemeChange).toHaveBeenCalledWith('light');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  it('resolves responsive size when size is auto', () => {
    const prev = window.innerWidth;
    window.innerWidth = 600;
    render(<ThemeSwitcher size="auto" />);
    expect(screen.getByRole('button', { name: /mode/i })).toHaveAttribute('data-size', 'md');
    window.innerWidth = prev;
  });
});

