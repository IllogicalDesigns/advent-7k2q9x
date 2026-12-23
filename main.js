import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { showDoor, hideDoor } from './door-view.js';
import { buildRoom } from './room-view.js';
import { initSounds, play, isMuted, setMuted } from './sounds.js';
import { showBook, hideBook } from './book-view.js';
import { showDecoder, hideDecoder } from './decoder-view.js';
import { showTable, hideTable } from './table-view.js';
import { openCube } from './cube-view.js';

const $ = (id) => document.getElementById(id);

// ---------- which doors the player has opened (this browser only) ----------
const SEEN_KEY = 'advent_seen';
if (location.search.includes('reset')) { try { localStorage.removeItem(SEEN_KEY); } catch { /* ignore */ } }
const seenSet = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
const hasSeen = (id) => seenSet().has(id);
const markSeen = (id) => { try { const s = seenSet(); s.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch { /* ignore */ } };

// ---------- sound ----------
initSounds();
const muteBtn = $('btn-mute');
const syncMute = () => { muteBtn.setAttribute('aria-pressed', String(isMuted())); muteBtn.setAttribute('aria-label', isMuted() ? 'Unmute sound' : 'Mute sound'); };
syncMute();
muteBtn.addEventListener('click', () => { setMuted(!isMuted()); syncMute(); play('button_pressed'); });
// every UI button gets the click sound unless it plays its own (data-nosound)
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && !b.dataset.nosound) play('button_pressed');
});

// ---------- loading progress (drives the bar on the loading screen) ----------
let ldMax = 0.06;
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
  ldMax = Math.max(ldMax, Math.min(0.95, loaded / total));
  $('ld-fill').style.width = ldMax * 100 + '%';
};

// ---------- state ----------
const doorDefs = await (await fetch('data/doors.json')).json();
// Every door with a story also yields its story book's illustration page (page2) as a collected item,
// unless the door sets "storyPage": false (days 1, 2 and 4 already list their own photo of that page).
const itemSrc = (id, f) => (f.startsWith('data/') ? f : `doors/${id}/${f}`);
function withStoryPage(meta) {
  if (meta.story && meta.storyPage !== false) {
    (meta.items ||= []).push({ name: `Story page: ${meta.story.title}`, front: `data/books/story/${meta.story.id}/page2.webp`, tableSize: 1.5 });
  }
  return meta;
}
const unlocked = new Map(); // id -> door.json contents (only for doors you've published)
await Promise.all(doorDefs.map(async (d) => {
  try {
    const r = await fetch(`doors/${d.id}/door.json`, { cache: 'no-store' });
    if (r.ok) unlocked.set(d.id, withStoryPage(await r.json()));
  } catch { /* not published yet */ }
}));

// ---------- renderer / scene ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = null; // transparent: the starfield shows through
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x222233, 1.2));
const key = new THREE.DirectionalLight(0xfff0d0, 2.4);
key.position.set(4, 8, 8);
scene.add(key);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- the box: models/box.glb if present, else a placeholder ----------
const boxRoot = new THREE.Group();
scene.add(boxRoot);
const doorNodes = new Map(); // id -> Object3D
const doorCell = new Map(); // id -> patch of the calendar-face photo
let boxDepth = null; // body depth, so the flap's rim can match it

// the door face photo; it is applied to the box front and, cut up per door, to each door
const faceTex = await new Promise((res) => new THREE.TextureLoader().load('models/box_front.webp', (t) => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t);
}, undefined, () => res(null)));

const rearTex = await new Promise((res) => new THREE.TextureLoader().load('models/box_rear.webp', (t) => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t);
}, undefined, () => res(null)));

try {
  const gltf = await new GLTFLoader().loadAsync('models/box.glb');
  boxRoot.add(gltf.scene);
  for (const d of doorDefs) {
    const n = gltf.scene.getObjectByName(d.node);
    if (n) doorNodes.set(d.id, n);
    else console.warn('No node named', d.node, 'in box.glb');
  }
} catch {
  console.info('models/box.glb not found, using placeholder box');
  buildPlaceholder();
}

const cloneMat = (m) => (Array.isArray(m) ? m.map((x) => x.clone()) : m.clone());
for (const [id, node] of doorNodes) {
  node.userData.doorId = id;
  node.traverse((o) => {
    if (o.isMesh) {
      o.material = cloneMat(o.material); // so highlights don't leak between doors
      o.userData.doorId = id;
    }
  });
}

