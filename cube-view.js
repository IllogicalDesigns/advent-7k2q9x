import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// The Cube of Kubus (door 8, story of 8th of December). The room behind door 8 is the inside of a
// 3x3x3 cube: its six walls are the cube's faces, seen from within. Here you stand inside it and turn
// its rows and columns.
// Colours and numbers come from the photos in doors/33vr, which are taken from inside the room.
// R red, B blue, W white, O orange (square inset), G green (stripes), Y yellow (blank).
// Each wall: three rows, top row first, left to right, exactly as the photo shows it.
// Checked: with this layout the cube is solved in exactly two 90° turns, as the story says.
const PALETTE = { R: 0xd92b2b, B: 0x2f6fd6, W: 0xf2f2ee, O: 0xf07c1e, G: 0x47bb3b, Y: 0xf2cc2e };

// n: outward normal of the wall; r: the photo's left-to-right direction; u: the photo's upward direction
// (all as seen from inside the room, so r × u points into the room)
const FACES = [
  { name: 'Back wall', n: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0],
    grid: ['YYY', 'RRB', 'RRB'], nums: [['', '', ''], ['8', '9.', '2'], ['6.', '4', '4']] },
  { name: 'Door', n: [0, 0, 1], r: [-1, 0, 0], u: [0, 1, 0], // the inside of the flap
    grid: ['WWW', 'OGG', 'OGG'], nums: [['8', '1', '0'], ['8', '1', '9.'], ['4', '0', '2']] },
  { name: 'Left wall', n: [-1, 0, 0], r: [0, 0, -1], u: [0, 1, 0],
    grid: ['OGG', 'YYY', 'YYY'], nums: [['1', '8', '3'], ['', '', ''], ['', '', '']] },
  { name: 'Right wall', n: [1, 0, 0], r: [0, 0, 1], u: [0, 1, 0],
    grid: ['RRB', 'WWW', 'WWW'], nums: [['2', '7', '5'], ['5', '4', '7'], ['3', '2', '9.']] },
  { name: 'Ceiling', n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, 1], // top of the photo is the door side
    grid: ['RRR', 'OOO', 'OOO'], nums: [['0', '3', '1'], ['6.', '5', '9.'], ['7', '2', '3']] },
  { name: 'Floor', n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, -1], // top of the photo is the back wall side
    grid: ['BBG', 'BBG', 'BBG'], nums: [['8', '9.', '6.'], ['3', '6.', '4'], ['1', '0', '7']] },
];

