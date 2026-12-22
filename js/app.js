/* Hari Katha — keep only the part that moves you.
   Plain JavaScript, no build step. Data lives in the browser (IndexedDB). */
(() => {
'use strict';

/* ========== Helpers ========== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function fmt(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function parseTime(str) {
  str = String(str ?? '').trim().replace(/\s*:\s*/g, ':');
  if (!str) return NaN;
  if (/^\d+(\.\d+)?$/.test(str)) return +str;
  const hms = str.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (hms && (hms[1] || hms[2] || hms[3])) return (+hms[1] || 0) * 3600 + (+hms[2] || 0) * 60 + (+hms[3] || 0);
  const parts = str.split(':').map(Number);
  if (parts.length > 3 || parts.some(n => isNaN(n))) return NaN;
  return parts.reduce((a, p) => a * 60 + p, 0);
}
function parseYouTube(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (/^[\w-]{11}$/.test(raw)) return { id: raw, t: 0 };
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
    id = url.searchParams.get('v');
    if (!id) { const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/); if (m) id = m[1]; }
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const t = parseTime(url.searchParams.get('t') || url.searchParams.get('start') || '');
  return { id, t: isNaN(t) ? 0 : t };
}
const ytThumb = (id, k = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${k}.jpg`;
const thumbOf = c => (c.thumb && c.thumb.startsWith('data:')) ? c.thumb : ytThumb(c.videoId, c.thumb || 'hqdefault');
const clipLen = c => Math.max(0, c.end - c.start);

/* ========== Icons ========== */
const I = {
  home: '<path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  reels: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>',
  watch: '<rect x="2.5" y="5.5" width="19" height="13" rx="3"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z"/>',
  pause: '<path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/>',
  prev: '<path d="M6 5h2.2v14H6zM19 5v14L9.5 12z"/>',
  next: '<path d="M15.8 5H18v14h-2.2zM5 5v14l9.5-7z"/>',
  loop: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  fit: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 12h8"/>',
  fill: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 9V8h2M17 9V8h-2M7 15v1h2M17 15v1h-2"/>',
  rotate: '<rect x="2.5" y="7" width="19" height="11" rx="2.5"/><path d="M15 3.5h-4l1.5-1.5M11 3.5 12.5 5"/>',
  pin: '<path d="M9 4h6l-1 5 3 3H7l3-3zM12 15v5"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.5-4M4 5v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4M20 19v-4h-4"/>'
};
const FILLED = new Set(['play', 'pause', 'prev', 'next']);
const icon = (n, filled) => {
  const f = filled ?? FILLED.has(n);
  return `<svg class="i" viewBox="0 0 24 24" fill="${f ? 'currentColor' : 'none'}" stroke="${f ? 'none' : 'currentColor'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
};

/* ========== Store (IndexedDB, falls back to localStorage) ========== */
const COLORS = ['#9B2C8F', '#C9A24E', '#2F7D62', '#2A8A8A', '#3B5BA5', '#8F7BC4', '#B5527A', '#B86B3A'];
// colours from the first version -> plum palette, so saved folders update too
const OLD_COLORS = { '#FF8A3D': '#9B2C8F', '#E3B35C': '#C9A24E', '#6FAE7F': '#2F7D62', '#4FB8B0': '#2A8A8A', '#4C8FD6': '#3B5BA5', '#9C86E0': '#8F7BC4', '#E0789B': '#B5527A', '#D86A4A': '#B86B3A' };
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const DEFAULT = () => ({
  v: 1,
  clips: [],
  tomb: {},
  folders: [
    ['katha', 'Katha', '#9B2C8F'], ['kirtan', 'Kirtan', '#C9A24E'],
    ['podcasts', 'Podcasts', '#3B5BA5'], ['memes', 'Memes', '#B5527A']
  ].map(([id, name, color], i) => ({ id, name, color, pinned: false, order: i, createdAt: 0 })),
  settings: { theme: 'dark', speed: 1, autoplay: true, fit: 'fill', loopReels: true, loopWatch: false, muted: false }
});
let S = DEFAULT();

