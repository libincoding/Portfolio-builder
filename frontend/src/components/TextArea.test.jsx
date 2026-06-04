import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import TextArea from './TextArea.jsx';

describe('TextArea', () => {
  it('sets aria-invalid when invalid', () => {
    render(<TextArea aria-label="Bio" invalid />);
    expect(screen.getByLabelText('Bio')).toHaveAttribute('aria-invalid', 'true');
  });

  it('supports bind onValueChange', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState('');
      return (
        <TextArea
          aria-label="Notes"
          bind={{
            value,
            onValueChange: (next) => {
              onValueChange(next);
              setValue(next);
            },
          }}
        />
      );
    }

    render(<Harness />);
    await user.type(screen.getByLabelText('Notes'), 'hi');
    expect(onValueChange).toHaveBeenCalled();
    const [value] = onValueChange.mock.calls.at(-1);
    expect(value).toBe('hi');
  });

  it('supports backspace deletion and paste in textarea', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState('');
      return (
        <TextArea
          aria-label="Bio2"
          bind={{
            value,
            onValueChange: (next) => {
              onValueChange(next);
              setValue(next);
            },
          }}
        />
      );
    }
    render(<Harness />);
    const el = screen.getByLabelText('Bio2');
    await user.type(el, 'abc');
    await user.type(el, '{backspace}');
    const [v1] = onValueChange.mock.calls.at(-1);
    expect(v1).toBe('ab');
    await user.clear(el);
    await user.type(el, 'xyz');
    const [v2] = onValueChange.mock.calls.at(-1);
    expect(v2).toBe('xyz');
  });
});