function buildPlaceholder() {
  // Layout of models/box_front.webp (1803 x 1134 px): 6 x 4 doors
  const IMG = { w: 1803, h: 1134, x0: 80, y0: 85, cw: 285, ch: 198, rowPitch: 257 };
  const H = 4.6, W = H * IMG.w / IMG.h, D = 1.2;
  boxDepth = D;
  const brown = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.8 });
  const rear = new THREE.MeshStandardMaterial(rearTex ? { map: rearTex } : { color: 0x111111 });
  const face = new THREE.MeshStandardMaterial(faceTex ? { map: faceTex } : { color: 0x1b1f45 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [brown, brown, brown, brown, face, rear]);
  boxRoot.add(body);

  // door 1 is far right, third row from the top; the others fill the remaining slots (placeholder order)
  const slots = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) slots.push([c, r]);
  const [door1] = slots.splice(slots.findIndex(([c, r]) => c === 5 && r === 2), 1);
  slots.unshift(door1);
  // door 2 is third column, third row on the real box; the rest follow in order
  const [door2] = slots.splice(slots.findIndex(([c, r]) => c === 2 && r === 2), 1);
  slots.splice(1, 0, door2);
  // door 3 is first column, top row; door 4 is third column, top row; the rest follow in order
  const [door4] = slots.splice(slots.findIndex(([c, r]) => c === 2 && r === 0), 1);
  slots.splice(3, 0, door4);
  // door 5 is last column, bottom row
  const [door5] = slots.splice(slots.findIndex(([c, r]) => c === 5 && r === 3), 1);
  slots.splice(4, 0, door5);
  // door 6 is fifth column, third row
  const [door6] = slots.splice(slots.findIndex(([c, r]) => c === 4 && r === 2), 1);
  slots.splice(5, 0, door6);
  // door 7 is second column, third row
  const [door7] = slots.splice(slots.findIndex(([c, r]) => c === 1 && r === 2), 1);
  slots.splice(6, 0, door7);
  // door 8 is first column, bottom row
  const [door8] = slots.splice(slots.findIndex(([c, r]) => c === 0 && r === 3), 1);
  slots.splice(7, 0, door8);
  // door 9 is third column, second row
  const [door9] = slots.splice(slots.findIndex(([c, r]) => c === 2 && r === 1), 1);
  slots.splice(8, 0, door9);
  // door 10 is first column, third row
  const [door10] = slots.splice(slots.findIndex(([c, r]) => c === 0 && r === 2), 1);
  slots.splice(9, 0, door10);
  // door 11 is third column, bottom row
  const [door11] = slots.splice(slots.findIndex(([c, r]) => c === 2 && r === 3), 1);
  slots.splice(10, 0, door11);
  // door 12 is last column, top row
  const [door12] = slots.splice(slots.findIndex(([c, r]) => c === 5 && r === 0), 1);
  slots.splice(11, 0, door12);
  // door 13 is fifth column, second row
  const [door13] = slots.splice(slots.findIndex(([c, r]) => c === 4 && r === 1), 1);
  slots.splice(12, 0, door13);
  // door 14 is last column, second row
  const [door14] = slots.splice(slots.findIndex(([c, r]) => c === 5 && r === 1), 1);
  slots.splice(13, 0, door14);
  // door 15 is fourth column, second row
  const [door15] = slots.splice(slots.findIndex(([c, r]) => c === 3 && r === 1), 1);
  slots.splice(14, 0, door15);
  // door 16 is second column, bottom row
  const [door16] = slots.splice(slots.findIndex(([c, r]) => c === 1 && r === 3), 1);
  slots.splice(15, 0, door16);
  // door 17 is fourth column, third row — between doors 2 and 6; the rest follow in order
  const [door17] = slots.splice(slots.findIndex(([c, r]) => c === 3 && r === 2), 1);
  slots.splice(16, 0, door17);
  // door 18 is fifth column, top row; the rest follow in order
  const [door18] = slots.splice(slots.findIndex(([c, r]) => c === 4 && r === 0), 1);
  slots.splice(17, 0, door18);
  // door 19 is fifth column, bottom row; the rest follow in order
  const [door19] = slots.splice(slots.findIndex(([c, r]) => c === 4 && r === 3), 1);
  slots.splice(18, 0, door19);
  // door 20 is second column, top row; the rest follow in order
  const [door20] = slots.splice(slots.findIndex(([c, r]) => c === 1 && r === 0), 1);
  slots.splice(19, 0, door20);
  // door 21 is fourth column, bottom row; the rest follow in order
  const [door21] = slots.splice(slots.findIndex(([c, r]) => c === 3 && r === 3), 1);
  slots.splice(20, 0, door21);
  // door 22 is fourth column, top row; the rest follow in order
  const [door22] = slots.splice(slots.findIndex(([c, r]) => c === 3 && r === 0), 1);
  slots.splice(21, 0, door22);
  // door 23 is second column, second row; the rest follow in order
  const [door23] = slots.splice(slots.findIndex(([c, r]) => c === 1 && r === 1), 1);
  slots.splice(22, 0, door23);

  const dw = IMG.cw / IMG.w * W, dh = IMG.ch / IMG.h * H, dd = 0.08;
  doorDefs.forEach((d, i) => {
    const [c, r] = slots[i];
    const px0 = IMG.x0 + c * IMG.cw, py0 = IMG.y0 + r * IMG.rowPitch;
    const geo = new THREE.BoxGeometry(dw, dh, dd);
    // map the door's front face onto its own patch of the photo
    const uv = geo.attributes.uv, u0 = px0 / IMG.w, u1 = (px0 + IMG.cw) / IMG.w;
    const v1 = 1 - py0 / IMG.h, v0 = 1 - (py0 + IMG.ch) / IMG.h;
    [[u0, v1], [u1, v1], [u0, v0], [u1, v0]].forEach(([u, v], k) => uv.setXY(16 + k, u, v)); // +z face
    const front = new THREE.MeshStandardMaterial(faceTex ? { map: faceTex, emissive: 0x000000 } : { color: 0x3a3f70, emissive: 0x000000 });
    const side = new THREE.MeshStandardMaterial({ color: 0x120d0a, emissive: 0x000000 });
    const mesh = new THREE.Mesh(geo, [side, side, side, side, front, side]);
    mesh.position.set((px0 + IMG.cw / 2) / IMG.w * W - W / 2, H / 2 - (py0 + IMG.ch / 2) / IMG.h * H, D / 2 + dd / 2);
    mesh.name = d.node;
    doorCell.set(d.id, { px0, py0, cw: IMG.cw, ch: IMG.ch, w: IMG.w, h: IMG.h });
    boxRoot.add(mesh);
    doorNodes.set(d.id, mesh);
  });
}

