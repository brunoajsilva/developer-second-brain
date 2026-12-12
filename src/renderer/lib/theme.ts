import type { Theme } from '../../shared/types';

const KEY = 'theme';

/** The theme last used on this computer, read before React renders so the first paint has the right look. */
export const storedTheme = (): Theme => (localStorage.getItem(KEY) === 'classic' ? 'classic' : 'stone');

/** Switches the page's look: the stone styles apply under <html data-theme="stone">, classic is the base CSS. */
export function applyTheme(theme: Theme): void {
  if (theme === 'classic') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = 'stone';
  localStorage.setItem(KEY, theme);
}
