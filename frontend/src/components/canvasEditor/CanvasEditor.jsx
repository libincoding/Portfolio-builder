import React, { useCallback, useMemo, useRef } from 'react';
import CanvasElement from './CanvasElement';
import './canvasEditor.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const CanvasEditor = React.memo(function CanvasEditor({
  canvasWidth,
  canvasHeight,
  zoom,
  elements,
  selectedElementIds,
  cropElementId,
  onSelectElement,
  onUpdateElement,
  onUpdateElementProps,
  onCanvasPointerDown,
  onDropAsset,
  cursor,
  readOnly = false,
}) {
  const canvasRef = useRef(null);

  const getCanvasPoint = useCallback(
    (clientX, clientY) => {
      const el = canvasRef.current;
      const rect = el?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const x = (clientX - rect.left) / zoom;
      const y = (clientY - rect.top) / zoom;
      return { x, y };
    },
    [zoom]
  );

  const sorted = useMemo(() => {
    const list = Array.isArray(elements) ? elements.filter((e) => e?.visible !== false).slice() : [];
    list.sort((a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1));
    return list;
  }, [elements]);

  const bounds = useMemo(
    () => ({
      minX: 0,
      minY: 0,
      maxX: canvasWidth,
      maxY: canvasHeight,
    }),
    [canvasHeight, canvasWidth]
  );

  const handleDragOver = (e) => {
    if (e.dataTransfer?.types?.includes('application/x-portfolio-asset')) {
      e.preventDefault();
    }
  };

  const handleDrop = (e) => {
    if (!onDropAsset) return;
    const raw = e.dataTransfer?.getData('application/x-portfolio-asset');
    if (!raw) return;
    e.preventDefault();
    const point = getCanvasPoint(e.clientX, e.clientY);
    onDropAsset(raw, point);
  };

  return (
    <div
      ref={canvasRef}
      className="ce-canvas-inner"
      style={{
        cursor: cursor || 'default',
      }}
      onPointerDown={onCanvasPointerDown}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {sorted.map((el) => (
        <CanvasElement
          key={el.id}
          element={el}
          selected={selectedElementIds.includes(el.id)}
          cropActive={Boolean(cropElementId) && cropElementId === el.id}
          onSelect={onSelectElement}
          onUpdateElement={onUpdateElement}
          onUpdateElementProps={onUpdateElementProps}
          getCanvasPoint={(x, y) => {
            const p = getCanvasPoint(x, y);
            return { x: clamp(p.x, bounds.minX, bounds.maxX), y: clamp(p.y, bounds.minY, bounds.maxY) };
          }}
          zoom={zoom}
          bounds={bounds}
          readOnly={readOnly}
        />
      ))}
    </div>
  );
});

export default CanvasEditor;
