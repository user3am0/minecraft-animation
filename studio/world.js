// Voxel world built from official Minecraft block textures (./mc/blocks, fetched at render time).
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = {};
function tex(name) {
  if (cache[name]) return cache[name];
  const t = loader.load(`./mc/blocks/${name}.png`);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return (cache[name] = t);
}
const M = (name, o = {}) => new THREE.MeshStandardMaterial({ map: tex(name), roughness: 0.95, ...o });
const GRASS_TINT = 0x8ec45f, LEAF_TINT = 0x6aa84a;

// Block definitions: 6 materials in BoxGeometry order (+x,-x,+y,-y,+z,-z)
function defs() {
  const side = (s, top, bottom = top) => [s, s, top, bottom, s, s];
  const all = m => [m, m, m, m, m, m];
  const grassTop = M('grass_top', { color: GRASS_TINT });
  return {
    grass: side(M('grass_side_carried'), grassTop, M('dirt')),
    dirt: all(M('dirt')),
    path: side(M('grass_path_side'), M('grass_path_top'), M('dirt')),
    cobble: all(M('cobblestone')),
    oak_planks: all(M('planks_oak')),
    oak_log: side(M('log_oak'), M('log_oak_top')),
    cherry_planks: all(M('cherry_planks')),
    cherry_log: side(M('cherry_log_side'), M('cherry_log_top')),
    stripped_cherry: side(M('stripped_cherry_log_side'), M('stripped_cherry_log_top')),
    pink_wool: all(M('wool_colored_pink')),
    pink_glass: all(M('glass_pink', { transparent: true, opacity: 0.75, depthWrite: false })),
    cherry_leaves: all(M('cherry_leaves', { alphaTest: 0.4, side: THREE.DoubleSide })),
    oak_leaves: all(M('leaves_oak', { alphaTest: 0.4, side: THREE.DoubleSide, color: LEAF_TINT })),
    hay: side(M('hay_block_side'), M('hay_block_top')),
    farmland: side(M('dirt'), M('farmland_wet'), M('dirt')),
  };
}

export class World {
  constructor(scene) {
    this.scene = scene; this.blocks = new Map(); this.D = defs(); this.extra = new THREE.Group(); scene.add(this.extra);
  }
  key(x, y, z) { return `${x},${y},${z}`; }
  set(x, y, z, type) { if (type) this.blocks.set(this.key(x, y, z), type); else this.blocks.delete(this.key(x, y, z)); }
  get(x, y, z) { return this.blocks.get(this.key(x, y, z)); }
  fill(x0, y0, z0, x1, y1, z1, type) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
        for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, y, z, type);
  }
  ground(x, z) { for (let y = 30; y >= -5; y--) { const b = this.get(x, y, z); if (b && !b.includes('leaves')) return y + 1; } return 0; }

  // Builds instanced meshes; fully hidden blocks are culled.
  build() {
    const opaque = t => t && !['pink_glass', 'cherry_leaves', 'oak_leaves'].includes(t);
    const groups = {};
    for (const [k, t] of this.blocks) {
      const [x, y, z] = k.split(',').map(Number);
      const hidden = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].every(([a,b,c]) => opaque(this.get(x+a,y+b,z+c)));
      if (hidden) continue;
      (groups[t] ||= []).push([x, y, z]);
    }
    const geo = new THREE.BoxGeometry(1, 1, 1); const m4 = new THREE.Matrix4();
    for (const t in groups) {
      const inst = new THREE.InstancedMesh(geo, this.D[t], groups[t].length);
      groups[t].forEach(([x, y, z], i) => { m4.makeTranslation(x + 0.5, y + 0.5, z + 0.5); inst.setMatrixAt(i, m4); });
      inst.castShadow = !t.includes('glass'); inst.receiveShadow = true;
      this.scene.add(inst);
    }
  }

  // Crossed-quad plants (flowers, tall grass, petals)
  plant(x, y, z, name, tint) {
    const m = new THREE.MeshStandardMaterial({ map: tex(name), alphaTest: 0.4, side: THREE.DoubleSide, color: tint || 0xffffff });
    for (const r of [Math.PI / 4, -Math.PI / 4]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      p.position.set(x + 0.5, y + 0.5, z + 0.5); p.rotation.y = r; this.extra.add(p);
    }
  }
  petals(x, y, z) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: tex('pink_petals'), alphaTest: 0.3, side: THREE.DoubleSide }));
    p.rotation.x = -Math.PI / 2; p.rotation.z = ((x * 7 + z * 3) % 4) * Math.PI / 2; p.position.set(x + 0.5, y + 0.02, z + 0.5); p.receiveShadow = true; this.extra.add(p);
  }
  door(x, y, z, kind = 'cherry', rotY = 0) {
    const lower = kind === 'cherry' ? 'cherry_door_bottom' : 'door_wood_lower';
    const upper = kind === 'cherry' ? 'cherry_door_top' : 'door_wood_upper';
    const g = new THREE.Group(); g.position.set(x + 0.5, y, z + 0.5); g.rotation.y = rotY; this.extra.add(g);
    const hinge = new THREE.Group(); hinge.position.set(-0.5, 0, 0.41); g.add(hinge);
    [[lower, 0.5], [upper, 1.5]].forEach(([n, yy]) => {
      const d = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 3 / 16), new THREE.MeshStandardMaterial({ map: tex(n), alphaTest: 0.4 }));
      d.position.set(0.5, yy, 0); d.castShadow = true; hinge.add(d);
    });
    return hinge; // rotate hinge.rotation.y to open/close (animation)
  }
  lantern(x, y, z) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(6 / 16, 7 / 16, 6 / 16), new THREE.MeshStandardMaterial({ color: 0x3b3b42, emissive: 0xffb347, emissiveIntensity: 1.2 }));
    l.position.set(x + 0.5, y + 7 / 32, z + 0.5); this.extra.add(l);
    const pl = new THREE.PointLight(0xffb05a, 2.2, 7, 1.6); pl.position.copy(l.position); this.extra.add(pl);
    return pl;
  }
}

