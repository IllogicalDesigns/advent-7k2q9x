import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildRoom } from './room-view.js';

// The Cube of Kubus (door 8, story of 8th of December): a 3x3x3 cube you can turn.
// Colours were read from the photos of door 8 (doors/33vr). R red, B blue, W white, O orange, G green, Y yellow.
// Each face is three rows, top row first, left to right, exactly as printed in the photos (the box is inside out).
const PALETTE = { R: 0xd92b2b, B: 0x2f6fd6, W: 0xf2f2ee, O: 0xf07c1e, G: 0x47bb3b, Y: 0xf2cc2e };

// n: outward normal, r: direction of the columns (left to right), u: direction of the top row
// nums: the printed number on each sticker, same layout ('' = no number)
const FACES = [
  { name: 'Front', n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0], // front (the flap)
    grid: ['WWW', 'OGG', 'OGG'], nums: [['8', '1', '0'], ['8', '1', '9.'], ['4', '0', '2']] },
  { name: 'Back', n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0], // back wall
    grid: ['YYY', 'RRB', 'RRB'], nums: [['', '', ''], ['8', '9.', '2'], ['6.', '4', '4']] },
  { name: 'Left', n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0], // left wall
    grid: ['OGG', 'YOO', 'YOO'], nums: [['1', '8', '3'], ['', '', ''], ['', '', '']] },
  { name: 'Right', n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0], // right wall
    grid: ['RRB', 'WWW', 'WWW'], nums: [['2', '7', '5'], ['5', '4', '7'], ['3', '2', '9.']] },
  { name: 'Top', n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1], // top (ceiling)
    grid: ['RRR', 'OOO', 'OOO'], nums: [['0', '3', '1'], ['6.', '5', '9.'], ['7', '2', '3']] },
  { name: 'Bottom', n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1], // bottom (floor)
    grid: ['BBG', 'BBG', 'BBG'], nums: [['8', '9.', '6.'], ['3', '6.', '4'], ['1', '0', '7']] },
];

