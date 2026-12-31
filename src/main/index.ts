// Main process entry: app lifecycle, single instance, global shortcut. Logic lives in services/.
import { promises as fs } from 'node:fs';
import { app, BrowserWindow, clipboard, dialog, globalShortcut, Menu, shell } from 'electron';
import * as path from 'node:path';
import { IpcChannel } from '../shared/ipc';
import { pathExists } from '../core/fs/file-store';
import { AppService } from './services/app-service';
import { UpdateService } from './services/update-service';
import { applyWindowTheme, createMainWindow, devServerUrl } from './window';
import type { Theme } from '../shared/types';
import { applyContentSecurityPolicy } from './security';
import { handleVaultProtocol, registerVaultScheme } from './vault-protocol';
import { registerIpcHandlers } from './ipc';

const QUICK_CAPTURE_SHORTCUT = 'CommandOrControl+Shift+N';

registerVaultScheme();

let mainWindow: BrowserWindow | null = null;
let service: AppService | undefined;
let updates: UpdateService | undefined;
/** Last known theme, so a window opened later (macOS dock click) starts with the right chrome. */
let theme: Theme = 'system';

function openWindow(): BrowserWindow {
  const win = createMainWindow(theme);
  win.on('closed', () => (mainWindow = null));
  return win;
}

function focusWindow(): void {
  mainWindow ??= openWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/**
 * No menus on Windows and Linux. macOS always has a menu bar, and ⌘C, ⌘V, ⌘Z and ⌘Q only work
 * while it holds them, so it keeps the app menu and Edit, plus Window for zoom and the side panel.
 */
function applicationMenu(): Menu | null {
  if (process.platform !== 'darwin') return null;
  return Menu.buildFromTemplate([
    { role: 'appMenu' },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'pasteAndMatchStyle' }, { role: 'selectAll' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'zoomIn' },
        // the same key without Shift
        { role: 'zoomIn', accelerator: 'Command+=', visible: false },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Toggle Side Panel', accelerator: 'Command+\\', click: () => mainWindow?.webContents.send(IpcChannel.togglePanel) },
        { role: 'close', visible: false }, { role: 'minimize', visible: false }
      ]
    }
  ]);
}

async function onReady(): Promise<void> {
  if (process.platform === 'darwin') app.dock?.setIcon(path.join(__dirname, '..', 'icon-mac.png'));
  Menu.setApplicationMenu(applicationMenu());
  if (!devServerUrl) applyContentSecurityPolicy();

  const updateService = new UpdateService((status) => mainWindow?.webContents.send(IpcChannel.updateStatus, status));
  updates = updateService;
  service = new AppService(path.join(app.getPath('userData'), 'settings.json'), {
    pickFolder: async (title) => {
      const r = await dialog.showOpenDialog(mainWindow ?? undefined!, { title, properties: ['openDirectory', 'createDirectory'] });
      return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
    },
    saveFile: async (suggestedName, bytes) => {
      const r = await dialog.showSaveDialog(mainWindow ?? undefined!, {
        defaultPath: path.join(app.getPath('downloads'), suggestedName), filters: [{ name: 'JPG image', extensions: ['jpg', 'jpeg'] }]
      });
      if (r.canceled || !r.filePath) return false;
      await fs.writeFile(r.filePath, bytes);
      return true;
    },
    revealInFolder: (file) => void pathExists(file).then((ok) => ok && shell.showItemInFolder(file)),
    notifyVaultChanged: (change) => mainWindow?.webContents.send(IpcChannel.vaultChanged, change),
    copyText: (text, clearAfterMs) => {
      void clipboard.writeText(text);
      setTimeout(() => void Promise.resolve(clipboard.readText()).then((now) => { if (now === text) void clipboard.clear(); }), clearAfterMs);
    },
    updates: { status: () => updateService.current(), check: () => updateService.check(), install: () => updateService.install() },
    applyTheme: (next) => {
      theme = next;
      if (mainWindow) applyWindowTheme(mainWindow, next);
    }
  });
  await service.start();
  theme = (await service.api.getSettings()).theme;

  registerIpcHandlers(service);
  handleVaultProtocol((id) => service!.vaultRoot(id));
  mainWindow = openWindow();
  updateService.start();

  // quick capture works even while the app is minimized
  globalShortcut.register(QUICK_CAPTURE_SHORTCUT, () => {
    focusWindow();
    mainWindow?.webContents.send(IpcChannel.quickCapture);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', focusWindow);
  app.on('activate', () => void (mainWindow ??= openWindow()));
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    updates?.stop();
    void service?.stop();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  void app.whenReady().then(onReady);
}