const Store = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('no idb'));
      const r = indexedDB.open('harikatha', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  get(k) {
    return new Promise((res, rej) => {
      const q = this.db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  },
  set(k, v) {
    return new Promise((res, rej) => {
      const tx = this.db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
};
function merge(s) {
  const d = DEFAULT();
  if (Array.isArray(s.folders)) s.folders.forEach(f => { if (OLD_COLORS[f.color]) f.color = OLD_COLORS[f.color]; });
  return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) }, folders: Array.isArray(s.folders) ? s.folders : d.folders, clips: Array.isArray(s.clips) ? s.clips : [] };
}
async function loadState() {
  try { await Store.open(); const s = await Store.get('state'); if (s) S = merge(s); }
  catch { try { const s = JSON.parse(localStorage.getItem('harikatha') || 'null'); if (s) S = merge(s); } catch {} }
}
let saveTimer;
function save() {
  stamp();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persistNow, 120);
  if (Sync.enabled()) Sync.later();
}
async function persistNow() {
  try {
    if (Store.db) await Store.set('state', JSON.parse(JSON.stringify(S)));
    else localStorage.setItem('harikatha', JSON.stringify(S));
  } catch { toast('Could not save. Browser storage may be full.'); }
}

/* ========== Sync across devices ==========
   Your clips and folders are copied to a hidden app-data file in YOUR Google Drive
   (only this app can see it). Every device signed in with the same Google account
   merges with that file: nothing is lost, newest edit wins, deletions are remembered. */
const sigs = new Map();
const sigOf = it => { const { updatedAt, ...rest } = it; return JSON.stringify(rest); };
function initSigs() {
  sigs.clear();
  S.clips.forEach(c => sigs.set('c' + c.id, sigOf(c)));
  S.folders.forEach(f => sigs.set('f' + f.id, sigOf(f)));
}
function stamp() {
  const now = Date.now(), seen = new Set();
  S.tomb = S.tomb || {};
  [['c', S.clips], ['f', S.folders]].forEach(([k, arr]) => arr.forEach(it => {
    const key = k + it.id; seen.add(key);
    const sig = sigOf(it);
    if (sigs.get(key) !== sig) { sigs.set(key, sig); it.updatedAt = now; }
  }));
  for (const key of [...sigs.keys()]) if (!seen.has(key)) { sigs.delete(key); S.tomb[key] = now; }
}
const stampOf = it => it.updatedAt || it.createdAt || 0;
const byId = (x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
const coreOf = st => ({
  clips: [...(st.clips || [])].sort(byId),
  folders: [...(st.folders || [])].sort(byId),
  tomb: Object.fromEntries(Object.entries(st.tomb || {}).sort())
});
function mergeSync(a, b) {
  const tomb = { ...(b.tomb || {}) };
  for (const [k, v] of Object.entries(a.tomb || {})) tomb[k] = Math.max(tomb[k] || 0, v);
  const cutoff = Date.now() - 90 * 864e5;
  for (const k of Object.keys(tomb)) if (tomb[k] < cutoff) delete tomb[k];
  const pick = (kind, x, y) => {
    const m = new Map();
    [...(x || []), ...(y || [])].forEach(it => { const c = m.get(it.id); if (!c || stampOf(it) > stampOf(c)) m.set(it.id, it); });
    return [...m.values()].filter(it => { const t = tomb[kind + it.id]; return !(t && t >= stampOf(it)); }).sort(byId);
  };
  return { clips: pick('c', a.clips, b.clips), folders: pick('f', a.folders, b.folders), tomb: Object.fromEntries(Object.entries(tomb).sort()) };
}
async function driveReq(token, path, opts = {}) {
  const r = await fetch('https://www.googleapis.com' + path, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (r.ok) return r;
  const j = await r.json().catch(() => ({}));
  const msg = j?.error?.message || `Google Drive error ${r.status}`;
  const e = new Error(r.status === 401 ? 'Google sign-in expired' : /not been used|disabled/i.test(msg) ? 'Google Drive is switched off for this app’s project' : r.status === 403 ? 'Google did not allow Drive access. Turn sync off, then on, and tick the Drive box' : msg);
  e.status = r.status; if (r.status === 401) G.token = null;
  throw e;
}
function afterSync() {
  renderSideFolders();
  const { parts } = parseHash();
  if ((!parts[0] || parts[0] === 'folder') && !$('#modal').open) route();
}
const Sync = {
  fileId: null, busy: false, again: false, needs: false, armed: false, status: 'off', msg: '', last: 0, timer: null, onChange: null,
  enabled: () => localStorage.getItem('hk_sync') === '1',
  hasToken: () => !!(G.token && Date.now() < G.expires - 60000),
  set(st, msg = '') { this.status = st; this.msg = msg; if (this.onChange) this.onChange(); updateSyncBtns(); },
  later() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run('quiet'), 4000); },
  arm() {
    if (this.armed) return; this.armed = true;
    document.addEventListener('click', () => { this.armed = false; if (this.enabled() && !this.hasToken()) this.run('ask'); }, { once: true, capture: true });
  },
  async pull(token) {
    if (!this.fileId) {
      const r = await driveReq(token, `/drive/v3/files?spaces=appDataFolder&pageSize=1&fields=files(id)&q=${encodeURIComponent("name='hari-katha-sync.json'")}`);
      this.fileId = (await r.json()).files?.[0]?.id || null;
    }
    if (!this.fileId) return null;
    const r = await driveReq(token, `/drive/v3/files/${this.fileId}?alt=media`);
    let j; try { j = JSON.parse(await r.text()); } catch { throw new Error('The sync file could not be read, so nothing was changed'); }
    if (!j || !Array.isArray(j.clips) || !Array.isArray(j.folders)) throw new Error('The sync file looks wrong, so nothing was changed');
    return j;
  },
  async push(token, data) {
    const body = JSON.stringify({ v: 1, at: Date.now(), ...data });
    if (this.fileId) { await driveReq(token, `/upload/drive/v3/files/${this.fileId}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }); return; }
    const b = 'hk' + uid();
    const multi = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: 'hari-katha-sync.json', parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
    const r = await driveReq(token, '/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: multi });
    this.fileId = (await r.json()).id;
  },
  async run(mode = 'quiet') {
    if (!this.enabled()) return;
    if (this.busy) { this.again = true; return; }
    if (mode === 'quiet' && this.needs && !this.hasToken()) { this.set('needs', 'Tap anywhere to reconnect'); this.arm(); return; }
    this.busy = true; this.set('syncing', 'Syncing…');
    try {
      let token;
      try { token = await googleToken(mode); }
      catch { this.needs = true; this.set('needs', 'Tap anywhere to reconnect'); this.arm(); return; }
      this.needs = false;
      stamp();
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const remote = await this.pull(token);
          const local = coreOf(S);
          const merged = remote ? mergeSync(local, remote) : local;
          if (JSON.stringify(merged) !== JSON.stringify(local)) {
            S.clips = merged.clips; S.folders = merged.folders; S.tomb = merged.tomb;
            initSigs(); await persistNow(); afterSync();
          }
          if (!remote || JSON.stringify(coreOf(remote)) !== JSON.stringify(merged)) await this.push(token, merged);
          break;
        } catch (e) { if (e.status === 404 && attempt === 0) { this.fileId = null; continue; } throw e; }
      }
      this.last = Date.now();
      this.set('ok', `Up to date · ${new Date(this.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch (e) {
      if (e.status === 401) { this.needs = true; this.set('needs', 'Tap anywhere to reconnect'); this.arm(); }
      else this.set('error', e.message || 'Sync failed');
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.later(); }
    }
  },
  async enable() {
    localStorage.setItem('hk_sync', '1'); this.needs = false;
    await this.run('ask');
    if (this.status === 'needs') { localStorage.removeItem('hk_sync'); this.set('off'); toast('Sync was not turned on'); }
    else if (this.status === 'ok') toast('Sync is on. Open Hari Katha on your other devices and turn it on there too.');
  },
  disable() { localStorage.removeItem('hk_sync'); this.needs = false; this.set('off'); toast('Sync is off on this device'); }
};

function updateSyncBtns() {
  const on = Sync.enabled();
  const state = !on ? 'off' : Sync.status === 'off' ? 'idle' : Sync.status;
  const tip = !on ? 'Sync across devices: off. Tap to sign in once and turn it on.'
    : state === 'syncing' ? 'Syncing…' : state === 'ok' ? `Synced. ${Sync.msg.replace('Up to date · ', 'Last: ')}` : state === 'needs' ? 'Sync paused. Tap to reconnect.' : state === 'error' ? `Sync problem: ${Sync.msg}` : 'Sync is on';
  $$('[data-act="sync"]').forEach(b => { b.dataset.state = state; b.title = tip; b.setAttribute('aria-label', tip); });
}
function syncButton() {
  if (!CFG.googleClientId) return toast('Sync needs the Google Client ID in js/config.js');
  if (!Sync.enabled()) return Sync.enable();
  Sync.run('ask').then(() => toast(Sync.status === 'ok' ? 'Synced with your Google account' : Sync.msg || 'Sync is busy, try again in a moment'));
}
function askSync() {
  if (Sync.enabled() || !CFG.googleClientId || localStorage.getItem('hk_sync_asked') || $('#modal').open) return;
  openModal(`<h2>Keep your clips on all your devices</h2>
    <p style="margin:0;color:var(--muted)">Sign in with Google once on this device and your clips and folders follow you between your laptop and phone. They are stored in a private spot in your own Google Drive that only Hari Katha can open.</p>
    <p style="margin:0;color:var(--muted);font-size:13.5px">Google may say the app is not verified. That is expected: tap Advanced, then Go to Hari Katha.</p>
    <div class="modal-foot"><button type="button" class="btn" id="sy-no">Not now</button><button type="button" class="btn btn-primary" id="sy-yes">${icon('sync')}Sign in and sync</button></div>`, (m, close) => {
    $('#sy-no', m).onclick = () => { localStorage.setItem('hk_sync_asked', '1'); close(); toast('You can turn sync on any time with the sync button'); };
    $('#sy-yes', m).onclick = () => { localStorage.setItem('hk_sync_asked', '1'); close(); Sync.enable(); };
  });
}

/* ========== Install as an app ========== */
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function showInstall(on) { $$('[data-act="install"]').forEach(b => { b.style.display = on ? '' : 'none'; }); }
async function promptInstall() {
  if (!installEvt) return;
  const e = installEvt; installEvt = null; showInstall(false);
  e.prompt(); await e.userChoice.catch(() => {});
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); installEvt = e; showInstall(true);
  toast('Install Hari Katha as an app on this device', [{ label: 'Install', fn: promptInstall }]);
});
window.addEventListener('appinstalled', () => { installEvt = null; showInstall(false); toast('Hari Katha is installed'); });

const folderById = id => S.folders.find(f => f.id === id);
const clipById = id => S.clips.find(c => c.id === id);
const sortedFolders = () => [...S.folders].sort((a, b) => (b.pinned - a.pinned) || (a.order - b.order));
const newest = arr => [...arr].sort((a, b) => b.createdAt - a.createdAt);
function clipsIn(fid) {
  if (!fid || fid === 'all') return newest(S.clips);
  if (fid === 'liked') return newest(S.clips.filter(c => c.liked));
  return newest(S.clips.filter(c => c.folderIds.includes(fid)));
}
function folderMeta(fid) {
  if (fid === 'liked') return { id: 'liked', name: 'Liked', color: '#B5527A', special: true };
  if (!fid || fid === 'all') return { id: 'all', name: 'All clips', color: '#B5A3B1', special: true };
  return folderById(fid);
}
const firstFolder = c => folderById(c.folderIds[0]);

/* ========== Small UI parts ========== */
function toast(msg, actions = []) {
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span>${esc(msg)}</span>${actions.map((a, i) => `<button type="button" data-i="${i}">${esc(a.label)}</button>`).join('')}`;
  box.appendChild(t);
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 350); };
  t.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; actions[+b.dataset.i].fn(); kill(); });
  setTimeout(kill, actions.length ? 6000 : 3200);
  while (box.children.length > 3) box.firstChild.remove();
}

const modalEl = () => $('#modal');
function openModal(html, mount) {
  const m = modalEl();
  m.innerHTML = `<div class="modal-in">${html}</div>`;
  const close = () => { if (m.open) m.close(); };
  m.onclick = e => { if (e.target === m) close(); };
  m.showModal();
  mount && mount(m, close);
  return close;
}
function confirmBox(text, ok = 'Delete') {
  return new Promise(res => {
    let answered = false;
    openModal(`<h2>Are you sure?</h2><p style="margin:0;color:var(--muted)">${esc(text)}</p><div class="modal-foot"><button class="btn" data-x="no">Cancel</button><button class="btn btn-primary" data-x="yes">${esc(ok)}</button></div>`, (m, close) => {
      m.querySelector('[data-x="no"]').onclick = () => { answered = true; res(false); close(); };
      m.querySelector('[data-x="yes"]').onclick = () => { answered = true; res(true); close(); };
      m.addEventListener('close', () => { if (!answered) res(false); }, { once: true });
    });
  });
}

const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -6% 0px' });
function reveal(root) { $$('.reveal', root).forEach((el, i) => { el.style.setProperty('--d', `${(i % 6) * 0.06}s`); io.observe(el); }); }

function resizeImage(file, max = 960) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Not an image')); };
    img.src = url;
  });
}
function pickImage() {
  return new Promise(res => {
    const inp = $('#file-input');
    inp.value = '';
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return res(null); try { res(await resizeImage(f)); } catch { toast('That file is not an image'); res(null); } };
    inp.click();
  });
}

/* ========== YouTube player ========== */
let ytPromise = null;
function loadYT() {
  if (ytPromise) return ytPromise;
  ytPromise = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { ytPromise = null; rej(new Error('YouTube could not load')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.YT && window.YT.Player)) { ytPromise = null; rej(new Error('YouTube took too long to load')); } }, 20000);
  });
  return ytPromise;
}
function createPlayer(el, o) {
  return loadYT().then(YT => new Promise(res => {
    const vars = { start: Math.floor(o.start || 0), controls: o.controls ?? 0, autoplay: o.autoplay ?? 1, mute: o.mute ? 1 : 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, disablekb: 1, fs: 0, cc_load_policy: 0 };
    if (location.origin && location.origin !== 'null') vars.origin = location.origin;
    new YT.Player(el, {
      videoId: o.videoId, width: '100%', height: '100%', playerVars: vars,
      events: {
        onReady: e => res(e.target),
        onStateChange: e => o.onState && o.onState(e.data, e.target),
        onError: e => o.onError && o.onError(e.data)
      }
    });
  }));
}
function ytErrorText(code) {
  if (code === 101 || code === 150) return 'The owner of this video does not allow it to play outside YouTube.';
  if (code === 100) return 'This video was removed or made private.';
  if (code === 2) return 'That link does not point to a valid video.';
  if (code === 153) return 'YouTube needs Hari Katha to run from a web address. Start it with a local server (see README).';
  return 'This video could not play here.';
}
const safe = fn => { try { return fn(); } catch { return undefined; } };

/* ========== Page lifecycle ========== */
let leaving = [];
const onLeave = fn => leaving.push(fn);
function runLeave() { leaving.forEach(fn => { try { fn(); } catch {} }); leaving = []; }

/* ========== Shell ========== */
function applyTheme() {
  document.documentElement.dataset.theme = S.settings.theme;
  $('meta[name="theme-color"]').setAttribute('content', S.settings.theme === 'light' ? '#FAF6F9' : '#0D070C');
  $$('[data-act="theme"]').forEach(b => { b.innerHTML = icon(S.settings.theme === 'light' ? 'moon' : 'sun'); });
  $$('[data-act="settings"]').forEach(b => { b.innerHTML = icon('sliders'); });
}
function renderShell() {
  const nav = [['#/', 'home', 'Home'], ['#/reels', 'reels', 'Reels'], ['#/new', 'scissors', 'New clip'], ['#/upload', 'upload', 'Upload video'], ['#/folder/liked', 'heart', 'Liked'], ['#/folder/all', 'grid', 'All clips']];
  $('#side-nav').innerHTML = nav.map(([h, ic, t]) => `<a class="side-link" href="${h}">${icon(ic)}<span>${t}</span></a>`).join('');
  $('#tabbar').innerHTML = `
    <a class="tab" href="#/">${icon('home')}<span>Home</span></a>
    <a class="tab" href="#/reels">${icon('reels')}<span>Reels</span></a>
    <a class="tab tab-new" href="#/new" aria-label="New clip">${icon('plus')}</a>
    <a class="tab" href="#/folder/liked">${icon('heart')}<span>Liked</span></a>
    <a class="tab" href="#/folder/all">${icon('grid')}<span>All</span></a>`;
  applyTheme();
  $$('[data-act="install"]').forEach(b => { b.innerHTML = icon('download'); });
  $$('[data-act="sync"]').forEach(b => { b.innerHTML = icon('sync'); });
  updateSyncBtns();
  showInstall(!!installEvt);
  renderSideFolders();
}
function renderSideFolders() {
  $('#side-folders').innerHTML = sortedFolders().map(f => {
    const n = S.clips.filter(c => c.folderIds.includes(f.id)).length;
    return `<a class="side-link" href="#/folder/${f.id}"><span class="dot" style="--c:${f.color}"></span><span>${esc(f.name)}</span>${f.pinned ? `<span style="color:var(--muted);display:flex">${icon('pin')}</span>` : ''}<span class="side-count">${n}</span></a>`;
  }).join('');
  setActive();
}
function setActive() {
  const h = location.hash || '#/';
  $$('.side-link, .tab').forEach(a => {
    const href = a.getAttribute('href');
    const on = href === '#/' ? (h === '#/' || h === '#' || h === '') : h.split('?')[0] === href || (href === '#/reels' && h.startsWith('#/reels'));
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'theme') { S.settings.theme = S.settings.theme === 'light' ? 'dark' : 'light'; applyTheme(); save(); }
  if (act === 'settings') settingsModal();
  if (act === 'install') promptInstall();
  if (act === 'sync') syncButton();
  if (act === 'new-folder') folderModal(null, () => route());
});
window.addEventListener('scroll', () => $('#topbar').classList.toggle('scrolled', scrollY > 8), { passive: true });

/* ========== Router ========== */
function parseHash() {
  const h = location.hash.slice(1) || '/';
  const cut = h.indexOf('?');
  const path = cut < 0 ? h : h.slice(0, cut), qs = cut < 0 ? '' : h.slice(cut + 1);
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || '') };
}
function route() {
  runLeave();
  document.body.classList.remove('immersive');
  if (document.fullscreenElement) safe(() => document.exitFullscreen());
  const { parts, q } = parseHash();
  const view = $('#view');
  view.innerHTML = '';
  const [a, b] = parts;
  if (!a) Home(view);
  else if (a === 'new') Editor(view, q);
  else if (a === 'folder') FolderPage(view, b);
  else if (a === 'watch') Watch(view, b, q);
  else if (a === 'reels') Reels(view, b, q);
  else if (a === 'upload') Upload(view, q);
  else Home(view);
  setActive();
  reveal(view);
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', route);
const go = h => { if (location.hash === h) route(); else location.hash = h; };

function notFound(view, what = 'clip') {
  view.innerHTML = `<div class="empty" style="margin-top:40px"><h3>This ${what} is gone</h3><p>It may have been deleted.</p><a class="btn btn-primary" href="#/">Back to Home</a></div>`;
}

/* ========== Shared cards ========== */
function folderNames(c) { return c.folderIds.map(id => folderById(id)).filter(Boolean).map(f => f.name); }
function clipCard(c, ctx) {
  const f = firstFolder(c);
  return `<a class="card reveal" href="#/watch/${c.id}${ctx ? `?f=${ctx}` : ''}">
    <div class="card-media"><img src="${esc(thumbOf(c))}" alt="" loading="lazy">
      <span class="play">${icon('play')}</span>
      <span class="badge mono">${fmt(clipLen(c))}</span>
      ${c.liked ? `<span class="badge badge-l" aria-label="Liked">${icon('heart', true).replace('class="i"', 'class="i" style="width:13px;height:13px;color:#E4A9DA"')}</span>` : ''}
    </div>
    <div class="card-title">${esc(c.title)}</div>
    <div class="card-meta">${f ? `<span class="dot" style="--c:${f.color}"></span><span>${esc(f.name)}</span><span aria-hidden="true">·</span>` : ''}<span class="mono">${fmt(c.start)}–${fmt(c.end)}</span>${c.plays ? `<span aria-hidden="true">·</span><span>${plural(c.plays, 'play')}</span>` : ''}</div>
  </a>`;
}
function folderCard(f) {
  const list = clipsIn(f.id);
  const covers = list.slice(0, 2).reverse().map(c => `<div style="background-image:url('${esc(thumbOf(c))}')"></div>`).join('') || '<div></div><div></div>';
  return `<a class="folder reveal" href="#/folder/${f.id}" style="--c:${f.color}">
    <div class="folder-stack" aria-hidden="true">${covers}</div>
    <span class="folder-count">${plural(list.length, 'clip')}${f.pinned ? ' · pinned' : ''}</span>
    <span class="folder-name">${esc(f.name)}</span></a>`;
}
function clipGrid(host, list, ctx) {
  host.innerHTML = `
    <div class="toolbar" style="margin-bottom:18px">
      <div class="search">${icon('search')}<label class="sr-only" for="q">Search clips</label><input class="input" id="q" type="search" placeholder="Search titles, tags, notes" autocomplete="off"></div>
      <label class="sr-only" for="sort">Sort clips</label>
      <select class="select" id="sort"><option value="new">Newest</option><option value="old">Oldest</option><option value="long">Longest</option><option value="short">Shortest</option><option value="plays">Most watched</option></select>
    </div>
    <div class="grid" id="clip-grid"></div>`;
  const grid = $('#clip-grid', host), qIn = $('#q', host), sortIn = $('#sort', host);
  const draw = () => {
    const q = qIn.value.trim().toLowerCase();
    let arr = list.filter(c => !q || [c.title, c.sourceTitle, c.note, c.caption, ...(c.tags || []), ...folderNames(c)].join(' ').toLowerCase().includes(q));
    const by = { new: (a, b) => b.createdAt - a.createdAt, old: (a, b) => a.createdAt - b.createdAt, long: (a, b) => clipLen(b) - clipLen(a), short: (a, b) => clipLen(a) - clipLen(b), plays: (a, b) => (b.plays || 0) - (a.plays || 0) }[sortIn.value];
    arr = arr.sort(by);
    grid.innerHTML = arr.length ? arr.map(c => clipCard(c, ctx)).join('') : `<div class="empty" style="grid-column:1/-1"><h3>No match</h3><p>Nothing matches “${esc(qIn.value)}”.</p></div>`;
    reveal(grid);
  };
  qIn.addEventListener('input', draw);
  sortIn.addEventListener('change', draw);
  draw();
}

/* ========== Home ========== */
function words(text, startIdx = 0) {
  return text.split(' ').map((w, i) => `<span class="w" style="animation-delay:${(startIdx + i) * 0.07 + 0.1}s">${esc(w)}</span>`).join(' ');
}
function mandala() {
  const petals = (n, cy, rx, ry, op) => Array.from({ length: n }, (_, i) => `<ellipse cx="200" cy="${cy}" rx="${rx}" ry="${ry}" opacity="${op}" transform="rotate(${(360 / n) * i} 200 200)"/>`).join('');
  const dots = (n, r) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return `<circle cx="${(200 + Math.cos(a) * r).toFixed(1)}" cy="${(200 + Math.sin(a) * r).toFixed(1)}" r="2.2" fill="currentColor" stroke="none"/>`; }).join('');
  return `<svg class="mandala" viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-width=".7" aria-hidden="true">
    <g class="r1"><circle cx="200" cy="200" r="194" stroke-dasharray="1.5 6"/>${petals(32, 34, 8, 30, .55)}</g>
    <g class="r2"><circle cx="200" cy="200" r="146"/>${petals(16, 84, 16, 44, .8)}${dots(16, 150)}</g>
    <g class="r3"><circle cx="200" cy="200" r="76" stroke-dasharray="3 5"/>${petals(8, 150, 12, 26, 1)}<circle cx="200" cy="200" r="20"/></g>
  </svg>`;
}
function throwbackClip() {
  if (S.clips.length < 3) return null;
  const day = Math.floor(Date.now() / 864e5);
  const old = [...S.clips].sort((a, b) => a.createdAt - b.createdAt);
  return old[day % old.length];
}
function Home(view) {
  const total = S.clips.length;
  const tb = throwbackClip();
  view.innerHTML = `
  <section class="hero">
    ${mandala()}
    <div class="hero-kicker">हरि कथा</div>
    <h1>${words('Keep only the part that')} <em>${words('moves you.', 5)}</em></h1>
    <p>Paste a YouTube link, mark the minutes you love, and keep them here as your own clip: titled, sorted and ready to replay.</p>
    <form class="paste" id="paste-form" novalidate>
      ${icon('link')}
      <label for="paste-in" class="sr-only">YouTube link</label>
      <input id="paste-in" type="url" inputmode="url" placeholder="Paste a YouTube link" autocomplete="off">
      <button class="btn btn-primary" type="submit">${icon('scissors')}<span class="hide-sm">Clip it</span></button>
    </form>
    <a class="hero-alt" href="#/upload">${icon('upload')}<span>Or trim a video from your device and keep it on your YouTube channel</span></a>
    <div class="hero-steps"><span><b>1</b>Paste a link</span><span><b>2</b>Mark start and end</span><span><b>3</b>Title it, file it, replay it</span></div>
  </section>
  ${tb ? `<section class="section"><div class="throwback reveal">
      <a class="throwback-media" href="#/watch/${tb.id}" style="background-image:url('${esc(thumbOf(tb))}')" aria-label="Watch ${esc(tb.title)}"><span class="badge mono">${fmt(clipLen(tb))}</span></a>
      <div class="throwback-body"><span class="kick">${icon('sparkle').replace('class="i"', 'class="i" style="width:14px;height:14px;vertical-align:-2px"')} Today's throwback</span><h3>${esc(tb.title)}</h3>
      <span style="color:var(--muted);font-size:14px">Saved ${new Date(tb.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} · ${fmt(clipLen(tb))}</span>
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><a class="btn btn-sm btn-primary" href="#/watch/${tb.id}">${icon('play')}Watch</a><a class="btn btn-sm" href="#/reels/all?c=${tb.id}">${icon('reels')}Reels</a></div></div>
    </div></section>` : ''}
  <section class="section">
    <div class="section-head"><div><h2>Folders</h2><div class="sub">${plural(S.folders.length, 'folder')} · ${plural(total, 'clip')}</div></div>
      <button class="btn btn-sm" data-act="new-folder" type="button">${icon('plus')}New folder</button></div>
    <div class="folders">${sortedFolders().map(folderCard).join('')}
      <button class="folder folder-new reveal" data-act="new-folder" type="button">${icon('plus')}<span>New folder</span></button></div>
  </section>
  <section class="section">
    <div class="section-head"><div><h2>Your clips</h2><div class="sub">Everything you have kept</div></div>
      ${total ? `<a class="btn btn-sm" href="#/reels">${icon('reels')}Play as reels</a>` : ''}</div>
    <div id="home-clips">${total ? '' : `<div class="empty reveal"><h3>Nothing kept yet</h3><p style="max-width:44ch;margin:0">Paste a link above to make your first clip. Take a long katha or podcast and keep just the minutes you come back to.</p></div>`}</div>
  </section>`;

  const form = $('#paste-form'), inp = $('#paste-in');
  const submit = () => {
    const p = parseYouTube(inp.value);
    if (!p) { toast('That does not look like a YouTube link'); inp.focus(); return; }
    go(`#/new?v=${encodeURIComponent(inp.value.trim())}`);
  };
  form.addEventListener('submit', e => { e.preventDefault(); submit(); });
  inp.addEventListener('paste', () => setTimeout(() => { if (parseYouTube(inp.value)) submit(); }, 60));
  if (total) clipGrid($('#home-clips'), S.clips, null);
}

/* ========== Editor: new clip / edit clip ========== */
function Editor(view, q) {
  const editId = q.get('edit');
  const editing = editId ? clipById(editId) : null;
  if (editId && !editing) return notFound(view);
  const parsed = editing ? { id: editing.videoId, t: editing.start } : parseYouTube(q.get('v') || '');

  const E = {
    videoId: null, duration: 0, start: 0, end: 0, title: editing?.title || '', sourceTitle: editing?.sourceTitle || '',
    thumb: editing?.thumb || 'hqdefault', folderIds: new Set(editing?.folderIds || []),
    player: null, ready: false, zoom: false, previewing: false, loopPv: false, timer: null, token: 0
  };
  if (!editing && q.get('f') && folderById(q.get('f'))) E.folderIds.add(q.get('f'));

  view.innerHTML = `
  <div class="page-head">
    <a class="icon-btn" href="${editing ? `#/watch/${editing.id}` : '#/'}" aria-label="Back">${icon('back')}</a>
    <div><h1>${editing ? 'Edit clip' : 'New clip'}</h1><div class="sub">${editing ? 'Change the part, title, thumbnail or folders' : 'Mark the part you want to keep'}</div></div>
  </div>
  <div class="editor">
    <div class="editor-main">
      <form class="paste" id="ed-link" style="max-width:none;margin-bottom:16px;background:var(--surface)" novalidate>
        ${icon('link')}<label for="ed-url" class="sr-only">YouTube link</label>
        <input id="ed-url" type="url" inputmode="url" placeholder="Paste a YouTube link" autocomplete="off" value="${esc(editing ? `https://youtu.be/${editing.videoId}` : (q.get('v') || ''))}">
        <button class="btn btn-primary" type="submit">Load</button>
      </form>
      <div class="player-box" id="ed-box"><div class="player-empty">${icon('watch')}<span>Your video will appear here</span></div></div>
      <div class="src-title" id="ed-src" hidden><strong id="ed-src-title"></strong><span id="ed-src-dur" class="mono"></span></div>
      <div class="trim-wrap" id="ed-trim" hidden>
        <div class="trim-top"><h3>Mark your part</h3>
          <button type="button" class="btn btn-sm btn-ghost" id="zoom-btn" aria-pressed="false">${icon('search')}<span>Zoom in</span></button></div>
        <div class="trim" id="trim">
          <div class="trim-track" id="trim-track"></div>
          <div class="trim-shade l" id="sh-l"></div><div class="trim-shade r" id="sh-r"></div>
          <div class="trim-sel" id="trim-sel">
            <button type="button" class="trim-h s" id="h-s" aria-label="Start handle. Arrow keys move it one second."></button>
            <button type="button" class="trim-h e" id="h-e" aria-label="End handle. Arrow keys move it one second."></button>
          </div>
          <div class="trim-head" id="trim-head"></div>
        </div>
        <div class="trim-scale mono"><span id="sc-a"></span><span id="sc-m"></span><span id="sc-b"></span></div>
        <div class="times">
          <div class="time-box"><label for="t-s">Start</label><input id="t-s" inputmode="text" placeholder="0:00" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
            <div class="nudges"><button type="button" class="nudge" data-n="s,-1">−1s</button><button type="button" class="nudge" data-n="s,1">+1s</button><button type="button" class="nudge" data-n="s,now">Now</button></div></div>
          <div class="time-box"><label for="t-e">End</label><input id="t-e" inputmode="text" placeholder="0:00" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
            <div class="nudges"><button type="button" class="nudge" data-n="e,-1">−1s</button><button type="button" class="nudge" data-n="e,1">+1s</button><button type="button" class="nudge" data-n="e,now">Now</button></div></div>
          <div class="time-box len"><span>Length</span><strong id="t-l">0:00</strong></div>
        </div>
        <p class="time-hint">Or type the exact times: <b>m:ss</b> or <b>h:mm:ss</b> (for example 1:05 or 1:02:30), then press Enter. Start and End are cut exactly as typed.</p>
        <div class="trim-actions">
          <button type="button" class="btn btn-sm" id="pv-btn">${icon('play')}<span>Preview part</span></button>
          <button type="button" class="btn btn-sm btn-ghost" id="pv-loop" aria-pressed="false">${icon('loop')}<span>Loop preview</span></button>
        </div>
      </div>
    </div>
    <aside class="editor-side">
      <div class="panel">
        <div class="field"><span class="label">Thumbnail</span>
          <div class="thumb-preview" id="th-prev"><div class="cap-overlay" id="th-cap"></div><span class="badge mono" id="th-len"></span></div>
          <div class="thumbs" id="thumbs"></div></div>
        <div class="field"><label class="label" for="f-title">Title</label><input class="input" id="f-title" maxlength="120" placeholder="Name this clip" value="${esc(E.title)}"></div>
        <div class="field"><span class="label">Folders</span><div class="chips" id="f-folders"></div></div>
        <div class="field"><label class="label" for="f-tags">Tags</label><input class="input" id="f-tags" placeholder="motivation, morning" value="${esc((editing?.tags || []).join(', '))}"></div>
        <div class="field"><label class="label" for="f-cap">Text on clip</label><input class="input" id="f-cap" maxlength="80" placeholder="Optional words shown over the video" value="${esc(editing?.caption || '')}"></div>
        <div class="field"><label class="label" for="f-note">Note</label><textarea class="textarea" id="f-note" placeholder="Why you kept this">${esc(editing?.note || '')}</textarea></div>
        <button class="btn btn-primary" id="save-btn" type="button" style="height:54px">${icon('check')}<span>${editing ? 'Save changes' : 'Save clip'}</span></button>
      </div>
    </aside>
  </div>`;

  const box = $('#ed-box'), trim = $('#trim'), track = $('#trim-track'), sel = $('#trim-sel'), head = $('#trim-head');
  const tS = $('#t-s'), tE = $('#t-e');

  /* --- thumbnails, folders, caption --- */
  const drawThumbs = () => {
    if (!E.videoId) { $('#thumbs').innerHTML = ''; return; }
    const opts = ['hqdefault', 'hq1', 'hq2', 'hq3'];
    const up = E.thumb.startsWith('data:');
    $('#thumbs').innerHTML = opts.map((k, i) => `<button type="button" class="thumb-opt ${E.thumb === k ? 'on' : ''}" data-k="${k}" style="background-image:url('${ytThumb(E.videoId, k)}')" aria-label="Thumbnail ${i + 1}" aria-pressed="${E.thumb === k}"></button>`).join('') +
      (up ? `<button type="button" class="thumb-opt on" data-k="up" style="background-image:url('${E.thumb}')" aria-label="Your picture, choose another" aria-pressed="true"></button>`
          : `<button type="button" class="thumb-opt thumb-up" data-k="up" aria-label="Upload your own thumbnail">${icon('upload')}</button>`);
    $('#th-prev').style.backgroundImage = `url('${E.thumb.startsWith('data:') ? E.thumb : ytThumb(E.videoId, E.thumb)}')`;
  };
  $('#thumbs').addEventListener('click', async e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'up') { const d = await pickImage(); if (d) E.thumb = d; }
    else E.thumb = b.dataset.k;
    drawThumbs();
  });
  const drawFolders = () => {
    $('#f-folders').innerHTML = sortedFolders().map(f => `<button type="button" class="chip ${E.folderIds.has(f.id) ? 'on' : ''}" data-f="${f.id}" aria-pressed="${E.folderIds.has(f.id)}"><span class="dot" style="--c:${f.color}"></span>${esc(f.name)}</button>`).join('') +
      `<button type="button" class="chip chip-dashed" data-f="+">${icon('plus')}New</button>`;
  };
  $('#f-folders').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    if (b.dataset.f === '+') return folderModal(null, f => { E.folderIds.add(f.id); drawFolders(); });
    E.folderIds.has(b.dataset.f) ? E.folderIds.delete(b.dataset.f) : E.folderIds.add(b.dataset.f);
    drawFolders();
  });
  drawFolders();
  const capIn = $('#f-cap');
  const drawCap = () => { $('#th-cap').textContent = capIn.value; };
  capIn.addEventListener('input', drawCap); drawCap();

  /* --- trimmer --- */
  const range = () => {
    if (!E.zoom) return [0, E.duration];
    const pad = Math.max(10, (E.end - E.start) * 0.6);
    return [Math.max(0, E.start - pad), Math.min(E.duration, E.end + pad)];
  };
  const pct = t => { const [a, b] = range(); return ((t - a) / Math.max(1, b - a)) * 100; };
  const timeAt = x => { const r = track.getBoundingClientRect(); const [a, b] = range(); return a + clamp((x - r.left) / r.width, 0, 1) * (b - a); };
  const drawTrim = () => {
    if (!E.duration) return;
    const l = pct(E.start), r = pct(E.end);
    sel.style.left = `${l}%`; sel.style.width = `${r - l}%`;
    $('#sh-l').style.width = `${l}%`; $('#sh-r').style.width = `${100 - r}%`;
    if (document.activeElement !== tS) tS.value = fmt(E.start);
    if (document.activeElement !== tE) tE.value = fmt(E.end);
    $('#t-l').textContent = fmt(E.end - E.start);
    $('#th-len').textContent = fmt(E.end - E.start);
    const [a, b] = range();
    $('#sc-a').textContent = fmt(a); $('#sc-m').textContent = fmt((a + b) / 2); $('#sc-b').textContent = fmt(b);
  };
  const setStart = v => { E.start = clamp(Math.round(v), 0, E.end - 1); drawTrim(); };
  const setEnd = v => { E.end = clamp(Math.round(v), E.start + 1, Math.floor(E.duration)); drawTrim(); };
  let lastSeek = 0;
  const peek = (t, final) => {
    if (!E.player) return;
    const now = performance.now();
    if (!final && now - lastSeek < 120) return;
    lastSeek = now;
    safe(() => { E.player.pauseVideo(); E.player.seekTo(t, !!final); });
    E.previewing = false;
  };

  let drag = null;
  const startDrag = (mode, e) => {
    e.preventDefault(); e.stopPropagation();
    const t = timeAt(e.clientX);
    drag = { mode, off: t - E.start, len: E.end - E.start, id: e.pointerId };
    trim.setPointerCapture(e.pointerId);
  };
  $('#h-s').addEventListener('pointerdown', e => startDrag('s', e));
  $('#h-e').addEventListener('pointerdown', e => startDrag('e', e));
  sel.addEventListener('pointerdown', e => { if (e.target === sel) startDrag('m', e); });
  track.addEventListener('pointerdown', e => {
    const t = timeAt(e.clientX);
    peek(t, true);
    head.style.left = `${pct(t)}%`;
  });
  trim.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const t = timeAt(e.clientX);
    if (drag.mode === 's') { setStart(t); peek(E.start); }
    else if (drag.mode === 'e') { setEnd(t); peek(E.end); }
    else { const s = clamp(Math.round(t - drag.off), 0, Math.floor(E.duration - drag.len)); E.start = s; E.end = s + drag.len; drawTrim(); peek(E.start); }
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const m = drag.mode; drag = null;
    peek(m === 'e' ? E.end : E.start, true);
  };
  trim.addEventListener('pointerup', endDrag);
  trim.addEventListener('pointercancel', endDrag);
  const keyNudge = which => e => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const d = e.key === 'ArrowLeft' ? -step : step;
      which === 's' ? setStart(E.start + d) : setEnd(E.end + d);
      peek(which === 's' ? E.start : E.end, true);
    }
  };
  $('#h-s').addEventListener('keydown', keyNudge('s'));
  $('#h-e').addEventListener('keydown', keyNudge('e'));
  const setTyped = (which, v) => {
    const dur = Math.floor(E.duration);
    if (!dur) return;
    if (v > dur) { toast(`That is past the end of the video (${fmt(dur)})`); v = dur; }
    v = Math.max(0, Math.round(v));
    const len = Math.max(1, E.end - E.start);
    if (which === 's') { E.start = Math.min(v, dur - 1); if (E.end <= E.start) E.end = Math.min(dur, E.start + len); }
    else { E.end = Math.max(v, 1); if (E.end <= E.start) E.start = Math.max(0, E.end - len); }
    drawTrim();
  };
  const commitInput = (inp, which) => {
    const v = parseTime(inp.value);
    if (isNaN(v)) { toast('Type a time like 1:05 or 1:02:30'); }
    else setTyped(which, v);
    inp.blur(); drawTrim();
    peek(which === 's' ? E.start : E.end, true);
  };
  tS.addEventListener('change', () => commitInput(tS, 's'));
  tE.addEventListener('change', () => commitInput(tE, 'e'));
  [tS, tE].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') i.dispatchEvent(new Event('change')); }));
  $('#ed-trim').addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b || !E.ready) return;
    const [w, v] = b.dataset.n.split(',');
    const now = safe(() => E.player.getCurrentTime()) || 0;
    if (w === 's') setStart(v === 'now' ? now : E.start + +v);
    else setEnd(v === 'now' ? now : E.end + +v);
    if (v !== 'now') peek(w === 's' ? E.start : E.end, true);
  });
  $('#zoom-btn').addEventListener('click', e => {
    E.zoom = !E.zoom;
    const b = e.currentTarget;
    b.setAttribute('aria-pressed', E.zoom);
    b.querySelector('span').textContent = E.zoom ? 'Zoom out' : 'Zoom in';
    b.classList.toggle('on', E.zoom);
    drawTrim();
  });
  $('#pv-btn').addEventListener('click', () => {
    if (!E.ready) return;
    E.previewing = true;
    safe(() => { E.player.seekTo(E.start, true); E.player.playVideo(); });
  });
  $('#pv-loop').addEventListener('click', e => {
    E.loopPv = !E.loopPv;
    e.currentTarget.setAttribute('aria-pressed', E.loopPv);
    e.currentTarget.classList.toggle('on', E.loopPv);
    e.currentTarget.style.color = E.loopPv ? 'var(--accent-text)' : '';
  });

  /* --- loading a video --- */
  const showBoxMsg = (msg) => { box.innerHTML = `<div class="player-empty">${icon('watch')}<span style="max-width:40ch">${esc(msg)}</span></div>`; };
  const loadVideo = async (p, keepRange) => {
    const token = ++E.token;
    clearInterval(E.timer);
    if (E.player) safe(() => E.player.destroy());
    E.player = null; E.ready = false; E.videoId = p.id; E.duration = 0;
    $('#ed-trim').hidden = true; $('#ed-src').hidden = true;
    box.innerHTML = '<div id="ed-yt"></div>';
    drawThumbs();
    track.style.backgroundImage = `url('${ytThumb(p.id, 'mqdefault')}')`;
    try {
      const player = await createPlayer($('#ed-yt'), {
        videoId: p.id, start: keepRange ? E.start : p.t, controls: 1, autoplay: 0,
        onError: code => { if (token !== E.token) return; E.ready = false; clearInterval(E.timer); showBoxMsg(ytErrorText(code)); $('#ed-trim').hidden = true; }
      });
      if (token !== E.token) { safe(() => player.destroy()); return; }
      E.player = player;
      let dur = safe(() => player.getDuration()) || 0;
      for (let i = 0; !dur && i < 20; i++) { await new Promise(r => setTimeout(r, 150)); dur = safe(() => player.getDuration()) || 0; }
      if (token !== E.token) return;
      if (!dur) { showBoxMsg('Could not read this video’s length. Try another link.'); return; }
      E.duration = dur; E.ready = true;
      const vd = safe(() => player.getVideoData()) || {};
      E.sourceTitle = vd.title || E.sourceTitle || 'YouTube video';
      if (!keepRange) {
        E.start = clamp(Math.round(p.t || 0), 0, Math.max(0, Math.floor(dur) - 1));
        E.end = Math.min(Math.floor(dur), E.start + 60);
        if (!$('#f-title').value) $('#f-title').value = E.sourceTitle;
      }
      $('#ed-src-title').textContent = E.sourceTitle;
      $('#ed-src-dur').textContent = `${fmt(dur)} long`;
      $('#ed-src').hidden = false; $('#ed-trim').hidden = false;
      E.zoom = dur > 900;
      const zb = $('#zoom-btn');
      zb.setAttribute('aria-pressed', E.zoom); zb.classList.toggle('on', E.zoom);
      zb.querySelector('span').textContent = E.zoom ? 'Zoom out' : 'Zoom in';
      safe(() => player.setPlaybackRate(1));
      drawTrim(); drawThumbs();
      E.timer = setInterval(() => {
        if (!E.ready) return;
        const t = safe(() => E.player.getCurrentTime()) || 0;
        head.style.left = `${clamp(pct(t), 0, 100)}%`;
        if (E.previewing && t >= E.end - 0.12) {
          if (E.loopPv) safe(() => E.player.seekTo(E.start, true));
          else { E.previewing = false; safe(() => E.player.pauseVideo()); }
        }
      }, 120);
    } catch (err) {
      if (token === E.token) showBoxMsg(`${err.message}. Check your internet connection and try again.`);
    }
  };
  if (editing) { E.start = editing.start; E.end = editing.end; }
  if (parsed) loadVideo(parsed, !!editing);
  $('#ed-link').addEventListener('submit', e => {
    e.preventDefault();
    const p = parseYouTube($('#ed-url').value);
    if (!p) return toast('That does not look like a YouTube link');
    if (p.id === E.videoId && E.ready) { if (p.t) { setStart(p.t); setEnd(p.t + 60); peek(E.start, true); } return; }
    if (!editing) history.replaceState(null, '', `#/new?v=${encodeURIComponent($('#ed-url').value.trim())}`);
    E.thumb = 'hqdefault';
    loadVideo(p, false);
  });
  $('#ed-url').addEventListener('paste', () => setTimeout(() => { if (parseYouTube($('#ed-url').value)) $('#ed-link').requestSubmit(); }, 60));
  if (!parsed) setTimeout(() => $('#ed-url').focus(), 300);

  /* --- save --- */
  $('#save-btn').addEventListener('click', () => {
    if (!E.ready) return toast('Load a YouTube video first');
    if (E.end - E.start < 1) return toast('The clip needs at least one second');
    const fields = {
      videoId: E.videoId, sourceTitle: E.sourceTitle,
      title: $('#f-title').value.trim() || E.sourceTitle || 'Untitled clip',
      start: E.start, end: E.end, folderIds: [...E.folderIds].filter(folderById),
      tags: $('#f-tags').value.split(',').map(t => t.trim()).filter(Boolean),
      caption: capIn.value.trim(), note: $('#f-note').value.trim(), thumb: E.thumb
    };
    if (editing) {
      Object.assign(editing, fields);
      if (editing.lastPos < editing.start || editing.lastPos > editing.end) editing.lastPos = 0;
      save(); renderSideFolders();
      toast('Changes saved');
      go(`#/watch/${editing.id}`);
      return;
    }
    const clip = { id: uid(), ...fields, liked: false, plays: 0, lastPos: 0, createdAt: Date.now() };
    S.clips.push(clip); save(); renderSideFolders();
    const where = folderNames(clip);
    toast(`Saved${where.length ? ` to ${where.join(', ')}` : ''}`, [{ label: 'Watch', fn: () => go(`#/watch/${clip.id}`) }]);
    // ready for another part of the same video
    const s = Math.min(E.end, Math.floor(E.duration) - 1);
    E.start = s; E.end = Math.min(Math.floor(E.duration), s + 60);
    $('#f-title').value = ''; capIn.value = ''; $('#f-note').value = ''; drawCap();
    E.thumb = 'hqdefault'; drawThumbs(); drawTrim(); peek(E.start, true);
  });

  onLeave(() => { E.token++; clearInterval(E.timer); if (E.player) safe(() => E.player.destroy()); });
}

