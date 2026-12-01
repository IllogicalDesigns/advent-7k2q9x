import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = (id) => document.getElementById(id);
let stop = null; // cleanup for the currently open door

export function hideDoor() {
  if (stop) { stop(); stop = null; }
  $('door-page').hidden = true;
}

export async function showDoor(id, meta) {
  hideDoor();
  const base = `doors/${id}/`;
  const cleanups = [];
  stop = () => cleanups.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

  $('door-title').textContent = meta.title || '';
  const body = $('door-body');
  body.replaceChildren(...(meta.text || []).map((t) => Object.assign(document.createElement('p'), { textContent: t })));
  $('door-images').replaceChildren(...(meta.images || []).map((src) =>
    Object.assign(document.createElement('img'), { src: base + src, loading: 'lazy', alt: '' })));
  const extra = $('door-extra');
  extra.replaceChildren();
  const viewerBox = $('door-viewer');
  viewerBox.replaceChildren();
  viewerBox.hidden = !meta.model;
  $('door-page').hidden = false;
  $('door-page').scrollTop = 0;

  let viewer = null;
  if (meta.model) {
    viewer = await makeViewer(viewerBox, base + meta.model, cleanups);
  }

  // Optional custom interactive bits: doors/<id>/interact.js, default export (ctx) => cleanup?
  if (meta.interact) {
    try {
      const mod = await import(`./doors/${id}/interact.js`);
      const c = await mod.default({ id, meta, base, THREE, container: extra, viewer });
      if (typeof c === 'function') cleanups.push(c);
    } catch (e) { console.error('interact.js failed', e); }
  }
}

async function makeViewer(box, url, cleanups) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  box.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.6));
  const dl = new THREE.DirectionalLight(0xffffff, 2.2);
  dl.position.set(3, 5, 4);
  scene.add(dl);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  let model = null;
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    model = gltf.scene;
    scene.add(model);
    const bb = new THREE.Box3().setFromObject(model);
    const c = bb.getCenter(new THREE.Vector3());
    const r = bb.getSize(new THREE.Vector3()).length() / 2 || 1;
    model.position.sub(c);
    camera.position.set(0, r * 0.4, r * 2.6);
    controls.minDistance = r * 0.5;
    controls.maxDistance = r * 6;
  } catch (e) {
    box.textContent = 'Could not load model.';
    console.error(e);
  }

  const resize = () => {
    const w = box.clientWidth, h = box.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(box);
  resize();

  let raf;
  const loop = () => { raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
  loop();

  cleanups.push(() => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    controls.dispose();
    renderer.dispose();
    box.replaceChildren();
  });
  return { scene, camera, renderer, controls, model };
}
