'use strict';

const find = selector => document.querySelector(selector);
const canvas = find('canvas');
const ctx = canvas.getContext('2d');
const input = find('textarea');
const form = find('form');
const list = find('#list');
const signal = find('#signal');
const badge = find('b');
const feedback = find('footer span');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const copy = {
  en: {
    idle: 'Ready', running: 'Running', approval: 'Approval needed', question: 'Reply needed',
    completed: 'Ready to view', error: 'Needs attention', offline: 'Reconnecting',
    compose: 'New chat · General', activity: 'Activity', empty: 'All caught up', close: 'Close',
    mini: 'Mini mode', expand: 'Show Pico', send: 'Send', placeholder: 'What can I help with?',
    unavailable: 'Not sent. Check your connection and settings in PilotDeck.',
    uncertain: 'Check PilotDeck before sending again.', sent: 'Sent', task: 'Conversation',
    pin: 'Pin progress', unpin: 'Unpin', pinned: 'Pinned', privacy: 'Hide task details', reveal: 'Show task details',
    starting: 'Getting started', analyzing: 'Analyzing', searching: 'Searching the web', browsing: 'Reading web pages',
    reading: 'Reading files', finding: 'Searching files', editing: 'Editing files', writing: 'Writing a file',
    executing: 'Running commands', planning: 'Updating the plan', delegating: 'Coordinating agents',
    compacting: 'Summarizing context', retrying: 'Retrying', image: 'Creating an image', video: 'Creating a video',
    tool: 'Using a tool', steps: 'steps', other: 'more',
  },
  'zh-CN': {
    idle: '随时待命', running: '运行中', approval: '待确认', question: '待回答',
    completed: '完成未读', error: '需要处理', offline: '正在重新连接',
    compose: '新对话 · 通用', activity: '任务动态', empty: '暂时没有任务', close: '关闭',
    mini: '精简模式', expand: '显示 Pico', send: '发送', placeholder: '想让我帮你做什么？',
    unavailable: '未发送，请检查连接、通用工作区和模型设置。',
    uncertain: '发送状态未知，请先在主界面核对。', sent: '已发送', task: '对话',
    pin: '固定关注', unpin: '取消固定', pinned: '已固定', privacy: '隐藏任务详情', reveal: '显示任务详情',
    starting: '正在准备任务', analyzing: '正在分析', searching: '正在搜索网络资料', browsing: '正在阅读网页',
    reading: '正在读取文件', finding: '正在搜索文件', editing: '正在编辑文件', writing: '正在写入文件',
    executing: '正在执行命令', planning: '正在更新计划', delegating: '正在协调子任务',
    compacting: '正在整理上下文', retrying: '正在重试', image: '正在生成图片', video: '正在生成视频',
    tool: '正在调用工具', steps: '步', other: '项',
  },
};
let state, status, pressing, ignoring = false, sending = false;
let blink = false, waving = false, flying = false, glance = 0;
let blinkTimer, sleepTimer, waveTimer, asleep = false;
let lastMode;
const still = () => state.motion === 'on' || (state.motion === 'system' && reduced.matches);
function paint() {
  if (!state || canvas.hidden || state.panel !== 'home') return;
  drawBird(ctx, asleep && status === 'idle' ? 'sleep' : status, { blink, waving, flying, glance });
}
function wake() {
  clearTimeout(sleepTimer);
  if (asleep) { asleep = false; paint(); }
  if (status === 'idle' && !still()) {
    sleepTimer = setTimeout(() => { asleep = true; paint(); }, 90000);
  }
}
function animate() {
  clearTimeout(blinkTimer);
  blink = false;
  glance = 0;
  wake();
  paint();
  if (still() || canvas.hidden || state.panel !== 'home') return;
  const tick = () => {
    blink = !blink;
    if (!blink) glance = Math.round(Math.random() * 4) - 2;
    if (!asleep) paint();
    blinkTimer = setTimeout(tick, blink ? 130 : 3000 + Math.random() * 2400);
  };
  blinkTimer = setTimeout(tick, 3500);
  if (status === 'completed' || status === 'approval' || status === 'question') {
    bounce();
  }
}
function bounce() {
  canvas.animate([{transform:'translateY(0)'},{transform:'translateY(-6px)'},{transform:'translateY(0)'}],
    { duration: 440, easing: 'ease-in-out' });
}
const rows = new Map();
let clock, nextPhaseTimer, lastHeadline;

function updateClocks() {
  clearTimeout(clock);
  const times = document.querySelectorAll('time[data-start]');
  for (const time of times) {
    const elapsed = Math.max(0, Math.floor((Date.now() - Number(time.dataset.start)) / 1000));
    time.textContent = Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
  }
  if (times.length) clock = setTimeout(updateClocks, 1000);
}

