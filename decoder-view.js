const $ = (id) => document.getElementById(id);
const ORDER = ['red', 'blue', 'yellow']; // code order
const pos = { red: 0, blue: 0, yellow: 0 };    // current (animated) position, in digits
const target = { red: 0, blue: 0, yellow: 0 }; // snapped digit
let cfg = null, imgs = null, ready = null, running = false;

const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

export function hideDecoder() { $('decoder-page').hidden = true; }

export async function showDecoder() {
  $('decoder-page').hidden = false;
  if (!ready) ready = init();
  await ready;
  draw();
}

async function init() {
  cfg = await (await fetch('data/decoder.json', { cache: 'no-store' })).json();
  const names = ['fboard', 'bboard'];
  const srcs = [cfg.front.board, cfg.back.board];
  for (const c of ORDER) { names.push(c + 'F', c + 'B'); srcs.push(cfg.strips[c].front, cfg.strips[c].back); }
  const loaded = await Promise.all(srcs.map(load));
  imgs = Object.fromEntries(names.map((n, i) => [n, loaded[i]]));
  bind($('dec-front'), 'front');
  bind($('dec-back'), 'back');
}

// ---------- drawing ----------
function drawFace(canvas, face) {
  const g = canvas.getContext('2d');
  const f = cfg[face], [bw, bh] = f.size;
  g.setTransform(canvas.width / bw, 0, 0, canvas.height / bh, 0, 0);
  g.clearRect(0, 0, bw, bh);
  g.drawImage(imgs[face === 'front' ? 'fboard' : 'bboard'], 0, 0, bw, bh);
  for (const [color, y] of Object.entries(f.rows)) {
    const s = cfg.strips[color], img = imgs[color + (face === 'front' ? 'F' : 'B')];
    const pitch = face === 'front' ? s.fp : s.bp;
    const k = f.windowW / pitch;               // scale so one cell fills the window
    const c0 = face === 'front' ? s.f0 : s.b0;
    const W = img.width * k, h = img.height * k, top = y - h / 2;
    // back strips are printed mirrored relative to the numbers, and are seen turned 180°
    const cell = face === 'front' || !cfg.mirrorBack ? pos[color] : 9 - pos[color];
    const centre = face === 'front' ? c0 + cell * pitch : img.width - (c0 + cell * pitch);
    const x = f.windowX - centre * k;
    const paint = () => {
      if (face === 'front') g.drawImage(img, x, top, W, h);
      else { g.translate(x + W / 2, y); g.rotate(Math.PI); g.drawImage(img, -W / 2, -h / 2, W, h); }
    };
    const clip = (x0, x1, y0, y1) => { g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); };
    if (face === 'front') {
      // strip sits behind the board, showing only through the window...
      clip(f.windowX - f.windowW / 2, f.windowX + f.windowW / 2, y - f.windowH / 2, y + f.windowH / 2);
      paint(); g.restore();
      // ...and lies on top of the board outside the two slots
      for (const [a, b] of [[0, f.slots[0]], [f.slots[1], bw]]) {
        clip(a, b, top, top + h);
        g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 14; g.shadowOffsetY = 3;
        paint(); g.restore();
      }
    } else {
      // from the back, the part between the slots lies on top of the board
      clip(f.slots[0], f.slots[1], top, top + h);
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 14; g.shadowOffsetY = 3;
      paint(); g.restore();
    }
  }
}
function draw() { drawFace($('dec-front'), 'front'); drawFace($('dec-back'), 'back'); }

// ---------- animation ----------
function tick() {
  let moving = false;
  for (const c of ORDER) {
    const d = target[c] - pos[c];
    if (Math.abs(d) > 0.002) { pos[c] += d * 0.28; moving = true; } else pos[c] = target[c];
  }
  draw();
  if (moving) requestAnimationFrame(tick); else running = false;
}
const kick = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

// ---------- input ----------
function bind(canvas, face) {
  let drag = null;
  const toImg = (e) => {
    const r = canvas.getBoundingClientRect(), [bw, bh] = cfg[face].size;
    return { x: ((e.clientX - r.left) / r.width) * bw, y: ((e.clientY - r.top) / r.height) * bh };
  };
  canvas.addEventListener('pointerdown', (e) => {
    const p = toImg(e);
    let best = null, bd = 125;
    for (const [c, y] of Object.entries(cfg[face].rows)) if (Math.abs(p.y - y) < bd) { bd = Math.abs(p.y - y); best = c; }
    if (!best) return;
    drag = { color: best, x0: p.x, p0: pos[best] };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const pitch = cfg[face].windowW; // one cell = one window width
    const dx = toImg(e).x - drag.x0;
    // strip follows the pointer: on the front, moving right shows lower digits; the mirrored back is the opposite
    const dir = face === 'front' || cfg.mirrorBack ? -1 : 1;
    const v = Math.max(0, Math.min(9, drag.p0 + dir * dx / pitch));
    pos[drag.color] = v; target[drag.color] = v;
    draw(); updateCode();
  });
  const end = () => {
    if (!drag) return;
    target[drag.color] = Math.round(pos[drag.color]);
    drag = null; canvas.style.cursor = 'grab';
    kick(); updateCode();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

function updateCode() {
  if ($('dec-code') === document.activeElement) return;
  $('dec-code').value = ORDER.map((c) => Math.round(target[c])).join('');
}
$('dec-code').addEventListener('input', (e) => {
  const v = e.target.value.replace(/\D/g, '').slice(0, 3);
  e.target.value = v;
  if (v.length === 3 && cfg) { ORDER.forEach((c, i) => (target[c] = Number(v[i]))); kick(); }
});
$('dec-code').addEventListener('blur', updateCode);
$('dec-flip').addEventListener('click', () => $('dec-board').classList.toggle('flipped'));
