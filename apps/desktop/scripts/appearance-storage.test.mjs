import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const source = fs.readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', compiled)(mod, mod.exports, id => id.startsWith('./') ? load(id.slice(2)) : require(id));
  cache.set(name, mod.exports);
  return mod.exports;
}
const { saveAppearancePatch, appearanceImagePath, writeAppearanceImage } = load('appearanceStorage');
test('partial desktop updates retain light preferences and commit atomically', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-appearance-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const first = saveAppearancePatch(directory, { language: 'en', themeMode: 'light' }, { lightAppearance: { preset: 'mint' } }, 'en');
  const second = saveAppearancePatch(directory, first, { themeMode: 'dark' }, 'en');
  assert.equal(second.lightAppearance.preset, 'mint');
  assert.equal(second.themeMode, 'dark');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory, 'appearance.json'), 'utf8')), second);
  assert.equal(fs.existsSync(path.join(directory, 'appearance.json.tmp')), false);
  assert.throws(() => saveAppearancePatch(directory, second, null, 'en'));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory, 'appearance.json'), 'utf8')), second);
});
test('image store rejects path traversal, wrong formats and excessive dimensions', () => {
  assert.throws(() => appearanceImagePath('test', '../secrets'));
  assert.throws(() => writeAppearanceImage('test', new Uint8Array([1]), () => ({ width: 1, height: 1 })));
  assert.throws(() => writeAppearanceImage('test', Buffer.from('RIFF0000WEBP'), () => ({ width: 4000, height: 1 })));
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.throws(() => writeAppearanceImage('test', png, () => ({ width: 3841, height: 1 })), /dimensions/);
  assert.throws(() => writeAppearanceImage('test', png, () => ({ width: NaN, height: 1 })), /dimensions/);
});

test('performance preference updates preserve saved light colors and mode', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-appearance-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const first = saveAppearancePatch(directory, { language: 'en', themeMode: 'dark' }, { lightAppearance: { preset: 'rose' } }, 'en');
  const next = saveAppearancePatch(directory, first, { interfacePreferences: { hardwareAcceleration: false, reducedMotion: 'on' } }, 'en');
  assert.equal(next.lightAppearance.preset, 'rose');
  assert.equal(next.themeMode, 'dark');
  assert.deepEqual(next.interfacePreferences, { hardwareAcceleration: false, reducedMotion: 'on' });
});

const { restoreWindow, prepareWindow } = load('windowState');
const { normalizeLayout } = load('layoutPreferences');
const primary = { id: 1, workArea: { x: 0, y: 24, width: 1920, height: 1056 } };
const secondary = { id: 2, workArea: { x: -1440, y: 0, width: 1440, height: 850 } };
const previous = {
  displayId: 2, workArea: { x: 1920, y: 0, width: 1800, height: 1000 },
  bounds: { x: 2020, y: 200, width: 1200, height: 780 }, maximized: true, zoom: 1.2,
};

test('restore uses logical pixels and clamps a moved display, with compositor-owned Wayland placement', () => {
  const result = restoreWindow(previous, [primary, secondary], primary, false);
  assert.deepEqual(result.options, { x: -1340, y: 70, width: 1200, height: 780, minWidth: 960, minHeight: 640 });
  assert.equal(result.maximized, true);
  assert.equal(result.zoom, 1.2);
  const wayland = restoreWindow(previous, [primary, secondary], primary, true);
  assert.equal(wayland.options.x, undefined);
  assert.equal(wayland.options.y, undefined);
  assert.equal(wayland.options.width, 1200);
});

test('missing display fits small work areas and malformed geometry falls back to launch defaults', () => {
  const small = { id: 1, workArea: { x: 0, y: 30, width: 880, height: 580 } };
  assert.deepEqual(restoreWindow(previous, [small], small, false).options,
    { width: 880, height: 580, minWidth: 880, minHeight: 580 });
  const result = restoreWindow({ ...previous, bounds: { ...previous.bounds, height: -12 }, zoom: 99 }, [primary], primary, false);
  assert.deepEqual(result.options, { width: 1320, height: 900, minWidth: 960, minHeight: 640 });
  assert.equal(result.maximized, false);
  assert.equal(result.zoom, undefined);
});