// ---------- builders ----------
export function terrain(w, x0, z0, x1, z1) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { w.set(x, -1, z, 'dirt'); w.set(x, 0, z, 'grass'); }
}

// Sin's small pink cottage (baby-sized): cherry planks, pink stripped-cherry corners, pink glass, pink wool roof.
// Front (door) faces +z. (x, z) = front-left corner, floor at y=0.
export function pinkHouse(w, x, z) {
  const W = 5, D = 5, H = 3;
  w.fill(x, 0, z - D + 1, x + W - 1, 0, z, 'cherry_planks');
  for (let y = 1; y <= H; y++) for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
    const ex = i === 0 || i === W - 1, ez = j === 0 || j === D - 1;
    if (!ex && !ez) continue;
    w.set(x + i, y, z - j, ex && ez ? 'stripped_cherry' : 'cherry_planks');
  }
  const dx = x + 2; w.set(dx, 1, z); w.set(dx, 2, z);
  w.set(x + 1, 2, z, 'pink_glass'); w.set(x + 3, 2, z, 'pink_glass');
  w.set(x, 2, z - 2, 'pink_glass'); w.set(x + W - 1, 2, z - 2, 'pink_glass');
  for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) w.set(x + i, H + 1, z - j, 'cherry_planks'); // ceiling
  for (let s = 0; s <= 2; s++) {                                   // stepped wool roof, ridge along z
    const y = H + 1 + s;
    for (let i = -1 + s; i <= W - s; i++) for (let j = -1; j <= D; j++) {
      if (s < 2 && i > -1 + s && i < W - s) continue;
      w.set(x + i, y, z - j, 'pink_wool');
    }
  }
  for (let i = 1; i <= W - 2; i++) { w.set(x + i, H + 2, z, 'cherry_planks'); w.set(x + i, H + 2, z - D + 1, 'cherry_planks'); } // gables
  const door = w.door(dx, 1, z, 'cherry', 0);
  w.lantern(x + W - 1, 1, z + 1);
  return { door, doorPos: new THREE.Vector3(dx + 0.5, 1, z + 1.2) };
}

// Sakura (cherry) tree: leaning trunk with a wide pink canopy and falling petals on the ground.
export function sakura(w, x, z) {
  const trunk = [[0, 1, 0], [0, 2, 0], [0, 3, 0], [0, 4, 0], [1, 5, 0], [2, 6, 0], [-1, 5, 0], [-1, 6, 1]];
  trunk.forEach(([a, b, c]) => w.set(x + a, b, z + c, 'cherry_log'));
  const blob = (cx, cy, cz, r, ry) => {
    for (let a = -r; a <= r; a++) for (let b = -ry; b <= ry; b++) for (let c = -r; c <= r; c++) {
      const d = (a * a) / (r * r) + (b * b) / (ry * ry) + (c * c) / (r * r);
      const n = ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & 7;
      if (d <= 1 - (n === 0 ? 0.25 : 0)) if (!w.get(cx + a, cy + b, cz + c)) w.set(cx + a, cy + b, cz + c, 'cherry_leaves');
    }
  };
  blob(x + 2, 7, z, 3, 2); blob(x - 1, 7, z + 1, 3, 2); blob(x, 8, z, 3, 1);
  for (let a = -5; a <= 5; a++) for (let c = -4; c <= 4; c++) if (((a * 31 + c * 17) & 3) === 0) w.petals(x + a, 1, z + c);
}

// Simple plains villager houses (oak + cobblestone), door facing +z
export function villagerHouse(w, x, z) {
  const W = 5, D = 5;
  w.fill(x, 0, z - D + 1, x + W - 1, 0, z, 'cobble');
  for (let y = 1; y <= 3; y++) for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
    const ex = i === 0 || i === W - 1, ez = j === 0 || j === D - 1; if (!ex && !ez) continue;
    w.set(x + i, y, z - j, ex && ez ? 'oak_log' : (y === 1 ? 'cobble' : 'oak_planks'));
  }
  w.set(x + 2, 1, z); w.set(x + 2, 2, z);
  for (let s = 0; s < 3; s++) for (let i = -1 + s; i <= W - s; i++) for (let j = -1; j <= D; j++) w.set(x + i, 4 + s, z - j, 'oak_planks');
  const door = w.door(x + 2, 1, z, 'oak', 0);
  w.lantern(x + 4, 1, z + 1);
  return { door, doorPos: new THREE.Vector3(x + 2.5, 1, z + 1.2) };
}

export function farm(w, x, z) {
  w.fill(x, 0, z, x + 4, 0, z + 2, 'farmland');
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) w.plant(x + i, 1, z + j, 'wheat_stage_7');
}

export function oakTree(w, x, z) {
  for (let y = 1; y <= 5; y++) w.set(x, y, z, 'oak_log');
  for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) for (let y = 4; y <= 5; y++) {
    if (Math.abs(a) === 2 && Math.abs(c) === 2) continue; if (!w.get(x + a, y, z + c)) w.set(x + a, y, z + c, 'oak_leaves');
  }
  for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let y = 6; y <= 7; y++) {
    if (y === 7 && Math.abs(a) + Math.abs(c) === 2) continue; if (!w.get(x + a, y, z + c)) w.set(x + a, y, z + c, 'oak_leaves');
  }
}
