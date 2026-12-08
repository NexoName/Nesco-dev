'use strict';
/* Nesco v1.1 — vanilla JS. Storage key is unchanged: "nesco-data-v1". */

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const KEY = 'nesco-data-v1';
const RECOVERY_KEY = 'nesco-data-v1-recovery';       // copy of unreadable data (never overwritten)
const PREMIGRATION_KEY = 'nesco-data-v1-premigration'; // copy of your data from before the v1.1 upgrade
const SCHEMA = 2;
const XP_PER_TASK = 10;
const FILTERS = ['all', 'active', 'done'];

/* ---------- ids ---------- */
let lastId = 0;
const uid = () => (lastId = Math.max(Date.now(), lastId + 1));

/* ---------- data load / migration ---------- */
function idFixer() {
  const used = new Set();
  return id => {
    const ok = (typeof id === 'number' && isFinite(id)) || (typeof id === 'string' && id !== '');
    if (ok && !used.has(String(id))) { used.add(String(id)); return id; }
    let n;
    do { n = uid(); } while (used.has(String(n)));
    used.add(String(n));
    return n;
  };
}

function normalize(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = { ...src }; // keep unknown fields untouched
  const fixTaskId = idFixer();
  const fixNoteId = idFixer();
  out.tasks = (Array.isArray(src.tasks) ? src.tasks : [])
    .filter(t => t && typeof t === 'object')
    .map(t => {
      const done = !!t.done;
      // Tasks already completed before XP existed count as "already paid" so they can't be farmed.
      const xpAwarded = typeof t.xpAwarded === 'boolean' ? t.xpAwarded : done;
      return { ...t, id: fixTaskId(t.id), text: String(t.text == null ? '' : t.text), done, xpAwarded };
    });
  out.notes = (Array.isArray(src.notes) ? src.notes : [])
    .filter(n => n && typeof n === 'object')
    .map(n => ({
      ...n,
      id: fixNoteId(n.id),
      title: String(n.title == null ? '' : n.title),
      body: String(n.body == null ? '' : n.body),
      date: typeof n.date === 'string' ? n.date : ''
    }));
  const xp = Number(src.xp);
  out.xp = isFinite(xp) && xp > 0 ? Math.min(Math.floor(xp), 1e9) : 0;
  out.theme = src.theme === 'light' ? 'light' : 'dark';
  out.filter = FILTERS.includes(src.filter) ? src.filter : 'all';
  out.schema = SCHEMA;
  return out;
}

function loadData() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); }
  catch (e) { return { data: normalize(null), problem: 'unavailable', raw: null, parsed: null }; }
  if (raw === null) return { data: normalize(null), problem: null, raw: null, parsed: null };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { data: normalize(parsed), problem: null, raw, parsed };
    }
  } catch (e) { /* fall through */ }
  // Unreadable data: keep a copy before anything can overwrite it.
  try { if (localStorage.getItem(RECOVERY_KEY) === null) localStorage.setItem(RECOVERY_KEY, raw); } catch (e) {}
  return { data: normalize(null), problem: 'damaged', raw, parsed: null };
}

const loaded = loadData();
let data = loaded.data;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
  catch (e) { toast('Could not save. Export your data to keep a copy.'); return false; }
}

/* One-time upgrade of older saved data (only when it was read successfully). */
if (loaded.parsed && loaded.parsed.schema !== SCHEMA) {
  try { if (localStorage.getItem(PREMIGRATION_KEY) === null) localStorage.setItem(PREMIGRATION_KEY, loaded.raw); } catch (e) {}
  save();
}

/* ---------- helpers ---------- */
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2400);
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(d);
}

function levelInfo(xp) {
  let level = 1, rem = xp, need = 100;
  while (rem >= need) { rem -= need; level++; need = 100 + (level - 1) * 25; }
  return { level, rem, need };
}

