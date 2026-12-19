import { BrowserWindow, nativeTheme, shell } from 'electron';
import * as path from 'node:path';
import type { Theme } from '../shared/types';

export const devServerUrl = process.env.VITE_DEV_SERVER_URL;

const isExternal = (url: string) => /^https?:\/\//i.test(url);

/** The macOS window buttons sit in line with the top bar, above the floating sidebar. */
const WINDOW_BUTTONS = { x: 20, y: 19 };
/** The design system's `bg`, shown before the page paints. */
const background = () => (nativeTheme.shouldUseDarkColors ? '#121211' : '#F3F2EF');

/** Also makes native menus, date pickers and the page's prefers-color-scheme follow the chosen theme. */
export function applyWindowTheme(win: BrowserWindow, theme: Theme): void {
  nativeTheme.themeSource = theme;
  win.setBackgroundColor(background());
}

/** The single app window. Context isolation + sandbox: the page has no Node access, only the preload bridge. */
export function createMainWindow(theme: Theme): BrowserWindow {
  nativeTheme.themeSource = theme;
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: background(),
    title: 'Developer SecondBrain',
    icon: path.join(__dirname, '..', 'icon.png'),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: WINDOW_BUTTONS,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  win.once('ready-to-show', () => win.show());

  // external links open in the browser; the window never navigates away from the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternal(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (devServerUrl && url.startsWith(devServerUrl)) return;
    e.preventDefault();
    if (isExternal(url)) void shell.openExternal(url);
  });

  if (devServerUrl) void win.loadURL(devServerUrl);
  else void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  return win;
}
