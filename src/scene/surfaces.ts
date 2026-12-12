import * as THREE from 'three';
import { ringPoints } from '../data/bowlPath';
import type { BowlShape, StadiumData } from '../data/types';
import { QuadBuilder, type V3 } from './geo';

/**
 * Playing surfaces for the sports other than football: a cricket field, a basketball court and
 * a Formula 1 start/finish straight. Each returns the same kind of group as the football pitch.
 * Anything tall enough to matter to the free camera goes in a child group named
 * 'venue-structures', which the clearance grid takes in.
 */

const UP: V3 = [0, 1, 0];

/* ---------- shared helpers ---------- */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Deterministic random numbers, so every load draws the same surface. */
function random(seed: number): () => number {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Flat area inside the bowl's front row, `inset` metres in from it, with UVs over its bounding box. */
function bowlFloor(shape: BowlShape, inset: number): { geo: THREE.BufferGeometry; minX: number; minZ: number; w: number; h: number } {
  const pts = ringPoints(shape, -inset, 24);
  const outline = new THREE.Shape();
  pts.forEach((p, i) => (i === 0 ? outline.moveTo(p.x, -p.z) : outline.lineTo(p.x, -p.z)));
  outline.closePath();
  const geo = new THREE.ShapeGeometry(outline);
  geo.rotateX(-Math.PI / 2);
  const xs = pts.map((p) => p.x);
  const zs = pts.map((p) => p.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...zs) - minZ;
  // u along x; v along z, with v = 1 at the smallest z (the top of the canvas).
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - minX) / w, 1 - (pos.getZ(i) - minZ) / h);
  uv.needsUpdate = true;
  return { geo, minX, minZ, w, h };
}

/** A flat rectangle lying on the ground, centred on (x, z), size along x and z. */
function flat(sx: number, sz: number, material: THREE.Material, x = 0, z = 0, y = 0.02): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

function box(sx: number, sy: number, sz: number, material: THREE.Material, x: number, y: number, z: number, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

const decal = (map: THREE.Texture, opts: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...opts });

/* ---------- cricket ---------- */

/** Half the distance between the two sets of stumps (22 yards). */
const WICKET_HALF = 20.12 / 2;

function cricketGrass(w: number, h: number, minX: number, minZ: number, maxAnisotropy: number): THREE.CanvasTexture {
  const px = 2048 / w;
  const [c, ctx] = canvas(2048, Math.round(h * px));
  const X = (x: number) => (x - minX) * px;
  const Z = (z: number) => (z - minZ) * px;
  ctx.fillStyle = '#3d8c3e';
  ctx.fillRect(0, 0, c.width, c.height);
  // Mown in stripes along the wicket, then the square in the middle, a shade lighter.
  const stripe = 7;
  for (let i = 0; (i * stripe) < w; i++) {
    if (i % 2) continue;
    ctx.fillStyle = '#358035';
    ctx.fillRect(i * stripe * px, 0, stripe * px + 1, c.height);
  }
  ctx.fillStyle = 'rgba(190, 200, 120, 0.18)';
  ctx.fillRect(X(-15), Z(-14), 30 * px, 28 * px);
  // The 30-yard circle: half circles round each set of stumps, joined by straight lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(2, 0.15 * px);
  const r = 27.43;
  ctx.beginPath();
  ctx.arc(X(WICKET_HALF), Z(0), r * px, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(X(-WICKET_HALF), Z(r));
  ctx.arc(X(-WICKET_HALF), Z(0), r * px, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.closePath();
  ctx.stroke();
  const rand = random(4242);
  for (let i = 0; i < 40000; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rand() * c.width, rand() * c.height, 2 + rand() * 3, 1 + rand() * 2);
  }
  return texture(c, maxAnisotropy);
}

/** The 22-yard strip with its creases, as its own high-resolution decal. */
function cricketStrip(maxAnisotropy: number): THREE.Mesh {
  const L = 26;
  const W = 4;
  const px = 48;
  const [c, ctx] = canvas(L * px, W * px);
  const X = (x: number) => (x + L / 2) * px;
  const Z = (z: number) => (z + W / 2) * px;
  ctx.fillStyle = '#c9b27c';
  ctx.fillRect(0, 0, c.width, c.height);
  // Worn patches where the bowlers land and the batters stand.
  for (const s of [-1, 1]) {
    const g = ctx.createRadialGradient(X(s * 7), Z(0), 0, X(s * 7), Z(0), 3 * px);
    g.addColorStop(0, 'rgba(150, 115, 70, 0.55)');
    g.addColorStop(1, 'rgba(150, 115, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.fillStyle = '#ffffff';
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const t = 0.05 * px;
    ctx.fillRect(Math.min(X(x0), X(x1)) - t / 2, Math.min(Z(z0), Z(z1)) - t / 2, Math.abs(X(x1) - X(x0)) + t, Math.abs(Z(z1) - Z(z0)) + t);
  };
  for (const s of [-1, 1]) {
    const stumps = s * WICKET_HALF;
    const popping = s * (WICKET_HALF - 1.22);
    line(stumps, -1.32, stumps, 1.32); // bowling crease
    line(popping, -1.83, popping, 1.83); // popping crease
    for (const z of [-1.32, 1.32]) line(popping, z, stumps + s * 2.44, z); // return creases
  }
  const rand = random(99);
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(rand() * c.width, rand() * c.height, 1 + rand() * 2, 1 + rand() * 2);
  }
  const m = flat(L, W, decal(texture(c, maxAnisotropy)), 0, 0, 0.02);
  m.name = 'cricket-strip';
  return m;
}

function stumps(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xeadcb4, roughness: 0.6 });
  const H = 0.711;
  for (const s of [-1, 1]) {
    for (const z of [-0.11, 0, 0.11]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, H, 8), wood);
      m.position.set(s * WICKET_HALF, H / 2, z);
      m.castShadow = true;
      g.add(m);
    }
    for (const z of [-0.055, 0.055]) {
      const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), wood);
      bail.rotation.x = Math.PI / 2;
      bail.position.set(s * WICKET_HALF, H + 0.012, z);
      g.add(bail);
    }
  }
  g.name = 'stumps';
  return g;
}