function setTime(time, progress) {
  if (progress && state.activity.connected) time.dataset.start = progress.startedAt;
  else { delete time.dataset.start; time.textContent = ''; }
}

function summary(task, t, phase = task.progress?.phase) {
  if (!state.activity.connected) return t.offline;
  if (task.status !== 'running' || !phase) return t[task.status];
  const steps = task.progress.checklist;
  return t[phase] + (steps ? ' · ' + steps.done + '/' + steps.total + ' ' + t.steps : '');
}

// Coalesce noisy tool changes on the desktop. Explicitly opened rows are
// always live. Decisions, new runs and accepted checklist counts bypass this.
function headline(task, t) {
  clearTimeout(nextPhaseTimer);
  const current = task?.progress;
  if (!current || task.status !== 'running') {
    lastHeadline = undefined;
    return task ? summary(task, t) : '';
  }
  const now = Date.now();
  const key = JSON.stringify([task.sessionId, current.startedAt]);
  const concrete = !['starting', 'analyzing'].includes(current.phase);
  if (lastHeadline?.key !== key || lastHeadline.phase === 'starting' ||
      (!lastHeadline.hadAction && concrete) || now >= lastHeadline.until) {
    const hadAction = concrete || (lastHeadline?.key === key && lastHeadline.hadAction);
    lastHeadline = { key, phase: current.phase, until: now + 10000, hadAction };
  } else if (current.phase !== lastHeadline.phase) {
    nextPhaseTimer = setTimeout(() => render(state), lastHeadline.until - now);
  }
  return summary(task, t, lastHeadline.phase);
}