// ---------- highlight helpers ----------
function setGlow(id, color) {
  doorNodes.get(id)?.traverse((o) => { if (o.isMesh) for (const mt of [].concat(o.material)) mt.emissive?.setHex(color); });
}
const refreshGlow = () => { for (const id of doorNodes.keys()) setGlow(id, unlocked.has(id) ? 0x3a2a08 : 0); };
refreshGlow();

// ---------- camera framing + tweening ----------
const boxBB = new THREE.Box3().setFromObject(boxRoot);
const boxCenter = boxBB.getCenter(new THREE.Vector3());

// ---------- the flap: hinged at the top, folded open so it lies in the box's plane above it ----------
// Textures (all optional, put them in models/): flap_inner.webp (art you see when open),
// flap_outer.webp (back of the lid), flap_wall.webp (the three rim sides).
const flap = buildFlap(boxBB);
scene.add(flap);
const allBB = boxBB.clone().union(new THREE.Box3().setFromObject(flap));
const allCenter = allBB.getCenter(new THREE.Vector3());
const boxR = allBB.getSize(new THREE.Vector3()).length() / 2;
const allSize = allBB.getSize(new THREE.Vector3());
const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
const fitDist = Math.max(allSize.y / 2 / tanV, allSize.x / 2 / (tanV * camera.aspect)) * 1.2 + allSize.z / 2;
const home = { pos: new THREE.Vector3(0, allSize.y * 0.05, fitDist).add(allCenter), target: allCenter.clone() };
camera.position.copy(home.pos);
controls.target.copy(home.target);

