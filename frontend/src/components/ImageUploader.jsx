/**
 * ImageUploader (Design System)
 *
 * Properties
 * - accept: string (defaults to 'image/*')
 * - multiple: boolean
 * - size: 'sm' | 'md' | 'lg'
 * - variant: 'default' | 'filled'
 * - fullWidth: boolean
 * - position: { x?: number, y?: number, w?: number|string, h?: number|string, zIndex?: number }
 * - disabled: boolean
 * - accessibility: supports aria-* passthrough; set aria-label when no visible label
 * - data binding:
 *   - onFilesSelected(files, event) convenience callback
 *   - onChange(event) pass-through for native file input
 */
export default function ImageUploader({
  accept = 'image/*',
  multiple = false,
  size = 'md',
  variant = 'default',
  fullWidth = false,
  position,
  onFilesSelected,
  onChange,
  className,
  style,
  ...rest
}) {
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
  };

  return (
    <input
      data-ui="image-uploader"
      data-size={size}
      data-variant={variant}
      data-full-width={fullWidth ? 'true' : 'false'}
      className={['ui-input', 'ui-file', className].filter(Boolean).join(' ')}
      style={computedStyle}
      type="file"
      accept={accept}
      multiple={multiple}
      onChange={(e) => {
        onChange?.(e);
        const files = Array.from(e.currentTarget.files || []);
        onFilesSelected?.(files, e);
      }}
      {...rest}
    />
  );
}