function boundaryRope(shape: BowlShape): THREE.Mesh {
  const pts = ringPoints(shape, -5, 24).map((p) => new THREE.Vector3(p.x, 0.12, p.z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 600, 0.12, 6, true), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 }));
  m.castShadow = true;
  m.name = 'boundary-rope';
  return m;
}

function buildCricket(data: StadiumData, maxAnisotropy: number): THREE.Group {
  const shape = data.shell!.shape;
  const g = new THREE.Group();
  const floor = bowlFloor(shape, 0);
  const grass = new THREE.Mesh(
    floor.geo,
    new THREE.MeshStandardMaterial({ map: cricketGrass(floor.w, floor.h, floor.minX, floor.minZ, maxAnisotropy), roughness: 1 }),
  );
  grass.position.y = 0.01;
  grass.receiveShadow = true;
  grass.name = 'grass';
  g.add(grass, cricketStrip(maxAnisotropy), stumps(), boundaryRope(shape));
  return g;
}

/* ---------- basketball ---------- */

const COURT_L = 28;
const COURT_W = 15;
/** Basket centre from the baseline, and rim height. */
const BASKET_IN = 1.575;
const RIM_Y = 3.05;

function courtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const apron = 2;
  const L = COURT_L + apron * 2;
  const W = COURT_W + apron * 2;
  const px = 48;
  const [c, ctx] = canvas(L * px, W * px);
  const X = (x: number) => (x + L / 2) * px;
  const Z = (z: number) => (z + W / 2) * px;

  // Maple boards, along the length.
  const rand = random(7);
  const plank = 0.12 * px;
  for (let y = 0; y < c.height; y += plank) {
    let x = -rand() * 3 * px;
    while (x < c.width) {
      const len = (1.5 + rand() * 2.5) * px;
      const t = rand();
      ctx.fillStyle = `rgb(${200 + t * 22}, ${148 + t * 20}, ${90 + t * 16})`;
      ctx.fillRect(x, y, len - 1, plank - 1);
      x += len;
    }
  }
  // Painted apron and keys.
  const paint = 'rgba(85, 37, 131, 0.92)';
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, c.width, apron * px);
  ctx.fillRect(0, c.height - apron * px, c.width, apron * px);
  ctx.fillRect(0, 0, apron * px, c.height);
  ctx.fillRect(c.width - apron * px, 0, apron * px, c.height);
  const hl = COURT_L / 2;
  for (const s of [-1, 1]) {
    const x0 = s * hl;
    const x1 = s * (hl - 5.8);
    ctx.fillRect(Math.min(X(x0), X(x1)), Z(-2.45), Math.abs(X(x1) - X(x0)), 4.9 * px);
  }
  ctx.fillStyle = 'rgba(253, 185, 39, 0.9)';
  ctx.beginPath();
  ctx.arc(X(0), Z(0), 1.8 * px, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.05 * px;
  ctx.strokeRect(X(-hl), Z(-COURT_W / 2), COURT_L * px, COURT_W * px);
  ctx.beginPath();
  ctx.moveTo(X(0), Z(-COURT_W / 2));
  ctx.lineTo(X(0), Z(COURT_W / 2));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(0), Z(0), 1.8 * px, 0, Math.PI * 2);
  ctx.stroke();
  for (const s of [-1, 1]) {
    const base = s * hl;
    const ft = s * (hl - 5.8);
    const basket = s * (hl - BASKET_IN);
    ctx.strokeRect(Math.min(X(base), X(ft)), Z(-2.45), 5.8 * px, 4.9 * px);
    ctx.beginPath();
    ctx.arc(X(ft), Z(0), 1.8 * px, 0, Math.PI * 2);
    ctx.stroke();
    // Restricted area and the three-point line: straight from the baseline 0.9 m in from each
    // sideline, then an arc of 6.75 m round the basket.
    const towardsCentre = s > 0 ? Math.PI : 0;
    ctx.beginPath();
    ctx.arc(X(basket), Z(0), 1.25 * px, towardsCentre - Math.PI / 2, towardsCentre + Math.PI / 2);
    ctx.stroke();
    const side = COURT_W / 2 - 0.9;
    const reach = Math.sqrt(6.75 ** 2 - side ** 2);
    const half = Math.atan2(side, reach);
    ctx.beginPath();
    ctx.moveTo(X(base), Z(-side));
    ctx.lineTo(X(basket - s * reach), Z(-side));
    ctx.arc(X(basket), Z(0), 6.75 * px, towardsCentre + s * half, towardsCentre - s * half, s > 0);
    ctx.lineTo(X(base), Z(side));
    ctx.stroke();
  }
  return texture(c, maxAnisotropy);
}