/* ========== Watch (16:9 + full-screen landscape) ========== */
function requestFull(el) {
  const fn = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fn) return Promise.reject(new Error('no fullscreen'));
  return Promise.resolve(fn.call(el)).then(() => safe(() => screen.orientation.lock('landscape').catch(() => {})));
}
function exitFull() {
  safe(() => screen.orientation.unlock());
  const fn = document.exitFullscreen || document.webkitExitFullscreen;
  if (fn && (document.fullscreenElement || document.webkitFullscreenElement)) return fn.call(document);
}
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

function Watch(view, id, q) {
  const c = clipById(id);
  if (!c) return notFound(view);
  let ctx = q.get('f') || 'all';
  let list = clipsIn(ctx);
  if (!list.includes(c)) { ctx = 'all'; list = clipsIn('all'); }
  const idx = list.indexOf(c);
  const prev = list[idx - 1], next = list[idx + 1];
  const fm = folderMeta(ctx);
  const L = clipLen(c);
  const names = folderNames(c);

  view.innerHTML = `
  <div class="watch">
    <div>
      <div class="stage" id="stage">
        <div class="yt"><div id="w-yt"></div></div>
        <div class="stage-poster" style="background-image:url('${esc(thumbOf(c))}')"></div>
        <div class="stage-tap" id="tap"></div>
        ${c.caption ? `<div class="stage-cap">${esc(c.caption)}</div>` : ''}
        <button class="stage-big" id="big" type="button" aria-label="Play">${icon('play')}</button>
        <div class="controls" id="ctrls">
          <div class="seek" id="seek" role="slider" aria-label="Position in clip" aria-valuemin="0" aria-valuemax="${Math.round(L)}" aria-valuenow="0" tabindex="0"><div class="seek-fill" id="seek-fill"></div><div class="seek-knob" id="seek-knob"></div></div>
          <div class="ctrl-row">
            <button class="ctrl" id="c-prev" type="button" aria-label="Previous clip" ${prev ? '' : 'disabled style="opacity:.35"'}>${icon('prev')}</button>
            <button class="ctrl" id="c-play" type="button" aria-label="Play">${icon('play')}</button>
            <button class="ctrl" id="c-next" type="button" aria-label="Next clip" ${next ? '' : 'disabled style="opacity:.35"'}>${icon('next')}</button>
            <span class="ctrl-time mono" id="c-time">0:00 / ${fmt(L)}</span>
            <span class="ctrl-sp"></span>
            <button class="ctrl ${S.settings.loopWatch ? 'on' : ''}" id="c-loop" type="button" aria-label="Loop this clip" aria-pressed="${S.settings.loopWatch}">${icon('loop')}</button>
            <button class="ctrl ctrl-speed mono" id="c-speed" type="button" aria-label="Playback speed">${S.settings.speed}×</button>
            <button class="ctrl" id="c-mute" type="button" aria-label="Mute">${icon(S.settings.muted ? 'mute' : 'vol')}</button>
            <button class="ctrl" id="c-full" type="button" aria-label="Full screen, landscape">${icon('full')}</button>
          </div>
        </div>
      </div>
      <div class="watch-info">
        <div class="kick">${esc(names.join(' · ') || 'No folder')} · Clip ${idx + 1} of ${list.length}</div>
        <h1>${esc(c.title)}</h1>
        <div class="meta">From “${esc(c.sourceTitle || 'YouTube video')}” · <span class="mono">${fmt(c.start)}–${fmt(c.end)}</span> · ${plural(c.plays || 0, 'play')}</div>
        ${(c.tags || []).length ? `<div class="tags">${c.tags.map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="watch-actions">
          <button class="btn btn-sm ${c.liked ? 'on' : ''}" id="a-like" type="button" aria-pressed="${!!c.liked}" style="${c.liked ? 'color:var(--accent-text);border-color:color-mix(in srgb,var(--accent) 45%,transparent);background:var(--accent-soft)' : ''}">${icon('heart', !!c.liked)}<span>${c.liked ? 'Liked' : 'Like'}</span></button>
          <a class="btn btn-sm" href="#/reels/${ctx}?c=${c.id}">${icon('reels')}Reels view</a>
          <a class="btn btn-sm" href="#/new?edit=${c.id}">${icon('scissors')}Edit or re-trim</a>
          <button class="btn btn-sm" id="a-move" type="button">${icon('folder')}Folders</button>
          <button class="btn btn-sm btn-ghost btn-danger" id="a-del" type="button">${icon('trash')}Delete</button>
        </div>
        ${c.note ? `<div class="note-box">${esc(c.note)}</div>` : ''}
      </div>
    </div>
    <aside class="upnext">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px"><h2>Up next</h2><span style="color:var(--muted);font-size:13px">${esc(fm.name)}</span></div>
      <div class="switch" style="margin:-4px 0 14px;font-size:14px;color:var(--muted)"><span id="ap-l">Play the next clip automatically</span><button type="button" class="toggle" id="ap" role="switch" aria-labelledby="ap-l" aria-checked="${S.settings.autoplay}"></button></div>
      <div class="upnext-list">${list.map((x, i) => `
        <a class="up ${x === c ? 'now' : ''}" href="#/watch/${x.id}?f=${ctx}">
          <div class="card-media"><img src="${esc(thumbOf(x))}" alt="" loading="lazy"><span class="badge mono" style="font-size:11px;right:6px;bottom:6px">${fmt(clipLen(x))}</span></div>
          <div>${x === c ? '<div class="now-tag">Now playing</div>' : ''}<div class="up-title">${esc(x.title)}</div><div class="up-meta">${i + 1} · ${esc(folderNames(x)[0] || 'No folder')}</div></div>
        </a>`).join('')}</div>
    </aside>
  </div>`;

  const stage = $('#stage');
  let player = null, timer = null, counted = false, lastSave = 0, idleT = null, started = false;
  const resumeAt = (c.lastPos > c.start + 3 && c.lastPos < c.end - 3) ? c.lastPos : c.start;

  const playIcon = playing => {
    $('#c-play').innerHTML = icon(playing ? 'pause' : 'play');
    $('#c-play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  };
  const savePos = t => { c.lastPos = t; save(); };
  const showMsg = msg => {
    const d = document.createElement('div');
    d.className = 'stage-msg';
    d.innerHTML = `<span style="max-width:42ch">${esc(msg)}</span><a class="btn btn-sm" href="https://www.youtube.com/watch?v=${esc(c.videoId)}&t=${Math.floor(c.start)}s" target="_blank" rel="noopener">Open on YouTube</a>`;
    stage.appendChild(d);
  };
  const wake = () => {
    stage.classList.remove('idle');
    clearTimeout(idleT);
    idleT = setTimeout(() => stage.classList.add('idle'), 2600);
  };
  stage.addEventListener('pointermove', wake);

  createPlayer($('#w-yt'), {
    videoId: c.videoId, start: resumeAt, controls: 0, autoplay: 1, mute: S.settings.muted,
    onState: (st) => {
      const playing = st === 1;
      stage.classList.toggle('playing', playing);
      playIcon(playing);
      if (playing) {
        if (!started) { started = true; stage.classList.add('started'); }
        if (!counted) { counted = true; c.plays = (c.plays || 0) + 1; save(); }
        wake();
      }
    },
    onError: code => showMsg(ytErrorText(code))
  }).then(p => {
    player = p;
    safe(() => p.setPlaybackRate(S.settings.speed));
    if (resumeAt !== c.start) toast(`Resumed at ${fmt(resumeAt - c.start)}`, [{ label: 'Start over', fn: () => safe(() => player.seekTo(c.start, true)) }]);
    timer = setInterval(tick, 200);
  }).catch(err => showMsg(`${err.message}. Check your internet connection.`));

  function tick() {
    if (!player) return;
    const t = safe(() => player.getCurrentTime()) || 0;
    const rel = clamp(t - c.start, 0, L);
    $('#seek-fill').style.width = `${(rel / L) * 100}%`;
    $('#seek-knob').style.left = `${(rel / L) * 100}%`;
    $('#seek').setAttribute('aria-valuenow', Math.round(rel));
    $('#c-time').textContent = `${fmt(rel)} / ${fmt(L)}`;
    const st = safe(() => player.getPlayerState());
    if (st === 1 && t < c.start - 1) safe(() => player.seekTo(c.start, true));
    if (st === 1 && t >= c.end - 0.15) {
      if (S.settings.loopWatch) { safe(() => player.seekTo(c.start, true)); return; }
      c.lastPos = 0; save();
      if (S.settings.autoplay && next) { go(`#/watch/${next.id}?f=${ctx}`); return; }
      safe(() => { player.pauseVideo(); player.seekTo(c.start, true); });
      stage.classList.remove('idle');
    }
    if (st === 1 && performance.now() - lastSave > 3000) { lastSave = performance.now(); savePos(t); }
  }
  const toggle = () => {
    if (!player) return;
    const st = safe(() => player.getPlayerState());
    if (st === 1) safe(() => player.pauseVideo());
    else safe(() => player.playVideo());
  };
  const skip = d => {
    if (!player) return;
    const t = (safe(() => player.getCurrentTime()) || c.start) + d;
    safe(() => player.seekTo(clamp(t, c.start, c.end - 0.5), true));
  };
  const flash = (text, side) => {
    const f = document.createElement('div');
    f.className = 'flash'; f.textContent = text;
    f.style[side] = '12%';
    stage.appendChild(f);
    setTimeout(() => f.remove(), 750);
  };

  /* tap: single = play/pause, double on the left/right third = skip 5 s */
  let tapT = null;
  $('#tap').addEventListener('click', e => {
    wake();
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (tapT) {
      clearTimeout(tapT); tapT = null;
      if (x < 0.35) { skip(-5); flash('−5s', 'left'); }
      else if (x > 0.65) { skip(5); flash('+5s', 'right'); }
      else toggleFull();
      return;
    }
    tapT = setTimeout(() => { tapT = null; toggle(); }, 240);
  });
  $('#big').addEventListener('click', () => safe(() => player.playVideo()));
  $('#c-play').addEventListener('click', toggle);
  $('#c-prev').addEventListener('click', () => prev && go(`#/watch/${prev.id}?f=${ctx}`));
  $('#c-next').addEventListener('click', () => next && go(`#/watch/${next.id}?f=${ctx}`));
  $('#c-loop').addEventListener('click', e => {
    S.settings.loopWatch = !S.settings.loopWatch; save();
    e.currentTarget.classList.toggle('on', S.settings.loopWatch);
    e.currentTarget.setAttribute('aria-pressed', S.settings.loopWatch);
    toast(S.settings.loopWatch ? 'Loop on: this clip repeats' : 'Loop off');
  });
  $('#c-speed').addEventListener('click', e => {
    const i = SPEEDS.indexOf(S.settings.speed);
    S.settings.speed = SPEEDS[(i + 1) % SPEEDS.length]; save();
    e.currentTarget.textContent = `${S.settings.speed}×`;
    safe(() => player.setPlaybackRate(S.settings.speed));
  });
  $('#c-mute').addEventListener('click', e => {
    S.settings.muted = !S.settings.muted; save();
    safe(() => S.settings.muted ? player.mute() : player.unMute());
    e.currentTarget.innerHTML = icon(S.settings.muted ? 'mute' : 'vol');
  });
  function toggleFull() {
    if (isFull() || stage.classList.contains('pseudo-full')) {
      stage.classList.remove('pseudo-full'); document.body.classList.remove('immersive');
      exitFull(); return;
    }
    requestFull(stage).catch(() => {
      stage.classList.add('pseudo-full'); document.body.classList.add('immersive');
      toast('Turn your phone sideways for landscape');
    });
  }
  $('#c-full').addEventListener('click', toggleFull);

  /* seek bar */
  const seek = $('#seek');
  const seekTo = x => { const r = seek.getBoundingClientRect(); const f = clamp((x - r.left) / r.width, 0, 1); safe(() => player.seekTo(c.start + f * L, true)); };
  seek.addEventListener('pointerdown', e => { seek.setPointerCapture(e.pointerId); seek.classList.add('drag'); seekTo(e.clientX); });
  seek.addEventListener('pointermove', e => { if (seek.classList.contains('drag')) seekTo(e.clientX); });
  seek.addEventListener('pointerup', () => seek.classList.remove('drag'));
  seek.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); skip(-5); } if (e.key === 'ArrowRight') { e.preventDefault(); skip(5); } });

  /* actions */
  $('#a-like').addEventListener('click', e => {
    c.liked = !c.liked; save();
    const b = e.currentTarget;
    b.innerHTML = `${icon('heart', c.liked)}<span>${c.liked ? 'Liked' : 'Like'}</span>`;
    b.setAttribute('aria-pressed', c.liked);
    b.style.cssText = c.liked ? 'color:var(--accent-text);border-color:color-mix(in srgb,var(--accent) 45%,transparent);background:var(--accent-soft)' : '';
    b.querySelector('svg').classList.add('like-pop');
  });
  $('#a-move').addEventListener('click', () => moveModal(c, () => route()));
  $('#a-del').addEventListener('click', async () => {
    if (!(await confirmBox(`“${c.title}” will be removed from Hari Katha. The YouTube video is not affected.`))) return;
    S.clips = S.clips.filter(x => x !== c); save(); renderSideFolders();
    toast('Clip deleted');
    go(ctx === 'all' ? '#/' : `#/folder/${ctx}`);
  });
  $('#ap').addEventListener('click', e => {
    S.settings.autoplay = !S.settings.autoplay; save();
    e.currentTarget.setAttribute('aria-checked', S.settings.autoplay);
  });

  const onKey = e => {
    if (e.target.closest('input, textarea, select') || $('#modal').open) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
    else if (k === 'arrowleft' || k === 'j') skip(-5);
    else if (k === 'arrowright' || k === 'l') skip(5);
    else if (k === 'f') toggleFull();
    else if (k === 'n' && next) go(`#/watch/${next.id}?f=${ctx}`);
    else if (k === 'p' && prev) go(`#/watch/${prev.id}?f=${ctx}`);
    else return;
    wake();
  };
  document.addEventListener('keydown', onKey);
  const onFs = () => { if (!isFull()) safe(() => screen.orientation.unlock()); };
  document.addEventListener('fullscreenchange', onFs);

  onLeave(() => {
    clearInterval(timer); clearTimeout(idleT);
    if (player) { const t = safe(() => player.getCurrentTime()); if (t && t > c.start + 3 && t < c.end - 3) savePos(t); safe(() => player.destroy()); }
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', onFs);
    exitFull();
  });
}