test('a corrupt window file cannot reset appearance or layout', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-geometry-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.writeFileSync(path.join(directory, 'window-state.json'), '{');
  const appearance = '{"themeMode":"dark","language":"en"}';
  fs.writeFileSync(path.join(directory, 'appearance.json'), appearance);
  const prepared = prepareWindow(directory, { getPrimaryDisplay: () => primary, getAllDisplays: () => [primary] }, false);
  assert.equal(prepared.options.width, 1320);
  assert.equal(fs.readFileSync(path.join(directory, 'appearance.json'), 'utf8'), appearance);
  assert.deepEqual(normalizeLayout({ user: 'x', codeEditorFontSize: '9999', 'sidebar-v2-width': '248',
    'pilotdeck:files-panel-layout': 'horizontal', 'pilotdeck:dashboard-panel-width': 'NaN' }),
    { 'sidebar-v2-width': '248', 'pilotdeck:files-panel-layout': 'horizontal' });
});

test('closing flushes pending geometry and runtime zoom without saving startup or transient bounds', t => {
  const { EventEmitter } = require('node:events');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-window-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const screen = { getPrimaryDisplay: () => primary, getAllDisplays: () => [primary], getDisplayMatching: () => primary };
  const file = path.join(directory, 'window-state.json');
  let bounds = { x: 10, y: 40, width: 1100, height: 700 };
  let maximized = false;
  let minimized = false;
  let url = 'data:text/html,loading';
  let zoom = 1;
  const webContents = Object.assign(new EventEmitter(), {
    ipc: new EventEmitter(), isDestroyed: () => false, getURL: () => url,
    getZoomFactor: () => zoom, setZoomFactor: next => { zoom = next; },
  });
  const win = Object.assign(new EventEmitter(), {
    webContents, getBounds: () => bounds, getNormalBounds: () => bounds, isDestroyed: () => false,
    isFullScreen: () => false, isMaximized: () => maximized, isMinimized: () => minimized,
  });
  fs.writeFileSync(file, JSON.stringify({ zoom: 1.2 }));
  prepareWindow(directory, screen, false).track(win);
  t.after(() => win.emit('closed'));
  win.emit('show');
  webContents.emit('dom-ready');
  win.emit('hide');
  assert.equal(zoom, 1);
  url = 'http://127.0.0.1:5173/';
  // Navigation has committed but a slow renderer has not reached DOM ready.
  win.emit('hide');
  assert.equal(JSON.parse(fs.readFileSync(file)).zoom, 1.2);
  webContents.emit('dom-ready');
  assert.equal(zoom, 1.2);
  zoom = 1.5;
  webContents.ipc.emit('pilotdeck:zoom-changed');
  const normal = { ...bounds, width: 1168 };
  bounds = normal;
  win.emit('resize');
  win.emit('close');
  assert.deepEqual(JSON.parse(fs.readFileSync(file)).bounds, normal);
  bounds = { ...normal, width: 1070 };
  win.emit('resize');
  minimized = true;
  win.emit('minimize');
  win.emit('close');
  assert.equal(JSON.parse(fs.readFileSync(file)).bounds.width, 1070);
  minimized = false;

  // A resize is followed immediately by maximize, before the timer.
  const resized = { ...normal, width: 1197 };
  bounds = resized;
  win.emit('resize');
  maximized = true;
  win.emit('maximize');
  bounds = primary.workArea;
  win.emit('hide');
  minimized = true;
  win.emit('session-end');
  const restored = prepareWindow(directory, screen, false);
  assert.equal(restored.options.width, resized.width);
  assert.equal(JSON.parse(fs.readFileSync(file)).maximized, true);
  assert.equal(JSON.parse(fs.readFileSync(file)).zoom, 1.5);
});
