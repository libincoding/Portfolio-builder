import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Card from './Card.jsx';

describe('Card', () => {
  it('renders title and content and applies data attributes', () => {
    render(
      <Card title="Profile" size="lg" variant="outline">
        <div>Body</div>
      </Card>
    );
    expect(screen.getByText('Profile')).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
    const card = screen.getByText('Profile').closest('[data-ui="card"]');
    expect(card).toHaveAttribute('data-size', 'lg');
    expect(card).toHaveAttribute('data-variant', 'outline');
  });

  it('applies position and colorScheme via inline style', () => {
    render(
      <Card
        title="Pos"
        position={{ x: 5, y: 6, w: 200, h: 120, zIndex: 3 }}
        colorScheme={{ bg: 'rgb(10, 20, 30)', fg: 'rgb(40, 50, 60)', border: 'rgb(70, 80, 90)' }}
      >
        x
      </Card>
    );
    const card = screen.getByText('Pos').closest('[data-ui="card"]');
    expect(card.style.left).toBe('5px');
    expect(card.style.top).toBe('6px');
    expect(card.style.width).toBe('200px');
    expect(card.style.height).toBe('120px');
    expect(card.style.zIndex).toBe('3');
    expect(card.style.getPropertyValue('--ui-card-bg')).toBe('rgb(10, 20, 30)');
    expect(card.style.getPropertyValue('--ui-card-fg')).toBe('rgb(40, 50, 60)');
    expect(card.style.getPropertyValue('--ui-card-border')).toBe('rgb(70, 80, 90)');
  });
});