// ---------- intro: the lid starts shut; tap to open ----------
const boxSize = boxBB.getSize(new THREE.Vector3());
const closedFit = Math.max(boxSize.y / 2 / tanV, boxSize.x / 2 / (tanV * camera.aspect)) * 1.25 + boxSize.z / 2;
const closedView = { pos: new THREE.Vector3(0, boxSize.y * 0.03, closedFit).add(boxCenter), target: boxCenter.clone() };
// skip the intro for direct links (a door, a book...) and for people who prefer reduced motion
let lidOpen = !!location.hash.slice(1) || matchMedia('(prefers-reduced-motion: reduce)').matches;
let lid = null;
flap.rotation.x = lidOpen ? -Math.PI : 0; // 0 = shut over the doors, PI = fully open
document.body.classList.toggle('closed', !lidOpen);
if (!lidOpen) { camera.position.copy(closedView.pos); controls.target.copy(closedView.target); }
function openLid() {
  if (lidOpen) return;
  lidOpen = true;
  play('box_open');
  setTimeout(maybeWelcome, 2600); // once the lid is up and the camera has settled
  document.body.classList.remove('closed');
  lid = { t0: performance.now(), ms: 1700 };
  flyTo(home.pos, home.target, 1900);
}
$('open-prompt').addEventListener('click', openLid);
controls.minDistance = boxR * 0.4;
controls.maxDistance = boxR * 5;

let tw = null;
function flyTo(pos, target, ms = 900) {
  return new Promise((res) => {
    tw = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), ms, res };
  });
}
const ease = (t) => t * t * (3 - 2 * t);

function doorView(id) {
  const bb = new THREE.Box3().setFromObject(doorNodes.get(id));
  const c = bb.getCenter(new THREE.Vector3());
  const size = bb.getSize(new THREE.Vector3()).length();
  const dir = c.clone().sub(boxCenter).normalize();
  return { pos: c.clone().addScaledVector(dir, size * 1.8), target: c };
}

// ---------- door rooms: an isolated 3D view of one door ----------
let mode = 'box', activeScene = scene, currentRoom = null, currentRoomId = null, boxView = null;
const roomScene = new THREE.Scene();
roomScene.background = null;
const rooms = new Map();

function doorFront(id) {
  const c = doorCell.get(id);
  if (!c || !faceTex) return null;
  const t = faceTex.clone(); t.needsUpdate = true;
  t.repeat.set(c.cw / c.w, c.ch / c.h);
  t.offset.set(c.px0 / c.w, 1 - (c.py0 + c.ch) / c.h);
  return t;
}
async function enterRoom(id) {
  let room = rooms.get(id);
  if (!room) { room = await buildRoom(id, unlocked.get(id), doorFront(id)); rooms.set(id, room); }
  roomScene.clear(); roomScene.add(room.group);
  boxView = { pos: camera.position.clone(), target: controls.target.clone() };
  currentRoom = room; currentRoomId = id; mode = 'room'; activeScene = roomScene;
  tw = null;
  controls.enablePan = true; controls.minDistance = 0.5; controls.maxDistance = 8;
  camera.position.set(0.45, 0.1, 3.9); controls.target.set(0.45, 0, 0); controls.update();
  $('btn-found').hidden = false;
  $('btn-story').hidden = !unlocked.get(id)?.story; // link to this door's chapter in the Story book
  $('btn-cube').hidden = !(unlocked.get(id)?.items || []).some((it) => it.widget === 'cube'); // door 8's room is a cube you can turn
  if (!hasSeen(id)) { // first time: the flap swings open, then show what was behind the door
    room.shut();
    setTimeout(() => { if (currentRoomId === id) room.open(); }, 500);
    setTimeout(() => { if (currentRoomId === id) showFound(id); }, 1900);
  }
}

// ---------- first-time welcome: point the players at the Introduction ----------
function maybeWelcome() {
  if (hasSeen('_intro')) return;
  markSeen('_intro');
  $('welcome').hidden = false;
}
$('welcome-go').addEventListener('click', () => { $('welcome').hidden = true; location.hash = '/book/story/intro'; });
$('welcome-later').addEventListener('click', () => { $('welcome').hidden = true; });

