import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ImageUploader from './ImageUploader.jsx';

describe('ImageUploader', () => {
  it('calls onFilesSelected with chosen files', async () => {
    const user = userEvent.setup();
    const onFilesSelected = vi.fn();
    render(<ImageUploader aria-label="Upload" onFilesSelected={onFilesSelected} />);

    const input = screen.getByLabelText('Upload');
    const file = new File(['abc'], 'avatar.png', { type: 'image/png' });
    await user.upload(input, file);
    expect(onFilesSelected).toHaveBeenCalledWith([file], expect.anything());
  });

  it('applies data attributes', () => {
    render(<ImageUploader aria-label="Upload" size="lg" variant="filled" fullWidth />);
    const input = screen.getByLabelText('Upload');
    expect(input).toHaveAttribute('data-ui', 'image-uploader');
    expect(input).toHaveAttribute('data-size', 'lg');
    expect(input).toHaveAttribute('data-variant', 'filled');
    expect(input).toHaveAttribute('data-full-width', 'true');
  });
});