/* ---------- navigation ---------- */
function go(page) {
  $$('.page').forEach(p => p.classList.toggle('active', p.id === page + 'Page'));
  $$('.nav-item').forEach(b => {
    const on = b.dataset.page === page;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}
$$('.nav-item').forEach(b => b.addEventListener('click', () => go(b.dataset.page)));
$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
$('.brand').addEventListener('click', e => { e.preventDefault(); go('home'); });

/* ---------- rendering ---------- */
function render() {
  const total = data.tasks.length;
  const done = data.tasks.filter(t => t.done).length;
  const pct = total ? Math.round(done / total * 100) : 0;
  $('#progressText').innerHTML = pct + '% <small>completed</small>';
  $('#progressNumber').textContent = pct + '%';
  $('#progressBar').style.width = pct + '%';
  $('#progressRing').style.background = `conic-gradient(var(--accent) ${pct * 3.6}deg,var(--ring-track) 0deg)`;
  $('#doneCount').textContent = done;
  $('#leftCount').textContent = total - done;
  $('#noteCount').textContent = data.notes.length;
  $('#todayLabel').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase();

  const info = levelInfo(data.xp);
  $('#levelText').textContent = 'Level ' + info.level;
  $('#xpTotal').textContent = data.xp;
  $('#xpBar').style.width = Math.round(info.rem / info.need * 100) + '%';
  $('#xpNote').textContent = info.rem + ' / ' + info.need + ' XP to level ' + (info.level + 1);

  renderHomeTasks();
  renderTasks();
  renderNotes();
}

function taskHTML(t) {
  const id = escapeHTML(t.id);
  return `<div class="task-row ${t.done ? 'done' : ''}">` +
    `<button type="button" class="task-check" data-toggle="${id}" aria-pressed="${t.done}" aria-label="${t.done ? 'Mark as not done' : 'Mark as done'}"></button>` +
    `<span class="task-name">${escapeHTML(t.text)}</span>` +
    `<button type="button" class="delete-btn" data-delete-task="${id}" aria-label="Delete task">×</button></div>`;
}

function renderHomeTasks() {
  const list = data.tasks.filter(t => !t.done).slice(0, 3);
  $('#homeTasks').innerHTML = list.length ? list.map(taskHTML).join('') : '<div class="empty">Nothing on your list. Add a task and start small.</div>';
}

function renderTasks() {
  const arr = data.tasks.filter(t => data.filter === 'all' || (data.filter === 'done' ? t.done : !t.done));
  const msg = data.tasks.length ? 'No tasks in this view.' : 'No tasks here yet. Add one above.';
  $('#taskList').innerHTML = arr.length ? arr.map(taskHTML).join('') : `<div class="empty">${msg}</div>`;
}

function renderNotes() {
  $('#notesTotal').textContent = data.notes.length + ' saved';
  $('#notesList').innerHTML = data.notes.length
    ? data.notes.map(n => {
        const d = fmtDate(n.date);
        return `<article class="note-card"><h3>${escapeHTML(n.title)}</h3>${d ? `<span class="note-date">${escapeHTML(d)}</span>` : ''}<p>${escapeHTML(n.body)}</p>` +
          `<button type="button" class="delete-btn" data-delete-note="${escapeHTML(n.id)}" aria-label="Delete note">×</button></article>`;
      }).join('')
    : '<div class="empty" style="grid-column:1/-1">Your notes will live here.</div>';
}

/* ---------- tasks (one delegated listener per list, attached once) ---------- */
function toggleTask(id) {
  const t = data.tasks.find(x => String(x.id) === String(id));
  if (!t) return;
  t.done = !t.done;
  let msg = '';
  if (t.done && !t.xpAwarded) { // XP is paid once per task, ever
    const before = levelInfo(data.xp).level;
    t.xpAwarded = true;
    data.xp += XP_PER_TASK;
    const after = levelInfo(data.xp).level;
    msg = after > before ? 'Level up! You reached level ' + after : 'Task done: +' + XP_PER_TASK + ' XP';
  }
  save();
  render();
  if (msg) toast(msg);
}

function deleteTask(id) {
  data.tasks = data.tasks.filter(x => String(x.id) !== String(id));
  save();
  render();
  toast('Task deleted');
}

function onTaskClick(e) {
  const tg = e.target.closest('[data-toggle]');
  if (tg) { toggleTask(tg.dataset.toggle); return; }
  const del = e.target.closest('[data-delete-task]');
  if (del) deleteTask(del.dataset.deleteTask);
}
$('#homeTasks').addEventListener('click', onTaskClick);
$('#taskList').addEventListener('click', onTaskClick);

$('#taskForm').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('#taskInput').value.trim();
  if (!text) return;
  data.tasks.unshift({ id: uid(), text, done: false, xpAwarded: false });
  $('#taskInput').value = '';
  save();
  render();
  toast('Task added');
});

function syncFilters() {
  $$('.filter').forEach(b => {
    const on = b.dataset.filter === data.filter;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
}
$$('.filter').forEach(b => b.addEventListener('click', () => {
  data.filter = FILTERS.includes(b.dataset.filter) ? b.dataset.filter : 'all';
  save();
  syncFilters();
  renderTasks();
}));

/* ---------- notes ---------- */
$('#noteForm').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('#noteTitle').value.trim();
  const body = $('#noteBody').value.trim();
  if (!title || !body) { toast('Add a title and some text'); return; }
  data.notes.unshift({ id: uid(), title, body, date: new Date().toISOString() });
  $('#noteTitle').value = '';
  $('#noteBody').value = '';
  save();
  render();
  toast('Note saved');
});