/* ========== Reels ========== */
function Reels(view, fid, q) {
  fid = fid || 'all';
  const fm = folderMeta(fid) || folderMeta('all');
  const list = clipsIn(fm.id);
  document.body.classList.add('immersive');
  const tabs = [{ id: 'all', name: 'All' }, { id: 'liked', name: 'Liked' }, ...sortedFolders()];
  const tabHTML = cls => tabs.map(t => `<a class="${cls} ${t.id === fm.id ? 'on' : ''}" href="#/reels/${t.id}">${t.color ? `<span class="dot" style="--c:${t.color}"></span>` : ''}${esc(t.name)}</a>`).join('');

  view.innerHTML = `
  <div class="reels-shell">
    <div class="reels-side">
      <div><div class="kick">Reels</div><h1 style="font-family:var(--font-display);font-weight:500;font-size:44px;margin:6px 0 4px;line-height:1">${esc(fm.name)}</h1><div style="color:var(--muted);font-size:14px">${plural(list.length, 'clip')}</div></div>
      <div class="side-tabs">${tabHTML('chip')}</div>
    </div>
    <div class="reels" id="reels" data-fit="${S.settings.fit}">
      ${list.length ? list.map(c => {
        const f = firstFolder(c);
        return `<section class="reel" data-id="${c.id}" aria-label="${esc(c.title)}">
          <div class="reel-media"><img class="reel-thumb" src="${esc(thumbOf(c))}" alt="" loading="lazy"><div class="reel-player"></div></div>
          <div class="reel-shade"></div>
          <div class="reel-tap"></div>
          ${c.caption ? `<div class="reel-cap">${esc(c.caption)}</div>` : ''}
          <div class="reel-info"><span class="kick">${esc(f ? f.name : 'Clip')} · <span class="mono">${fmt(c.start)}–${fmt(c.end)}</span></span><h2>${esc(c.title)}</h2><p>From ${esc(c.sourceTitle || 'YouTube')}</p></div>
          <div class="reel-rail">
            <button class="rail-btn ${c.liked ? 'on' : ''}" type="button" data-r="like" aria-label="Like" aria-pressed="${!!c.liked}">${icon('heart', !!c.liked)}</button>
            <a class="rail-btn" href="#/watch/${c.id}?f=${fm.id}" aria-label="Watch in 16:9">${icon('watch')}</a><span class="rail-label">Watch</span>
            <button class="rail-btn" type="button" data-r="land" aria-label="Full screen landscape">${icon('rotate')}</button>
            <button class="rail-btn" type="button" data-r="fit" aria-label="Switch fit or fill">${icon(S.settings.fit === 'fill' ? 'fit' : 'fill')}</button>
            <button class="rail-btn" type="button" data-r="mute" aria-label="Sound on or off">${icon(S.settings.muted ? 'mute' : 'vol')}</button>
          </div>
          <div class="reel-progress"><i></i></div>
        </section>`;
      }).join('') : `<div class="reel-empty"><h3>No clips in ${esc(fm.name)}</h3><p style="color:#CFC6B8;margin:0">Save a clip to this folder and it shows up here.</p><a class="btn btn-primary" href="#/new${fm.special ? '' : `?f=${fm.id}`}">${icon('plus')}New clip</a></div>`}
    </div>
    <div class="reels-side r"><div style="color:var(--muted);font-size:13px;line-height:1.8">Scroll or press <b>↑ ↓</b> to move<br><b>Space</b> play or pause · <b>M</b> sound<br>Double-click to like</div></div>
    <div class="reels-top">
      <a class="dark-btn" href="#/" aria-label="Home">${icon('back')}</a>
      <nav class="reel-tabs" aria-label="Folders">${tabHTML('reel-tab')}</nav>
    </div>
  </div>`;

  const reels = $('#reels');
  if (!list.length) return;
  let active = null, player = null, timer = null, token = 0;
  const counted = new Set();

  const railIcons = () => {
    $$('[data-r="mute"]', reels).forEach(b => { b.innerHTML = icon(S.settings.muted ? 'mute' : 'vol'); });
    $$('[data-r="fit"]', reels).forEach(b => { b.innerHTML = icon(S.settings.fit === 'fill' ? 'fit' : 'fill'); });
  };
  const stop = () => {
    token++;
    clearInterval(timer);
    if (player) safe(() => player.destroy());
    player = null;
    if (active) { active.classList.remove('playing'); $('.reel-player', active).innerHTML = ''; $('.reel-progress i', active).style.width = '0'; $('.sound-pill', active)?.remove(); }
  };
  const activate = slide => {
    if (slide === active) return;
    stop();
    active = slide;
    const c = clipById(slide.dataset.id);
    if (!c) return;
    const my = token;
    const host = $('.reel-player', slide);
    host.innerHTML = '<div></div>';
    createPlayer(host.firstChild, {
      videoId: c.videoId, start: c.start, controls: 0, autoplay: 1, mute: S.settings.muted,
      onState: st => {
        if (my !== token || st !== 1) return;
        slide.classList.add('playing');
        if (!counted.has(c.id)) { counted.add(c.id); c.plays = (c.plays || 0) + 1; save(); }
      },
      onError: code => { if (my === token) toast(ytErrorText(code)); }
    }).then(p => {
      if (my !== token) { safe(() => p.destroy()); return; }
      player = p;
      safe(() => { p.setPlaybackRate(S.settings.speed); p.playVideo(); });
      setTimeout(() => {
        if (my !== token || !player) return;
        if (safe(() => player.getPlayerState()) !== 1 && !S.settings.muted) {
          safe(() => { player.mute(); player.playVideo(); });
          const pill = document.createElement('button');
          pill.className = 'sound-pill'; pill.type = 'button';
          pill.innerHTML = `${icon('vol')}Tap for sound`;
          pill.onclick = ev => { ev.stopPropagation(); safe(() => { player.unMute(); player.playVideo(); }); pill.remove(); };
          slide.appendChild(pill);
        }
      }, 1600);
      timer = setInterval(() => {
        if (my !== token) return;
        const t = safe(() => player.getCurrentTime()) || 0;
        const L = clipLen(c);
        $('.reel-progress i', slide).style.width = `${clamp((t - c.start) / L, 0, 1) * 100}%`;
        if (safe(() => player.getPlayerState()) === 1 && t >= c.end - 0.15) {
          if (S.settings.loopReels) safe(() => player.seekTo(c.start, true));
          else move(1);
        }
      }, 200);
    }).catch(err => toast(err.message));
  };
  const move = d => reels.scrollBy({ top: d * reels.clientHeight, behavior: reduceMotion() ? 'auto' : 'smooth' });

  const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && e.intersectionRatio > 0.6) activate(e.target); }), { root: reels, threshold: [0.6] });
  $$('.reel', reels).forEach(s => obs.observe(s));
  const startId = q.get('c');
  if (startId) { const i = list.findIndex(c => c.id === startId); if (i > 0) requestAnimationFrame(() => { reels.scrollTop = i * reels.clientHeight; }); }

  const like = (slide, fromTap) => {
    const c = clipById(slide.dataset.id); if (!c) return;
    if (fromTap && c.liked) { heart(slide); return; }
    c.liked = !c.liked; save();
    const b = $('[data-r="like"]', slide);
    b.innerHTML = icon('heart', c.liked); b.classList.toggle('on', c.liked); b.setAttribute('aria-pressed', c.liked);
    b.firstChild.classList.add('like-pop');
    if (c.liked) heart(slide);
  };
  const heart = slide => {
    const h = document.createElement('div');
    h.className = 'reel-heart';
    h.innerHTML = icon('heart', true).replace('class="i"', 'class="i" style="width:110px;height:110px"');
    slide.appendChild(h);
    setTimeout(() => h.remove(), 950);
  };
  const toggle = () => { if (!player) return; safe(() => player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo()); };
  const setMute = () => {
    S.settings.muted = !S.settings.muted; save();
    safe(() => S.settings.muted ? player.mute() : player.unMute());
    $$('.sound-pill', reels).forEach(p => p.remove());
    railIcons();
  };

  let tapT = null;
  reels.addEventListener('click', e => {
    const slide = e.target.closest('.reel'); if (!slide) return;
    const r = e.target.closest('[data-r]');
    if (r) {
      const k = r.dataset.r;
      if (k === 'like') like(slide);
      if (k === 'mute') setMute();
      if (k === 'fit') { S.settings.fit = S.settings.fit === 'fill' ? 'fit' : 'fill'; reels.dataset.fit = S.settings.fit; save(); railIcons(); }
      if (k === 'land') {
        if (isFull()) { exitFull(); return; }
        requestFull(slide).catch(() => go(`#/watch/${slide.dataset.id}?f=${fm.id}`));
      }
      return;
    }
    if (!e.target.closest('.reel-tap')) return;
    if (tapT) { clearTimeout(tapT); tapT = null; like(slide, true); return; }
    tapT = setTimeout(() => { tapT = null; toggle(); }, 240);
  });

  const onKey = e => {
    if (e.target.closest('input, textarea, select') || $('#modal').open) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowdown' || k === 'j') { e.preventDefault(); move(1); }
    else if (k === 'arrowup' || k === 'k') { e.preventDefault(); move(-1); }
    else if (k === ' ') { e.preventDefault(); toggle(); }
    else if (k === 'm') setMute();
    else if (k === 'l' && active) like(active);
  };
  document.addEventListener('keydown', onKey);
  onLeave(() => { stop(); obs.disconnect(); document.removeEventListener('keydown', onKey); exitFull(); });
}