function hoop(s: number): THREE.Group {
  const g = new THREE.Group();
  const hl = COURT_L / 2;
  const basket = s * (hl - BASKET_IN);
  const boardX = s * (hl - 1.2);
  const orange = new THREE.MeshStandardMaterial({ color: 0xe25822, roughness: 0.5, metalness: 0.3 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.012, 8, 32), orange);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(basket, RIM_Y, 0);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 1.05, 1.8),
    new THREE.MeshStandardMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.35, roughness: 0.1 }),
  );
  glass.position.set(boardX, 2.9 + 0.525, 0);
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.035, 1.05, 1.8)),
    new THREE.LineBasicMaterial({ color: 0xffffff }),
  );
  frame.position.copy(glass.position);
  const square = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.59, 0.45)),
    new THREE.LineBasicMaterial({ color: 0xffffff }),
  );
  square.rotation.y = Math.PI / 2;
  square.position.set(boardX - s * 0.02, RIM_Y + 0.15 + 0.225, 0);
  // Net: lines from the rim down to a narrower ring.
  const net: number[] = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 0.5) / n) * Math.PI * 2;
    net.push(basket + Math.cos(a) * 0.225, RIM_Y, Math.sin(a) * 0.225, basket + Math.cos(b) * 0.14, RIM_Y - 0.42, Math.sin(b) * 0.14);
    net.push(basket + Math.cos(a + Math.PI / n * 2) * 0.225, RIM_Y, Math.sin(a + (Math.PI / n) * 2) * 0.225, basket + Math.cos(b) * 0.14, RIM_Y - 0.42, Math.sin(b) * 0.14);
  }
  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(net, 3));
  const netLines = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
  // Stanchion: a padded base behind the baseline, a post and an arm out to the board.
  const pad = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.8 });
  const baseX = s * (hl + 2.2);
  const arm = Math.abs(baseX - boardX);
  g.add(
    rim,
    glass,
    frame,
    square,
    netLines,
    box(1.4, 1.1, 1.3, pad, baseX, 0.55, 0),
    box(0.25, 2.6, 0.25, pad, baseX - s * 0.3, 1.1 + 1.3, 0),
    box(arm, 0.22, 0.22, pad, (baseX + boardX) / 2, 3.55, 0),
  );
  return g;
}

function scoreboardTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 320);
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#552583';
  ctx.fillRect(16, 16, 230, 140);
  ctx.fillStyle = '#007a33';
  ctx.fillRect(266, 16, 230, 140);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('HOME', 131, 50);
  ctx.fillText('AWAY', 381, 50);
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('88', 131, 115);
  ctx.fillText('84', 381, 115);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('Q4  2:31', 256, 240);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A four-sided screen hung over centre court, its bottom this high. */
function centreScreen(bottom: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'centre-screen';
  const W = 7;
  const H = 4.2;
  const housing = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.6 });
  g.add(box(W + 0.3, H + 0.5, W + 0.3, housing, 0, bottom + (H + 0.5) / 2, 0));
  const tex = scoreboardTexture();
  const screen = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screen);
    m.position.set(Math.sin(a) * (W / 2 + 0.16), bottom + (H + 0.5) / 2, Math.cos(a) * (W / 2 + 0.16));
    m.rotation.y = a;
    g.add(m);
  }
  // Cables up to the roof.
  const cable = new THREE.MeshStandardMaterial({ color: 0x333333 });
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) g.add(box(0.06, 14, 0.06, cable, x, bottom + H + 0.5 + 7, z, false));
  return g;
}

function buildBasketball(data: StadiumData, maxAnisotropy: number): THREE.Group {
  const shape = data.shell!.shape;
  const g = new THREE.Group();
  const floor = bowlFloor(shape, 0);
  const surround = new THREE.Mesh(floor.geo, new THREE.MeshStandardMaterial({ color: 0x24272d, roughness: 0.9 }));
  surround.position.y = 0.005;
  surround.receiveShadow = true;
  surround.name = 'track';
  const court = flat(COURT_L + 4, COURT_W + 4, new THREE.MeshStandardMaterial({ map: courtTexture(maxAnisotropy), roughness: 0.35, metalness: 0.05 }), 0, 0, 0.02);
  court.name = 'court';
  const structures = new THREE.Group();
  structures.name = 'venue-structures';
  // The screen hangs below the roof's inner edge, well clear of the top rows' view of the court.
  const roofs = data.shell!.stands.flatMap((s) => (s?.roof ? [s.roof.innerY] : []));
  const bottom = roofs.length ? Math.max(12, Math.min(...roofs) - 9) : 16;
  structures.add(hoop(-1), hoop(1), centreScreen(bottom));
  // Scorer's table on the near sideline.
  const table = box(8, 0.85, 0.7, new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.5 }), 0, 0.425, -(COURT_W / 2 + 1.7));
  g.add(surround, court, structures, table);
  return g;
}

/* ---------- Formula 1 ---------- */

/** The track runs along x on the grandstand side of the "pitch": z from TRACK_Z0 to TRACK_Z1. */
const TRACK_Z0 = 0;
const TRACK_Z1 = 15;
const TEAM_COLOURS = [0xdc0000, 0xff8700, 0x00d2be, 0x1e41ff, 0x006f62, 0xf2f2f2, 0x2b4562, 0xb6babd];

/** Centre line of the circuit near the stand: the straight, then a bend away from the stand at each end. */
function trackLine(): THREE.Vector2[] {
  const mid = (TRACK_Z0 + TRACK_Z1) / 2;
  const straight = 260;
  const r = 70;
  const pts: THREE.Vector2[] = [];
  const bend = (s: number, reverse: boolean) => {
    const out: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * (Math.PI / 2);
      out.push(new THREE.Vector2(s * (straight + Math.sin(a) * r), mid - r + Math.cos(a) * r));
    }
    out.push(new THREE.Vector2(s * (straight + r), mid - r - 400));
    return reverse ? out.reverse() : out;
  };
  pts.push(...bend(-1, true));
  pts.push(...bend(1, false));
  return pts;
}

/** A ribbon of the given width along a polyline in the ground plane, offset sideways by `offset`. */
function ribbon(line: THREE.Vector2[], width: number, offset = 0, y = 0.02): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const d = new THREE.Vector2().subVectors(b, a).normalize();
    // Left of the direction of travel, in the ground plane (x, z).
    const n = new THREE.Vector2(d.y, -d.x);
    if (i > 0) run += p.distanceTo(line[i - 1]);
    for (const side of [-1, 1]) {
      const o = offset + (side * width) / 2;
      pos.push(p.x + n.x * o, y, p.y + n.y * o);
      uv.push(run, side < 0 ? 0 : 1);
    }
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Winding can face down depending on direction; a flat ribbon is drawn from both sides.
  return geo;
}

function asphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#3b3e44';
  ctx.fillRect(0, 0, 256, 256);
  const rand = random(31);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
  }
  const tex = texture(c, maxAnisotropy);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function stripeTexture(a: string, b: string, n = 2): THREE.CanvasTexture {
  const [c, ctx] = canvas(64 * n, 8);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? b : a;
    ctx.fillRect(i * 64, 0, 64, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function chequer(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 32);
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#111111' : '#f4f4f4';
      ctx.fillRect(i * 16, j * 16, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/** A low-detail single-seater, nose towards +x, sitting on the ground at the origin. */
function car(colour: number): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.35, metalness: 0.4 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.5 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  g.add(box(3.6, 0.42, 0.85, paint, 0, 0.42, 0)); // tub
  g.add(box(1.9, 0.42, 1.55, paint, -0.4, 0.38, 0)); // sidepods
  g.add(box(1.0, 0.55, 0.6, paint, -1.0, 0.78, 0)); // engine cover
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 8), paint);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(2.5, 0.36, 0);
  g.add(nose);
  g.add(box(0.45, 0.05, 1.9, carbon, 2.95, 0.12, 0)); // front wing
  g.add(box(0.4, 0.06, 1.0, paint, -2.35, 0.95, 0)); // rear wing
  for (const z of [-0.5, 0.5]) g.add(box(0.5, 0.45, 0.04, carbon, -2.35, 0.75, z)); // end plates
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.3 }));
  helmet.position.set(0.4, 0.78, 0);
  g.add(helmet);
  for (const [x, r, w] of [[1.75, 0.34, 0.33], [-1.75, 0.36, 0.4]] as const) {
    for (const s of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), tyre);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, r, s * (0.8 + w / 2));
      wheel.castShadow = true;
      g.add(wheel);
    }
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

