/**
 * Button (Design System)
 *
 * Properties
 * - size: 'sm' | 'md' | 'lg' | 'auto' (responsive)
 * - variant: 'primary' | 'secondary' | 'ghost' | 'danger'
 * - fullWidth: boolean (stretches to 100%)
 * - position: { x?: number, y?: number, w?: number|string, h?: number|string, zIndex?: number } (applies inline layout)
 * - colorScheme: { bg?: string, fg?: string, border?: string } (applies CSS variables)
 * - loading: boolean (disables interaction and sets aria-busy)
 * - interaction states: hover / active / focus-visible / disabled (CSS-driven)
 * - accessibility: passes through aria-*; sets type='button' by default
 */
export default function Button({
  children,
  size = 'md',
  variant = 'primary',
  fullWidth = false,
  loading = false,
  position,
  colorScheme,
  className,
  disabled,
  type,
  style,
  ...rest
}) {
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
          '--ui-btn-bg': colorScheme.bg,
          '--ui-btn-fg': colorScheme.fg,
          '--ui-btn-border': colorScheme.border,
        }
      : null),
  };

  const resolvedSize = resolveSize();
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      data-ui="button"
      data-size={resolvedSize}
      data-variant={variant}
      data-full-width={fullWidth ? 'true' : 'false'}
      aria-busy={loading ? 'true' : undefined}
      disabled={isDisabled}
      className={['ui-button', className].filter(Boolean).join(' ')}
      style={computedStyle}
      {...rest}
    >
      <span className="ui-button__content">{children}</span>
      {loading ? <span className="ui-button__spinner" aria-hidden="true" /> : null}
    </button>
  );
}
