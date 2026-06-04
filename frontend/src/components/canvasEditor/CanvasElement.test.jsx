import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import CanvasElement from './CanvasElement.jsx';

const bounds = { minX: 0, minY: 0, maxX: 1000, maxY: 1000 };

function Harness({ onUpdateElementProps }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const element = {
    id: 'el_1',
    type: 'text',
    x: 10,
    y: 20,
    w: 200,
    h: 80,
    rotation: 0,
    zIndex: 1,
    locked: false,
    visible: true,
    props: { text: 'Hello', editable: true },
  };

  return (
    <CanvasElement
      element={element}
      selected={selectedIds.includes(element.id)}
      cropActive={false}
      onSelect={(id) => setSelectedIds([id])}
      onUpdateElement={() => {}}
      onUpdateElementProps={onUpdateElementProps}
      getCanvasPoint={() => ({ x: 0, y: 0 })}
      zoom={1}
      bounds={bounds}
      readOnly={false}
    />
  );
}

describe('CanvasElement', () => {
  it('enters text edit mode on second click when already selected', async () => {
    const onUpdateElementProps = vi.fn();
    render(<Harness onUpdateElementProps={onUpdateElementProps} />);

    const textEl = screen.getByText('Hello');
    expect(textEl.getAttribute('contenteditable')).not.toBe('true');

    fireEvent.pointerDown(textEl, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.pointerUp(textEl, { clientX: 1, clientY: 1, pointerId: 1 });
    expect(textEl.getAttribute('contenteditable')).not.toBe('true');

    fireEvent.pointerDown(textEl, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.pointerUp(textEl, { clientX: 1, clientY: 1, pointerId: 1 });

    await waitFor(() => {
      expect(textEl.getAttribute('contenteditable')).toBe('true');
    });

    textEl.textContent = 'Hello!';
    fireEvent.input(textEl);

    expect(onUpdateElementProps).toHaveBeenCalledWith('el_1', { text: 'Hello!' }, false);
  });

  it('exits edit mode on Escape and commits changes on blur', async () => {
    const onUpdateElementProps = vi.fn();
    render(<Harness onUpdateElementProps={onUpdateElementProps} />);

    const textEl = screen.getByText('Hello');
    fireEvent.pointerDown(textEl, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.pointerUp(textEl, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.pointerDown(textEl, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.pointerUp(textEl, { clientX: 1, clientY: 1, pointerId: 1 });

    await waitFor(() => {
      expect(textEl.getAttribute('contenteditable')).toBe('true');
    });

    textEl.textContent = 'Edited';
    fireEvent.input(textEl);

    fireEvent.keyDown(textEl, { key: 'Escape' });

    await waitFor(() => {
      expect(textEl.getAttribute('contenteditable')).not.toBe('true');
    });

    const last = onUpdateElementProps.mock.calls.find((c) => c[2] === true);
    expect(last).toBeTruthy();
    expect(last[0]).toBe('el_1');
    expect(last[1]).toEqual({ text: 'Edited' });
  });
});