function garageFront(length: number, height: number): THREE.CanvasTexture {
  const px = 8;
  const [c, ctx] = canvas(Math.round(length * px), Math.round(height * px));
  ctx.fillStyle = '#d9dce1';
  ctx.fillRect(0, 0, c.width, c.height);
  // Hospitality glass along the top floor.
  ctx.fillStyle = '#5f7f9c';
  ctx.fillRect(0, c.height * 0.08, c.width, c.height * 0.3);
  const bay = 13;
  const bays = Math.floor(length / bay);
  const left = (length - bays * bay) / 2;
  for (let i = 0; i < bays; i++) {
    const x = (left + i * bay + 1) * px;
    const team = TEAM_COLOURS[Math.floor(i / 2) % TEAM_COLOURS.length];
    ctx.fillStyle = `#${team.toString(16).padStart(6, '0')}`;
    ctx.fillRect(x, c.height * 0.45, (bay - 2) * px, c.height * 0.07);
    ctx.fillStyle = '#20232a';
    ctx.fillRect(x, c.height * 0.55, (bay - 2) * px, c.height * 0.45);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildF1(data: StadiumData, maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const structures = new THREE.Group();
  structures.name = 'venue-structures';
  const len = data.pitch.length;

  // Grass everywhere round the track, under the pit building and up to the grandstand.
  const grassTex = (() => {
    const [c, ctx] = canvas(256, 256);
    ctx.fillStyle = '#3f8a3c';
    ctx.fillRect(0, 0, 256, 256);
    const rand = random(5);
    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    const t = texture(c, maxAnisotropy);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1100 / 12, 600 / 12);
    return t;
  })();
  const grass = flat(1100, 600, new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }), 0, -280, 0.005);
  grass.name = 'grass';

  const line = trackLine();
  const asphalt = asphaltTexture(maxAnisotropy);
  asphalt.repeat.set(1 / 12, 1);
  const trackMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85, side: THREE.DoubleSide });
  const track = new THREE.Mesh(ribbon(line, TRACK_Z1 - TRACK_Z0, 0, 0.02), trackMat);
  track.receiveShadow = true;
  track.name = 'track';
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const half = (TRACK_Z1 - TRACK_Z0) / 2;
  const edges = [-1, 1].map((s) => new THREE.Mesh(ribbon(line, 0.25, s * (half - 0.3), 0.025), white));
  // Kerbs on both sides through the bends.
  const kerbTex = stripeTexture('#d22', '#f2f2f2');
  kerbTex.repeat.set(1 / 2.5, 1);
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.7, side: THREE.DoubleSide });
  const kerbs = [line.slice(0, 27), line.slice(line.length - 27)].flatMap((part) =>
    [-1, 1].map((s) => new THREE.Mesh(ribbon(part, 1.2, s * (half + 0.6), 0.03), kerbMat)),
  );

  // Start/finish line and the grid boxes behind it (cars race towards +x).
  const startLine = flat(1.2, TRACK_Z1 - TRACK_Z0, decal(chequer(), { side: THREE.DoubleSide }), 0, (TRACK_Z0 + TRACK_Z1) / 2, 0.03);
  startLine.rotation.z = Math.PI / 2;
  startLine.scale.set((TRACK_Z1 - TRACK_Z0) / 1.2, 1.2 / (TRACK_Z1 - TRACK_Z0), 1);
  const grid = new QuadBuilder();
  const slots: Array<[number, number]> = [];
  for (let i = 0; i < 16; i++) {
    const x = -10 - i * 8;
    const z = i % 2 ? TRACK_Z0 + 4.5 : TRACK_Z1 - 4.5;
    slots.push([x, z]);
    const y = 0.03;
    const q = (x0: number, z0: number, x1: number, z1: number) => grid.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], UP);
    q(x, z - 1.1, x + 0.2, z + 1.1);
    q(x - 1.2, z - 1.1, x + 0.2, z - 0.95);
    q(x - 1.2, z + 0.95, x + 0.2, z + 1.1);
  }
  const gridMarks = new THREE.Mesh(grid.build(), white);

  const cars = new THREE.Group();
  cars.name = 'cars';
  slots.slice(0, 10).forEach(([x, z], i) => {
    const c = car(TEAM_COLOURS[i % TEAM_COLOURS.length]);
    c.position.set(x - 2.9, 0, z);
    cars.add(c);
  });

  // Pit wall, pit lane and the garages, across the straight from the grandstand.
  const concrete = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.9 });
  const pitLen = Math.min(len, 280);
  const pitWall = box(pitLen, 1.1, 0.8, concrete, 0, 0.55, TRACK_Z0 - 1.2);
  const pitLane = flat(pitLen + 30, 11, new THREE.MeshStandardMaterial({ map: asphalt.clone(), roughness: 0.85 }), 0, TRACK_Z0 - 7.2, 0.018);
  const laneLine = flat(pitLen, 0.2, white, 0, TRACK_Z0 - 8, 0.025);
  const garageDepth = 18;
  const garageH = 11;
  const garageZ = TRACK_Z0 - 12.7 - garageDepth / 2;
  const garages = box(pitLen, garageH, garageDepth, concrete, 0, garageH / 2, garageZ);
  const frontTex = garageFront(pitLen, garageH);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(pitLen, garageH), new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.7 }));
  front.position.set(0, garageH / 2, garageZ + garageDepth / 2 + 0.02);
  const canopy = box(pitLen, 0.4, 4, concrete, 0, garageH + 0.2, garageZ + garageDepth / 2 + 1.5);

  // Start gantry over the track at the line, five red lights a side.
  const steel = new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.6, metalness: 0.4 });
  const gantry = new THREE.Group();
  gantry.add(box(0.5, 7, 0.5, steel, 1.5, 3.5, TRACK_Z0 - 0.6), box(0.5, 7, 0.5, steel, 1.5, 3.5, TRACK_Z1 + 1.2));
  gantry.add(box(0.8, 1.2, TRACK_Z1 - TRACK_Z0 + 2.4, steel, 1.5, 7.2, (TRACK_Z0 + TRACK_Z1) / 2 + 0.3));
  const red = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1a1a, emissiveIntensity: 1.2 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), red);
      l.position.set(1.5 + side * 0.42, 7.2, (TRACK_Z0 + TRACK_Z1) / 2 - 2.4 + i * 1.2);
      gantry.add(l);
    }
  }

  // Barrier and catch fence between the track and the grandstand.
  const barrierZ = TRACK_Z1 + 3.5;
  const barrier = box(len + 20, 1.0, 0.6, concrete, 0, 0.5, barrierZ);
  const fencePts: number[] = [];
  for (let x = -(len + 20) / 2; x <= (len + 20) / 2; x += 0.6) fencePts.push(x, 1.0, barrierZ, x, 3.6, barrierZ);
  for (let y = 1.4; y <= 3.6; y += 0.6) fencePts.push(-(len + 20) / 2, y, barrierZ, (len + 20) / 2, y, barrierZ);
  const fenceGeo = new THREE.BufferGeometry();
  fenceGeo.setAttribute('position', new THREE.Float32BufferAttribute(fencePts, 3));
  const fence = new THREE.LineSegments(fenceGeo, new THREE.LineBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.35 }));
  fence.name = 'catch-fence';

  structures.add(garages, canopy, gantry);
  g.add(grass, track, ...edges, ...kerbs, startLine, gridMarks, cars, pitWall, pitLane, laneLine, front, barrier, fence, structures);
  return g;
}

