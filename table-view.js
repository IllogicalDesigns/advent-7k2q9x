// "Table": a free surface where collected items can be dragged, rotated, flipped and stacked.
// One finger drags; two fingers rotate and resize (pinch). Mouse: drag, wheel = rotate, shift+wheel = resize.
const $ = (id) => document.getElementById(id);
const KEY = 'advent_table';

let surface = null, state = {}, order = [], sel = null, items = [];
const pointers = new Map(); // pointerId -> { el, x, y }

export function hideTable() { $('table-page').hidden = true; }

// The table starts fresh each day: the saved layout is stamped with the local date and dropped when the date changes.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const load = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return saved.day === today() ? saved : {};
  } catch { return {}; }
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ day: today(), state, order })); } catch { /* ignore */ } };

// list: [{ key, name, front, back? , size? }]
export function showTable(list) {
  $('table-page').hidden = false;
  surface = $('tbl-surface');
  items = list;
  const saved = load();
  state = saved.state || {};
  order = (saved.order || []).filter((k) => list.some((i) => i.key === k));
  for (const it of list) if (!order.includes(it.key)) order.push(it.key);
  surface.replaceChildren();
  sel = null;
  const W = surface.clientWidth, H = surface.clientHeight, base = Math.min(W, H) * 0.42;
  let slot = 0; // grid slot among items that start on the table, so off-table ones leave no gaps
  list.forEach((it) => {
    if (!state[it.key]) { // first time: scatter in a loose grid
      const n = it.startOn ? slot++ : 0;
      const cols = Math.max(1, Math.floor(W / (base * 0.9)));
      state[it.key] = {
        x: (((n % cols) + 0.5) / cols) * W, y: (Math.floor(n / cols) + 0.6) * base * 0.75,
        rot: 0, flip: 0, alpha: 1, scale: 1,
        gone: it.startOn ? 0 : 1, // only today's items start on the table
      };
    }
    const el = document.createElement('div');
    el.className = 'tbl-item';
    el.dataset.key = it.key;
    const img = Object.assign(document.createElement('img'), { alt: it.name, draggable: false });
    img.addEventListener('load', () => place(it.key));
    el.appendChild(img);
    el.style.width = `${base * (it.size || 1)}px`;
    el.addEventListener('pointerdown', (e) => down(e, it.key, el));
    el.addEventListener('wheel', (e) => wheel(e, it.key), { passive: false });
    el.hidden = !!state[it.key].gone;
    surface.appendChild(el);
    skin(it.key);
  });
  layer();
  select(null);
  tray();
}

const itemOf = (k) => items.find((i) => i.key === k);
const elOf = (k) => surface.querySelector(`[data-key="${k}"]`);

