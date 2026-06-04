/**
 * Select (Design System)
 *
 * Properties
 * - options: Array<string | { value: string, label: string, disabled?: boolean }>
 * - size: 'sm' | 'md' | 'lg' | 'auto' (responsive)
 * - variant: 'default' | 'filled'
 * - fullWidth: boolean
 * - position: { x?: number, y?: number, w?: number|string, h?: number|string, zIndex?: number }
 * - colorScheme: { bg?: string, fg?: string, border?: string }
 * - invalid: boolean (sets aria-invalid)
 * - data binding: value/onChange OR bind={{ value, onValueChange }}
 * - accessibility: supports aria-* passthrough
 */
import { forwardRef } from 'react';

const Select = forwardRef(function Select(
  {
    options = [],
    size = 'md',
    variant = 'default',
    fullWidth = false,
    invalid = false,
    position,
    colorScheme,
    bind,
    onChange,
    onValueChange,
    className,
    style,
    ...rest
  },
  ref
) {
  const resolveSize = () => {
    if (size !== 'auto') return size;
    const w = typeof window !== 'undefined' ? window.innerWidth : 1024;
    if (w < 480) return 'sm';
    if (w < 1024) return 'md';
    return 'lg';
  };

  const computedStyle = {
    ...style,
    ...(position && (position.x != null || position.y != null || position.w != null || position.h != null)
      ? {
          position: 'absolute',
          left: position.x != null ? position.x : undefined,
          top: position.y != null ? position.y : undefined,
          width: position.w != null ? position.w : undefined,
          height: position.h != null ? position.h : undefined,
          zIndex: position.zIndex,
        }
      : null),
    ...(colorScheme
      ? {
          '--ui-input-bg': colorScheme.bg,
          '--ui-input-fg': colorScheme.fg,
          '--ui-input-border': colorScheme.border,
        }
      : null),
  };

  const resolvedSize = resolveSize();
  const value = bind && Object.prototype.hasOwnProperty.call(bind, 'value') ? bind.value : rest.value;

  return (
    <select
      ref={ref}
      data-ui="select"
      data-size={resolvedSize}
      data-variant={variant}
      data-full-width={fullWidth ? 'true' : 'false'}
      aria-invalid={invalid ? 'true' : undefined}
      className={['ui-input', 'ui-select', className].filter(Boolean).join(' ')}
      style={computedStyle}
      value={value}
      onChange={(e) => {
        onChange?.(e);
        const nextValue = e.currentTarget.value;
        onValueChange?.(nextValue, e);
        bind?.onValueChange?.(nextValue, e);
      }}
      {...rest}
    >
      {options.map((o) => {
        const value = typeof o === 'object' ? o.value : o;
        const label = typeof o === 'object' ? o.label : o;
        const disabled = typeof o === 'object' ? Boolean(o.disabled) : false;
        return (
          <option key={value} value={value} disabled={disabled}>
            {label}
          </option>
        );
      })}
    </select>
  );
});

export default Select;
