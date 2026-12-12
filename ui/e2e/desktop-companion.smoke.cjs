// Run with Electron, compiled desktop sources and an isolated --user-data-dir.
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { setTimeout: wait } = require('node:timers/promises');

const archive = process.env.PILOTDECK_PICO_ARCHIVE;
const desktop = archive || path.resolve(__dirname, '../../apps/desktop');
const { createDesktopCompanion } = require(path.join(desktop, 'dist', 'desktopCompanion.js'));
const root = app.commandLine.getSwitchValue('user-data-dir');
if (!root || !path.isAbsolute(root)) throw new Error('Pass an isolated --user-data-dir');
app.setPath('userData', root);
app.setPath('logs', root);
app.setPath('crashDumps', root);
const observations = { platform: process.platform, arch: process.arch, electron: process.versions.electron, packaged: Boolean(archive) };
const finish = error => {
  fs.writeFileSync(path.join(root, 'result.json'), JSON.stringify({ ...observations, passed: !error, error: error?.stack }));
  if (error) console.error(error);
  else console.log(observations);
  app.exit(error ? 1 : 0);
};
async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await wait(50);
  }
  throw new Error('Timed out waiting for ' + label);
}
process.on('uncaughtException', finish);
process.on('unhandledRejection', finish);
setTimeout(() => finish(new Error('Timed out')), 60000).unref();
app.whenReady().then(async () => {
  const appearance = { language: 'zh-CN', themeMode: 'system' };
  ipcMain.on('pilotdeck:get-appearance', event => { event.returnValue = appearance; });
  ipcMain.on('pilotdeck:get-window-state', event => { event.returnValue = { dark: false, fullscreen: false }; });
  const main = new BrowserWindow({ show: false, frame: false, width: 120, height: 80,
    webPreferences: { sandbox: false, nodeIntegration: false, contextIsolation: true,
      preload: path.join(desktop, 'dist', 'preload.js') } });
  await main.loadURL('data:text/html,<body>Test</body>');
  const call = code => main.webContents.executeJavaScript(code);
  const enable = value => call(`pilotdeckDesktop.companionEnabled(${value})`);
  const publish = activity => call(`pilotdeckDesktop.publishCompanion(${JSON.stringify(activity)})`);
  let opened;
  const companion = createDesktopCompanion({
    main: () => main, appearance: () => appearance,
    authorize(event) { assert.equal(event.sender, main.webContents); },
    refreshTray() {}, navigate: async (sessionId, scope) => { opened = { sessionId, scope }; },
  });
  await call(`pilotdeckDesktop.onCompanionSubmit((text, scope) => {
    window.submission = { text, scope, count: (window.submission?.count || 0) + 1 };
    return true;
  }); true`);
  const activity = { scope: 'fixture', connected: true, tasks: [
    { sessionId: 'alpha', title: '核对本月发票', status: 'approval' },
    { sessionId: 'beta', title: '季度经营分析报告', status: 'running' },
  ] };
  await publish(activity);
  assert.equal(BrowserWindow.getAllWindows().length, 1);
  await enable(true);
  const findPet = () => BrowserWindow.getAllWindows().find(w => w !== main);
  const pet = findPet();
  const run = code => pet.webContents.executeJavaScript(code);
  const visible = id => run("document.querySelector('" + id + "')?.getClientRects().length");
  const click = id => run("document.querySelector('" + id + "').click()");
  const capture = async name => {
    await wait(200);
    let img;
    await until(async () => {
      img = await pet.webContents.capturePage();
      if (img.isEmpty()) return false;
      // XWayland can report the new bounds while still painting the last
      // transparent home frame. Check an opaque patch inside the new panel.
      if (['activity', 'parallel', 'private', 'compose'].includes(name)) {
        return img.crop({ x: 40, y: 24, width: 2, height: 2 }).toBitmap()[3] === 255;
      }
      return true;
    }, name + ' painted');
    fs.writeFileSync(path.join(root, name + '.png'), img.toPNG());
  };
  await until(() => pet.isVisible() && visible('canvas'), 'Pico');
  // X11 negotiates the stacking hint with the window manager asynchronously.
  await wait(350);
  const wayland = await run("document.body.classList.contains('wayland')");
  observations.wayland = wayland;
  observations.focused = pet.isFocused();
  observations.top = pet.isAlwaysOnTop();
  observations.bounds = pet.getBounds();
  if (!wayland) {
    assert(!pet.isFocused());
    await until(() => pet.isAlwaysOnTop(), 'always on top');
  }
  assert(!main.isVisible());
  assert.equal(await run("typeof require"), 'undefined');
  assert.equal(await run("document.querySelector('b').textContent"), '1');
  await capture('home');
  if (process.platform === 'win32' || process.platform === 'darwin') {
    const ignore = pet.setIgnoreMouseEvents.bind(pet);
    let passthrough;
    pet.setIgnoreMouseEvents = (value, options) => {
      ignore(value, options);
      passthrough = value;
    };
    const hover = selector => run(`document.querySelector('${selector}').dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))`);
    await hover('#home');
    await until(() => passthrough === true, 'transparent margin forwards clicks');
    await hover('canvas');
    await until(() => passthrough === false, 'Pico accepts clicks again');
    pet.setIgnoreMouseEvents = ignore;
  }
  await click('#activity');
  await until(() => visible('#list'), 'activity');
  assert.equal(await run("document.querySelectorAll('#list .open').length"), 2);
  assert(!await visible('#read-all'));
  await capture('activity');
  await call(`window.readRequests = []; pilotdeckDesktop.onCompanionRead((results, scope) =>
    window.readRequests.push({results, scope})); true`);
  const ready = { sessionId: 'result', status: 'completed', title: '查询北京今日天气', unreadId: 'r1' };
  const failed = { sessionId: 'failed', status: 'error', title: '导出周报', unreadId: 'error:r2' };
  const mixed = { ...activity, tasks: [...activity.tasks, ready, failed] };
  await publish(mixed);
  await until(() => visible('#read-all'), 'read results');
  assert.equal(await run("document.querySelector('#read-all').title"), '全部标为已读');
  assert.equal(await run("document.querySelectorAll('.read:not([hidden])').length"), 2);
  await run("document.querySelector('[data-status=completed] .read').focus()");
  await capture('read-results');
  await click('[data-status=completed] .read');
  await until(() => call('window.readRequests.length === 1'), 'single read');
  assert.deepEqual(await call('window.readRequests[0]'), {
    results: [{ sessionId: ready.sessionId, unreadId: ready.unreadId }], scope: activity.scope,
  });
  await click('#privacy');
  await until(() => run("!document.querySelector('#list').textContent.includes('天气')"), 'private results');
  await run("pico.markRead([{ sessionId: 'result', unreadId: 'stale' }, { sessionId: 'alpha', unreadId: 'approval:x' }])");
  await click('#read-all');
  await until(() => call('window.readRequests.length >= 2'), 'all read');
  assert.deepEqual(await call('window.readRequests[1]'), {
    results: [ready, failed].map(({ sessionId, unreadId }) => ({ sessionId, unreadId })), scope: activity.scope,
  });
  assert(!opened);
  await click('#privacy');
  await publish(activity);
  await until(async () => !await visible('#read-all') && await visible('.row:nth-child(2) .pin'), 'live tasks remain');
  observations.readResults = true;
  await click('#list button');
  await until(() => opened, 'navigation');
  assert.deepEqual(opened, { sessionId: 'alpha', scope: 'fixture' });
  await click('#compose');
  await until(() => visible('textarea'), 'input');
  await until(async () => pet.isFocused() && await run("document.activeElement === document.querySelector('textarea')"),
    'input focus');
  observations.inputFocus = true;
  await pet.webContents.insertText('Summarize the demo.');
  await capture('compose');
  await click('#send');
  await until(() => visible('canvas'), 'submitted');
  assert.deepEqual(await call('window.submission'), { text: 'Summarize the demo.', scope: 'fixture', count: 1 });
  const now = Date.now();
  const research = { sessionId: 'gamma', title: '行业资料调研', status: 'running',
    progress: { phase: 'searching', startedAt: now - 67000, updatedAt: now } };
  const report = { ...activity.tasks[1],
    progress: { phase: 'writing', startedAt: now - 156000, updatedAt: now, checklist: { done: 3, total: 5 } } };
  const checkText = (id, value) => until(() => run(`document.querySelector('${id}').textContent.includes('${value}')`), value);
  const step = progress => publish({ ...activity, tasks: [{ ...report, title: '查询北京今日天气',
    progress: { startedAt: now - 24000, updatedAt: now - 3100, ...progress } }] });
  await step({ phase: 'thinking' });
  await checkText('#phase', '正在思考');
  const thinking = await run("document.querySelector('#phase').textContent");
  await until(() => run("document.querySelector('#phase').textContent !== " + JSON.stringify(thinking)), 'thinking clock');
  await capture('thinking');
  await step({ phase: 'thinking', outcome: 'done', durationMs: 4200 });
  await checkText('#phase', '已思考 4 秒');
  await step({ phase: 'searching', target: '北京今日天气' });
  await checkText('#phase', '正在搜索 北京今日天气');
  await capture('search');
  await step({ phase: 'searching', outcome: 'done', target: '北京今日天气' });
  await checkText('#phase', '已搜索 北京今日天气');
  await step({ phase: 'browsing', target: 'example.com' });
  await checkText('#phase', '正在读取网页 example.com');
  await step({ phase: 'browsing', target: 'example.com', outcome: 'failed' });
  await checkText('#phase', '网页读取失败 example.com');
  observations.detailedSteps = true;
  await publish({ ...activity, tasks: [{ ...report, progress: { ...report.progress, phase: 'analyzing' } }] });
  await checkText('#phase', '正在分析');
  await publish({ ...activity, tasks: [report] });
  await checkText('#phase', '正在写入文件');
  assert.equal(await run("document.querySelector('progress').position"), 0.6);
  await checkText('#signal time', '2:');
  await capture('progress');
  await publish({ ...activity, tasks: [report, { ...research, status: 'completed', progress: undefined }] });
  await until(() => visible('b'), 'unread result');
  assert.equal(await run("document.querySelector('#more').textContent"), '');
  await publish({ ...activity, tasks: [{ ...report, progress: {
    ...report.progress, phase: 'reading', checklist: { done: 4, total: 5 },
  } }] });
  await checkText('#phase', '4/5');
  assert(await run("document.querySelector('#phase').textContent.includes('正在写入文件')"));
  const parallel = { ...activity, tasks: [research, report] };
  await publish(parallel);
  await checkText('#phase', '2 项运行中');
  await capture('summary');
  await click('#activity');
  await checkText('#list', '正在搜索网络资料');
  await capture('parallel');
  await publish({ ...activity, tasks: [report, { ...research, progress: { ...research.progress, phase: 'reading' } }] });
  await checkText('#list .row:first-child', '正在读取文件');
  await click('#privacy');
  await checkText('#list', '对话 1');
  assert(!await run("document.body.innerText.includes('调研') || document.body.innerText.includes('读取')"));
  assert(!await run("document.querySelector('time[data-start], progress[value]') !== null"));
  await capture('private');
  await click('#privacy');
  await checkText('#list', '经营分析');
  await click('.row:nth-child(2) .pin');
  await checkText('#title', '已固定');
  await checkText('#title', '经营分析');
  await capture('pinned');
  await publish({ ...activity, tasks: [report, { ...research, status: 'error', progress: undefined }] });
  await checkText('#phase', '需要处理');
  await publish(parallel);
  await checkText('#title', '已固定');
  await publish({ ...activity, tasks: [report, { ...research, status: 'question' }] });
  await checkText('#phase', '待回答');
  await checkText('#title', '调研');
  await publish(parallel);
  await checkText('#title', '已固定');
  await publish({ ...parallel, connected: false });
  await checkText('#phase', '正在重新连接');
  await publish(parallel);
  await checkText('#title', '已固定');
  await click('#signal');
  await until(() => opened?.sessionId === 'beta', 'pinned session navigation');
  await click('#activity');
  await until(() => visible('.pin[aria-pressed=true]'), 'selected pin');
  await click('.pin[aria-pressed=true]');
  await checkText('#phase', '2 项运行中');
  observations.liveProgress = observations.pinRestored = observations.privateMode = true;
  await publish({ ...activity, tasks: [{ ...activity.tasks[1], status: 'completed' }] });
  await until(() => run("document.querySelector('#home').dataset.status === 'completed'"), 'completed');
  await checkText('#phase', '已完成，点击查看结果');
  await capture('completed');
  await wait(5100);
  assert(!await visible('#signal'));
  assert(await visible('b'));
  observations.completedThenIdle = true;
  await click('#mini');
  await until(async () => !await visible('canvas'), 'mini mode');
  // Windows rounds 54 DIP up to 55 at 125% scale.
  await until(() => Math.abs(pet.getBounds().height - 54) <= 1, 'compact input region');
  observations.miniBounds = pet.getBounds();
  await capture('mini');
  await click('#mini');
  await until(() => visible('canvas'), 'full mode');
  if (!wayland) {
    const before = pet.getBounds();
    await run(`pico.drag('start', screenX+70, screenY+70);
      pico.drag('move', screenX+10, screenY+10); pico.drag('end', screenX+10, screenY+10)`);
    await until(() => pet.getBounds().x !== before.x, 'drag');
    observations.afterDrag = pet.getBounds();
  }
  await enable(false);
  assert(!findPet());
  await enable(true);
  await until(() => findPet()?.isVisible(), 'reopen');
  if (!wayland) await until(() => findPet().getBounds().x === observations.afterDrag.x &&
    findPet().getBounds().y === observations.afterDrag.y, 'position restored');
  await publish(null);
  assert(!findPet());
  companion.dispose();
  main.destroy();
}).then(() => finish(), finish);