// one tile: dark grout, a rounded coloured sticker and its number
function tileTexture(letter, label) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#121216';
  g.fillRect(0, 0, 256, 256);
  const hex = '#' + PALETTE[letter].toString(16).padStart(6, '0');
  g.fillStyle = hex;
  g.beginPath();
  g.roundRect(16, 16, 224, 224, 26);
  g.fill();
  if (letter === 'O') { // orange tiles have a square inset, as on the print
    g.strokeStyle = '#0003';
    g.lineWidth = 6;
    g.strokeRect(52, 52, 152, 152);
  } else if (letter === 'G') { // green tiles are striped
    g.save();
    g.clip();
    g.strokeStyle = '#ffffff30';
    g.lineWidth = 5;
    for (let k = -256; k < 512; k += 44) { g.beginPath(); g.moveTo(k, 256); g.lineTo(k + 256, 0); g.stroke(); }
    g.restore();
  } else if (letter === 'R') { // red tiles have a round dimple
    g.fillStyle = '#0000001a';
    g.beginPath();
    g.arc(128, 128, 68, 0, Math.PI * 2);
    g.fill();
  }
  if (label) {
    g.fillStyle = '#141414';
    g.font = `bold ${label.length > 1 ? 120 : 140}px Arial, Helvetica, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 128, 140);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const $ = (id) => document.getElementById(id);
const ease = (t) => t * t * (3 - 2 * t);
const HALF = 1.5; // the walls sit 1.5 from the centre; rows and columns are at -1, 0, 1

let ready = false;
let renderer, scene, camera, controls, cube, tiles = [];
let busy = false, mode = 'turn', drag = null, history = [], raf = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

export function openCube() {
  $('cube-page').hidden = false;
  if (!ready) { init(); ready = true; }
  resize();
  cancelAnimationFrame(raf);
  loop();
}

export function closeCube() {
  $('cube-page').hidden = true;
  cancelAnimationFrame(raf);
  raf = 0;
}

// ---------- building the room ----------
function init() {
  const canvas = $('cube-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(78, 1, 0.01, 20);
  camera.position.set(0.25, 0.15, 1.15); // standing just inside the door, looking at the back wall

  // looking around = orbiting the centre of the room from inside it
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  controls.minDistance = 0.4;
  controls.maxDistance = 1.25; // stays inside the walls
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE; // right-drag always looks around

  cube = new THREE.Group();
  scene.add(cube);
  const geo = new THREE.PlaneGeometry(1, 1);
  for (const f of FACES) {
    const n = new THREE.Vector3(...f.n), r = new THREE.Vector3(...f.r), u = new THREE.Vector3(...f.u);
    const inward = n.clone().negate();
    const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, inward));
    f.grid.forEach((row, rr) => [...row].forEach((letter, cc) => {
      const t = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tileTexture(letter, f.nums[rr][cc]) }));
      t.position.copy(n).multiplyScalar(HALF).addScaledVector(r, cc - 1).addScaledVector(u, 1 - rr);
      t.quaternion.copy(basis);
      t.userData = { colour: letter, home: t.position.clone(), homeQ: t.quaternion.clone() };
      tiles.push(t);
      cube.add(t);
    }));
  }
  updateStatus();
}

function resize() {
  const box = $('cube-stage');
  const w = box.clientWidth || 1, h = box.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', () => { if (ready && !$('cube-page').hidden) resize(); });

// name the wall you are looking at
let shownFace = null;
function faceInView() {
  const v = new THREE.Vector3();
  camera.getWorldDirection(v);
  let best = null;
  for (const f of FACES) {
    const d = v.x * f.n[0] + v.y * f.n[1] + v.z * f.n[2];
    if (!best || d > best.d) best = { f, d };
  }
  if (best.f !== shownFace) {
    shownFace = best.f;
    $('cube-face').textContent = best.f.name;
  }
}

function loop() {
  raf = requestAnimationFrame(loop);
  controls.update();
  faceInView();
  renderer.render(scene, camera);
}

// ---------- turning a layer ----------
// which layer (-1, 0, 1) a tile belongs to along an axis; wall tiles sit at ±1.5 on their own axis
const layerOf = (t, axis) => Math.max(-1, Math.min(1, Math.round(t.position.getComponent(axis) * 0.9)));

// Turns the slice at `layer` along `axis` (0 x, 1 y, 2 z) by 90° in direction `dir` (+1 or -1).
function turn(axis, layer, dir, record = true, ms = 280) {
  busy = true;
  const pivot = new THREE.Group();
  cube.add(pivot);
  const members = tiles.filter((t) => layerOf(t, axis) === layer);
  members.forEach((t) => pivot.attach(t));
  const ax = new THREE.Vector3();
  ax.setComponent(axis, 1);
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const k = Math.min((now - t0) / ms, 1);
      pivot.quaternion.setFromAxisAngle(ax, dir * (Math.PI / 2) * ease(k));
      if (k < 1) { requestAnimationFrame(step); return; }
      members.forEach((t) => cube.attach(t));
      cube.remove(pivot);
      members.forEach(snap);
      if (record) history.push({ axis, layer, dir });
      busy = false;
      updateStatus();
      res();
    };
    requestAnimationFrame(step);
  });
}

// put the tile back exactly on the grid after a turn (removes float drift)
function snap(t) {
  t.updateMatrix();
  const e = t.matrix.elements;
  for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i]);
  for (const i of [12, 13, 14]) e[i] = Math.round(e[i] * 2) / 2;
  t.matrix.fromArray(e);
  t.matrix.decompose(t.position, t.quaternion, t.scale);
}

// every wall is one colour?
function isSolved() {
  const seen = new Map();
  for (const t of tiles) {
    const p = t.position;
    const key = [p.x, p.y, p.z].map((v) => (Math.abs(v) > 1.25 ? Math.sign(v) : 0)).join(',');
    if (seen.has(key) && seen.get(key) !== t.userData.colour) return false;
    seen.set(key, t.userData.colour);
  }
  return true;
}

function updateStatus() {
  const n = history.length;
  $('cube-status').textContent = isSolved()
    ? (n ? `Solved in ${n} turn${n === 1 ? '' : 's'}! Every wall is one colour.` : 'Solved! Every wall is one colour.')
    : `Turns: ${n}`;
  $('cube-undo').disabled = n === 0 || busy;
}

// ---------- picking and dragging ----------
function pick(e) {
  const canvas = $('cube-canvas'), r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(tiles, false)[0];
  if (!hit) return null;
  const p = hit.object.position;
  const wallAxis = [0, 1, 2].find((a) => Math.abs(p.getComponent(a)) > 1.25);
  return { tile: hit.object, wallAxis };
}

// which slice and which way: the one whose on-screen movement of the tile best follows the drag
function chooseTurn({ tile, wallAxis }, dx, dy) {
  const canvas = $('cube-canvas');
  const project = (v) => {
    const q = v.clone().project(camera);
    return { x: (q.x + 1) / 2 * canvas.clientWidth, y: (1 - q.y) / 2 * canvas.clientHeight };
  };
  const c = tile.position.clone();
  const p0 = project(c);
  let best = null;
  for (let a = 0; a < 3; a++) {
    if (a === wallAxis) continue; // the turn axis lies along the wall you grabbed
    const w = new THREE.Vector3();
    w.setComponent(a, 1);
    w.cross(c); // direction the tile moves for a positive turn about axis a
    const p1 = project(c.clone().add(w.multiplyScalar(0.15)));
    const sx = p1.x - p0.x, sy = p1.y - p0.y, len = Math.hypot(sx, sy) || 1;
    const score = (sx * dx + sy * dy) / (len * (Math.hypot(dx, dy) || 1));
    if (!best || Math.abs(score) > Math.abs(best.score)) best = { axis: a, dir: score < 0 ? -1 : 1, score };
  }
  return best;
}

const canvasEl = () => $('cube-canvas');
canvasEl().addEventListener('pointerdown', (e) => {
  if (!ready || busy || mode !== 'turn' || e.button !== 0) return;
  const hit = pick(e);
  if (!hit) return;
  controls.enabled = false; // this drag turns a slice, it does not look around
  drag = { x0: e.clientX, y0: e.clientY, hit, turned: false };
}, { capture: true });

canvasEl().addEventListener('pointermove', (e) => {
  if (!drag || drag.turned || busy) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (Math.hypot(dx, dy) < 12) return;
  drag.turned = true;
  const t = chooseTurn(drag.hit, dx, dy);
  turn(t.axis, layerOf(drag.hit.tile, t.axis), t.dir);
});

const endDrag = () => { drag = null; controls.enabled = true; };
canvasEl().addEventListener('pointerup', endDrag);
canvasEl().addEventListener('pointercancel', endDrag);

// ---------- buttons ----------
$('cube-close').addEventListener('click', closeCube);
$('cube-undo').addEventListener('click', () => {
  if (busy || !history.length) return;
  const last = history.pop();
  turn(last.axis, last.layer, -last.dir, false);
});
$('cube-reset').addEventListener('click', () => {
  if (busy) return;
  for (const t of tiles) {
    t.position.copy(t.userData.home);
    t.quaternion.copy(t.userData.homeQ);
  }
  history = [];
  updateStatus();
});
$('cube-mode').addEventListener('click', () => {
  mode = mode === 'turn' ? 'look' : 'turn';
  $('cube-mode').textContent = mode === 'turn' ? 'Mode: turn rows' : 'Mode: look around';
  $('cube-hint').textContent = mode === 'turn'
    ? 'Drag a tile to turn its row or column. Right-drag (or switch mode) to look around the room.'
    : 'Drag to look around the room. Switch mode to turn rows and columns again.';
});
