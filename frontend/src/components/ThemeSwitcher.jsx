import { useMemo, useState } from 'react';

/**
 * ThemeSwitcher (Design System)
 *
 * Properties
 * - theme: 'light' | 'dark' (controlled)
 * - defaultTheme: 'light' | 'dark' (uncontrolled initial value)
 * - onThemeChange(nextTheme)
 * - size: 'sm' | 'md' | 'lg' | 'auto' (responsive)
 * - accessibility: uses aria-pressed; set aria-label when needed
 */
export default function ThemeSwitcher({ theme, defaultTheme = 'light', onThemeChange, size = 'md', className, ...rest }) {
  const [internalTheme, setInternalTheme] = useState(defaultTheme);
  const resolvedTheme = theme || internalTheme;

  const resolvedSize = useMemo(() => {
    if (size !== 'auto') return size;
    const w = typeof window !== 'undefined' ? window.innerWidth : 1024;
    if (w < 480) return 'sm';
    if (w < 1024) return 'md';
    return 'lg';
  }, [size]);

  const isDark = resolvedTheme === 'dark';
  const next = isDark ? 'light' : 'dark';

  return (
    <button
      type="button"
      data-ui="theme-switcher"
      data-size={resolvedSize}
      className={['ui-button', 'ui-theme-switcher', className].filter(Boolean).join(' ')}
      aria-pressed={isDark ? 'true' : 'false'}
      onClick={() => {
        if (!theme) setInternalTheme(next);
        onThemeChange?.(next);
      }}
      {...rest}
    >
      <span className="ui-button__content">{isDark ? 'Dark' : 'Light'} Mode</span>
    </button>
  );
}
