import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Select from './Select.jsx';

describe('Select', () => {
  it('renders options and supports data binding', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select
        aria-label="Template"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B', disabled: true },
        ]}
        onValueChange={onValueChange}
      />
    );

    const el = screen.getByLabelText('Template');
    expect(el).toHaveAttribute('data-ui', 'select');
    expect(screen.getByRole('option', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'B' })).toBeDisabled();

    await user.selectOptions(el, 'a');
    expect(onValueChange).toHaveBeenCalledWith('a', expect.anything());
  });
});

