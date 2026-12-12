import { BrowserWindow, shell } from 'electron';
import * as path from 'node:path';
import type { Theme } from '../shared/types';

export const devServerUrl = process.env.VITE_DEV_SERVER_URL;

const isExternal = (url: string) => /^https?:\/\//i.test(url);

/**
 * Window chrome per theme. Stone: the macOS buttons sit on the canvas, in line with the top bar, above the floating sidebar.
 * Classic: they sit inside the sidebar's top padding. The background is what shows before the page paints.
 */
const CHROME: Record<Theme, { buttons: { x: number; y: number }; background: string }> = {
  stone: { buttons: { x: 20, y: 19 }, background: '#DDD6C9' },
  classic: { buttons: { x: 18, y: 18 }, background: '#F3F4F7' }
};

export function applyWindowTheme(win: BrowserWindow, theme: Theme): void {
  const chrome = CHROME[theme];
  win.setBackgroundColor(chrome.background);
  if (process.platform === 'darwin') win.setWindowButtonPosition(chrome.buttons);
}

/** The single app window. Context isolation + sandbox: the page has no Node access, only the preload bridge. */
export function createMainWindow(theme: Theme): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: CHROME[theme].background,
    title: 'Developer SecondBrain',
    icon: path.join(__dirname, '..', 'icon.png'),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: CHROME[theme].buttons,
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