// ---------- "You found…" panel ----------
function showFound(id) {
  const meta = unlocked.get(id);
  markSeen(id);
  refreshShimmer();
  const list = $('found-list');
  list.replaceChildren();
  let n = 0;
  const add = (el) => {
    const k = n++;
    el.style.animationDelay = `${0.18 * k}s`;
    list.appendChild(el);
    setTimeout(() => play('item_pop', { rate: 1 + 0.06 * k }), 180 * k); // each card pops a little higher
  };
  for (const it of (meta.items || []).filter((x) => x.category !== 'game')) { // not the books: you already have those
    const card = document.createElement('button');
    card.className = 'found-card';
    card.append(
      Object.assign(document.createElement('img'), { src: itemSrc(id, it.front), alt: it.name }),
      Object.assign(document.createElement('span'), { textContent: it.name }));
    card.addEventListener('click', () => (it.widget ? openCube() : openZoom(id, it)));
    add(card);
  }
  if (meta.story) {
    const card = document.createElement('button');
    card.className = 'found-card story';
    card.append(
      Object.assign(document.createElement('b'), { textContent: '📖' }),
      Object.assign(document.createElement('span'), { textContent: `New story chapter: ${meta.story.title}` }),
      Object.assign(document.createElement('em'), { textContent: 'Read it' }));
    card.addEventListener('click', () => { location.hash = `/book/story/${meta.story.id}`; });
    add(card);
  }
  $('found').hidden = false;
}
function hideFound() { $('found').hidden = true; }
$('found-ok').addEventListener('click', hideFound);
$('btn-found').addEventListener('click', () => { if (currentRoomId) showFound(currentRoomId); });
$('btn-cube').addEventListener('click', openCube);
$('btn-story').addEventListener('click', () => { const st = currentRoomId && unlocked.get(currentRoomId)?.story; if (st) location.hash = `/book/story/${st.id}`; });
function exitRoom() {
  if (mode !== 'room') return;
  mode = 'box'; activeScene = scene; currentRoom = null; currentRoomId = null;
  hideFound(); $('btn-found').hidden = true; $('btn-story').hidden = true; $('btn-cube').hidden = true;
  controls.enablePan = false; controls.minDistance = boxR * 0.4; controls.maxDistance = boxR * 5;
  camera.position.copy(boxView.pos); controls.target.copy(boxView.target);
}

// ---------- picking ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(ev) {
  if (!lidOpen) return null;
  ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(boxRoot, true).find((h) => h.object.userData.doorId);
  return hit?.object.userData.doorId ?? null;
}

let hovered = null;
canvas.addEventListener('pointermove', (ev) => {
  if (!lidOpen) { canvas.style.cursor = 'pointer'; return; }
  if (mode === 'room') {
    ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    canvas.style.cursor = ray.intersectObjects(currentRoom.flapMeshes).length ? 'pointer' : 'grab';
    return;
  }
  const id = ev.pointerType === 'mouse' ? pick(ev) : null;
  if (id === hovered) return;
  if (hovered) setGlow(hovered, unlocked.has(hovered) ? 0x3a2a08 : 0);
  hovered = id;
  if (id) setGlow(id, unlocked.has(id) ? 0x8a6414 : 0x15151f);
  canvas.style.cursor = id ? 'pointer' : 'grab';
});

let down = null;
canvas.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY }; });
canvas.addEventListener('pointerup', (ev) => {
  if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 6) return; // was a drag
  if (!lidOpen) { openLid(); return; }
  if (mode === 'room') {
    ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObjects(currentRoom.flapMeshes).length) currentRoom.toggle();
    return;
  }
  const id = pick(ev);
  if (!id) return;
  if (unlocked.has(id)) { play('room_pressed'); location.hash = `/door/${id}`; }
  else { play('button_pressed', { rate: 0.7, gain: 0.7 }); toast('Nothing behind this door yet…'); wobble(id); }
});

