/**
 * main.js – Electron entry point
 * HealthySmile Halloween – Raspallada Digital
 *
 * Mode kiosk, pantalla completa, 1080p preferit.
 * Accés a la càmera concedit via session permissions.
 */

const { app, BrowserWindow, session, globalShortcut } = require('electron');
const path = require('path');

function createWindow() {
  // Permetre accés a la càmera sense bloquejar la petició
  const allowedPerms = ['media', 'mediaKeySystem', 'camera', 'microphone'];
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPerms.includes(permission));
  });
  // setPermissionCheckHandler és necessari a Electron modern per no bloquejar
  // la petició getUserMedia abans que arribi al setPermissionRequestHandler
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowedPerms.includes(permission);
  });

  const mainWindow = new BrowserWindow({
    width:  1920,
    height: 1080,
    fullscreen: true,
    kiosk: true,
    frame: false,
    backgroundColor: '#0d0010',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      // webSecurity: false permet que Electron (origen file://) carregui
      // els fitxers WASM de MediaPipe des de CDN en temps real.
      webSecurity: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Descomenta per depurar la app empaquetada:
  // mainWindow.webContents.openDevTools({ mode: 'detach' });

  // En mode kiosk les shortcuts del SO queden bloquejades;
  // registrem les dreceres d'eixida aquí.
  mainWindow.on('focus', () => {
    globalShortcut.register('CommandOrControl+Q', () => app.quit());
    globalShortcut.register('Escape', () => app.quit());
    globalShortcut.register('CommandOrControl+W', () => app.quit());
  });
  mainWindow.on('blur', () => globalShortcut.unregisterAll());
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