/* ========== Folder page ========== */
function FolderPage(view, fid) {
  const f = folderMeta(fid);
  if (!f) return notFound(view, 'folder');
  const list = clipsIn(f.id);
  const total = list.reduce((a, c) => a + clipLen(c), 0);
  view.innerHTML = `
  <section class="folder-hero" style="--c:${f.color}">
    <div>
      <a href="#/" class="btn btn-sm btn-ghost" style="margin-left:-12px">${icon('back')}Home</a>
      <h1>${esc(f.name)}</h1>
      <div class="meta">${plural(list.length, 'clip')}${list.length ? ` · ${fmt(total)} in all` : ''}</div>
    </div>
    <div class="acts">
      ${list.length ? `<a class="btn btn-primary" href="#/reels/${f.id}">${icon('reels')}Play as reels</a><a class="btn" href="#/watch/${list[0].id}?f=${f.id}">${icon('watch')}Watch in order</a>` : ''}
      ${f.special ? '' : `<a class="btn" href="#/new?f=${f.id}">${icon('plus')}New clip</a><button class="btn" id="f-edit" type="button">${icon('edit')}Edit</button>`}
    </div>
  </section>
  <section class="section" id="f-clips">${list.length ? '' : `<div class="empty"><h3>Nothing here yet</h3><p style="margin:0">${f.id === 'liked' ? 'Tap the heart on a clip and it appears here.' : 'Save a clip into this folder to see it here.'}</p>${f.special ? '' : `<a class="btn btn-primary" href="#/new?f=${f.id}">${icon('plus')}New clip</a>`}</div>`}</section>`;
  if (list.length) clipGrid($('#f-clips'), list, f.id);
  $('#f-edit')?.addEventListener('click', () => folderModal(f, () => route()));
}

