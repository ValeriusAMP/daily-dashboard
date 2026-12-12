const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { mkdirSync } = require('node:fs');
const { Repository } = require('./repository.cjs');
const installCloseGuard = require('./close-guard.cjs');
const {readAlerts, writeAlerts} = require('./alert-store.cjs');
const {findWindowsUpdate,windowsReleasePage}=require('./update-check.cjs');
let win, repo;
const dev = process.env.DASHBOARD_DEV === '1';
app.setName('VC Daily Dashboard');
app.setAppUserModelId('local.vc.daily-dashboard');
const dataPath = process.env.DASHBOARD_DATA ? path.resolve(process.env.DASHBOARD_DATA) : dev ? path.join(__dirname, '../.runtime/app-data') : null;
if (dataPath) { mkdirSync(dataPath, { recursive: true }); app.setPath('userData', dataPath); }
if (!app.requestSingleInstanceLock()) app.quit();
else {
app.on('second-instance', () => { if(win?.isMinimized())win.restore();win?.show();win?.focus(); });
app.whenReady().then(async () => {
  win = new BrowserWindow({ width: 1500, height: 980, minWidth: 900, minHeight: 650, show:false, icon:path.join(__dirname,'icon.png'), backgroundColor: '#0A0A0C', title: 'Daily Dashboard · V·C', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck:false } });
  win.once('ready-to-show',()=>win.show());
  const closeGuard=installCloseGuard(win,ipcMain,dialog);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-prevent-unload', event => {
    if(closeGuard.shouldDiscard()){event.preventDefault();return;}
    const choice = dialog.showMessageBoxSync(win, { type: 'warning', title: 'Unsaved task changes', message: 'Some task changes have not been saved.', detail: 'Keep the editor open to save, retry, or copy your draft.', buttons: ['Keep editing', 'Discard unsaved changes and close'], defaultId: 0, cancelId: 0 });
    if (choice === 1) event.preventDefault();
  });
  const prefs = path.join(app.getPath('userData'), 'workspace.json');
  const alertsFile = path.join(app.getPath('userData'), 'alerts.json');
  try { const p = JSON.parse(await fs.readFile(prefs, 'utf8')); repo = new Repository(p.folder);await repo.init(); } catch { /* A selected repository retries recovery on list; errors remain visible. */ }
  ipcMain.handle('dashboard', async (event, action, ...args) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return { error: 'Invalid sender' };
    try {
      let value;
      if (action === 'choose') {
        const result = await dialog.showOpenDialog(win, { title: 'Choose your task folder', properties: ['openDirectory', 'createDirectory'] });
        if (result.canceled) return { value: null };
        const next = await new Repository(result.filePaths[0]).init();
        await fs.writeFile(prefs, JSON.stringify({ folder: next.folder })); repo = next; value = await repo.list();
      } else if (action === 'list') value = repo ? await repo.list(!!args[0]) : { tasks: [], issues: [], folder: null };
      else if (action === 'listAlerts') value = await readAlerts(alertsFile);
      else if (action === 'saveAlerts') value = await writeAlerts(alertsFile, args[0]);
      else if (action === 'setWindowLogo') {
        const logo=args[0];
        if(logo===null)win.setIcon(path.join(__dirname,'icon.png'));
        else {
          if(typeof logo!=='string'||logo.length>=400000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(logo))throw Error('Invalid logo');
          const image=nativeImage.createFromDataURL(logo);
          if(image.isEmpty()||image.getSize().width>192||image.getSize().height>192)throw Error('Could not use the logo');
          win.setIcon(image);
        }
        value=true;
      }
      else if (action === 'checkUpdates') value=!app.isPackaged||process.platform!=='win32'?{mode:'source'}:await findWindowsUpdate(app.getVersion());
      else if (action === 'openUpdatePage') {await shell.openExternal(windowsReleasePage(args[0]));value=true;}
      else if (!repo) throw Error('Choose a task folder first.');
      else if (action === 'create') value = await repo.create(args[0]);
      else if (action === 'createGroup') value = await repo.createGroup(args[0]);
      else if (action === 'deleteGroup') value = await repo.deleteGroup(args[0]);
      else if (action === 'update') value = await repo.update(...args);
      else if (action === 'remove') value = await repo.remove(...args);
      else if (action === 'restore') value = await repo.restore(...args);
      else if (action === 'exportArchive') {
        const { archiveFilename } = await import('./archive-format.mjs');
        const exporting = repo;
        const result = await dialog.showSaveDialog(win, { title: 'Export archived tasks', defaultPath: path.join(exporting.folder, archiveFilename()), filters: [{ name: 'JSON archive', extensions: ['json'] }], properties: ['showOverwriteConfirmation'] });
        value = result.canceled ? null : await exporting.exportArchive(result.filePath);
      }
      else if (action === 'settings') value = await repo.settings(args[0]);
      else if (action === 'clipboardRead') value = clipboard.readText();
      else if (action === 'clipboardWrite') { if(typeof args[0]!=='string')throw Error('Clipboard text must be a string.');clipboard.writeText(args[0]);value=true; }
      else if (action === 'reveal') { await shell.openPath(repo.folder); value = true; }
      else if (action === 'openLink') { const url = new URL(args[0]); if (!['https:', 'http:'].includes(url.protocol)) throw Error('Unsupported link'); await shell.openExternal(url.href); value = true; }
      else throw Error('Unknown operation');
      return { value };
    } catch (e) { return { error: e.message, code: e.code }; }
  });
  win.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  if(!dev)win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,callback)=>callback({cancel:true}));
  if (dev) await win.loadURL('http://127.0.0.1:5173'); else await win.loadFile(path.join(__dirname, '../dist/index.html'));
});
app.on('window-all-closed', () => app.quit());
}
