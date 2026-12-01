// Small sound engine: Web Audio for instant playback, plus a persistent mute switch.
const FILES = {
  button_pressed: 'sounds/button_pressed.mp3',
  box_open: 'sounds/box_open.mp3',
  room_pressed: 'sounds/room_pressed.mp3',
  item_pop: 'sounds/item_pop.mp3',
};
const KEY = 'advent_muted';
let ctx = null, master = null, muted = false;
const buffers = {};
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* ignore */ }

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1; // volume is up by default
  master.connect(ctx.destination);
  return ctx;
}

export function initSounds() {
  const c = ensure();
  if (!c) return;
  for (const [name, url] of Object.entries(FILES)) {
    fetch(url).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b))
      .then((buf) => { buffers[name] = buf; }).catch((e) => console.warn('sound failed:', name, e));
  }
  // browsers only allow sound after a user gesture: wake the audio on the first one
  const wake = () => { if (ctx.state !== 'running') ctx.resume(); };
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, wake, { capture: true });
}

export function play(name, { rate = 1, gain = 1 } = {}) {
  if (muted || !ctx || !buffers[name]) return;
  if (ctx.state !== 'running') ctx.resume();
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(master);
  src.start();
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* ignore */ }
  if (master) master.gain.value = m ? 0 : 1;
}