function skin(k) { // front/back picture
  const it = itemOf(k), s = state[k];
  elOf(k).firstChild.src = s.flip && it.back ? it.back : it.front;
}
function place(k) {
  const el = elOf(k), s = state[k];
  if (!el) return;
  el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%) rotate(${s.rot}deg) scale(${s.scale})`;
  el.style.opacity = s.alpha;
}
function layer() { order.forEach((k, i) => { const el = elOf(k); if (el) { el.style.zIndex = i + 1; place(k); } }); }
function toFront(k) { order = order.filter((x) => x !== k); order.push(k); layer(); save(); }

function select(k) {
  sel = k;
  surface.querySelectorAll('.tbl-item').forEach((e) => e.classList.toggle('sel', e.dataset.key === k));
  $('tbl-tools').classList.toggle('off', !k);
  $('tbl-name').textContent = k ? itemOf(k).name : 'Tap an item to select it';
  $('tbl-flip').hidden = !k || !itemOf(k).back;
}

// ---------- gestures ----------
function down(e, k, el) {
  e.preventDefault();
  el.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { k, x: e.clientX, y: e.clientY });
  if (sel !== k) select(k);
  toFront(k);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
function move(e) {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const s = state[p.k];
  const mine = [...pointers.entries()].filter(([, v]) => v.k === p.k);
  if (mine.length >= 2) {
    const [[ida, a], [idb, b]] = mine;
    const a0 = { ...a }, b0 = { ...b };
    if (e.pointerId === ida) { a.x = e.clientX; a.y = e.clientY; } else if (e.pointerId === idb) { b.x = e.clientX; b.y = e.clientY; } else return;
    const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y), d1 = Math.hypot(b.x - a.x, b.y - a.y);
    const g0 = Math.atan2(b0.y - a0.y, b0.x - a0.x), g1 = Math.atan2(b.y - a.y, b.x - a.x);
    if (d0 > 8) s.scale = clamp(s.scale * (d1 / d0), 0.2, 6);
    s.rot += ((g1 - g0) * 180) / Math.PI;
    s.x += ((a.x + b.x) - (a0.x + b0.x)) / 2;
    s.y += ((a.y + b.y) - (a0.y + b0.y)) / 2;
  } else {
    s.x += e.clientX - p.x; s.y += e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
  }
  place(p.k);
}
function up(e) {
  pointers.delete(e.pointerId);
  const el = e.currentTarget;
  el.removeEventListener('pointermove', move);
  el.removeEventListener('pointerup', up);
  el.removeEventListener('pointercancel', up);
  // a finger lifted from a pinch: keep dragging with the remaining one
  save();
}
function wheel(e, k) {
  e.preventDefault();
  const s = state[k];
  if (e.shiftKey) s.scale = clamp(s.scale * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.2, 6);
  else s.rot += e.deltaY < 0 ? 5 : -5;
  place(k); save();
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- remove / put back ----------
// box pieces first, then days newest first, anything undated last
const rank = (o) => (o < 0 ? -Infinity : o >= 999 ? Infinity : -o);
function tray() { // items off the table wait here, grouped by day, until the player puts them on
  const gone = items.filter((i) => state[i.key]?.gone);
  $('tbl-tray').hidden = !gone.length;
  const groups = new Map();
  for (const i of gone) {
    const g = i.group || 'Other';
    if (!groups.has(g)) groups.set(g, { order: i.groupOrder ?? 999, list: [] });
    groups.get(g).list.push(i);
  }
  const rows = [...groups.entries()].sort((a, b) => rank(a[1].order) - rank(b[1].order)).map(([name, g]) => {
    const row = Object.assign(document.createElement('div'), { className: 'tray-group' });
    row.append(Object.assign(document.createElement('span'), { textContent: `${name}:` }));
    for (const i of g.list) {
      const b = Object.assign(document.createElement('button'), { textContent: `+ ${i.name}`, title: 'Put on the table' });
      b.addEventListener('click', () => {
        state[i.key].gone = 0; elOf(i.key).hidden = false; toFront(i.key); select(i.key); tray();
      });
      row.append(b);
    }
    return row;
  });
  $('tbl-tray').replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Off the table', className: 'tray-title' }), ...rows);
}

// ---------- toolbar ----------
const act = (id, f) => $(id).addEventListener('click', () => { if (!sel) return; f(state[sel]); place(sel); skin(sel); save(); });
act('tbl-left', (s) => { s.rot -= 15; });
act('tbl-right', (s) => { s.rot += 15; });
act('tbl-upright', (s) => { s.rot = 0; });
act('tbl-flip', (s) => { s.flip ^= 1; });
act('tbl-fade', (s) => { s.alpha = s.alpha > 0.8 ? 0.65 : s.alpha > 0.5 ? 0.4 : 1; });
act('tbl-bigger', (s) => { s.scale = clamp(s.scale * 1.12, 0.2, 6); });
act('tbl-smaller', (s) => { s.scale = clamp(s.scale / 1.12, 0.2, 6); });
$('tbl-remove').addEventListener('click', () => {
  if (!sel) return;
  state[sel].gone = 1; elOf(sel).hidden = true; select(null); tray(); save();
});
$('tbl-reset').addEventListener('click', () => {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  showTable(items);
});
$('tbl-surface').addEventListener('pointerdown', (e) => { if (e.target === e.currentTarget) select(null); });
