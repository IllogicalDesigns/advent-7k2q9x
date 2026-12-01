// Twinkling starfield + the occasional gold shooting star, drawn behind the 3D scene.
const cv = document.getElementById('stars');
const g = cv.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LAYERS = [ // density per 10k px², size, drift px/s, brightness
  { d: 0.9, r: 0.7, v: 2, a: 0.5 },
  { d: 0.5, r: 1.1, v: 5, a: 0.75 },
  { d: 0.18, r: 1.7, v: 10, a: 1 },
];
const TINTS = ['#ffffff', '#cfe4ff', '#ffeccd', '#bfeaff'];
let W = 0, H = 0, dpr = 1, stars = [], shot = null, nextShot = 0;

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = [];
  for (const L of LAYERS) {
    const n = Math.round((W * H) / 10000 * L.d);
    for (let i = 0; i < n; i++) stars.push({
      x: Math.random() * W, y: Math.random() * H, L,
      tint: TINTS[(Math.random() * TINTS.length) | 0],
      ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 1.8,
      r: L.r * (0.7 + Math.random() * 0.6),
    });
  }
}
addEventListener('resize', resize);
resize();

function launch(now) {
  const fromLeft = Math.random() < 0.5;
  const ang = (fromLeft ? 1 : -1) * (0.35 + Math.random() * 0.3); // radians below horizontal
  const sp = 0.9 * Math.max(W, 700); // px/s
  shot = {
    x: fromLeft ? -40 : W + 40, y: Math.random() * H * 0.45,
    vx: Math.cos(ang) * sp * (fromLeft ? 1 : -1), vy: Math.abs(Math.sin(ang)) * sp * 0.6,
    t0: now, life: 1.4,
  };
}

function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000;
  g.clearRect(0, 0, W, H);
  for (const s of stars) {
    const tw = still ? 1 : 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
    const x = still ? s.x : ((s.x + t * s.L.v) % W);
    g.globalAlpha = s.L.a * tw;
    g.fillStyle = s.tint;
    g.beginPath(); g.arc(x, s.y, s.r, 0, 6.2832); g.fill();
    if (s.L.r > 1.5 && tw > 0.85) { // bright stars get a tiny cross-glint
      g.globalAlpha = 0.25 * s.L.a;
      g.fillRect(x - 5, s.y - 0.4, 10, 0.8); g.fillRect(x - 0.4, s.y - 5, 0.8, 10);
    }
  }
  g.globalAlpha = 1;
  if (still) return;

  if (!nextShot) nextShot = now + 6000;
  if (!shot && now > nextShot) launch(now);
  if (shot) {
    const k = (now - shot.t0) / 1000 / shot.life;
    if (k >= 1) { shot = null; nextShot = now + 20000 + Math.random() * 20000; return; }
    const e = (now - shot.t0) / 1000;
    const x = shot.x + shot.vx * e, y = shot.y + shot.vy * e;
    const len = 190, mag = Math.hypot(shot.vx, shot.vy);
    const tx = x - (shot.vx / mag) * len, ty = y - (shot.vy / mag) * len;
    const fade = Math.sin(Math.PI * Math.min(1, k)) ** 0.7;
    const grad = g.createLinearGradient(x, y, tx, ty);
    grad.addColorStop(0, `rgba(255,236,170,${fade})`);
    grad.addColorStop(0.25, `rgba(242,193,78,${0.7 * fade})`);
    grad.addColorStop(1, 'rgba(242,193,78,0)');
    g.strokeStyle = grad; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
    g.fillStyle = `rgba(255,248,220,${fade})`;
    g.shadowColor = '#f2c14e'; g.shadowBlur = 14;
    g.beginPath(); g.arc(x, y, 2.6, 0, 6.2832); g.fill();
    g.shadowBlur = 0;
  }
}
requestAnimationFrame(frame);