/* ========== Upload my own video: trim in the browser, upload to YouTube as unlisted ========== */
const CFG = window.HARI_KATHA_CONFIG || {};
const abs = p => new URL(p, location.href).href;

/* ffmpeg.wasm: loaded only when needed, from the site's own vendor folder */
let ffPromise = null;
function loadFFmpeg(onLog) {
  if (ffPromise) return ffPromise;
  ffPromise = (async () => {
    const { FFmpeg } = await import(abs('vendor/ffmpeg/ffmpeg/index.js'));
    const ff = new FFmpeg();
    if (onLog) ff.on('log', ({ message }) => onLog(message));
    await ff.load({ coreURL: abs('vendor/ffmpeg/core/ffmpeg-core.js'), wasmURL: abs('vendor/ffmpeg/core/ffmpeg-core.wasm') });
    return ff;
  })();
  ffPromise.catch(() => { ffPromise = null; });
  return ffPromise;
}
async function trimFile(file, start, end, exact, onProgress) {
  const ff = await loadFFmpeg();
  const len = Math.max(1, end - start);
  const ext = /\.webm$/i.test(file.name) && !exact ? 'webm' : 'mp4';
  const out = `clip.${ext}`;
  let input, mounted = false;
  try {
    await ff.createDir('/in').catch(() => {});
    await ff.mount('WORKERFS', { files: [file] }, '/in');
    input = `/in/${file.name}`; mounted = true;
  } catch {
    input = 'input' + (file.name.match(/\.\w+$/)?.[0] || '.mp4');
    await ff.writeFile(input, new Uint8Array(await file.arrayBuffer()));
  }
  const prog = ({ progress }) => onProgress && onProgress(clamp(progress, 0, 1));
  ff.on('progress', prog);
  const fast = ['-ss', String(start), '-i', input, '-t', String(len), '-c', 'copy', '-avoid_negative_ts', 'make_zero', '-movflags', '+faststart', '-y', out];
  const slow = ['-ss', String(start), '-i', input, '-t', String(len), '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-y', 'clip.mp4'];
  try {
    let code = exact ? 1 : await ff.exec(fast);
    let name = out;
    if (code !== 0) { code = await ff.exec(slow); name = 'clip.mp4'; }
    if (code !== 0) throw new Error('This video format could not be cut in the browser');
    const data = await ff.readFile(name);
    await ff.deleteFile(name).catch(() => {});
    return new Blob([data.buffer], { type: name.endsWith('webm') ? 'video/webm' : 'video/mp4' });
  } finally {
    ff.off('progress', prog);
    if (mounted) await ff.unmount('/in').catch(() => {});
    else await ff.deleteFile(input).catch(() => {});
  }
}

/* Google sign-in (Google Identity Services) — token lives in memory only */
const G = { token: null, expires: 0, client: null, script: null };
function loadGIS() {
  if (G.script) return G.script;
  G.script = new Promise((res, rej) => {
    if (window.google?.accounts?.oauth2) return res();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => { G.script = null; rej(new Error('Google sign-in could not load')); };
    document.head.appendChild(s);
  });
  return G.script;
}
const G_SCOPES = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/drive.appdata';
/* mode 'ask' may show Google's window; 'quiet' never shows anything and fails instead */
async function googleToken(mode = 'ask') {
  if (G.token && Date.now() < G.expires - 60000) return G.token;
  if (!CFG.googleClientId) throw new Error('Add your Google Client ID in js/config.js first (see README)');
  await loadGIS();
  return new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('Google sign-in timed out')), mode === 'quiet' ? 15000 : 300000);
    G.client = google.accounts.oauth2.initTokenClient({
      client_id: CFG.googleClientId,
      scope: G_SCOPES,
      callback: r => {
        clearTimeout(timer);
        if (r.error) return rej(new Error(r.error_description || 'Google sign-in was cancelled'));
        G.token = r.access_token; G.expires = Date.now() + (r.expires_in || 3600) * 1000;
        localStorage.setItem('hk_g', '1');
        res(G.token);
      },
      error_callback: e => { clearTimeout(timer); rej(new Error(e?.message || 'Google sign-in was cancelled')); }
    });
    G.client.requestAccessToken({ prompt: mode === 'quiet' ? 'none' : (localStorage.getItem('hk_g') ? '' : 'consent') });
  });
}
async function youtubeUpload(blob, meta, onProgress) {
  const token = await googleToken();
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type, 'X-Upload-Content-Length': String(blob.size) },
    body: JSON.stringify({
      snippet: { title: meta.title.slice(0, 100), description: meta.description || 'Saved with Hari Katha', categoryId: '22' },
      status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false, embeddable: true }
    })
  });
  if (!init.ok) {
    const j = await init.json().catch(() => ({}));
    const reason = j?.error?.errors?.[0]?.reason;
    if (reason === 'quotaExceeded' || reason === 'uploadLimitExceeded') throw new Error('YouTube’s daily upload limit is reached. Try again tomorrow.');
    if (init.status === 401) { G.token = null; throw new Error('Google sign-in expired. Try again.'); }
    throw new Error(j?.error?.message || `YouTube refused the upload (${init.status})`);
  }
  const url = init.headers.get('Location');
  if (!url) throw new Error('YouTube did not return an upload address');
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('Authorization', `Bearer ${token}`);
    x.setRequestHeader('Content-Type', blob.type);
    x.upload.onprogress = e => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) { try { res(JSON.parse(x.responseText)); } catch { rej(new Error('Unexpected reply from YouTube')); } }
      else rej(new Error(`Upload failed (${x.status})`));
    };
    x.onerror = () => rej(new Error('Network error while uploading'));
    x.send(blob);
  });
}
const mb = n => `${(n / 1048576).toFixed(n > 1048576 * 100 ? 0 : 1)} MB`;

