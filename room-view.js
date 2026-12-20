import * as THREE from 'three';

// A door is a little room: five walls (back, left, right, floor, ceiling) open at the front,
// and a flap hinged on its right edge. Textures are looked up in doors/<id>/ (names can be
// overridden with "room": {...} in door.json):
//   room_back.webp room_left.webp room_right.webp room_floor.webp room_ceiling.webp
//   flap_inside.webp   (what you see on the back of the open flap)
//   flap_outside.webp  (optional; defaults to this door's patch of the calendar face)
const loader = new THREE.TextureLoader();
const load = (url) => new Promise((res) => loader.load(url, (t) => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t);
}, undefined, () => res(null)));

export const ROOM = { W: 1.25, H: 1.0, D: 0.9 };
const OPEN = 2.6; // radians; 0 = shut

export async function buildRoom(id, meta, outsideDefault) {
  const { W, H, D } = ROOM;
  const base = `doors/${id}/`;
  const n = (meta && meta.room) || {};
  const file = (k, d) => base + (n[k] || d);
  const [back, left, right, floor, ceil, inside, outside] = await Promise.all([
    load(file('back', 'room_back.webp')), load(file('left', 'room_left.webp')), load(file('right', 'room_right.webp')),
    load(file('floor', 'room_floor.webp')), load(file('ceiling', 'room_ceiling.webp')),
    load(file('inside', 'flap_inside.webp')), load(file('outside', 'flap_outside.webp')),
  ]);

  const group = new THREE.Group();
  const basic = (tex, color, side = THREE.FrontSide) =>
    new THREE.MeshBasicMaterial({ map: tex || null, color: tex ? 0xffffff : color, side });

  const wall = (w, h, tex, color, pos, rot) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(tex, color)));
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(null, 0x14161e, THREE.BackSide));
    o.position.z = -0.004;
    g.add(o);
    g.position.set(...pos); g.rotation.set(...rot);
    group.add(g);
  };
  wall(W, H, back, 0x6f78a8, [0, 0, -D / 2], [0, 0, 0]);
  wall(D, H, left, 0x626b9a, [-W / 2, 0, 0], [0, Math.PI / 2, 0]);
  wall(D, H, right, 0x626b9a, [W / 2, 0, 0], [0, -Math.PI / 2, 0]);
  wall(W, D, floor, 0x4b5278, [0, -H / 2, 0], [-Math.PI / 2, 0, 0]);
  wall(W, D, ceil, 0x8890b8, [0, H / 2, 0], [Math.PI / 2, 0, 0]);

  // ---- the flap: hinged on the room's right edge, finger notch on its free (left) edge ----
  // Local x runs from 0 (hinge) to -W (free edge). When open it lies folded out to the right.
  const rad = 0.12 * H, cy = 0.62 * H;
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0, H); s.lineTo(-W, H); s.lineTo(-W, cy + rad);
  s.absarc(-W, cy, rad, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(-W, 0); s.closePath();
  const geo = new THREE.ShapeGeometry(s, 24);
  const geoIn = geo.clone();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    geo.attributes.uv.setXY(i, (pos.getX(i) + W) / W, pos.getY(i) / H);   // outside: read from the front
    geoIn.attributes.uv.setXY(i, -pos.getX(i) / W, pos.getY(i) / H);      // inside: read once it is folded open
  }

  const outTex = outside || outsideDefault || null;
  const outer = new THREE.Mesh(geo, basic(outTex, 0x1b1f45));
  const inner = new THREE.Mesh(geoIn, basic(inside, 0x232a5a, THREE.BackSide));
  const flapGroup = new THREE.Group();
  flapGroup.add(outer, inner);
  outer.position.y = inner.position.y = -H / 2;
  const hinge = new THREE.Group();
  hinge.position.set(W / 2, 0, D / 2 + 0.003);
  hinge.add(flapGroup);
  hinge.rotation.y = OPEN;
  group.add(hinge);

  let target = OPEN;
  return {
    group,
    flapMeshes: [outer, inner],
    isOpen: () => target !== 0,
    shut() { hinge.rotation.y = 0; target = 0; },
    open() { target = OPEN; },
    toggle() { target = target === 0 ? OPEN : 0; },
    update() { hinge.rotation.y += (target - hinge.rotation.y) * 0.12; },
  };
}
