const electron = require('electron');
const { app, BrowserWindow, Menu } = electron;
const Module = require('node:module');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const scenario = process.env.PILOTDECK_TEST_SCENARIO || 'normal';
process.on('uncaughtException', error => { console.error(error); app.exit(1); });
process.on('unhandledRejection', error => { console.error(error); app.exit(1); });

app.setPath('userData', path.join(__dirname, 'profile'));
app.setName('PilotDeck Tray Test');
fs.mkdirSync(app.getPath('userData'), { recursive: true });
const appearance = path.join(app.getPath('userData'), 'appearance.json');
if (!fs.existsSync(appearance)) fs.writeFileSync(appearance, '{"language":"zh-CN","themeMode":"system"}');

if (process.argv.includes('--tray-second-instance')) {
  assert.equal(app.requestSingleInstanceLock(), false, 'second process must not start a runtime');
  app.quit();
} else {
  let tray, menu, runtimePid, updateOptions, badgeCount = 0;
  let failStop = false;
  let quitConfirmedAt = 0, slowStopChecks = 0;
  const stopErrors = [];
  let completedAssertions = false;
  const dialogs = [];
  const nativeDialog = new Proxy(electron.dialog, {
    get(target, key) {
      if (key === 'showMessageBox' && scenario !== 'manual') return (owner, options) => new Promise(resolve => dialogs.push({ owner, options, resolve }));
      if (key === 'showErrorBox') return (title, message) => {
        stopErrors.push(message);
        if (scenario !== 'stop-failure' || stopErrors.length !== 1 || failStop) {
          console.error(`${title}: ${message}`);
          app.exit(1);
        }
      };
      return target[key];
    },
  });
  const api = new Proxy(electron, {
    get(target, key) {
      if (key === 'dialog') return nativeDialog;
      if (key === 'BrowserWindow' && scenario === 'startup-quit') return new Proxy(target.BrowserWindow, {
        construct(Window, args) {
          const window = new Window(...args);
          window.show = () => {}; // This scenario tests process cleanup, not native visibility.
          return window;
        },
      });
      if (key === 'Tray') return function (icon) {
        if (process.platform === 'darwin') {
          assert.equal(icon.isTemplateImage(), true);
          assert.deepEqual(icon.getSize(), {width: 18, height: 18});
          assert.ok(icon.getScaleFactors().includes(2), 'Retina status icon is packaged');
        }
        if (process.platform === 'linux') assert.deepEqual(icon.getSize(), {width: 24, height: 24});
        tray = new electron.Tray(icon);
        const setMenu = tray.setContextMenu.bind(tray);
        tray.setContextMenu = value => { menu = value; setMenu(value); };
        return tray;
      };
      return target[key];
    },
  });
  const load = Module._load;
  Module._load = function (id, parent, ...rest) {
    if (id === 'electron') return api;
    if (id === 'electron-updater' || id.startsWith('electron-updater/'))
      id = path.join(process.env.PILOTDECK_TRAY_TEST_UPDATER, id.slice('electron-updater'.length));
    const result = load.call(this, id, parent, ...rest);
    if (id === './notifications') return { ...result, createDesktopNotifications(options) {
      const controller = result.createDesktopNotifications({ ...options, setTrayBadge(count) {
        badgeCount = count;
        options.setTrayBadge?.(count);
      } });
      return controller;
    } };
    if (id === './updates') return { ...result, createUpdateController(options) {
      updateOptions = options;
      return result.createUpdateController(options);
    } };
    if (path.basename(id) === 'processTree.js') return { ...result, stopProcessTree: async (...args) => {
      if (failStop) { failStop = false; throw new Error('Injected cleanup failure'); }
      if (scenario === 'slow-quit' && slowStopChecks++ === 0) {
        const window = BrowserWindow.getAllWindows()[0];
        assert.equal(window.isVisible(), false, 'UI hides before runtime cleanup starts');
        assert.equal(window.isDestroyed(), false, 'keep the renderer for cleanup recovery');
        const latency = Date.now() - quitConfirmedAt;
        assert.ok(latency < 500, `quit acknowledgement took ${latency}ms`);
        assert.equal(menu.items[0].enabled, false);
        assert.equal(menu.getMenuItemById('quit').enabled, false);
        assert.equal(menu.getMenuItemById('quit').label, '正在退出…');
        menu.items[0].click();
        menu.getMenuItemById('quit').click();
        tray.emit('click');
        tray.emit('double-click');
        await new Promise(resolve => setTimeout(resolve, 1200));
        assert.equal(window.isVisible(), false, 'activation cannot reopen UI during cleanup');
        assert.equal(dialogs.length, 1, 'repeat quit cannot open another confirmation');
        assert.equal(await window.webContents.executeJavaScript('window.unsentDraft'), 'preserve this');
        console.log(`[slow-quit] UI hidden in ${latency}ms; stayed hidden through 1200ms cleanup delay`);
      }
      try { return await result.stopProcessTree(...args); }
      catch (error) { console.error('Unexpected native cleanup failure:', error); app.exit(1); throw error; }
    } };
    return result;
  };
  require('./dist/main.js');
  const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(predicate, description) {
    fs.writeFileSync(path.join(__dirname, 'step'), description);
    console.log(`[${scenario}] ${description}`);
    const deadline = Date.now() + 20_000;
    while (!await predicate()) {
      assert.ok(Date.now() < deadline, `${description}; windows=${JSON.stringify(BrowserWindow.getAllWindows().map(window => ({
        visible: window.isVisible(), focused: window.isFocused(), minimized: window.isMinimized(),
      })))}; badge=${badgeCount}`);
      await pause(30);
    }
  }
  app.on('will-quit', () => {
    // Registered after main's tray disposer and after managed process cleanup.
    assert.equal(completedAssertions, true, 'app must not exit before the checks finish');
    assert.equal(tray.isDestroyed(), true);
    if (scenario === 'slow-quit') assert.ok(slowStopChecks > 0, 'delayed cleanup was exercised');
    if (scenario === 'startup-quit') {
      const latency = Date.now() - quitConfirmedAt;
      assert.ok(latency < 10_000, `Quit must cancel startup rather than wait for its 90s timeout (${latency}ms)`);
      console.log(`[startup-quit] Stalled startup and its owned processes stopped in ${latency}ms`);
    }
    assert.equal(alive(runtimePid), false, 'quit must stop the real runtime process');
    for (const suffix of ['.task', '.gateway']) {
      const file = process.env.PILOTDECK_TRAY_TEST_PID + suffix;
      if (scenario === 'startup-quit' && !fs.existsSync(file)) continue;
      const pid = Number(fs.readFileSync(file, 'utf8'));
      assert.equal(alive(pid), false, `quit must stop ${suffix}`);
    }
    fs.writeFileSync(path.join(__dirname, 'passed'), 'ok');
  });
  app.whenReady().then(async () => {
    await until(() => BrowserWindow.getAllWindows().length > 0, 'startup window exists');
    const window = BrowserWindow.getAllWindows()[0];
    if (scenario === 'startup-quit') {
      await until(() => fs.existsSync(process.env.PILOTDECK_TRAY_TEST_PID), 'server starts before its readiness delay');
      runtimePid = Number(fs.readFileSync(process.env.PILOTDECK_TRAY_TEST_PID, 'utf8'));
      assert.ok(!window.webContents.getURL().startsWith('http:'), 'quit during startup, not after readiness');
      completedAssertions = true;
      quitConfirmedAt = Date.now();
      app.quit();
      return;
    }
    window.close();
    assert.equal(window.isDestroyed(), false);
    await until(() => window.webContents.getURL().startsWith('http://127.0.0.1:'), 'runtime page loads');
    await until(() => !window.webContents.isLoading(), 'runtime page finishes loading');
    assert.equal(window.isVisible(), false, 'finishing startup must not reopen a window the user closed');
    if (process.platform === 'darwin') app.emit('activate'); else tray.emit('click');
    await until(() => window.isVisible(), 'restore after background startup');
    const url = window.webContents.getURL();
    runtimePid = Number(fs.readFileSync(process.env.PILOTDECK_TRAY_TEST_PID, 'utf8'));
    if (scenario === 'idle-quit') {
      await until(async () => (await window.webContents.executeJavaScript('window.pilotdeckDesktop.getRuntimeInfo()'))?.gateway?.state === 'ready', 'idle gateway is ready');
      completedAssertions = true;
      menu.getMenuItemById('quit').click();
      await pause(200);
      assert.equal(dialogs.length, 0, 'idle quit never opens a confirmation');
      return;
    }
    await window.webContents.executeJavaScript('window.unsentDraft = "preserve this"');
    assert.ok(tray && !tray.isDestroyed());
    if (scenario === 'notification-badge') {
      await until(() => window.isFocused(), 'main window receives native focus');
      // Windows can serve the tiny fixture UI before the separately managed
      // gateway process starts. Wait for both children so quit verification is
      // testing cleanup of running processes, not racing startup cancellation.
      await until(() => ['.task', '.gateway'].every(suffix => fs.existsSync(process.env.PILOTDECK_TRAY_TEST_PID + suffix)),
        'isolated runtime children are ready before badge assertions');
      await window.webContents.executeJavaScript("window.pilotdeckDesktop.setNotificationScope('1')");
      const reminder = (id, taskId = id, createdAt = new Date(Date.now() + 1).toISOString()) => ({
        id, title: 'Isolated task', body: 'No OS banner is sent by this fixture', silent: true,
        data: { sessionId: 's1', scope: '1', eventId: id, taskId, createdAt, kind: 'completed' },
      });
      const submit = payload => window.webContents.executeJavaScript(`window.pilotdeckDesktop.recordTaskReminder(${JSON.stringify(payload)})`);
      window.hide();
      await until(() => !window.isVisible() && !window.isFocused(), 'hidden window is backgrounded');
      await submit(reminder('question:r1', 'r1'));
      await submit(reminder('r1'));
      await submit(reminder('r2'));
      assert.equal(badgeCount, 2, 'two tasks count separately; a question and completion of one task do not');
      if (process.platform === 'darwin') assert.equal(app.getBadgeCount(), 2);
      if (process.platform === 'darwin') app.emit('activate'); else tray.emit('click');
      await until(() => window.isFocused() && badgeCount === 0, 'Dock/taskbar/tray restore acknowledges the badge through native focus');
      if (process.platform === 'darwin') assert.equal(app.getBadgeCount(), 0);
      // Flush a renderer round trip after restoring before issuing another
      // native window transition, as the normal lifecycle scenario does.
      await window.webContents.executeJavaScript('true');
      window.minimize();
      await until(() => window.isMinimized(), 'minimized window is backgrounded');
      await submit(reminder('r3'));
      assert.equal(badgeCount, 1);
      menu.items[0].click();
      await until(() => window.isFocused() && badgeCount === 0, 'tray menu restore also clears the badge');
      await submit(reminder('foreground-task'));
      assert.equal(badgeCount, 0, 'foreground reminders cannot set an application badge');
      window.hide();
      await until(() => !window.isVisible() && !window.isFocused(), 'hide before a delayed history event');
      await submit(reminder('history', 'history', new Date(Date.now() - 60000).toISOString()));
      assert.equal(badgeCount, 0, 'old history cannot restore the cleared badge');
      completedAssertions = true;
      app.quit();
      await until(() => dialogs.length === 1, 'quit the isolated badge fixture');
      dialogs[0].resolve({ response: 1 });
      return;
    }
    await until(() => fs.existsSync(process.env.PILOTDECK_TRAY_TEST_PID + '.gateway'), 'gateway started');
    if (scenario === 'manual') { completedAssertions = true; return; }
    if (scenario === 'slow-quit') {
      menu.getMenuItemById('quit').click();
      await until(() => dialogs.length === 1, 'tray quit confirmation before slow cleanup');
      assert.equal(window.isVisible(), true);
      completedAssertions = true;
      quitConfirmedAt = Date.now();
      dialogs[0].resolve({ response: 1 });
      return;
    }
    if (scenario === 'shutdown') {
      window.close();
      menu.getMenuItemById('quit').click();
      await until(() => dialogs.length === 1, 'confirmation outstanding when shutdown begins');
      let prevented = false;
      completedAssertions = true;
      electron.powerMonitor.emit('shutdown', {preventDefault() { prevented = true; }});
      assert.equal(prevented, true);
      dialogs[0].resolve({ response: 1 });
      return;
    }
    if (scenario === 'update' || scenario === 'update-recovery') {
      await window.webContents.executeJavaScript('window.pilotdeckDesktop.getUpdateStatus()');
      assert.ok(updateOptions);
      await updateOptions.prepareToInstall();
      assert.equal(alive(runtimePid), false);
      if (scenario === 'update') {
        completedAssertions = true;
        app.quit();
        assert.equal(dialogs.length, 0, 'updater quit does not prompt again');
        return;
      }
      await updateOptions.recoverRuntime();
      await until(() => Number(fs.readFileSync(process.env.PILOTDECK_TRAY_TEST_PID, 'utf8')) !== runtimePid, 'failed install restarts runtime');
      runtimePid = Number(fs.readFileSync(process.env.PILOTDECK_TRAY_TEST_PID, 'utf8'));
      await until(() => !window.webContents.isLoading(), 'recovered UI loads');
      app.quit();
      await until(() => dialogs.length === 1, 'user quit protection restored after failed install');
      completedAssertions = true;
      dialogs[0].resolve({ response: 1 });
      return;
    }
    if (scenario === 'stop-failure') {
      window.close();
      failStop = true;
      app.quit();
      await until(() => dialogs.length === 1, 'quit confirmation before injected failure');
      dialogs[0].resolve({ response: 1 });
      await until(() => stopErrors.length === 1, 'cleanup error is reported');
      assert.equal(window.isVisible(), true);
      assert.equal(tray.isDestroyed(), false);
      window.close();
      await until(() => !window.isVisible(), 'cleanup failure leaves hiding available');
      app.quit();
      await until(() => dialogs.length === 2, 'cleanup can be retried');
      completedAssertions = true;
      dialogs[1].resolve({ response: 1 });
      return;
    }
    assert.equal(menu.items[0].label, '打开主界面');
    assert.equal(menu.getMenuItemById('pico').checked, false);
    menu.getMenuItemById('pico').click();
    await window.webContents.executeJavaScript("window.pilotdeckDesktop.publishCompanion({scope:'test',connected:true,tasks:[]})");
    const pico = BrowserWindow.getAllWindows().find(item => item !== window);
    await until(() => pico?.isVisible(), 'Pico opened through the tray');

    window.close();
    await until(() => !window.isVisible(), 'close hides the window');
    assert.equal(pico.isVisible(), true);
    if (process.platform === 'darwin') assert.equal(app.isHidden(), false, 'hide the main window without hiding Pico');
    menu.getMenuItemById('pico').click();
    await until(() => pico.isDestroyed(), 'Pico disabled independently of the main window');
    assert.equal(window.isDestroyed(), false);
    assert.equal(alive(runtimePid), true);
    assert.equal((await fetch(url)).status, 200, 'runtime responds while window is hidden');
    menu.items[0].click();
    await until(() => window.isVisible(), 'tray menu restores the window');
    assert.equal(await window.webContents.executeJavaScript('window.unsentDraft'), 'preserve this');
    window.minimize();
    await until(() => window.isMinimized(), 'window minimizes');
    const restored = new Promise(resolve => window.once('restore', resolve));
    if (process.platform === 'darwin') app.emit('activate'); else tray.emit('click');
    await restored;
    await until(() => !window.isMinimized() && window.isVisible(), 'tray click restores minimized window');

    if (process.platform === 'darwin') {
      // Cocoa can drop a full-screen request during the Dock restore animation.
      await until(() => window.isFocused(), 'restored window has keyboard focus');
      await pause(500);
      const entered = new Promise(resolve => window.once('enter-full-screen', resolve));
      window.setFullScreen(true);
      await entered;
      assert.equal(window.isFullScreen(), true);
      window.close();
      await until(() => !window.isVisible(), 'full-screen close hides window');
      app.emit('activate');
      await until(() => window.isVisible(), 'Dock restores full-screen window');
      window.setFullScreen(false);
      await until(() => !window.isFullScreen(), 'leaves native full screen');
      app.hide();
      // Native app hiding is asynchronous; activate only after it completes.
      await until(() => app.isHidden(), 'application finishes hiding');
      app.emit('activate');
      await until(() => !app.isHidden() && window.isVisible(), 'Dock restores hidden application');
      assert.equal(await window.webContents.executeJavaScript('window.unsentDraft'), 'preserve this');
    }

    window.close();
    if (process.platform === 'win32') {
      const second = spawn(process.execPath, [__dirname, '--tray-second-instance'], { windowsHide: true, stdio: 'pipe' });
      const secondExit = new Promise((resolve, reject) => { second.once('error', reject); second.once('exit', resolve); });
      assert.equal(await secondExit, 0);
      await until(() => window.isVisible(), 'second instance restores the original window');
    } else {
      app.emit('activate');
      await until(() => window.isVisible(), 'Dock activation restores the original window');
    }
    assert.equal(BrowserWindow.getAllWindows().length, 1);
    assert.equal(Number(fs.readFileSync(process.env.PILOTDECK_TRAY_TEST_PID, 'utf8')), runtimePid);

    window.close();
    menu.getMenuItemById('quit').click();
    menu.getMenuItemById('quit').click();
    await until(() => dialogs.length === 1, 'one quit dialog opens');
    assert.equal(window.isVisible(), true);
    assert.equal(dialogs[0].owner, window);
    assert.equal(dialogs[0].options.defaultId, 0);
    assert.deepEqual(dialogs[0].options.buttons, ['取消', '退出程序']);
    dialogs[0].resolve({ response: 0 });
    await pause(50);
    assert.equal(alive(runtimePid), true);
    window.close();
    await until(() => !window.isVisible(), 'cancel leaves close-to-tray working');
    if (process.platform === 'darwin') app.emit('activate'); else tray.emit('double-click');
    await until(() => window.isVisible(), 'double click restores the window');
    await window.webContents.executeJavaScript('window.pilotdeckDesktop.setAppearance({language:"en",themeMode:"system"})');
    assert.equal(menu.items[0].label, 'Open main window');
    if (process.platform === 'darwin') {
      // Native Dock Quit and the native quit menu role both enter app.quit().
      app.quit();
    } else {
      // Product actions may precede Exit; exercise the actual quit command.
      const exit = Menu.getApplicationMenu().getMenuItemById('quit');
      assert.ok(exit?.enabled, 'hidden Exit command is available');
      assert.equal(exit.label, 'Exit');
      exit.click();
    }
    await until(() => dialogs.length === 2, 'native quit uses the same confirmation');
    assert.deepEqual(dialogs[1].options.buttons, ['Cancel', 'Quit']);
    if (process.platform === 'darwin') {
      dialogs[1].resolve({ response: 0 });
      await pause(50);
      const nativeQuit = Menu.getApplicationMenu().items[0].submenu.items.find(item => item.role === 'quit');
      assert.equal(nativeQuit.label, 'Quit PilotDeck');
      assert.match(nativeQuit.getDefaultRoleAccelerator(), /^Command(?:OrControl)?\+Q$/);
      Menu.sendActionToFirstResponder('terminate:');
      await until(() => dialogs.length === 3, 'application menu uses native quit protection');
    }
    await until(() => fs.existsSync(process.env.PILOTDECK_TRAY_TEST_PID + '.gateway'), 'gateway has started');
    completedAssertions = true;
    dialogs.at(-1).resolve({ response: 1 });
  }).catch(error => { console.error(error); app.exit(1); });
}
