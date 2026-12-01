const { app, BrowserWindow, dialog, protocol, session } = require('electron');
const { readFile, readdir } = require('node:fs/promises');
const { extname, join, sep } = require('node:path');

const scheme = 'hdr-doc-control';
const origin = `${scheme}://app`;
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.gz': 'application/gzip',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

app.setName('HDR Doc Control Checker');
app.commandLine.appendSwitch('disable-background-networking');
protocol.registerSchemesAsPrivileged([{
  scheme,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}]);

async function registerAppAssets() {
  const root = join(app.getAppPath(), 'dist');
  const paths = new Map();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const urlPath = file.slice(root.length + 1).split(sep).map(encodeURIComponent).join('/');
    paths.set(`/${urlPath}`, file);
  }

  if (!paths.has('/index.html')) throw new Error('The application files are missing. Build the project first.');

  protocol.handle(scheme, async request => {
    const url = new URL(request.url);
    const file = url.host === 'app' && paths.get(url.pathname === '/' ? '/index.html' : url.pathname);
    if (request.method !== 'GET' || !file) return new Response(null, { status: 404 });

    return new Response(await readFile(file), {
      headers: {
        'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });
}

async function start() {
  await registerAppAssets();

  const appSession = session.defaultSession;
  appSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  appSession.setPermissionCheckHandler(() => false);
  appSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_request, respond) => respond({ cancel: true }),
  );

  const window = new BrowserWindow({
    title: app.getName(),
    width: 1360,
    height: 900,
    minWidth: 720,
    minHeight: 560,
    show: false,
    backgroundColor: '#eef2f2',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  window.once('ready-to-show', () => window.show());
  await window.loadURL(`${origin}/`);
}

if (process.platform !== 'win32' || app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start).catch(error => {
    dialog.showErrorBox('HDR Doc Control Checker could not start', error.message);
    app.exit(1);
  });
} else {
  app.quit();
}