/* ---------- cinema ---------- */

/** What plays on the screen: a soft night-sky gradient with a title card, not a real film. */
function screenPicture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(1024, 440);
  const sky = ctx.createLinearGradient(0, 0, 0, 440);
  sky.addColorStop(0, '#0b1a3a');
  sky.addColorStop(0.6, '#3b2a6b');
  sky.addColorStop(1, '#f08a4b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 440);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 90; i++) ctx.fillRect((i * 397) % 1024, (i * 131) % 260, 2, 2);
  ctx.fillStyle = '#1a1030';
  ctx.beginPath();
  ctx.moveTo(0, 440);
  for (let x = 0; x <= 1024; x += 64) ctx.lineTo(x, 360 - 50 * Math.abs(Math.sin(x / 170)));
  ctx.lineTo(1024, 440);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NOW SHOWING', 512, 200);
  return texture(c, maxAnisotropy);
}

/**
 * The front of a cinema auditorium: a dark carpeted floor, a low stage and a large screen in a
 * black masking frame, across the floor from the seats (which face -z).
 */
function buildCinema(data: StadiumData, maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const structures = new THREE.Group();
  structures.name = 'venue-structures';
  const len = data.pitch.length;
  const back = -data.pitch.width / 2;
  const floor = flat(len + 14, data.pitch.width + 24, new THREE.MeshStandardMaterial({ color: 0x2a1d24, roughness: 1 }), 0, 4, 0.01);
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0f, roughness: 0.95 });
  const stage = box(len + 2, 0.9, 2.2, new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.8 }), 0, 0.45, back + 1.1);
  const screenW = len;
  const screenH = screenW / 2.39 + 0.6;
  const screenY = 1.4 + screenH / 2;
  const frame = box(screenW + 1.6, screenH + 1.4, 0.4, black, 0, screenY, back - 0.3);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH),
    new THREE.MeshStandardMaterial({ map: screenPicture(maxAnisotropy), emissive: 0xffffff, emissiveIntensity: 0.9, emissiveMap: screenPicture(maxAnisotropy), roughness: 1 }),
  );
  screen.name = 'cinema-screen';
  screen.position.set(0, screenY, back - 0.08);
  // Side walls with low step lights, so the hall reads as a room from the seats.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a2430, roughness: 0.9 });
  const walls = [-1, 1].map((s) => box(0.4, screenY + screenH / 2 + 1, data.pitch.width + 4, wallMat, s * (len / 2 + 3), (screenY + screenH / 2 + 1) / 2, back + (data.pitch.width + 4) / 2 - 0.5));
  const glow = new THREE.MeshStandardMaterial({ color: 0x201010, emissive: 0xffb347, emissiveIntensity: 1 });
  const lights = [-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => box(0.1, 0.12, 0.5, glow, s * (len / 2 + 2.75), 0.6, back + 2 + i * 3, false)));
  structures.add(frame, ...walls);
  g.add(floor, stage, screen, ...lights, structures);
  return g;
}

/** The playing surface for a sport other than football. */
export function buildSurface(data: StadiumData, maxAnisotropy: number): THREE.Group {
  const g =
    data.sport === 'cricket'
      ? buildCricket(data, maxAnisotropy)
      : data.sport === 'basketball'
        ? buildBasketball(data, maxAnisotropy)
        : data.sport === 'cinema'
          ? buildCinema(data, maxAnisotropy)
          : buildF1(data, maxAnisotropy);
  g.name = 'pitch';
  return g;
}
