import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Code, Heart, Move, Sparkles, Star } from 'lucide-react';
import './canvasEditor.css';

const HANDLE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const clampInt = (value, min, max) => {
  const n = Math.round(Number(value) || 0);
  return clamp(n, min, max);
};

const normalizeAngle = (deg) => {
  let a = Number(deg) || 0;
  while (a <= -180) a += 360;
  while (a > 180) a -= 360;
  return a;
};

const getCropRect = (props, imgW, imgH) => {
  const maxW = Math.max(1, Math.round(Number(imgW) || 0));
  const maxH = Math.max(1, Math.round(Number(imgH) || 0));
  const rawW = Number(props?.cropW);
  const rawH = Number(props?.cropH);
  const hasCrop = Number.isFinite(rawW) && Number.isFinite(rawH) && rawW > 0 && rawH > 0;
  if (!hasCrop) return null;
  const w = clampInt(rawW, 1, maxW);
  const h = clampInt(rawH, 1, maxH);
  const x = clampInt(props?.cropX, 0, maxW - w);
  const y = clampInt(props?.cropY, 0, maxH - h);
  return { x, y, w, h };
};

const getIconComponent = (name) => {
  switch (name) {
    case 'Star':
      return Star;
    case 'Heart':
      return Heart;
    case 'Code':
      return Code;
    case 'Briefcase':
      return Briefcase;
    case 'Sparkles':
      return Sparkles;
    default:
      return Star;
  }
};

