/**
 * Card (Design System)
 *
 * Properties
 * - title: string | ReactNode
 * - size: 'sm' | 'md' | 'lg'
 * - variant: 'surface' | 'outline'
 * - position: { x?: number, y?: number, w?: number|string, h?: number|string, zIndex?: number }
 * - colorScheme: { bg?: string, fg?: string, border?: string }
 * - accessibility: role/aria-* pass-through
 */
export default function Card({ title, children, size = 'md', variant = 'surface', position, colorScheme, className, style, ...rest }) {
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
          '--ui-card-bg': colorScheme.bg,
          '--ui-card-fg': colorScheme.fg,
          '--ui-card-border': colorScheme.border,
        }
      : null),
  };

  return (
    <div data-ui="card" data-size={size} data-variant={variant} className={['ui-card', className].filter(Boolean).join(' ')} style={computedStyle} {...rest}>
      {title != null ? <div className="ui-card__title">{title}</div> : null}
      <div className="ui-card__body">{children}</div>
    </div>
  );
}