$('#notesList').addEventListener('click', e => {
  const del = e.target.closest('[data-delete-note]');
  if (!del) return;
  data.notes = data.notes.filter(n => String(n.id) !== del.dataset.deleteNote);
  save();
  render();
  toast('Note deleted');
});

/* ---------- theme ---------- */
function applyTheme() {
  document.body.classList.toggle('light', data.theme === 'light');
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', data.theme === 'light' ? '#f5f4fa' : '#101116');
}
function toggleTheme() {
  data.theme = data.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  save();
}
$('#themeBtn').addEventListener('click', toggleTheme);
$('#appearanceBtn').addEventListener('click', toggleTheme);

/* ---------- settings ---------- */
$('#exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nesco-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('Backup downloaded');
});

$('#clearBtn').addEventListener('click', () => {
  if (confirm('Delete all Nesco tasks and notes from this device? Your XP and theme are kept. This cannot be undone.')) {
    data.tasks = [];
    data.notes = [];
    save();
    render();
    toast('Local data cleared');
  }
});

/* ---------- focus timer (uses real clock time, so it stays accurate if the tab is throttled) ---------- */
const timer = { total: 1500, left: 1500, state: 'ready', endAt: 0, id: null };
const pad = n => String(n).padStart(2, '0');

function showTimer() {
  $('#timerDisplay').textContent = pad(Math.floor(timer.left / 60)) + ':' + pad(timer.left % 60);
  const progress = timer.total ? timer.left / timer.total : 1;
  $('#timerCircle').style.strokeDashoffset = String(603 * (1 - progress));
}

function setTimerUI() {
  const ui = {
    ready: ['Start focus', 'READY WHEN YOU ARE'],
    running: ['Pause', 'STAY IN THE MOMENT'],
    paused: ['Resume', 'PAUSED'],
    done: ['Start again', 'SESSION COMPLETE']
  }[timer.state];
  $('#timerStart').textContent = ui[0];
  $('#timerStatus').textContent = ui[1];
}

function clearTick() {
  if (timer.id !== null) { clearInterval(timer.id); timer.id = null; }
}

function askNotifyPermission() {
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
}

function notifyDone(msg) {
  toast(msg);
  if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body: msg, icon: 'icons/icon-192.png', tag: 'nesco-timer' };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(r => {
        if (r && r.showNotification) r.showNotification('Nesco', opts);
        else new Notification('Nesco', opts);
      }).catch(() => {});
    } else {
      new Notification('Nesco', opts);
    }
  } catch (e) {}
}

function finishTimer() {
  clearTick();
  timer.state = 'done';
  timer.left = 0;
  showTimer();
  setTimerUI();
  const active = $('.mode.active');
  notifyDone((active ? active.textContent : 'Focus') + ' session complete!');
}

function tick() {
  if (timer.state !== 'running') return;
  const left = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
  if (left !== timer.left) { timer.left = left; showTimer(); }
  if (left <= 0) finishTimer();
}

function resetTimer() {
  clearTick();
  timer.state = 'ready';
  timer.left = timer.total;
  showTimer();
  setTimerUI();
}

function toggleTimer() {
  if (timer.state === 'running') { // pause
    tick();
    if (timer.state !== 'running') return; // it just finished
    clearTick();
    timer.state = 'paused';
    setTimerUI();
    return;
  }
  if (timer.state === 'done' || timer.left <= 0) timer.left = timer.total;
  askNotifyPermission();
  clearTick(); // never allow two intervals
  timer.endAt = Date.now() + timer.left * 1000;
  timer.state = 'running';
  timer.id = setInterval(tick, 250);
  showTimer();
  setTimerUI();
}

$$('.mode').forEach(b => b.addEventListener('click', () => {
  const minutes = Number(b.dataset.minutes);
  if (!(minutes > 0)) return;
  $$('.mode').forEach(x => {
    x.classList.toggle('active', x === b);
    x.setAttribute('aria-pressed', x === b);
  });
  timer.total = minutes * 60;
  resetTimer();
}));
$('#timerStart').addEventListener('click', toggleTimer);
$('#timerReset').addEventListener('click', resetTimer);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

/* ---------- other tabs / windows ---------- */
window.addEventListener('storage', e => {
  if (e.key !== KEY || e.newValue === null) return;
  data = loadData().data;
  applyTheme();
  syncFilters();
  render();
});

/* ---------- start ---------- */
applyTheme();
syncFilters();
render();
resetTimer();
if (loaded.problem === 'damaged') toast('Saved data could not be read. A recovery copy was kept.');

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
    }
                                                       