const backgroundStyleFromProps = (bg) => {
  if (!bg) return {};
  if (bg.type === 'solid') return { background: bg.color || '#ffffff' };
  if (bg.type === 'gradient') return { background: bg.gradient || 'linear-gradient(135deg, #6366f1, #a855f7)' };
  if (bg.type === 'image' && bg.src) {
    return {
      backgroundImage: `url(${bg.src})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    };
  }
  if (bg.type === 'pdf' && bg.src) {
    return { background: '#0b1020' };
  }
  return {};
};

const polygonClip = (sides) => {
  const count = clamp(Number(sides) || 6, 3, 12);
  const step = (Math.PI * 2) / count;
  const pts = Array.from({ length: count }).map((_, i) => {
    const a = -Math.PI / 2 + i * step;
    const x = 50 + Math.cos(a) * 48;
    const y = 50 + Math.sin(a) * 48;
    return `${x.toFixed(2)}% ${y.toFixed(2)}%`;
  });
  return `polygon(${pts.join(',')})`;
};

function ElementContent({ element, onUpdateProps, readOnly, isEditing, onBeginEdit, onEndEdit, onSelectElement, focusRequested, onFocusHandled }) {
  const props = element.props || {};
  const textRef = useRef(null);
  const canEditText = !readOnly && !element.locked && props.editable !== false;

  useEffect(() => {
    if (element.type !== 'text') return;
    if (isEditing) return;
    if (!textRef.current) return;
    const fallback = props.variant === 'heading' ? 'Heading' : props.variant === 'subheading' ? 'Subheading' : 'Body text';
    const next = String(props.text ?? fallback);
    if (textRef.current.textContent !== next) {
      textRef.current.textContent = next;
    }
  }, [element.type, isEditing, props.text, props.variant]);

  useEffect(() => {
    if (element.type !== 'text') return;
    if (!focusRequested || readOnly) return;
    if (!textRef.current) return;
    const el = textRef.current;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    onFocusHandled?.();
    onBeginEdit?.();
  }, [element.type, focusRequested, onBeginEdit, onFocusHandled, readOnly]);

  useEffect(() => {
    if (element.type !== 'text') return;
    if (!isEditing || !canEditText) return;
    if (!textRef.current) return;
    const el = textRef.current;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, [canEditText, element.type, isEditing]);

  if (element.type === 'text') {
    const tag = ['heading', 'subheading', 'body'].includes(props.variant) ? props.variant : 'body';
    const fontSize = tag === 'heading' ? 42 : tag === 'subheading' ? 24 : 16;
    const fontWeight = tag === 'heading' ? 800 : tag === 'subheading' ? 700 : 500;
    return (
      <div
        className="ce-text"
        contentEditable={canEditText && isEditing}
        suppressContentEditableWarning
        spellCheck={false}
        ref={textRef}
        onPointerDown={(e) => {
          if (readOnly) return;
          if (isEditing) {
            e.stopPropagation();
            return;
          }
          onSelectElement?.(element.id, e.shiftKey);
        }}
        onDoubleClick={(e) => {
          if (readOnly) return;
          e.stopPropagation();
          onSelectElement?.(element.id, e.shiftKey);
          if (canEditText) onBeginEdit?.();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          if (!canEditText) return;
          onUpdateProps({ text: e.currentTarget.textContent ?? '' }, true);
          onEndEdit?.();
        }}
        onInput={(e) => {
          if (!canEditText) return;
          onUpdateProps({ text: e.currentTarget.textContent ?? '' }, false);
        }}
        style={{
          fontFamily: props.fontFamily || 'Inter, sans-serif',
          fontSize: props.fontSize ?? fontSize,
          fontWeight: props.fontWeight ?? fontWeight,
          color: props.color || '#0f172a',
          letterSpacing: props.letterSpacing ?? 0,
          lineHeight: props.lineHeight ?? 1.2,
          textAlign: props.textAlign || 'left',
          whiteSpace: 'pre-wrap',
          boxSizing: 'border-box',
          paddingTop: props.paddingTop ?? 0,
          paddingRight: props.paddingRight ?? 0,
          paddingBottom: props.paddingBottom ?? 0,
          paddingLeft: props.paddingLeft ?? 0,
          margin: 0,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: props.verticalAlign === 'middle' ? 'center' : props.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start',
          overflow: 'hidden',
          cursor: readOnly ? 'default' : 'text',
          userSelect: 'text',
        }}
      />
    );
  }

  if (element.type === 'image') {
    const imgMeta = props.imageMeta || {};
    const imgW = Number(imgMeta.widthPx) || 0;
    const imgH = Number(imgMeta.heightPx) || 0;
    const crop = imgW > 0 && imgH > 0 ? getCropRect(props, imgW, imgH) : null;
    const scaleX = crop ? element.w / crop.w : 1;
    const scaleY = crop ? element.h / crop.h : 1;
    const bgW = crop ? Math.round(imgW * scaleX) : 0;
    const bgH = crop ? Math.round(imgH * scaleY) : 0;
    const posX = crop ? Math.round(-crop.x * scaleX) : 0;
    const posY = crop ? Math.round(-crop.y * scaleY) : 0;
    return (
      <div
        className="ce-image"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: props.radius ?? 12,
          overflow: 'hidden',
          boxShadow: props.shadow ?? '0 10px 30px rgba(2, 6, 23, 0.18)',
          background: 'rgba(15, 23, 42, 0.06)',
        }}
      >
        {props.src ? (
          crop ? (
            <div
              className="ce-image-crop"
              style={{
                width: '100%',
                height: '100%',
                backgroundImage: `url(${props.src})`,
                backgroundRepeat: 'no-repeat',
                backgroundSize: `${bgW}px ${bgH}px`,
                backgroundPosition: `${posX}px ${posY}px`,
              }}
            />
          ) : (
            <img
              src={props.src}
              alt={props.alt || ''}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: props.fit || 'cover',
                objectPosition: props.position || 'center',
                display: 'block',
              }}
            />
          )
        ) : (
          <div className="ce-empty">Drop an image</div>
        )}
      </div>
    );
  }

  if (element.type === 'frame') {
    const imgMeta = props.imageMeta || {};
    const imgW = Number(imgMeta.widthPx) || 0;
    const imgH = Number(imgMeta.heightPx) || 0;
    const crop = imgW > 0 && imgH > 0 ? getCropRect(props, imgW, imgH) : null;
    const scaleX = crop ? element.w / crop.w : 1;
    const scaleY = crop ? element.h / crop.h : 1;
    const bgW = crop ? Math.round(imgW * scaleX) : 0;
    const bgH = crop ? Math.round(imgH * scaleY) : 0;
    const posX = crop ? Math.round(-crop.x * scaleX) : 0;
    const posY = crop ? Math.round(-crop.y * scaleY) : 0;
    return (
      <div
        className="ce-frame"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: props.radius ?? 16,
          overflow: 'hidden',
          background: 'rgba(15, 23, 42, 0.06)',
          border: props.borderWidth ? `${props.borderWidth}px solid ${props.borderColor || 'rgba(15, 23, 42, 0.18)'}` : '1px solid rgba(15, 23, 42, 0.12)',
          boxShadow: props.shadow ?? '0 12px 32px rgba(2, 6, 23, 0.15)',
        }}
      >
        {props.src ? (
          crop ? (
            <div
              className="ce-image-crop"
              style={{
                width: '100%',
                height: '100%',
                backgroundImage: `url(${props.src})`,
                backgroundRepeat: 'no-repeat',
                backgroundSize: `${bgW}px ${bgH}px`,
                backgroundPosition: `${posX}px ${posY}px`,
                transform: props.scale ? `scale(${props.scale})` : 'none',
              }}
            />
          ) : (
            <img
              src={props.src}
              alt={props.alt || ''}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: props.position || 'center',
                display: 'block',
                transform: props.scale ? `scale(${props.scale})` : 'none',
              }}
            />
          )
        ) : (
          <div className="ce-empty">Drop an image</div>
        )}
      </div>
    );
  }

  if (element.type === 'shape') {
    const shape = ['rect', 'circle', 'polygon'].includes(props.shape) ? props.shape : 'rect';
    return (
      <div
        className="ce-shape"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: shape === 'circle' ? 9999 : props.radius ?? 14,
          opacity: props.opacity ?? 1,
          background: props.fill || 'rgba(99, 102, 241, 0.18)',
          border: props.borderWidth ? `${props.borderWidth}px solid ${props.borderColor || 'rgba(15, 23, 42, 0.25)'}` : 'none',
          boxShadow: props.shadow ?? '0 10px 26px rgba(2, 6, 23, 0.12)',
          clipPath: shape === 'polygon' ? polygonClip(props.sides ?? 6) : 'none',
        }}
      />
    );
  }

  if (element.type === 'line') {
    const orientation = props.orientation === 'vertical' ? 'vertical' : 'horizontal';
    const thickness = clamp(Number(props.thickness) || 2, 1, 24);
    return (
      <div
        className="ce-line"
        style={{
          width: '100%',
          height: '100%',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <div
          style={{
            width: orientation === 'horizontal' ? '100%' : thickness,
            height: orientation === 'horizontal' ? thickness : '100%',
            borderRadius: 999,
            background: props.color || 'rgba(15, 23, 42, 0.25)',
          }}
        />
      </div>
    );
  }

  if (element.type === 'button') {
    return (
      <button
        type="button"
        className="ce-button"
        onClick={(e) => e.preventDefault()}
        style={{
          width: '100%',
          height: '100%',
          border: props.borderWidth ? `${props.borderWidth}px solid ${props.borderColor || 'rgba(99, 102, 241, 0.6)'}` : 'none',
          borderRadius: props.radius ?? 12,
          background: props.background || '#6366f1',
          color: props.color || '#ffffff',
          fontFamily: props.fontFamily || 'Inter, sans-serif',
          fontSize: props.fontSize ?? 14,
          fontWeight: props.fontWeight ?? 700,
          letterSpacing: props.letterSpacing ?? 0,
          boxShadow: props.shadow ?? '0 12px 30px rgba(99, 102, 241, 0.25)',
          cursor: 'default',
        }}
      >
        {props.label ?? 'Button'}
      </button>
    );
  }

  if (element.type === 'card') {
    return (
      <div
        className="ce-card"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: props.radius ?? 16,
          background: props.background || 'rgba(255, 255, 255, 0.92)',
          boxShadow: props.shadow ?? '0 16px 40px rgba(2, 6, 23, 0.14)',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          padding: props.padding ?? 16,
          overflow: 'hidden',
          display: 'grid',
          alignContent: 'start',
          gap: 10,
        }}
      >
        <div style={{ fontWeight: 800, color: props.titleColor || '#0f172a', fontSize: props.titleSize ?? 16 }}>
          {props.title ?? 'Card Title'}
        </div>
        <div style={{ color: props.textColor || 'rgba(15, 23, 42, 0.72)', fontSize: props.textSize ?? 13, lineHeight: 1.4 }}>
          {props.text ?? 'Drop content here later. This is a visual container.'}
        </div>
      </div>
    );
  }

  if (element.type === 'icon') {
    const Icon = getIconComponent(props.name);
    return (
      <div className="ce-icon" style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}>
        <Icon size={Math.min(element.w, element.h)} color={props.color || '#6366f1'} />
      </div>
    );
  }

  if (element.type === 'grid') {
    const columns = clamp(Number(props.columns) || 3, 2, 6);
    const gap = clamp(Number(props.gap) || 12, 0, 48);
    const count = clamp(Number(props.count) || 6, 2, 24);
    return (
      <div
        className="ce-grid"
        style={{
          width: '100%',
          height: '100%',
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gap,
          padding: props.padding ?? 10,
          borderRadius: props.radius ?? 16,
          border: '1px dashed rgba(15, 23, 42, 0.25)',
          background: 'rgba(15, 23, 42, 0.03)',
        }}
      >
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            style={{
              borderRadius: 12,
              background: 'rgba(15, 23, 42, 0.06)',
              border: '1px solid rgba(15, 23, 42, 0.08)',
            }}
          />
        ))}
      </div>
    );
  }

  if (element.type === 'background') {
    const bg = props.background || { type: 'gradient' };
    return (
      <div
        className="ce-background"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: props.radius ?? 0,
          ...backgroundStyleFromProps(bg),
          opacity: props.opacity ?? 1,
        }}
      >
        {bg.type === 'pdf' && bg.src ? (
          <embed src={bg.src} type="application/pdf" style={{ width: '100%', height: '100%', pointerEvents: 'none', opacity: 1 }} />
        ) : null}
      </div>
    );
  }

  if (element.type === 'section') {
    return (
      <div
        className="ce-section"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: props.radius ?? 18,
          background: props.background || 'rgba(255, 255, 255, 0.92)',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          boxShadow: props.shadow ?? '0 16px 40px rgba(2, 6, 23, 0.12)',
          padding: props.padding ?? 18,
          display: 'grid',
          alignContent: 'start',
          gap: 10,
        }}
      >
        <div style={{ fontWeight: 900, color: '#0f172a', fontSize: 14 }}>
          {props.label ?? 'Section'}
        </div>
        <div style={{ color: 'rgba(15, 23, 42, 0.65)', fontSize: 12 }}>
          {props.hint ?? 'Drop elements into this container later.'}
        </div>
      </div>
    );
  }

  if (element.type === 'group') {
    return (
      <div
        className="ce-group"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: props.radius ?? 18,
          border: '1px dashed rgba(15, 23, 42, 0.28)',
          background: 'rgba(15, 23, 42, 0.02)',
          display: 'grid',
          placeItems: 'center',
          color: 'rgba(15, 23, 42, 0.65)',
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {props.label ?? 'Group'}
      </div>
    );
  }

  return <div className="ce-empty">Element</div>;
}

const CanvasElement = React.memo(function CanvasElement({
  element,
  selected,
  cropActive = false,
  onSelect,
  onUpdateElement,
  onUpdateElementProps,
  getCanvasPoint,
  zoom,
  bounds,
  readOnly = false,
}) {
  const dragStateRef = useRef(null);
  const rafRef = useRef(0);
  const pendingCommitRef = useRef(null);
  const [isEditing, setIsEditing] = useState(false);
  const autoFocusHandledRef = useRef(false);
  const autoFocusKeyRef = useRef(null);

  const isHybridBackground =
    element.locked &&
    (element.type === 'image' || element.type === 'background') &&
    element.props?.importRole === 'hybrid-background';

  const style = useMemo(() => {
    const rot = normalizeAngle(element.rotation);
    const baseZ = element.zIndex ?? 1;
    return {
      left: element.x,
      top: element.y,
      width: element.w,
      height: element.h,
      zIndex: selected ? baseZ + 1000000 : baseZ,
      transform: rot ? `rotate(${rot}deg)` : 'none',
    };
  }, [element.h, element.rotation, element.w, element.x, element.y, element.zIndex, selected]);

  const flushCommit = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const next = pendingCommitRef.current;
    pendingCommitRef.current = null;
    if (next?.patch) onUpdateElement(element.id, next.patch, next.addToHistory);
  };

  const commit = (patch, addToHistory = false, immediate = false) => {
    if (readOnly) return;
    if (immediate) {
      pendingCommitRef.current = { patch, addToHistory };
      flushCommit();
      return;
    }
    pendingCommitRef.current = { patch, addToHistory };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      flushCommit();
    });
  };

  const finalizeCommit = () => {
    if (!pendingCommitRef.current?.patch) return;
    pendingCommitRef.current = { ...pendingCommitRef.current, addToHistory: true };
    flushCommit();
  };

  const startDrag = (e) => {
    if (readOnly || element.locked) return;
    if (isEditing) setIsEditing(false);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const start = getCanvasPoint(e.clientX, e.clientY);
    dragStateRef.current = { kind: 'drag', start, startElement: { ...element } };
    e.preventDefault();
    e.stopPropagation();
  };

  const startResize = (handle, e) => {
    if (readOnly || element.locked) return;
    if (isEditing) setIsEditing(false);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const start = getCanvasPoint(e.clientX, e.clientY);
    dragStateRef.current = { kind: 'resize', handle, start, startElement: { ...element } };
    e.preventDefault();
    e.stopPropagation();
  };

  const startCrop = (handle, e) => {
    if (readOnly || element.locked) return;
    const props = element.props || {};
    const imgMeta = props.imageMeta || {};
    const imgW = Number(imgMeta.widthPx) || 0;
    const imgH = Number(imgMeta.heightPx) || 0;
    if (!(imgW > 0 && imgH > 0)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const start = getCanvasPoint(e.clientX, e.clientY);
    const crop = getCropRect(props, imgW, imgH) || { x: 0, y: 0, w: imgW, h: imgH };
    const sx = element.w / crop.w;
    const sy = element.h / crop.h;
    dragStateRef.current = {
      kind: 'crop',
      handle,
      start,
      startElement: { ...element },
      startCrop: crop,
      imgW,
      imgH,
      sx,
      sy,
    };
    e.preventDefault();
    e.stopPropagation();
  };

  const startRotate = (e) => {
    if (readOnly || element.locked) return;
    if (isEditing) setIsEditing(false);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const start = getCanvasPoint(e.clientX, e.clientY);
    const cx = element.x + element.w / 2;
    const cy = element.y + element.h / 2;
    const a0 = Math.atan2(start.y - cy, start.x - cx);
    dragStateRef.current = { kind: 'rotate', startAngle: a0, startElement: { ...element }, cx, cy };
    e.preventDefault();
    e.stopPropagation();
  };

  const handlePointerMove = (e) => {
    const state = dragStateRef.current;
    if (!state) return;
    const p = getCanvasPoint(e.clientX, e.clientY);
    if (state.kind === 'pending') {
      const dx = p.x - state.start.x;
      const dy = p.y - state.start.y;
      if (Math.hypot(dx, dy) < 3) return;
      state.kind = 'drag';
      if (isEditing) setIsEditing(false);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }

    if (state.kind === 'drag') {
      const dx = p.x - state.start.x;
      const dy = p.y - state.start.y;
      const nextX = clamp(state.startElement.x + dx, bounds.minX, bounds.maxX - state.startElement.w);
      const nextY = clamp(state.startElement.y + dy, bounds.minY, bounds.maxY - state.startElement.h);
      commit({ x: nextX, y: nextY }, false);
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (state.kind === 'resize') {
      const dx = p.x - state.start.x;
      const dy = p.y - state.start.y;
      const minSize = 18;
      let x = state.startElement.x;
      let y = state.startElement.y;
      let w = state.startElement.w;
      let h = state.startElement.h;

      const hasN = state.handle.includes('n');
      const hasS = state.handle.includes('s');
      const hasE = state.handle.includes('e');
      const hasW = state.handle.includes('w');

      if (hasE) w = Math.max(minSize, state.startElement.w + dx);
      if (hasS) h = Math.max(minSize, state.startElement.h + dy);
      if (hasW) {
        const nextW = Math.max(minSize, state.startElement.w - dx);
        x = state.startElement.x + (state.startElement.w - nextW);
        w = nextW;
      }
      if (hasN) {
        const nextH = Math.max(minSize, state.startElement.h - dy);
        y = state.startElement.y + (state.startElement.h - nextH);
        h = nextH;
      }

      x = clamp(x, bounds.minX, bounds.maxX - w);
      y = clamp(y, bounds.minY, bounds.maxY - h);
      w = clamp(w, minSize, bounds.maxX - x);
      h = clamp(h, minSize, bounds.maxY - y);
      commit({ x, y, w, h }, false);
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (state.kind === 'crop') {
      const minSrc = 2;
      const dx = p.x - state.start.x;
      const dy = p.y - state.start.y;
      const dxSrc = dx / (state.sx || 1);
      const dySrc = dy / (state.sy || 1);

      const hasN = state.handle.includes('n');
      const hasS = state.handle.includes('s');
      const hasE = state.handle.includes('e');
      const hasW = state.handle.includes('w');

      let x = state.startCrop.x;
      let y = state.startCrop.y;
      let w = state.startCrop.w;
      let h = state.startCrop.h;

      if (hasE) {
        w = clampInt(state.startCrop.w + dxSrc, minSrc, state.imgW - x);
      }
      if (hasS) {
        h = clampInt(state.startCrop.h + dySrc, minSrc, state.imgH - y);
      }
      if (hasW) {
        const nextX = clampInt(state.startCrop.x + dxSrc, 0, state.startCrop.x + state.startCrop.w - minSrc);
        w = clampInt(state.startCrop.w - (nextX - state.startCrop.x), minSrc, state.imgW - nextX);
        x = clampInt(nextX, 0, state.imgW - w);
      }
      if (hasN) {
        const nextY = clampInt(state.startCrop.y + dySrc, 0, state.startCrop.y + state.startCrop.h - minSrc);
        h = clampInt(state.startCrop.h - (nextY - state.startCrop.y), minSrc, state.imgH - nextY);
        y = clampInt(nextY, 0, state.imgH - h);
      }

      const snapPxX = Math.max(1, Math.round(6 / (state.sx || 1)));
      const snapPxY = Math.max(1, Math.round(6 / (state.sy || 1)));

      if (Math.abs(x - 0) <= snapPxX) x = 0;
      if (Math.abs(y - 0) <= snapPxY) y = 0;
      if (Math.abs(x + w - state.imgW) <= snapPxX) x = state.imgW - w;
      if (Math.abs(y + h - state.imgH) <= snapPxY) y = state.imgH - h;

      const cx = Math.round((state.imgW - w) / 2);
      const cy = Math.round((state.imgH - h) / 2);
      if (Math.abs(x - cx) <= snapPxX) x = cx;
      if (Math.abs(y - cy) <= snapPxY) y = cy;

      x = clampInt(x, 0, state.imgW - w);
      y = clampInt(y, 0, state.imgH - h);

      const nextW = Math.max(18, Math.round(w * (state.sx || 1)));
      const nextH = Math.max(18, Math.round(h * (state.sy || 1)));
      let nextX = Math.round(state.startElement.x + (x - state.startCrop.x) * (state.sx || 1));
      let nextY = Math.round(state.startElement.y + (y - state.startCrop.y) * (state.sy || 1));

      nextX = clamp(nextX, bounds.minX, bounds.maxX - nextW);
      nextY = clamp(nextY, bounds.minY, bounds.maxY - nextH);

      const baseProps = state.startElement.props || {};
      const mergedProps = {
        ...baseProps,
        cropX: x,
        cropY: y,
        cropW: w,
        cropH: h,
      };
      commit({ x: nextX, y: nextY, w: nextW, h: nextH, props: mergedProps }, false);
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (state.kind === 'rotate') {
      const a1 = Math.atan2(p.y - state.cy, p.x - state.cx);
      const delta = (a1 - state.startAngle) * (180 / Math.PI);
      commit({ rotation: normalizeAngle((state.startElement.rotation || 0) + delta) }, false);
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handlePointerUp = (e) => {
    const state = dragStateRef.current;
    dragStateRef.current = null;
    e?.currentTarget?.releasePointerCapture?.(e.pointerId);
    if (state?.kind === 'pending') {
      if (state.editOnUp && element.type === 'text' && !element.locked) {
        setIsEditing(true);
      }
      return;
    }
    finalizeCommit();
  };

  const onPointerDown = (e) => {
    if (readOnly) return;
    const wasSelected = selected;
    onSelect(element.id, e.shiftKey);
    if (element.type === 'text' && !element.locked && !isEditing) {
      const start = getCanvasPoint(e.clientX, e.clientY);
      dragStateRef.current = { kind: 'pending', start, startElement: { ...element }, editOnUp: wasSelected };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }
    startDrag(e);
  };

  const onKeyDown = (e) => {
    if (!isEditing && e.key === 'Enter' && element.type === 'text') {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  const focusRequested =
    element.type === 'text' &&
    selected &&
    !readOnly &&
    !element.locked &&
    element.props?.editable !== false &&
    element.props?.autoFocus &&
    element.props?.autoFocusKey !== autoFocusKeyRef.current;

  return (
    <div
      className="ce-element"
      data-selected={selected ? 'true' : 'false'}
      style={{
        ...style,
        pointerEvents: readOnly || isHybridBackground ? 'none' : 'auto',
      }}
      onPointerDown={onPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={onKeyDown}
      tabIndex={readOnly ? -1 : 0}
    >
      {cropActive && selected && ['image', 'frame'].includes(element.type) ? (
        <div className="ce-crop-overlay" aria-hidden="true">
          <div className="ce-crop-grid" />
        </div>
      ) : null}
      <div className="ce-content">
        <ElementContent
          element={element}
          onUpdateProps={(patch, addToHistory = true) => onUpdateElementProps(element.id, patch, addToHistory)}
          readOnly={readOnly}
          isEditing={isEditing}
          onBeginEdit={() => setIsEditing(true)}
          onEndEdit={() => setIsEditing(false)}
          onSelectElement={onSelect}
          focusRequested={focusRequested}
          onFocusHandled={() => {
            autoFocusHandledRef.current = true;
            if (element.props?.autoFocusKey !== undefined) {
              autoFocusKeyRef.current = element.props.autoFocusKey;
            }
          }}
        />
      </div>
      {selected && !element.locked ? (
        <>
          <div className="ce-move" onPointerDown={startDrag} style={{ transform: `translate(-50%, -50%) scale(${1 / zoom})` }}>
            <Move size={12} strokeWidth={2.5} />
          </div>
          <div className="ce-rotate" onPointerDown={startRotate} style={{ transform: `translate(-50%, -50%) scale(${1 / zoom})` }} />
          {HANDLE_DIRS.map((dir) => {
            const isCropHandle = cropActive && ['image', 'frame'].includes(element.type);
            return (
              <div
                key={dir}
                className={isCropHandle ? 'ce-crop-handle' : 'ce-handle'}
                data-handle={dir}
                onPointerDown={(e) => (isCropHandle ? startCrop(dir, e) : startResize(dir, e))}
                style={{ transform: `translate(-50%, -50%) scale(${1 / zoom})` }}
              />
            );
          })}
        </>
      ) : null}
    </div>
  );
});

export default CanvasElement;
