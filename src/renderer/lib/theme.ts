import type { Theme } from '../../shared/types';

const KEY = 'theme';

/** The theme last used on this computer, read before React renders so the first paint has the right look. */
export const storedTheme = (): Theme => {
  const t = localStorage.getItem(KEY);
  if (t === 'light' || t === 'dark') return t;
  // Stone and Classic, the themes of v0.3, were both light
  return t === 'stone' || t === 'classic' ? 'light' : 'system';
};

/** Sets the design system's theme attribute; without it the tokens follow the operating system. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme === 'dark' ? 'escuro' : 'claro';
  localStorage.setItem(KEY, theme);
}

/** Whether the page is dark right now, for the few renderers that cannot read CSS variables (Mermaid). */
export const isDark = (): boolean => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'escuro' : matchMedia('(prefers-color-scheme: dark)').matches;
};