// ---------- shimmer: the door(s) waiting to be opened sparkle on the box ----------
const SHIMMER_DOORS = ['436w']; // only today's door sparkles; earlier unlocked doors keep a steady glow
const shimmer = new Map(); // id -> { plane, tex, ph }
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GLOW_LO = new THREE.Color(0x3a2a08), GLOW_HI = new THREE.Color(0x9a6e18), glowTmp = new THREE.Color();
function sweepTexture() { // a soft diagonal band of light on a transparent background
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.transform(1, 0, -0.45, 1, 28, 0);
  const grad = g.createLinearGradient(40, 0, 88, 0);
  grad.addColorStop(0, 'rgba(255,236,170,0)');
  grad.addColorStop(0.5, 'rgba(255,244,210,0.95)');
  grad.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function refreshShimmer() {
  for (const [id, s] of shimmer) {
    if (!hasSeen(id)) continue;
    s.plane.parent?.remove(s.plane);
    s.plane.geometry.dispose(); s.plane.material.dispose(); s.tex.dispose();
    shimmer.delete(id);
    setGlow(id, unlocked.has(id) ? 0x3a2a08 : 0);
  }
  for (const id of SHIMMER_DOORS) {
    const node = doorNodes.get(id);
    if (!node || hasSeen(id) || shimmer.has(id)) continue;
    const bb = new THREE.Box3().setFromObject(node);
    const size = bb.getSize(new THREE.Vector3());
    const mid = node.worldToLocal(bb.getCenter(new THREE.Vector3()));
    const front = node.worldToLocal(bb.max.clone()).z;
    const tex = sweepTexture();
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x, size.y),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    plane.position.set(mid.x, mid.y, front + 0.004);
    node.add(plane);
    shimmer.set(id, { plane, tex, ph: Math.random() * 3 });
  }
}
function updateShimmer(now) {
  const t = now / 1000;
  for (const [id, s] of shimmer) {
    const k = ((t + s.ph) % 3.6) / 3.6; // 0..1 each cycle: sweep over the first half, then rest
    const sweep = Math.min(1, k / 0.5);
    s.tex.offset.x = calmMotion ? -2 : 0.8 - 1.6 * sweep; // off the plane = invisible
    if (hovered !== id) {
      const pulse = calmMotion ? 0.6 : 0.5 + 0.5 * Math.sin(t * 2.4 + s.ph);
      setGlow(id, glowTmp.lerpColors(GLOW_LO, GLOW_HI, pulse).getHex());
    }
  }
}
refreshShimmer();

const wobbles = [];
function wobble(id) { wobbles.push({ node: doorNodes.get(id), t0: performance.now() }); }

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 1800);
}

// ---------- routing: #/  #/door/<id>  #/inventory ----------
let focused = null;
let routeToken = 0;
async function route() {
  const token = ++routeToken;
  const h = location.hash.slice(1);
  const m = h.match(/^\/door\/(\w+)(\/info)?$/);
  $('inv-page').hidden = true;
  hideBook();
  hideDecoder();
  hideTable();
  const bk = h.match(/^\/book\/(\w+)(?:\/([\w-]+))?$/);
  if (!(m && m[1] === currentRoomId)) hideFound();

  if (m && unlocked.has(m[1]) && doorNodes.has(m[1])) {
    const id = m[1];
    focused = id;
    $('btn-out').hidden = false;
    if (mode !== 'room' || currentRoomId !== id) {
      hideDoor();
      exitRoom();
      const v = doorView(id);
      await flyTo(v.pos, v.target);
      if (token !== routeToken) return;
      await enterRoom(id);
      if (token !== routeToken) return;
    }
    if (m[2]) await showDoor(id, unlocked.get(id)); else hideDoor();
  } else if (h === '/decoder') {
    hideDoor();
    showDecoder();
  } else if (h === '/table') {
    hideDoor();
    showTable(tableItems());
  } else if (bk) {
    hideDoor();
    showBook(bk[1], bk[2]);
  } else if (h === '/inventory') {
    hideDoor();
    buildInventory();
    $('inv-page').hidden = false;
  } else {
    hideDoor();
    if (focused) {
      focused = null;
      exitRoom();
      $('btn-out').hidden = true;
      flyTo(home.pos, home.target);
    }
  }
}
addEventListener('hashchange', route);
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
  // closing a page opened from inside a door returns to that door's room; otherwise back to the box
  const info = location.hash.match(/^#\/door\/(\w+)\/info$/);
  location.hash = info ? `/door/${info[1]}` : (focused && mode === 'room' ? `/door/${focused}` : '');
}));
$('btn-out').addEventListener('click', () => { location.hash = ''; });
document.querySelectorAll('[data-book]').forEach((b) => b.addEventListener('click', () => { location.hash = `/book/${b.dataset.book}`; }));
$('btn-decoder').addEventListener('click', () => { location.hash = '/decoder'; });
$('btn-table').addEventListener('click', () => { location.hash = '/table'; });
// everything collected (not the game books) can be laid out on the table
// the box pieces come first so they sit underneath: some puzzles need things placed on the box
const BOX_PIECES = [
  { key: 'box:front', name: 'Box: door front', front: 'models/box_front.webp', size: 1.7 },
  { key: 'box:cover', name: 'Box: cover', front: 'models/flap_outer.webp', size: 1.4 },
  { key: 'box:lid', name: 'Box: lid inner', front: 'models/flap_inner.webp', size: 1.4 },
].map((p) => ({ ...p, group: 'Box pieces', groupOrder: -1 }));
function tableItems() {
  const out = BOX_PIECES.map((p) => ({ ...p, back: null }));
  // the newest unlocked day is "today": only its items start on the table
  const latest = Math.max(0, ...[...unlocked.values()].map((m) => m.dayNum ?? 0));
  for (const [id, meta] of unlocked) {
    const g = { group: meta.day || 'Other', groupOrder: meta.dayNum ?? 999, startOn: (meta.dayNum ?? 0) === latest };
    (meta.items || []).forEach((it, n) => {
      if (it.category === 'game' || it.widget) return; // interactive pieces are not laid out on the table
      out.push({ key: `${id}:${n}`, name: it.name, front: itemSrc(id, it.front), back: it.back ? itemSrc(id, it.back) : null, size: it.tableSize, ...g });
    });
    // pictures that go on the table but are not collected items (e.g. a page of the story sheet)
    (meta.tableExtras || []).forEach((it, n) => {
      out.push({ key: `${id}:x${n}`, name: it.name, front: itemSrc(id, it.front), back: null, size: it.size, ...g });
    });
  }
  return out;
}
$('btn-inv').addEventListener('click', () => { location.hash = '/inventory'; });

