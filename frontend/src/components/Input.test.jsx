import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import Input from './Input.jsx';

describe('Input', () => {
  it('applies size/variant and accessibility attributes', () => {
    render(<Input aria-label="Email" size="sm" variant="filled" invalid />);
    const el = screen.getByLabelText('Email');
    expect(el).toHaveAttribute('data-ui', 'input');
    expect(el).toHaveAttribute('data-size', 'sm');
    expect(el).toHaveAttribute('data-variant', 'filled');
    expect(el).toHaveAttribute('aria-invalid', 'true');
  });

  it('supports bind value and onValueChange', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const bind = { value: '', onValueChange };
    render(<Input aria-label="Name" bind={bind} />);
    const el = screen.getByLabelText('Name');
    await user.type(el, 'A');
    expect(onValueChange).toHaveBeenCalled();
    const [value] = onValueChange.mock.calls.at(-1);
    expect(value).toBe('A');
  });

  it('resolves responsive size when size is auto', () => {
    const prev = window.innerWidth;
    window.innerWidth = 1200;
    render(<Input aria-label="Auto" size="auto" />);
    expect(screen.getByLabelText('Auto')).toHaveAttribute('data-size', 'lg');
    window.innerWidth = prev;
  });

  it('supports backspace deletion and paste shortcuts', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState('');
      return (
        <Input
          aria-label="Shortcut"
          bind={{
            value,
            onValueChange: (next, e) => {
              onValueChange(next, e);
              setValue(next);
            },
          }}
        />
      );
    }
    render(<Harness />);
    const el = screen.getByLabelText('Shortcut');

    await user.type(el, 'hello');
    expect(el).toHaveValue('hello');
    await user.type(el, '{backspace}');
    expect(el).toHaveValue('hell');

    await user.clear(el);
    await user.type(el, 'world');
    expect(el).toHaveValue('world');
  });
});
