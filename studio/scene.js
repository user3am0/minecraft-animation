// Shared scene: Sin's pink house + sakura tree beside the villagers' village.
import * as THREE from 'three';
import { World, terrain, pinkHouse, sakura, villagerHouse, farm, oakTree } from './world.js';
import { createSin } from './sin.js';
import { loadGeo } from './geo.js';

async function img(src) { const i = new Image(); i.src = src; await i.decode(); return i; }
async function layeredTexture(srcs) {
  const imgs = await Promise.all(srcs.map(img));
  const c = document.createElement('canvas'); c.width = imgs[0].width; c.height = imgs[0].height;
  const g = c.getContext('2d'); imgs.forEach(i => g.drawImage(i, 0, 0));
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function buildScene(renderer, { night = false, film = false } = {}) {
  const scene = new THREE.Scene();
  const sky = new THREE.Color(night ? 0x14275a : 0x9fd0f2);
  scene.background = sky; scene.fog = new THREE.Fog(sky, 25, 70);

  const hemi = new THREE.HemisphereLight(night ? 0x5a78c8 : 0xffffff, night ? 0x34405e : 0x7f9a6a, night ? 1.3 : 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(night ? 0xb8c8ff : 0xfff0d8, night ? 1.7 : 2.0);
  sun.position.set(night ? -20 : 25, 35, 18); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
  sun.shadow.bias = -0.0005; scene.add(sun); scene.add(sun.target);

  const w = new World(scene);
  terrain(w, film ? -54 : -34, -30, 30, film ? 30 : 26);
  if (film) { oakTree(w, -6, -24); oakTree(w, -40, 2); oakTree(w, 20, 14); }
  const home = pinkHouse(w, 0, 0);
  sakura(w, 11, -1);
  const vh1 = villagerHouse(w, -14, 1);
  const vh2 = villagerHouse(w, -22, -9);
  const vh3 = villagerHouse(w, -9, -12);
  farm(w, -20, 6);
  // paths linking the houses
  for (let x = -22; x <= 3; x++) w.set(x, 0, 3, 'path');
  for (let z = -6; z <= 3; z++) w.set(-12, 0, z, 'path');
  for (let z = 1; z <= 3; z++) w.set(2, 0, z, 'path');
  if (!film) { w.set(-7, 1, 6, 'hay'); w.set(-6, 1, 6, 'hay'); w.set(-7, 2, 6, 'hay'); }
  // flowers
  [[5, 4, 'flower_tulip_pink'], [6, 5, 'flower_oxeye_daisy'], [-2, 5, 'flower_tulip_pink'], [8, 2, 'flower_houstonia'], [14, 3, 'flower_tulip_pink'], [-4, 6, 'flower_dandelion']]
    .forEach(([x, z, n]) => w.plant(x, 1, z, n));
  for (let i = 0; i < 60; i++) { const x = ((i * 37) % 60) - 30, z = ((i * 53) % 50) - 24; if (!w.get(x, 1, z) && !w.get(x, 0, z)?.includes('path') && w.get(x, 0, z) === 'grass' && Math.abs(x - 4) > 8) w.plant(x, 1, z, 'tallgrass', 0x8ec45f); }
  w.build();

  if (night) {
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0xf4f6ff, toneMapped: false, fog: false }));
    moon.position.set(-60, 55, -70); moon.lookAt(0, 0, 0); scene.add(moon);
    const starGeo = new THREE.BufferGeometry(); const pts = [];
    let sd = 7; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 700; i++) { const th = r() * Math.PI * 2, ph = r() * 0.45 * Math.PI; pts.push(Math.cos(th) * Math.cos(ph) * 120, Math.sin(ph) * 120 + 10, Math.sin(th) * Math.cos(ph) * 120); }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })));
  }
  const sin = createSin(); sin.position.set(2.5, 1, 2.4); scene.add(sin);

  const vgeo = await (await fetch('./mc/models/villager_v2.geo.json')).json();
  const vtex = await layeredTexture(['./mc/entity/villager2/villager.png', './mc/entity/villager2/biomes/biome_plains.png']);
  const villagers = [[-11.5, 4.2, 0.6], [-16, 4.6, -0.4], [-8, 3.8, 2.6]].map(([x, z, r]) => {
    const v = loadGeo(vgeo, vtex, { skip: ['brim'] }); v.position.set(x, 1, z); v.rotation.y = r; scene.add(v); return v;
  });

  return { scene, sun, hemi, world: w, sin, villagers, home, villagerHomes: [vh1, vh2, vh3] };
}