// a sticker: its colour with the number printed on it
function stickerTexture(hex, label) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#' + hex.toString(16).padStart(6, '0');
  g.fillRect(0, 0, 256, 256);
  if (label) {
    g.fillStyle = '#141414';
    g.font = `bold ${label.length > 1 ? 120 : 160}px Arial, Helvetica, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 128, 138);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const $ = (id) => document.getElementById(id);
const ease = (t) => t * t * (3 - 2 * t);
const BODY = 0.94, STICKER = 0.8, STICKER_OFFSET = 0.4775;

let ready = null;      // built once, the first time the cube is opened
let renderer, scene, camera, controls, cube, cubies = [];
let busy = false, mode = 'turn', drag = null, history = [], raf = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

export function openCube() {
  $('cube-page').hidden = false;
  if (!ready) ready = init();
  ready.then(() => { resize(); loop(); });
}

export function closeCube() {
  $('cube-page').hidden = true;
  cancelAnimationFrame(raf);
  raf = 0;
}

// ---------- building the cube ----------
function init() {
  const canvas = $('cube-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(3.4, 3.0, 5.2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x888899, 1.6)); // ground colour lights the underside
  const key = new THREE.DirectionalLight(0xfff0d0, 2.2);
  key.position.set(3, 6, 5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdde4ff, 1.1); // fill from below, so the bottom side shows its colours
  fill.position.set(-3, -6, -4);
  scene.add(fill);

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 4;
  controls.maxDistance = 12;

  cube = new THREE.Group();
  scene.add(cube);
  const bodyGeo = new THREE.BoxGeometry(BODY, BODY, BODY);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.6 });
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const c = new THREE.Mesh(bodyGeo, bodyMat);
    c.position.set(x, y, z);
    c.userData.home = [x, y, z];
    cubies.push(c);
    cube.add(c);
  }

  const stickerGeo = new THREE.PlaneGeometry(STICKER, STICKER);
  for (const f of FACES) {
    const n = new THREE.Vector3(...f.n), r = new THREE.Vector3(...f.r), u = new THREE.Vector3(...f.u);
    const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, n));
    f.grid.forEach((row, rr) => [...row].forEach((letter, cc) => {
      // the cubie on this face at (row, col): centre + n + r*(col-1) + u*(1-row)
      const at = n.clone().add(r.clone().multiplyScalar(cc - 1)).add(u.clone().multiplyScalar(1 - rr));
      const cubie = cubies.find((c) => c.position.distanceTo(at) < 1e-6);
      const mat = new THREE.MeshStandardMaterial({ map: stickerTexture(PALETTE[letter], f.nums[rr][cc]), roughness: 0.35 });
      const s = new THREE.Mesh(stickerGeo, mat);
      s.userData.colour = PALETTE[letter]; // the colour, for the solved check
      s.position.copy(n).multiplyScalar(STICKER_OFFSET);
      s.quaternion.copy(basis);
      s.userData.n = n.clone(); // outward normal at rest, in cube space
      cubie.add(s);
    }));
  }
  updateStatus();
  return initRoom();
}

// the 3D room of door 8, as it looks when you open the door, beside the cube
let room = null, roomRenderer, roomScene, roomCam, roomControls;
async function initRoom() {
  roomRenderer = new THREE.WebGLRenderer({ canvas: $('room-canvas'), antialias: true, alpha: true });
  roomRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  roomScene = new THREE.Scene();
  roomCam = new THREE.PerspectiveCamera(50, 1, 0.05, 50);
  roomCam.position.set(0.45, 0.1, 3.9);
  roomControls = new OrbitControls(roomCam, $('room-canvas'));
  roomControls.enableDamping = true;
  roomControls.enablePan = false;
  roomControls.target.set(0.45, 0, 0);
  roomControls.minDistance = 1;
  roomControls.maxDistance = 6;
  roomControls.update();
  room = await buildRoom('33vr', null, null);
  roomScene.add(room.group);
  room.open(); // the flap is open so the cube is visible inside
}

function resize() {
  const box = $('cube-stage');
  const w = box.clientWidth || 1, h = box.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const rb = $('cube-room');
  const rw = rb.clientWidth || 1, rh = rb.clientHeight || 1;
  roomRenderer.setSize(rw, rh, false);
  roomCam.aspect = rw / rh;
  roomCam.updateProjectionMatrix();
}
addEventListener('resize', () => { if (ready && !$('cube-page').hidden) resize(); });

// name the side of the cube that faces the camera
let shownFace = null;
function faceInView() {
  const v = camera.position.clone().normalize(); // the cube sits at the origin and is never rotated as a whole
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
  if (room) {
    room.update();
    roomControls.update();
    roomRenderer.render(roomScene, roomCam);
  }
}

// ---------- turning a layer ----------
// Turns the row/column at `layer` along `axis` (0 x, 1 y, 2 z) by 90° in direction `dir` (+1 or -1).
function turn(axis, layer, dir, record = true, ms = 260) {
  busy = true;
  const pivot = new THREE.Group();
  cube.add(pivot);
  const members = cubies.filter((c) => Math.round(c.position.getComponent(axis)) === layer);
  pivot.updateMatrixWorld(true);
  members.forEach((c) => pivot.attach(c));
  const ax = new THREE.Vector3();
  ax.setComponent(axis, 1);
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const k = Math.min((now - t0) / ms, 1);
      pivot.quaternion.setFromAxisAngle(ax, dir * (Math.PI / 2) * ease(k));
      if (k < 1) { requestAnimationFrame(step); return; }
      members.forEach((c) => cube.attach(c));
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

// round the cubie's transform back onto the grid after a turn (removes float drift)
function snap(c) {
  c.updateMatrix();
  const e = c.matrix.elements;
  for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14]) e[i] = Math.round(e[i]);
  c.matrix.fromArray(e);
  c.matrix.decompose(c.position, c.quaternion, c.scale);
}

// every side is one colour?
function isSolved() {
  const seen = new Map();
  for (const c of cubies) for (const s of c.children) {
    if (!s.isMesh) continue;
    const n = s.userData.n.clone().applyQuaternion(c.quaternion);
    const key = [n.x, n.y, n.z].map(Math.round).join(',');
    const col = s.userData.colour;
    if (seen.has(key) && seen.get(key) !== col) return false;
    seen.set(key, col);
  }
  return true;
}

function updateStatus() {
  $('cube-status').textContent = isSolved() ? 'Solved! Every side is one colour.' : `Moves: ${history.length}`;
  $('cube-undo').disabled = history.length === 0 || busy;
}

// ---------- picking and dragging ----------
function pick(e) {
  const canvas = $('cube-canvas'), r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(cubies, true)[0];
  if (!hit) return null;
  let cubie = hit.object;
  while (!cubies.includes(cubie)) cubie = cubie.parent;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  return { cubie, normal };
}

// which layer and which way: the drag must follow the movement a turn would cause on screen
function chooseTurn({ cubie, normal }, dx, dy) {
  const canvas = $('cube-canvas');
  const project = (v) => {
    const q = v.clone().project(camera);
    return { x: (q.x + 1) / 2 * canvas.clientWidth, y: (1 - q.y) / 2 * canvas.clientHeight };
  };
  const c = cubie.position.clone();
  const p0 = project(c);
  let best = null;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(normal.getComponent(a)) > 0.5) continue; // the turn axis lies in the face
    const w = new THREE.Vector3();
    w.setComponent(a, 1);
    w.cross(c); // direction of motion for a positive turn about axis a
    const p1 = project(c.clone().add(w.multiplyScalar(0.3)));
    const sx = p1.x - p0.x, sy = p1.y - p0.y, len = Math.hypot(sx, sy) || 1;
    const score = (sx * dx + sy * dy) / (len * (Math.hypot(dx, dy) || 1));
    if (!best || Math.abs(score) > Math.abs(best.score)) best = { axis: a, dir: score < 0 ? -1 : 1, score };
  }
  return best;
}

const canvasEl = () => $('cube-canvas');
canvasEl().addEventListener('pointerdown', (e) => {
  if (!ready || busy || mode !== 'turn') return;
  const hit = pick(e);
  if (!hit) return; // off the cube: orbit as usual
  controls.enabled = false; // this drag turns a layer, it does not orbit
  drag = { x0: e.clientX, y0: e.clientY, hit, turned: false };
}, { capture: true });

canvasEl().addEventListener('pointermove', (e) => {
  if (!drag || drag.turned) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (Math.hypot(dx, dy) < 12) return;
  drag.turned = true;
  const t = chooseTurn(drag.hit, dx, dy);
  turn(t.axis, Math.round(drag.hit.cubie.position.getComponent(t.axis)), t.dir);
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
  // back to the start: every cubie returns to its place, unturned (the stickers never change colour)
  for (const c of cubies) {
    c.position.set(...c.userData.home);
    c.quaternion.identity();
  }
  history = [];
  updateStatus();
});
$('cube-mode').addEventListener('click', () => {
  mode = mode === 'turn' ? 'whole' : 'turn';
  $('cube-mode').textContent = mode === 'turn' ? 'Mode: turn sides' : 'Mode: turn whole cube';
  $('cube-hint').textContent = mode === 'turn'
    ? 'Drag on the cube to turn the row or column under your finger. Drag anywhere else to look around.'
    : 'Drag to turn the whole cube and look at it from every side.';
});