function Upload(view, q) {
  const U = { file: null, url: null, duration: 0, start: 0, end: 0, exact: false, folderIds: new Set(), busy: false, blob: null, zoom: false, previewing: false };
  if (q.get('f') && folderById(q.get('f'))) U.folderIds.add(q.get('f'));
  const configured = !!CFG.googleClientId;

  view.innerHTML = `
  <div class="page-head">
    <a class="icon-btn" href="#/" aria-label="Back">${icon('back')}</a>
    <div><h1>Upload my video</h1><div class="sub">Trim a video from your device and keep the part on your YouTube channel, unlisted</div></div>
  </div>
  <div class="editor">
    <div class="editor-main">
      <label class="drop" id="drop" for="up-file">
        <input type="file" id="up-file" accept="video/*" class="sr-only">
        <span class="drop-ic">${icon('upload')}</span>
        <strong>Choose a video</strong>
        <span>or drop it here · MP4, MOV, WebM · the file stays on your device until you upload the cut part</span>
      </label>
      <div class="player-box" id="up-box" hidden><video id="up-video" playsinline controls preload="metadata"></video></div>
      <div class="src-title" id="up-src" hidden><strong id="up-name"></strong><span id="up-meta" class="mono"></span></div>
      <div class="trim-wrap" id="up-trim" hidden>
        <div class="trim-top"><h3>Mark your part</h3>
          <div style="display:flex;gap:6px"><button type="button" class="btn btn-sm btn-ghost" id="up-change">${icon('folder')}<span>Change video</span></button>
          <button type="button" class="btn btn-sm btn-ghost" id="up-zoom" aria-pressed="false">${icon('search')}<span>Zoom in</span></button></div></div>
        <div class="trim" id="u-trim">
          <div class="trim-track" id="u-track"></div>
          <div class="trim-shade l" id="u-shl"></div><div class="trim-shade r" id="u-shr"></div>
          <div class="trim-sel" id="u-sel">
            <button type="button" class="trim-h s" id="u-hs" aria-label="Start handle. Arrow keys move it one second."></button>
            <button type="button" class="trim-h e" id="u-he" aria-label="End handle. Arrow keys move it one second."></button>
          </div>
          <div class="trim-head" id="u-head"></div>
        </div>
        <div class="trim-scale mono"><span id="u-sa"></span><span id="u-sm"></span><span id="u-sb"></span></div>
        <div class="times">
          <div class="time-box"><label for="u-ts">Start</label><input id="u-ts" inputmode="text" placeholder="0:00" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
            <div class="nudges"><button type="button" class="nudge" data-n="s,-1">−1s</button><button type="button" class="nudge" data-n="s,1">+1s</button><button type="button" class="nudge" data-n="s,now">Now</button></div></div>
          <div class="time-box"><label for="u-te">End</label><input id="u-te" inputmode="text" placeholder="0:00" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
            <div class="nudges"><button type="button" class="nudge" data-n="e,-1">−1s</button><button type="button" class="nudge" data-n="e,1">+1s</button><button type="button" class="nudge" data-n="e,now">Now</button></div></div>
          <div class="time-box len"><span>Length</span><strong id="u-tl">0:00</strong></div>
        </div>
        <p class="time-hint">Or type the exact times: <b>m:ss</b> or <b>h:mm:ss</b> (for example 1:05 or 1:02:30), then press Enter. Start and End are cut exactly as typed.</p>
        <div class="trim-actions">
          <button type="button" class="btn btn-sm" id="u-pv">${icon('play')}<span>Preview part</span></button>
        </div>
      </div>
      <div class="panel" style="margin-top:22px">
        <div class="field"><span class="label">Already uploaded it yourself?</span>
          <form class="paste" id="u-paste" style="max-width:none" novalidate>${icon('link')}<label class="sr-only" for="u-link">Your YouTube link</label><input id="u-link" type="url" placeholder="Paste the unlisted YouTube link"><button class="btn btn-sm" type="submit">Add</button></form>
          <span style="color:var(--muted);font-size:13px">Opens it in New clip so you can name it and file it.</span></div>
      </div>
    </div>
    <aside class="editor-side">
      <div class="panel">
        <div class="acct" id="acct"></div>
        <div class="field"><label class="label" for="u-title">Title</label><input class="input" id="u-title" maxlength="100" placeholder="Name this clip"></div>
        <div class="field"><span class="label">Folders</span><div class="chips" id="u-folders"></div></div>
        <div class="field"><label class="label" for="u-tags">Tags</label><input class="input" id="u-tags" placeholder="kirtan, sunday"></div>
        <div class="field"><label class="label" for="u-cap">Text on clip</label><input class="input" id="u-cap" maxlength="80" placeholder="Optional words shown over the video"></div>
        <div class="field"><label class="label" for="u-note">Note</label><textarea class="textarea" id="u-note" placeholder="Why you kept this"></textarea></div>
        <div class="field"><span class="label">Cut</span>
          <div class="chips" id="u-cut"><button type="button" class="chip on" data-x="0">Fast</button><button type="button" class="chip" data-x="1">Exact</button></div>
          <span style="color:var(--muted);font-size:12.5px" id="u-cut-help">Fast: instant, may start up to a few seconds early.</span></div>
        <div class="progress" id="u-prog" hidden><div class="progress-top"><span id="u-stage">Preparing…</span><span id="u-pct" class="mono"></span></div><div class="bar"><i id="u-bar"></i></div></div>
        <button class="btn btn-primary" id="u-go" type="button" style="height:54px" disabled>${icon('upload')}<span>Trim and upload to YouTube</span></button>
        <button class="btn" id="u-dl" type="button" disabled>${icon('download')}<span>Trim and download</span></button>
      </div>
    </aside>
  </div>`;

  const video = $('#up-video'), track = $('#u-track'), sel = $('#u-sel'), head = $('#u-head'), trim = $('#u-trim');
  const tS = $('#u-ts'), tE = $('#u-te');

  /* account row */
  const drawAcct = () => {
    $('#acct').innerHTML = !configured
      ? `<div class="notice">${icon('link')}<span>Uploading is off until you add your Google Client ID in <b>js/config.js</b>. Steps are in the README. Trim and download works now.</span></div>`
      : G.token
        ? `<div class="acct-row"><span class="acct-dot on"></span><span>YouTube connected</span><button type="button" class="btn btn-sm btn-ghost" id="acct-out">Disconnect</button></div>`
        : `<div class="acct-row"><span class="acct-dot"></span><span>YouTube not connected</span><button type="button" class="btn btn-sm" id="acct-in">Connect</button></div>`;
    $('#acct-in')?.addEventListener('click', async () => { try { await googleToken(); toast('YouTube connected'); } catch (e) { toast(e.message); } drawAcct(); });
    $('#acct-out')?.addEventListener('click', () => { try { google.accounts.oauth2.revoke(G.token, () => {}); } catch {} G.token = null; drawAcct(); });
  };
  drawAcct();

  /* folders */
  const drawFolders = () => {
    $('#u-folders').innerHTML = sortedFolders().map(f => `<button type="button" class="chip ${U.folderIds.has(f.id) ? 'on' : ''}" data-f="${f.id}" aria-pressed="${U.folderIds.has(f.id)}"><span class="dot" style="--c:${f.color}"></span>${esc(f.name)}</button>`).join('') +
      `<button type="button" class="chip chip-dashed" data-f="+">${icon('plus')}New</button>`;
  };
  $('#u-folders').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    if (b.dataset.f === '+') return folderModal(null, f => { U.folderIds.add(f.id); drawFolders(); });
    U.folderIds.has(b.dataset.f) ? U.folderIds.delete(b.dataset.f) : U.folderIds.add(b.dataset.f);
    drawFolders();
  });
  drawFolders();
  $('#u-cut').addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    U.exact = b.dataset.x === '1';
    $$('#u-cut .chip').forEach(c => c.classList.toggle('on', c === b));
    $('#u-cut-help').textContent = U.exact ? 'Exact: starts on the exact second, but takes longer (re-encodes in your browser).' : 'Fast: instant, may start up to a few seconds early.';
  });

  /* choosing a file */
  const pick = file => {
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) return toast('Choose a video file');
    if (U.url) URL.revokeObjectURL(U.url);
    U.file = file; U.url = URL.createObjectURL(file); U.blob = null;
    video.src = U.url;
    $('#drop').hidden = true; $('#up-box').hidden = false;
    $('#up-name').textContent = file.name;
    if (!$('#u-title').value) $('#u-title').value = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  };
  $('#up-file').addEventListener('change', e => pick(e.target.files[0]));
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => pick(e.dataTransfer.files[0]));
  $('#up-change').addEventListener('click', () => $('#up-file').click());
  video.addEventListener('loadedmetadata', () => {
    U.duration = video.duration || 0;
    if (!isFinite(U.duration) || !U.duration) { toast('Could not read this video’s length'); return; }
    U.start = 0; U.end = Math.min(Math.floor(U.duration), 60);
    U.zoom = U.duration > 900; syncZoom();
    $('#up-meta').textContent = `${fmt(U.duration)} · ${mb(U.file.size)}`;
    $('#up-src').hidden = false; $('#up-trim').hidden = false;
    $('#u-go').disabled = !configured; $('#u-dl').disabled = false;
    draw();
  });
  video.addEventListener('error', () => toast('This browser cannot play that file. Try MP4.'));

  /* trimmer */
  const range = () => {
    if (!U.zoom) return [0, U.duration];
    const pad = Math.max(10, (U.end - U.start) * 0.6);
    return [Math.max(0, U.start - pad), Math.min(U.duration, U.end + pad)];
  };
  const pct = t => { const [a, b] = range(); return ((t - a) / Math.max(1, b - a)) * 100; };
  const timeAt = x => { const r = track.getBoundingClientRect(); const [a, b] = range(); return a + clamp((x - r.left) / r.width, 0, 1) * (b - a); };
  function draw() {
    if (!U.duration) return;
    const l = pct(U.start), r = pct(U.end);
    sel.style.left = `${l}%`; sel.style.width = `${r - l}%`;
    $('#u-shl').style.width = `${l}%`; $('#u-shr').style.width = `${100 - r}%`;
    if (document.activeElement !== tS) tS.value = fmt(U.start);
    if (document.activeElement !== tE) tE.value = fmt(U.end);
    $('#u-tl').textContent = fmt(U.end - U.start);
    const [a, b] = range();
    $('#u-sa').textContent = fmt(a); $('#u-sm').textContent = fmt((a + b) / 2); $('#u-sb').textContent = fmt(b);
  }
  function syncZoom() {
    const b = $('#up-zoom');
    b.setAttribute('aria-pressed', U.zoom); b.classList.toggle('on', U.zoom);
    b.querySelector('span').textContent = U.zoom ? 'Zoom out' : 'Zoom in';
  }
  const setS = v => { U.start = clamp(Math.round(v), 0, U.end - 1); draw(); };
  const setE = v => { U.end = clamp(Math.round(v), U.start + 1, Math.floor(U.duration)); draw(); };
  const peek = t => { video.pause(); U.previewing = false; video.currentTime = t; };
  let drag = null;
  const start = (mode, e) => { e.preventDefault(); e.stopPropagation(); const t = timeAt(e.clientX); drag = { mode, off: t - U.start, len: U.end - U.start, id: e.pointerId }; trim.setPointerCapture(e.pointerId); };
  $('#u-hs').addEventListener('pointerdown', e => start('s', e));
  $('#u-he').addEventListener('pointerdown', e => start('e', e));
  sel.addEventListener('pointerdown', e => { if (e.target === sel) start('m', e); });
  track.addEventListener('pointerdown', e => peek(timeAt(e.clientX)));
  trim.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const t = timeAt(e.clientX);
    if (drag.mode === 's') { setS(t); peek(U.start); }
    else if (drag.mode === 'e') { setE(t); peek(U.end); }
    else { const s = clamp(Math.round(t - drag.off), 0, Math.floor(U.duration - drag.len)); U.start = s; U.end = s + drag.len; draw(); peek(U.start); }
  });
  const stopDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
  trim.addEventListener('pointerup', stopDrag); trim.addEventListener('pointercancel', stopDrag);
  const keys = w => e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const d = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1);
    w === 's' ? setS(U.start + d) : setE(U.end + d);
    peek(w === 's' ? U.start : U.end);
  };
  $('#u-hs').addEventListener('keydown', keys('s')); $('#u-he').addEventListener('keydown', keys('e'));
  const setTypedU = (w, v) => {
    const dur = Math.floor(U.duration);
    if (!dur) return;
    if (v > dur) { toast(`That is past the end of the video (${fmt(dur)})`); v = dur; }
    v = Math.max(0, Math.round(v));
    const len = Math.max(1, U.end - U.start);
    if (w === 's') { U.start = Math.min(v, dur - 1); if (U.end <= U.start) U.end = Math.min(dur, U.start + len); }
    else { U.end = Math.max(v, 1); if (U.end <= U.start) U.start = Math.max(0, U.end - len); }
    draw();
  };
  const commit = (inp, w) => { const v = parseTime(inp.value); if (isNaN(v)) toast('Type a time like 1:05 or 1:02:30'); else setTypedU(w, v); inp.blur(); draw(); peek(w === 's' ? U.start : U.end); };
  tS.addEventListener('change', () => commit(tS, 's')); tE.addEventListener('change', () => commit(tE, 'e'));
  [tS, tE].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') i.dispatchEvent(new Event('change')); }));
  $('#up-trim').addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b || !U.duration) return;
    const [w, v] = b.dataset.n.split(',');
    const now = video.currentTime || 0;
    if (w === 's') setS(v === 'now' ? now : U.start + +v); else setE(v === 'now' ? now : U.end + +v);
    if (v !== 'now') peek(w === 's' ? U.start : U.end);
  });
  $('#up-zoom').addEventListener('click', () => { U.zoom = !U.zoom; syncZoom(); draw(); });
  $('#u-pv').addEventListener('click', () => { U.previewing = true; video.currentTime = U.start; video.play().catch(() => {}); });
  const timer = setInterval(() => {
    if (!U.duration) return;
    head.style.left = `${clamp(pct(video.currentTime), 0, 100)}%`;
    if (U.previewing && video.currentTime >= U.end - 0.1) { U.previewing = false; video.pause(); }
  }, 100);

  /* progress */
  const prog = (stage, f) => {
    $('#u-prog').hidden = false;
    $('#u-stage').textContent = stage;
    $('#u-pct').textContent = f == null ? '' : `${Math.round(f * 100)}%`;
    $('#u-bar').style.width = f == null ? '100%' : `${f * 100}%`;
    $('#u-bar').classList.toggle('indet', f == null);
  };
  const lock = on => { U.busy = on; $('#u-go').disabled = on || !configured || !U.duration; $('#u-dl').disabled = on || !U.duration; };
  const cut = async () => {
    const key = `${U.start}-${U.end}-${U.exact}`;
    if (U.blob && U.blobKey === key) return U.blob;
    prog('Loading the video cutter (first time only)…', null);
    await loadFFmpeg();
    prog(U.exact ? 'Cutting your part (exact)…' : 'Cutting your part…', U.exact ? 0 : null);
    U.blob = await trimFile(U.file, U.start, U.end, U.exact, f => prog('Cutting your part (exact)…', f));
    U.blobKey = key;
    return U.blob;
  };
  const fields = () => ({
    title: $('#u-title').value.trim() || (U.file ? U.file.name : 'My clip'),
    tags: $('#u-tags').value.split(',').map(t => t.trim()).filter(Boolean),
    caption: $('#u-cap').value.trim(), note: $('#u-note').value.trim()
  });

  $('#u-dl').addEventListener('click', async () => {
    if (U.busy || !U.file) return;
    lock(true);
    try {
      const blob = await cut();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${fields().title.replace(/[^\w\s.-]+/g, '').trim() || 'clip'}.${blob.type.includes('webm') ? 'webm' : 'mp4'}`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      prog(`Done · ${mb(blob.size)} saved to your downloads`, 1);
    } catch (e) { prog(e.message, 0); toast(e.message); }
    lock(false);
  });

  $('#u-go').addEventListener('click', async () => {
    if (U.busy || !U.file) return;
    lock(true);
    try {
      await googleToken(); drawAcct();
      const blob = await cut();
      const f = fields();
      prog(`Uploading to YouTube · ${mb(blob.size)}`, 0);
      const res = await youtubeUpload(blob, { title: f.title, description: f.note }, p => prog(`Uploading to YouTube · ${mb(blob.size)}`, p));
      const privacy = res?.status?.privacyStatus;
      if (privacy === 'private') {
        prog('Uploaded, but YouTube made it private', 1);
        openModal(`<h2>YouTube made it private</h2>
          <p style="margin:0;color:var(--muted)">Your Google project is not verified yet, so YouTube locks videos uploaded from Hari Katha to private, and private videos cannot play here.</p>
          <p style="margin:0;color:var(--muted)">For now: use <b>Trim and download</b>, upload the file in YouTube Studio as <b>Unlisted</b>, then paste its link in “Already uploaded it yourself?”. To remove the lock for good, apply for the YouTube API audit (link in the README).</p>
          <div class="modal-foot"><a class="btn" href="https://studio.youtube.com/video/${esc(res.id)}/edit" target="_blank" rel="noopener">Open in YouTube Studio</a><button class="btn btn-primary" data-x="ok">OK</button></div>`, (m, close) => { m.querySelector('[data-x="ok"]').onclick = close; });
        lock(false); return;
      }
      const clip = {
        id: uid(), videoId: res.id, sourceTitle: `Your upload · ${U.file.name}`, title: f.title,
        start: 0, end: Math.max(1, Math.round(U.end - U.start)), folderIds: [...U.folderIds].filter(folderById),
        tags: f.tags, caption: f.caption, note: f.note, thumb: 'hqdefault', origin: 'upload',
        liked: false, plays: 0, lastPos: 0, createdAt: Date.now()
      };
      S.clips.push(clip); save(); renderSideFolders();
      prog('Uploaded · YouTube is processing it, playback is ready in a few minutes', 1);
      toast('Uploaded to your channel as unlisted', [{ label: 'Watch', fn: () => go(`#/watch/${clip.id}`) }]);
    } catch (e) { prog(e.message, 0); toast(e.message); }
    lock(false);
  });

  $('#u-paste').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#u-link').value.trim();
    if (!parseYouTube(v)) return toast('That does not look like a YouTube link');
    go(`#/new?v=${encodeURIComponent(v)}`);
  });

  onLeave(() => { clearInterval(timer); video.pause(); video.removeAttribute('src'); if (U.url) URL.revokeObjectURL(U.url); });
}

