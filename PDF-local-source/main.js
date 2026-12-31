const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // Application hors ligne : toute requête réseau est bloquée.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_, cb) => cb({ cancel: true }));
  const win = new BrowserWindow({ width: 1200, height: 850, title: 'PDF local', icon: path.join(__dirname, 'site/icon.png') });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'site/index.html'));
});
app.on('window-all-closed', () => app.quit());
