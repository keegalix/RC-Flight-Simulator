import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, Menu } from 'electron';

const here = fileURLToPath(new URL('.', import.meta.url));
app.setName('RC Flight Sim');
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 940, minHeight: 700, show: false, title: 'RC Flight Sim',
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 12 }, backgroundColor: '#f1dcb8',
    // the game may start its sound from a controller press, which browsers don't count as a click
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => (win = null));
  // The window only ever shows the game itself.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  void win.loadFile(join(here, 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (!win) createWindow(); else { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

app.whenReady().then(() => {
  app.setAboutPanelOptions({ applicationName: 'RC Flight Sim', applicationVersion: app.getVersion(), copyright: 'KHK Studios' });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'reload' }, { role: 'toggleDevTools' }])] },
    { role: 'windowMenu' },
  ]));
  createWindow();
});
