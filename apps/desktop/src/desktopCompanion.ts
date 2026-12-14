import { app, BrowserWindow, ipcMain, Menu, screen, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { CompanionActivity, CompanionPanel, CompanionResult } from '../../../ui/shared/companion';
import { companionBounds, droppedPosition, normalizeActivity, preferences, spotlight } from './companionState';
import type { DesktopAppearance } from './appearance';

type Host = {
  main: () => BrowserWindow | null;
  appearance: () => DesktopAppearance;
  authorize: (event: IpcMainInvokeEvent) => void;
  refreshTray: () => void;
  navigate: (sessionId?: string, scope?: string) => Promise<void>;
};

export function createDesktopCompanion(host: Host) {
  const file = path.join(app.getPath('userData'), 'companion.json');
  let prefs = preferences(null);
  try { prefs = preferences(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* First launch or invalid file. */ }
  const ozone = app.commandLine.getSwitchValue('ozone-platform');
  const wayland = process.platform === 'linux' && (ozone === 'wayland' || (ozone !== 'x11' && Boolean(process.env.WAYLAND_DISPLAY)));
  // Native window shapes on Windows can clip controls at fractional scales.
  const forwardsMouse = process.platform === 'darwin' || process.platform === 'win32';
  let activity: CompanionActivity | null = null;
  let window: BrowserWindow | null = null;
  let panel: CompanionPanel = 'home';
  let paused = false;
  let ready = false;
  let drag: Electron.Point | undefined;
  let lastShape = '';
  let pin: string | undefined;
  let alert: string | undefined;
  let alertTimer: NodeJS.Timeout | undefined;
  let finished: string | undefined;
  let finishTimer: NodeJS.Timeout | undefined;
  let detailed = false;
  let pending: { id: string; finish: (result: CompanionResult) => void } | undefined;
  const zh = () => host.appearance().language === 'zh-CN';
  const save = () => {
    fs.writeFileSync(file + '.tmp', JSON.stringify(prefs));
    fs.renameSync(file + '.tmp', file);
  };
  const bounds = () => {
    const display = prefs.position ? screen.getDisplayNearestPoint(prefs.position) : screen.getPrimaryDisplay();
    return companionBounds(display.workArea, prefs.position, panel, prefs.mini, detailed);
  };
  const publish = () => {
    if (!ready || !window || !activity) return;
    const { language, interfacePreferences } = host.appearance();
    const featured = spotlight(activity, pin, alert, finished);
    const expand = Boolean(activity.connected && featured && !prefs.privateMode);
    if (detailed !== expand && !drag) {
      detailed = expand;
      if (panel === 'home' && !prefs.mini) layout();
    }
    // Match the home layout in pico.css. Keep room for the wings,
    // bounce and shadows, but let clicks beside Pico reach the desktop.
    if (process.platform === 'linux' && !wayland && activity) {
      const signal = !activity.connected || Boolean(featured) || activity.tasks.some(t => t.status !== 'completed');
      const shape = panel !== 'home' ? 'panel' : prefs.mini ? 'mini' : detailed ? 'detail' : signal ? 'active' : 'idle';
      if (shape !== lastShape) {
        const dx = detailed ? 44 : 0, dy = detailed ? 48 : 0;
        window.setShape(shape === 'panel' ? [] : shape === 'mini'
          ? [{ x: 3, y: 0, width: 170, height: 54 }]
          : [
            ...(signal ? [{ x: 0, y: 0, width: 176 + 2 * dx, height: 46 + dy }] : []),
            { x: 28 + dx, y: 29 + dy, width: 120, height: 123 },
            { x: 8 + dx, y: 153 + dy, width: 160, height: 59 },
          ]);
        lastShape = shape;
      }
    }
    const visible = prefs.privateMode ? { ...activity,
      tasks: activity.tasks.map(({ sessionId, status, unreadId }) => ({ sessionId, status, unreadId, title: '' })) } : activity;
    window.webContents.send('pico:state', {
      panel, mini: prefs.mini, language, activity: visible, wayland, forwardsMouse,
      featured: featured?.sessionId, detailed, privateMode: Boolean(prefs.privateMode), pin,
      motion: interfacePreferences?.reducedMotion ?? 'system',
    });
  };
  const layout = () => {
    if (!window) return;
    const rect = bounds();
    if (wayland) {
      // Mutter retains the old minimum on a non-resizable surface. Release
      // it before shrinking so Mini doesn't leave a large invisible hit area.
      window.setMinimumSize(1, 1);
      window.setMaximumSize(rect.width, rect.height);
      window.setSize(rect.width, rect.height);
      window.setMinimumSize(rect.width, rect.height);
    } else window.setBounds(rect);
  };
  function showPanel(next: CompanionPanel) {
    if (!window) return;
    panel = next;
    drag = undefined;
    if (forwardsMouse) window.setIgnoreMouseEvents(false);
    const interactive = next === 'activity' || next === 'compose';
    if (process.platform !== 'linux') window.setFocusable(interactive);
    layout();
    publish();
    if (interactive) {
      window.show();
      window.focus();
    }
  }
  function togglePrivacy() {
    prefs.privateMode = !prefs.privateMode;
    publish();
    try { save(); } catch (error) { console.warn('Saving Pico privacy failed', error); }
  }
  const toggleMini = () => {
    prefs.mini = !prefs.mini;
    showPanel('home');
    try { save(); } catch (error) { console.warn('Saving Pico mode failed', error); }
  };
  function closeWindow() {
    ready = false;
    lastShape = '';
    pin = alert = finished = undefined;
    clearTimeout(finishTimer);
    clearTimeout(alertTimer);
    detailed = false;
    pending?.finish('uncertain');
    const previous = window;
    window = null;
    previous?.destroy();
    drag = undefined;
    panel = 'home';
  }
  function sync() {
    if (paused || !prefs.enabled || !activity) { closeWindow(); return; }
    if (window) { publish(); return; }
    const pet = window = new BrowserWindow({
      ...bounds(), title: 'PilotDeck · Pico', frame: false, transparent: true, hasShadow: false,
      show: false, alwaysOnTop: true, skipTaskbar: true, resizable: false, fullscreenable: false,
      focusable: process.platform === 'linux', acceptFirstMouse: true, autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'companionPreload.js'), partition: 'pico',
        sandbox: true, nodeIntegration: false, contextIsolation: true },
    });
    pet.setMenu(null);
    if (process.platform === 'darwin') pet.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true });
    pet.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    pet.webContents.on('will-navigate', event => event.preventDefault());
    // Weston can withhold the first frame until the surface is mapped.
    // Waiting for ready-to-show there leaves a loaded, invisible companion.
    if (wayland) {
      pet.webContents.once('did-finish-load', () => { if (window === pet) pet.show(); });
    } else {
      pet.once('ready-to-show', () => { if (window === pet) pet.showInactive(); });
    }
    pet.on('closed', () => {
      if (window !== pet) return;
      window = null;
      closeWindow();
      const main = host.main();
      if (main && !main.isDestroyed()) hide();
    });
    pet.webContents.on('context-menu', () => {
      const chinese = zh();
      Menu.buildFromTemplate([
        { label: chinese ? '打开 PilotDeck' : 'Open PilotDeck', click: () => void host.navigate().catch(console.warn) },
        { label: chinese ? '精简模式' : 'Mini mode', type: 'checkbox', checked: prefs.mini, click: toggleMini },
        { label: chinese ? '隐藏任务详情' : 'Hide task details', type: 'checkbox', checked: !!prefs.privateMode, click: togglePrivacy },
        { label: chinese ? '隐藏 Pico' : 'Hide Pico', click: hide },
      ]).popup({ window: pet });
    });
    void pet.loadFile(path.join(__dirname, '../companion/index.html')).catch(error => {
      if (window !== pet) return;
      closeWindow();
      console.warn('Could not load Pico', error);
    });
  }
  function hide() {
    try { setEnabled(false); } catch (error) { console.warn('Hiding Pico failed', error); }
  }
  function setEnabled(value: boolean) {
    if (typeof value !== 'boolean') throw new Error('Invalid companion preference');
    const previous = prefs.enabled;
    prefs.enabled = value;
    try { save(); sync(); }
    catch (error) { prefs.enabled = previous; throw error; }
    host.refreshTray();
    host.main()?.webContents.send('pilotdeck:pico-enabled', value);
    return value;
  }
  function reset() {
    activity = null;
    closeWindow();
  }
  const isPet = (event: IpcMainEvent | IpcMainInvokeEvent) =>
    window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame;
  ipcMain.handle('pilotdeck:pico-preference', (event, value) => {
    host.authorize(event);
    return value === undefined ? prefs.enabled : setEnabled(value);
  });
  ipcMain.handle('pilotdeck:pico-activity', (event, value) => {
    host.authorize(event);
    if (value === null) { reset(); return; }
    const next = normalizeActivity(value);
    if (activity && next.scope !== activity.scope) reset();
    const previous = new Map(activity?.tasks.map(task => [task.sessionId, task]));
    const completed = next.tasks.find(t => t.status === 'completed' &&
      ['running', 'approval', 'question'].includes(previous.get(t.sessionId)?.status ?? ''));
    if (completed && activity?.connected && next.connected) {
      finished = completed.sessionId;
      clearTimeout(finishTimer);
      finishTimer = setTimeout(() => { finished = undefined; publish(); }, 5000);
    }
    for (const task of next.tasks) {
      if (task.status !== 'completed' || task.sessionId !== finished) continue;
      const prior = previous.get(task.sessionId);
      if (prior?.progress) {
        task.progress = { phase: 'starting', startedAt: prior.progress.startedAt,
          updatedAt: prior.status === 'completed' ? prior.progress.updatedAt : Math.max(Date.now(), prior.progress.startedAt) };
      }
    }
    if (pin && !next.tasks.some(t => t.sessionId === pin && !['completed', 'error'].includes(t.status))) pin = undefined;
    const failure = next.tasks.find(t => t.status === 'error' && previous.get(t.sessionId)?.status !== 'error');
    if (failure && activity?.connected && next.connected) {
      alert = failure.sessionId;
      clearTimeout(alertTimer);
      alertTimer = setTimeout(() => { alert = undefined; publish(); }, 8000);
    }
    activity = next;
    sync();
  });
  ipcMain.handle('pilotdeck:pico-result', (event, id, success) => {
    host.authorize(event);
    if (pending && pending.id === id) pending.finish(success === true ? 'sent' : 'unavailable');
  });
  ipcMain.on('pico:ready', event => {
    if (!isPet(event)) return;
    ready = true;
    publish();
  });
  ipcMain.on('pico:panel', (event, next) => {
    if (isPet(event) && ['home', 'activity', 'compose', 'peek'].includes(next)) showPanel(next);
  });
  ipcMain.on('pico:privacy', event => { if (isPet(event)) togglePrivacy(); });
  ipcMain.on('pico:read', (event, requested) => {
    if (!isPet(event) || !activity || !Array.isArray(requested) || (panel !== 'activity' && panel !== 'peek')) return;
    const main = host.main();
    if (!main || main.isDestroyed()) return;
    const ids = new Map(requested.map(item => [item?.sessionId, item?.unreadId]));
    const matches = activity.tasks.flatMap(({ sessionId, unreadId }) =>
      unreadId && ids.get(sessionId) === unreadId ? [{ sessionId, unreadId }] : []);
    if (matches.length) main.webContents.send('pilotdeck:pico-read', matches, activity.scope);
  });
  ipcMain.on('pico:pin', (event, id) => {
    if (!isPet(event) || !activity?.tasks.some(t => t.sessionId === id && t.status === 'running')) return;
    pin = pin === id ? undefined : id;
    alert = undefined;
    showPanel('home');
  });
  ipcMain.on('pico:mini', event => { if (isPet(event)) toggleMini(); });
  ipcMain.on('pico:ignore', (event, ignore) => {
    if (!forwardsMouse || !isPet(event) || drag || panel !== 'home' || typeof ignore !== 'boolean') return;
    window!.setIgnoreMouseEvents(ignore, { forward: true });
  });
  ipcMain.on('pico:drag', (event, phase, x, y) => {
    if (wayland || !isPet(event) || panel !== 'home' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const rect = window!.getBounds();
    if (phase === 'start') {
      drag = { x: x - rect.x, y: y - rect.y };
      return;
    }
    if (!drag) return;
    rect.x = Math.round(x - drag.x);
    rect.y = Math.round(y - drag.y);
    if (phase === 'move') window!.setPosition(rect.x, rect.y);
    if (phase === 'end') {
      drag = undefined;
      prefs.position = droppedPosition(screen.getDisplayMatching(rect).workArea, rect);
      layout();
      publish();
      try { save(); } catch (error) { console.warn('Saving Pico position failed', error); }
    }
  });
  ipcMain.on('pico:open', (event, sessionId) => {
    if (!isPet(event) || !activity) return;
    if (sessionId !== undefined && !activity.tasks.some(task => task.sessionId === sessionId)) return;
    showPanel('home');
    void host.navigate(sessionId, activity.scope).catch(error => console.warn('Opening PilotDeck failed', error));
  });
  ipcMain.handle('pico:submit', (event, text): Promise<CompanionResult> | CompanionResult => {
    const main = host.main();
    if (!isPet(event) || panel !== 'compose' || !activity?.connected || !main || pending ||
        typeof text !== 'string' || !text.trim() || text.length > 8000) return 'unavailable';
    const id = randomUUID();
    return new Promise(resolve => {
      // A timeout is not a rejection. Never replay a new-session command.
      const timer = setTimeout(() => pending?.finish('uncertain'), 10000);
      pending = { id, finish(result) { clearTimeout(timer); pending = undefined; resolve(result); } };
      main.webContents.send('pilotdeck:pico-submit', id, text.trim(), activity!.scope);
    });
  });
  screen.on('display-removed', layout);
  screen.on('display-metrics-changed', layout);
  return {
    enabled: () => prefs.enabled, toggle: () => setEnabled(!prefs.enabled), reset, publish,
    pause(value: boolean) { paused = value; sync(); },
    dispose() {
      screen.removeListener('display-removed', layout);
      screen.removeListener('display-metrics-changed', layout);
      reset();
    },
  };
}