function renderList(tasks, t) {
  const active = new Map(tasks.map(task => [task.sessionId, task]));
  for (const [id, row] of rows) {
    if (!active.has(id)) { row.remove(); rows.delete(id); }
  }
  if (!tasks.length) { list.textContent = state.activity.connected ? t.empty : t.offline; return; }
  if (!rows.size) list.replaceChildren();
  // Keep the same elements and order while the user is choosing a row.
  for (const task of tasks) {
    const id = task.sessionId;
    let row = rows.get(id);
    if (!row) {
      row = find('#task').content.firstElementChild.cloneNode(true);
      row.querySelector('.open').onclick = () => pico.open(id);
      row.querySelector('.pin').onclick = () => pico.pin(id);
      rows.set(id, row);
      list.append(row);
    }
  }
  let index = 0;
  for (const [id, row] of rows) {
    const task = active.get(id);
    index++;
    row.dataset.status = task.status;
    row.querySelector('strong').textContent = task.title || t.task + ' ' + index;
    row.querySelector('span').textContent = summary(task, t);
    setTime(row.querySelector('time'), task.progress);
    const pin = row.querySelector('.pin');
    pin.hidden = task.status !== 'running' || state.privateMode;
    pin.setAttribute('aria-pressed', String(id === state.pin));
    pin.setAttribute('aria-label', pin.title = id === state.pin ? t.unpin : t.pin);
  }
}
function label(selector, value) {
  const node = find(selector);
  node.setAttribute('aria-label', value);
  node.title = value;
}
function render(next) {
  const changedPanel = state?.panel !== next.panel;
  state = next;
  const { activity, language, panel, mini } = state;
  const t = copy[language];
  const home = panel === 'home';
  const tasks = activity.tasks;
  const selected = tasks.find(task => task.sessionId === state.featured);
  const running = tasks.filter(task => task.status === 'running').length;
  status = !activity.connected ? 'offline' : selected?.status || (running ? 'running' : tasks[0]?.status || 'idle');
  document.documentElement.lang = language;
  document.body.classList.toggle('mini', mini);
  document.body.classList.toggle('wayland', state.wayland);
  find('#home').hidden = !home;
  find('#home').dataset.status = status;
  canvas.hidden = mini;
  signal.hidden = mini || status === 'idle';
  find('#panel').hidden = home;
  form.hidden = panel !== 'compose';
  list.hidden = panel !== 'activity' && panel !== 'peek';
  find('#privacy').hidden = list.hidden;
  find('#privacy').setAttribute('aria-pressed', String(state.privateMode));
  label('#privacy', state.privateMode ? t.reveal : t.privacy);
  if (changedPanel) {
    ignoring = false;
    if (panel === 'compose') { feedback.textContent = ''; input.focus(); }
  }
  if (!home) find('header span').textContent = list.hidden ? t.compose : t.activity + ' · ' + tasks.length;
  if (!list.hidden) renderList(tasks, t);
  else { list.replaceChildren(); rows.clear(); }
  const n = tasks.filter(row => row.status === status).length;
  const description = n ? n + (language === 'zh-CN' ? ' 项' : ' · ') + t[status] : t[status];
  const detail = home && !mini && state.detailed && selected;
  const pinned = detail && selected.sessionId === state.pin;
  const phase = headline(detail || null, t);
  signal.classList.toggle('detail', Boolean(detail));
  find('#title').textContent = detail ? (pinned ? t.pinned + ' · ' : '') + (selected.title || t.task) : '';
  find('#phase').textContent = detail ? phase : description;
  find('#more').textContent = detail && tasks.length > 1 ? '+' + (tasks.length - 1) + ' ' + t.other : '';
  const steps = detail && selected.status === 'running' && selected.progress?.checklist;
  const bar = find('progress');
  bar.hidden = !steps;
  if (steps) { bar.max = steps.total; bar.value = steps.done; }
  else { bar.removeAttribute('max'); bar.removeAttribute('value'); }
  setTime(find('#signal time'), detail && selected.progress);
  updateClocks();
  const attention = tasks.filter(row => row.status !== 'running').length;
  badge.hidden = !attention;
  badge.textContent = attention > 99 ? '99+' : attention;
  label('#mini', mini ? t.expand : t.mini);
  label('#compose', t.compose);
  label('#activity', t.activity + ' · ' + description);
  label('#close', t.close);
  input.placeholder = t.placeholder;
  input.setAttribute('aria-label', t.compose);
  find('#send').textContent = t.send;
  updateSend();
  const mode = [panel, mini, status, still()].join('/');
  if (mode !== lastMode) { lastMode = mode; animate(); }
}
function updateSend() {
  find('#send').disabled = sending || !input.value.trim() || !state.activity.connected;
}
form.onsubmit = async event => {
  event.preventDefault();
  if (find('#send').disabled) return;
  input.readOnly = sending = true;
  updateSend();
  const result = await pico.submit(input.value).catch(() => 'uncertain');
  input.readOnly = sending = false;
  feedback.textContent = copy[state.language][result];
  if (result === 'sent') {
    input.value = '';
    if (state.panel === 'compose') pico.panel('home');
  }
  updateSend();
};
input.oninput = updateSend;
input.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
};
document.onkeydown = event => {
  if (event.key === 'Escape' && !event.isComposing && state.panel !== 'home') pico.panel('home');
};
find('#close').onclick = () => pico.panel('home');
find('#privacy').onclick = () => pico.togglePrivacy();
find('#mini').onclick = () => pico.mini();
find('#compose').onclick = () => pico.panel('compose');
find('#activity').onclick = () => pico.panel('activity');
signal.onclick = () => state.detailed && state.featured ? pico.open(state.featured) : pico.panel('activity');
let hoverTimer, leaveTimer;
signal.onpointerenter = () => {
  if (state.activity.tasks.length < 2) return;
  hoverTimer = setTimeout(() => {
    if (state.panel === 'home' && !pressing && signal.matches(':hover')) pico.panel('peek');
  }, 500);
};
signal.onpointerleave = () => clearTimeout(hoverTimer);
document.documentElement.onpointerenter = () => clearTimeout(leaveTimer);
document.documentElement.onpointerleave = () => {
  if (state?.panel === 'peek') leaveTimer = setTimeout(() => {
    if (state.panel === 'peek') pico.panel('home');
  }, 220);
};
function wave() {
  wake();
  if (still()) return;
  clearTimeout(waveTimer);
  waving = true;
  paint();
  bounce();
  waveTimer = setTimeout(() => { waving = false; paint(); }, 850);
}
canvas.onpointerenter = wake;
canvas.onpointerdown = event => {
  if (state.wayland || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  pressing = { x: event.screenX, y: event.screenY };
  wake();
};
canvas.onpointermove = event => {
  if (!pressing) return;
  if (!flying) {
    if (Math.hypot(event.screenX - pressing.x, event.screenY - pressing.y) < 4) return;
    flying = true;
    paint();
    pico.drag('start', pressing.x, pressing.y);
  }
  pico.drag('move', event.screenX, event.screenY);
};
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = event => {
  if (!pressing) return;
  pressing = null;
  if (flying) pico.drag('end', event.screenX, event.screenY);
  else if (event.type === 'pointerup') wave();
  flying = false;
  paint();
};
// Forwarded mouse moves let Chromium take the pointer back over the bird.
document.addEventListener('mousemove', event => {
  if (!state?.forwardsMouse || state.panel !== 'home' || pressing) return;
  const ignore = !event.target.closest('canvas, #tools, #signal');
  if (ignore !== ignoring) pico.ignore(ignoring = ignore);
});
reduced.onchange = () => { if (state) animate(); };
pico.observe(render);
