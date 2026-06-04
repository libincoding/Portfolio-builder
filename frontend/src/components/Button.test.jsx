import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Button from './Button.jsx';

describe('Button', () => {
  it('renders content and applies variant/size attributes', () => {
    render(
      <Button variant="secondary" size="lg">
        Save
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('data-ui', 'button');
    expect(btn).toHaveAttribute('data-variant', 'secondary');
    expect(btn).toHaveAttribute('data-size', 'lg');
  });

  it('sets disabled and aria-busy when loading', () => {
    render(<Button loading>Saving</Button>);
    const btn = screen.getByRole('button', { name: 'Saving' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('applies position and colorScheme via inline style', () => {
    render(
      <Button
        position={{ x: 10, y: 20, w: 120, h: 44, zIndex: 7 }}
        colorScheme={{ bg: 'rgb(1, 2, 3)', fg: 'rgb(4, 5, 6)', border: 'rgb(7, 8, 9)' }}
      >
        Positioned
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Positioned' });
    expect(btn.style.left).toBe('10px');
    expect(btn.style.top).toBe('20px');
    expect(btn.style.width).toBe('120px');
    expect(btn.style.height).toBe('44px');
    expect(btn.style.zIndex).toBe('7');
    expect(btn.style.getPropertyValue('--ui-btn-bg')).toBe('rgb(1, 2, 3)');
    expect(btn.style.getPropertyValue('--ui-btn-fg')).toBe('rgb(4, 5, 6)');
    expect(btn.style.getPropertyValue('--ui-btn-border')).toBe('rgb(7, 8, 9)');
  });

  it('resolves responsive size when size is auto', () => {
    const prev = window.innerWidth;
    window.innerWidth = 360;
    render(<Button size="auto">Auto</Button>);
    expect(screen.getByRole('button', { name: 'Auto' })).toHaveAttribute('data-size', 'sm');
    window.innerWidth = prev;
  });
});