function decoderCard() {
  const li = document.createElement('li');
  li.className = 'inv-card';
  const pic = document.createElement('div');
  pic.className = 'flip';
  pic.appendChild(Object.assign(document.createElement('img'), { src: 'assets/decoder/board_front.webp', alt: 'Decoder table', className: 'f' }));
  pic.addEventListener('click', () => { location.hash = '/decoder'; });
  li.append(pic, Object.assign(document.createElement('span'), { textContent: 'Decoder table (tap to open)' }));
  return li;
}

// Collected items are grouped: "Game materials" first (things you start with, not tied to a day),
// then one section per day (from each door's "day" / "dayNum"). An item with "category": "game"
// goes in the first group; everything else goes under its door's day.
function buildInventory() {
  const root = $('inv-list');
  root.replaceChildren();
  const game = { title: 'Game materials', order: -1, cards: [decoderCard()] };
  const days = new Map();
  const dayGroup = (meta) => {
    const key = meta.day || 'Other';
    if (!days.has(key)) days.set(key, { title: key, order: meta.dayNum ?? 999, cards: [] });
    return days.get(key);
  };
  for (const [id, meta] of unlocked) {
    for (const it of meta.items || []) (it.category === 'game' ? game : dayGroup(meta)).cards.push(itemCard(id, it));
    if (meta.item) {
      const li = document.createElement('li');
      li.appendChild(Object.assign(document.createElement('a'), { href: `#/door/${id}`, textContent: meta.item.name || meta.title || 'Item' }));
      dayGroup(meta).cards.push(li);
    }
  }
  const waiting = [...unlocked].some(([id, meta]) => !hasSeen(id) && (meta.items || []).some((it) => it.category !== 'game'));
  $('inv-note').hidden = !waiting;
  for (const g of [game, ...[...days.values()].sort((x, y) => y.order - x.order)]) { // newest day first
    const head = Object.assign(document.createElement('h3'), { className: 'inv-head', textContent: g.title });
    const grid = Object.assign(document.createElement('ul'), { className: 'inv-grid' });
    grid.append(...g.cards);
    root.append(head, grid);
  }
}

// a collected item tile: click to zoom in
function itemCard(id, it) {
  const li = document.createElement('li');
  // dimmed until its door has been opened (game materials are never behind a door)
  li.className = 'inv-card' + (it.category === 'game' || hasSeen(id) ? '' : ' dim');
  const pic = document.createElement('div');
  pic.className = 'flip';
  pic.style.cursor = it.widget ? 'pointer' : 'zoom-in';
  pic.appendChild(Object.assign(document.createElement('img'), { src: itemSrc(id, it.front), alt: it.name, className: 'f' }));
  pic.addEventListener('click', () => (it.widget ? openCube() : openZoom(id, it)));
  li.append(pic, Object.assign(document.createElement('span'), { textContent: `${it.name} (tap to enlarge)` }));
  return li;
}