/* ========== Modals: folder, move, settings ========== */
function folderModal(f, done) {
  const isNew = !f;
  let color = f ? f.color : COLORS[S.folders.length % COLORS.length];
  let pinned = f ? !!f.pinned : false;
  openModal(`
    <h2>${isNew ? 'New folder' : 'Edit folder'}</h2>
    <div class="field"><label class="label" for="fm-name">Name</label><input class="input" id="fm-name" maxlength="40" placeholder="Bhajans, Comedy, Lectures…" value="${esc(f ? f.name : '')}"></div>
    <div class="field"><span class="label">Colour</span><div class="swatches" id="fm-sw">${COLORS.map(c => `<button type="button" class="sw ${c === color ? 'on' : ''}" style="--c:${c}" data-c="${c}" aria-label="Colour ${c}" aria-pressed="${c === color}"></button>`).join('')}</div></div>
    <div class="switch"><span id="fm-pin-l">Pin to the top</span><button type="button" class="toggle" id="fm-pin" role="switch" aria-labelledby="fm-pin-l" aria-checked="${pinned}"></button></div>
    <div class="modal-foot">${isNew ? '' : `<button type="button" class="btn btn-ghost btn-danger" id="fm-del" style="margin-right:auto">${icon('trash')}Delete</button>`}
      <button type="button" class="btn" id="fm-cancel">Cancel</button><button type="button" class="btn btn-primary" id="fm-save">${isNew ? 'Create' : 'Save'}</button></div>`,
  (m, close) => {
    const name = $('#fm-name', m);
    setTimeout(() => name.focus(), 50);
    $('#fm-sw', m).addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      color = b.dataset.c;
      $$('.sw', m).forEach(s => { s.classList.toggle('on', s === b); s.setAttribute('aria-pressed', s === b); });
    });
    $('#fm-pin', m).addEventListener('click', e => { pinned = !pinned; e.currentTarget.setAttribute('aria-checked', pinned); });
    $('#fm-cancel', m).onclick = close;
    const submit = () => {
      const n = name.value.trim();
      if (!n) { name.focus(); return toast('Give the folder a name'); }
      let out;
      if (isNew) {
        out = { id: uid(), name: n, color, pinned, order: S.folders.length, createdAt: Date.now() };
        S.folders.push(out);
      } else {
        Object.assign(f, { name: n, color, pinned });
        out = f;
      }
      save(); renderSideFolders(); close();
      toast(isNew ? `Folder “${n}” created` : 'Folder saved');
      done && done(out);
    };
    $('#fm-save', m).onclick = submit;
    name.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    $('#fm-del', m)?.addEventListener('click', async () => {
      close();
      if (!(await confirmBox(`The folder “${f.name}” will be deleted. Its clips stay in All clips.`))) return;
      S.folders = S.folders.filter(x => x !== f);
      S.clips.forEach(c => { c.folderIds = c.folderIds.filter(id => id !== f.id); });
      save(); renderSideFolders(); toast('Folder deleted'); go('#/');
    });
  });
}
function moveModal(c, done) {
  const set = new Set(c.folderIds);
  openModal(`<h2>Folders</h2><p style="margin:0;color:var(--muted)">A clip can sit in more than one folder.</p>
    <div class="chips" id="mv">${sortedFolders().map(f => `<button type="button" class="chip ${set.has(f.id) ? 'on' : ''}" data-f="${f.id}" aria-pressed="${set.has(f.id)}"><span class="dot" style="--c:${f.color}"></span>${esc(f.name)}</button>`).join('')}</div>
    <div class="modal-foot"><button type="button" class="btn" id="mv-x">Cancel</button><button type="button" class="btn btn-primary" id="mv-ok">Save</button></div>`, (m, close) => {
    $('#mv', m).addEventListener('click', e => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      set.has(b.dataset.f) ? set.delete(b.dataset.f) : set.add(b.dataset.f);
      b.classList.toggle('on'); b.setAttribute('aria-pressed', set.has(b.dataset.f));
    });
    $('#mv-x', m).onclick = close;
    $('#mv-ok', m).onclick = () => { c.folderIds = [...set]; save(); renderSideFolders(); close(); toast('Folders updated'); done && done(); };
  });
}
function settingsModal() {
  openModal(`
    <h2>Settings</h2>
    <div class="field"><span class="label">Look</span><div class="chips" id="st-theme"><button type="button" class="chip ${S.settings.theme === 'dark' ? 'on' : ''}" data-t="dark">${icon('moon')}Dark</button><button type="button" class="chip ${S.settings.theme === 'light' ? 'on' : ''}" data-t="light">${icon('sun')}Light</button></div></div>
    <div class="field"><label class="label" for="st-speed">Playback speed</label><select class="select" id="st-speed">${SPEEDS.map(s => `<option value="${s}" ${s === S.settings.speed ? 'selected' : ''}>${s}×</option>`).join('')}</select></div>
    <div class="switch"><span id="st-ap-l">Watch view: play the next clip automatically</span><button type="button" class="toggle" id="st-ap" role="switch" aria-labelledby="st-ap-l" aria-checked="${S.settings.autoplay}"></button></div>
    <div class="switch"><span id="st-lr-l">Reels: repeat each clip (off moves to the next)</span><button type="button" class="toggle" id="st-lr" role="switch" aria-labelledby="st-lr-l" aria-checked="${S.settings.loopReels}"></button></div>
    <div class="field"><span class="label">Sync across devices</span>
      <p style="margin:0;color:var(--muted);font-size:14px" id="st-sync-info">Use the same Google account on your laptop and phone and your clips and folders follow you. They are kept in a private spot in your own Google Drive that only Hari Katha can open.</p>
      <p style="margin:0;font-size:14px;font-weight:500" id="st-sync-msg"></p>
      <div class="chips"><button type="button" class="btn btn-sm" id="st-sync-on"></button><button type="button" class="btn btn-sm btn-ghost" id="st-sync-off">Turn off</button></div></div>
    <div class="field"><span class="label">Install app</span>
      <p style="margin:0;color:var(--muted);font-size:14px" id="st-inst-msg"></p>
      <div class="chips"><button type="button" class="btn btn-sm" id="st-inst" style="display:none">${icon('download')}Install Hari Katha</button></div></div>
    <div class="field"><span class="label">Backup</span><p style="margin:0;color:var(--muted);font-size:14px">Your clips are stored in this browser. Download a backup to move them to another device.</p>
      <div class="chips"><button type="button" class="btn btn-sm" id="st-exp">${icon('download')}Download backup</button><button type="button" class="btn btn-sm" id="st-imp">${icon('upload')}Restore backup</button></div></div>
    <div class="modal-foot"><button type="button" class="btn btn-primary" id="st-done">Done</button></div>`, (m, close) => {
    $('#st-theme', m).addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      S.settings.theme = b.dataset.t; applyTheme(); save();
      $$('#st-theme .chip', m).forEach(x => x.classList.toggle('on', x === b));
    });
    $('#st-speed', m).onchange = e => { S.settings.speed = +e.target.value; save(); };
    $('#st-ap', m).onclick = e => { S.settings.autoplay = !S.settings.autoplay; e.currentTarget.setAttribute('aria-checked', S.settings.autoplay); save(); };
    $('#st-lr', m).onclick = e => { S.settings.loopReels = !S.settings.loopReels; e.currentTarget.setAttribute('aria-checked', S.settings.loopReels); save(); };
    $('#st-exp', m).onclick = () => {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `hari-katha-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    $('#st-imp', m).onclick = () => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        try {
          const data = JSON.parse(await inp.files[0].text());
          if (!Array.isArray(data.clips) || !Array.isArray(data.folders)) throw new Error();
          close();
          if (!(await confirmBox(`This replaces what is here with ${plural(data.clips.length, 'clip')} from the backup.`, 'Restore'))) return;
          S = merge(data); save(); applyTheme(); renderSideFolders(); route(); toast('Backup restored');
        } catch { toast('That file is not a Hari Katha backup'); }
      };
      inp.click();
    };
    const drawSync = () => {
      const on = Sync.enabled(), st = Sync.status;
      $('#st-sync-on', m).textContent = !on ? 'Turn on sync' : st === 'needs' ? 'Reconnect' : 'Sync now';
      $('#st-sync-off', m).style.display = on ? '' : 'none';
      $('#st-sync-msg', m).textContent = !on ? 'Sync is off' : (Sync.msg || 'On');
      $('#st-sync-msg', m).style.color = st === 'error' ? 'var(--danger, #d96a6a)' : '';
    };
    Sync.onChange = drawSync; drawSync();
    m.addEventListener('close', () => { Sync.onChange = null; }, { once: true });
    $('#st-sync-on', m).onclick = () => { if (Sync.enabled()) Sync.run('ask'); else Sync.enable(); };
    $('#st-sync-off', m).onclick = () => { Sync.disable(); drawSync(); };
    const drawInst = () => {
      $('#st-inst', m).style.display = installEvt ? '' : 'none';
      $('#st-inst-msg', m).textContent = isStandalone() ? 'You are using the installed app.' : installEvt ? 'Add Hari Katha to your home screen or desktop so it opens like an app.'
        : isIOS() ? 'On iPhone or iPad: tap the Share button in Safari, then “Add to Home Screen”.' : 'Open the browser menu and choose “Install app” or “Add to Home screen”.';
    };
    drawInst();
    $('#st-inst', m).onclick = async () => { await promptInstall(); drawInst(); };
    $('#st-done', m).onclick = close;
  });
}

/* ========== Start ========== */
(async function start() {
  await loadState();
  initSigs();
  renderShell();
  route();
  loadYT().catch(() => {});
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (Sync.enabled()) Sync.run('quiet');
  else setTimeout(askSync, 2200);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Sync.enabled() && Date.now() - Sync.last > 20000) Sync.run('quiet'); });
  addEventListener('online', () => { if (Sync.enabled()) Sync.run('quiet'); });
  setInterval(() => { if (!document.hidden && Sync.enabled() && Sync.hasToken()) Sync.run('quiet'); }, 60000);
})();
})();