// zoomed view of one item; cards with a back can be turned over
let zoomState = null;
function openZoom(id, it) {
  zoomState = { src: [itemSrc(id, it.front), it.back ? itemSrc(id, it.back) : null], side: 0 };
  $('zoom-img').src = zoomState.src[0];
  $('zoom-img').alt = it.name;
  $('zoom-cap').textContent = it.name;
  $('zoom-flip').hidden = !it.back;
  $('zoom').hidden = false;
}
function closeZoom() { $('zoom').hidden = true; zoomState = null; }
function flipZoom() {
  if (!zoomState || !zoomState.src[1]) return;
  const img = $('zoom-img');
  img.classList.add('turning');
  setTimeout(() => {
    zoomState.side ^= 1;
    img.src = zoomState.src[zoomState.side];
    img.classList.remove('turning');
  }, 180);
}
$('zoom-close').addEventListener('click', closeZoom);
$('zoom-flip').addEventListener('click', flipZoom);
$('zoom-img').addEventListener('click', flipZoom);
$('zoom').addEventListener('click', (e) => { if (e.target.id === 'zoom') closeZoom(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && zoomState) closeZoom(); });

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  if (tw) {
    const k = Math.min((now - tw.start) / tw.ms, 1), e = ease(k);
    camera.position.lerpVectors(tw.p0, tw.p1, e);
    controls.target.lerpVectors(tw.t0, tw.t1, e);
    if (k === 1) { tw.res(); tw = null; }
  }
  for (let i = wobbles.length - 1; i >= 0; i--) {
    const w = wobbles[i], t = (now - w.t0) / 400;
    if (t >= 1) { w.node.rotation.z = 0; wobbles.splice(i, 1); } else w.node.rotation.z = Math.sin(t * 25) * 0.05 * (1 - t);
  }
  if (lid) {
    const k = Math.min((now - lid.t0) / lid.ms, 1);
    flap.rotation.x = -Math.PI * ease(k); // swings out toward the viewer, then up
    if (k === 1) lid = null;
  }
  if (mode === 'box') updateShimmer(now);
  currentRoom?.update();
  controls.update();
  renderer.render(activeScene, camera);
}
requestAnimationFrame(frame);
$('ld-fill').style.width = '100%';
await new Promise((r) => setTimeout(r, Math.max(350, 1600 - performance.now()))); // let the loading screen be seen
$('loading').classList.add('done');
document.body.classList.remove('loading');
if (lidOpen && !location.hash.slice(1)) setTimeout(maybeWelcome, 800); // reduced-motion visitors skip the lid, so welcome them here
setTimeout(() => $('loading').remove(), 1000);
route();

function buildFlap(bb) {
  const size = bb.getSize(new THREE.Vector3());
  const W = size.x, H = size.y, T = 0.05, D = boxDepth ?? size.z; // panel width/height/thickness; rim stands as tall as the box is deep
  const loader = new THREE.TextureLoader();
  const mat = (file, color, rot = 0) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    loader.load(`models/${file}`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      if (rot) { t.center.set(0.5, 0.5); t.rotation = rot; }
      m.map = t; m.color.set(0xffffff); m.needsUpdate = true;
    }, undefined, () => {});
    return m;
  };
  const inner = mat('flap_inner.webp', 0x1b1f45, Math.PI); // turned so it reads upright once the lid is open
  const outer = mat('flap_outer.webp', 0x2a1a10);
  const wall = mat('flap_wall.webp', 0x14122a);
  const edge = new THREE.MeshStandardMaterial({ color: 0x14122a });

  // Built as a closed lid hanging from the hinge (inner face toward the box, rim toward the box);
  // then rotated 180° about the hinge so it lies open above the box, inner face toward the viewer.
  const lid = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(W, H, T), [edge, edge, edge, edge, outer, inner]); // +z outer, -z inner
  panel.position.set(0, -H / 2, T / 2);
  lid.add(panel);
  const mk = (w, h, d, x, y) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
    s.position.set(x, y, -D / 2);
    lid.add(s);
  };
  mk(T, H, D, -W / 2 + T / 2, -H / 2); // left
  mk(T, H, D, W / 2 - T / 2, -H / 2);  // right
  mk(W, T, D, 0, -H + T / 2);          // far (top, once open)

  const hinge = new THREE.Group();
  hinge.position.set(bb.getCenter(new THREE.Vector3()).x, bb.max.y, bb.max.z);
  hinge.add(lid);
  hinge.rotation.x = Math.PI;
  return hinge;
}
