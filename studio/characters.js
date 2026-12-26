// Characters built from official Mojang Bedrock models + textures (./mc/...), with
// pose helpers. Every pose function is a pure function of its inputs (no stored state).
import * as THREE from 'three';
import { loadGeo } from './geo.js';

const json = async (u) => (await fetch(u)).json();
async function image(src) { const i = new Image(); i.src = src; await i.decode(); return i; }
function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
async function layered(srcs, paint) {
  const imgs = await Promise.all(srcs.map(image));
  const c = document.createElement('canvas'); c.width = imgs[0].width; c.height = imgs[0].height;
  const g = c.getContext('2d'); imgs.forEach(i => g.drawImage(i, 0, 0)); if (paint) paint(g);
  return canvasTex(c);
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const ease = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeIn = (x) => Math.pow(clamp01(x), 3);
// progress of t inside [a,b], eased
export const seg = (t, a, b, f = ease) => f(clamp01((t - a) / (b - a)));

function resetBones(model) {
  for (const b of Object.values(model.userData.bones)) { b.rotation.copy(b.userData.rest); b.position.copy(b.userData.restPos); }
}
export function prepare(model) {
  for (const b of Object.values(model.userData.bones)) b.userData.restPos = b.position.clone();
  model.reset = () => { resetBones(model); model.rotation.set(0, model.userData.heading || 0, 0); model.visible = true; };
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return model;
}

export async function loadCast() {
  const [human, pill, vill, golem, rav, vind] = await Promise.all(
    ['humanoid.custom', 'pillager', 'villager_v2', 'iron_golem', 'ravager', 'vindicator'].map(n => json(`./mc/models/${n}.geo.json`)));

  // Herobrine: classic Steve skin with pure white eyes
  const heroTex = await layered(['./mc/entity/steve.png'], g => {
    g.fillStyle = '#ffffff'; g.fillRect(9, 12, 2, 1); g.fillRect(13, 12, 2, 1);
  });
  const heroSmileTex = await layered(['./mc/entity/steve.png'], g => {
    g.fillStyle = '#ffffff'; g.fillRect(9, 12, 2, 1); g.fillRect(13, 12, 2, 1);
    g.fillStyle = '#b07a5c'; g.fillRect(9, 13, 6, 2); g.fillStyle = '#5a3020'; g.fillRect(11, 14, 2, 1); g.fillRect(10, 13, 1, 1); g.fillRect(13, 13, 1, 1);
  });
  const villTex = await layered(['./mc/entity/villager2/villager.png', './mc/entity/villager2/biomes/biome_plains.png']);
  const pillTex = await layered(['./mc/entity/pillager.png']);
  const golemTex = await layered(['./mc/entity/iron_golem/iron_golem.png']);
  const ravTex = await layered(['./mc/entity/illager/ravager.png']);
  const vindTex = await layered(['./mc/entity/vindicator.png']);
  const axeTex = await layered(['./mc/items/iron_axe.png']);

  const makeHerobrine = () => {
    const m = prepare(loadGeo(human, heroTex));
    // glowing eyes: two emissive quads just in front of the eye pixels
    const head = m.userData.bones.head;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, toneMapped: false });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const eyes = new THREE.Group(); head.add(eyes);
    [-2, 2].forEach(x => {
      const e = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), eyeMat); e.position.set(x, 3.5, -4.03); e.rotation.y = Math.PI; eyes.add(e);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.5), glowMat); gl.position.set(x, 3.5, -4.12); gl.rotation.y = Math.PI; eyes.add(gl);
    });
    m.userData.eyes = { eyeMat, glowMat };
    m.setGlow = (k) => { glowMat.opacity = Math.min(0.85, 0.1 + 0.3 * k); eyes.scale.set(1 + 0.08 * Math.max(0, k - 1), 1 + 0.08 * Math.max(0, k - 1), 1); };
    m.setSmile = (on) => { const mt = m.userData.material; const want = on ? heroSmileTex : heroTex; if (mt.map !== want) { mt.map = want; mt.needsUpdate = true; } };
    return m;
  };
  const makeVillager = () => prepare(loadGeo(vill, villTex, { skip: ['brim'] }));
  const makePillager = () => {
    const m = prepare(loadGeo(pill, pillTex));
    // crossbow (simple voxel model) held in the right hand
    const cb = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.6, metalness: 0.4 });
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 9), wood); s1.position.z = -3; cb.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(9, 1, 1), wood); s2.position.z = -7; cb.add(s2);
    const s3 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), iron); s3.position.z = -7.5; cb.add(s3);
    cb.position.set(-0.5, -10, -1); m.userData.bones.rightarm.add(cb); m.userData.crossbow = cb;
    return m;
  };
  const makeGolem = () => prepare(loadGeo(golem, golemTex));
  const makeRavager = () => prepare(loadGeo(rav, ravTex));
  const makeVindicator = () => {
    const m = prepare(loadGeo(vind, vindTex, { skip: ['arms'] }));
    const axe = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: axeTex, alphaTest: 0.4, side: THREE.DoubleSide }));
    axe.position.set(0, -9, -5); axe.rotation.set(0, Math.PI / 2, -Math.PI / 4); axe.castShadow = true;
    m.userData.bones.rightArm.add(axe); m.userData.axe = axe; return m;
  };

  return { makeHerobrine, makeVillager, makePillager, makeGolem, makeRavager, makeVindicator };
}

// ---------- poses (bones use model space: +rot.x swings a limb forward) ----------
export function humanWalk(m, t, speed = 1, amp = 0.6, names = ['leftLeg', 'rightLeg', 'leftArm', 'rightArm']) {
  const b = m.userData.bones; const s = Math.sin(t * Math.PI * 2 * speed / 0.8) * amp;
  if (b[names[0]]) b[names[0]].rotation.x = s;
  if (b[names[1]]) b[names[1]].rotation.x = -s;
  if (b[names[2]]) b[names[2]].rotation.x = -s * 0.8;
  if (b[names[3]]) b[names[3]].rotation.x = s * 0.8;
  return Math.abs(Math.cos(t * Math.PI * 2 * speed / 0.8)) * 0.04 * (amp / 0.6); // bob height (blocks)
}
export function sitPose(m) {
  const b = m.userData.bones;
  b.leftLeg.rotation.x = 1.45; b.rightLeg.rotation.x = 1.45; b.leftLeg.rotation.y = -0.15; b.rightLeg.rotation.y = 0.15;
  b.leftArm.rotation.x = 0.5; b.rightArm.rotation.x = 0.5;
  return -0.62; // lower the model so it sits on the ground
}
export function kneelPose(m, k) {
  const b = m.userData.bones;
  b.leftLeg.rotation.x = 1.5 * k; b.rightLeg.rotation.x = -0.1 * k;
  b.body.rotation.x = 0.25 * k; b.head.rotation.x = 0.35 * k;
  b.rightArm.rotation.x = 0.6 * k; b.leftArm.rotation.x = 0.2 * k;
  return -0.36 * k;
}
export function villagerWalk(m, t, amp = 0.5) {
  const b = m.userData.bones; const s = Math.sin(t * Math.PI * 2 / 0.9) * amp;
  b.leg0.rotation.x = s; b.leg1.rotation.x = -s;
}
export function golemWalk(m, t, amp = 0.4) {
  const b = m.userData.bones; const s = Math.sin(t * Math.PI * 2 / 1.2) * amp;
  b.leg0.rotation.x = s; b.leg1.rotation.x = -s; b.arm0.rotation.x = -s * 0.6; b.arm1.rotation.x = s * 0.6;
}
export function ravagerRun(m, t, amp = 0.5) {
  const b = m.userData.bones; const s = Math.sin(t * Math.PI * 2 / 0.6) * amp;
  ['leg0', 'leg3'].forEach(n => b[n] && (b[n].rotation.x = s));
  ['leg1', 'leg2'].forEach(n => b[n] && (b[n].rotation.x = -s));
  if (b.head) b.head.rotation.x = Math.sin(t * 9) * 0.06;
}
export function pillagerAim(m, k = 1) {
  const b = m.userData.bones;
  b.rightarm.rotation.x = 1.45 * k; b.leftarm.rotation.x = 1.4 * k; b.leftarm.rotation.y = 0.5 * k; b.rightarm.rotation.y = -0.1 * k;
  b.head.rotation.x = 0.05 * k;
}

export function vindicatorRun(m, t, amp = 0.8, axeUp = 0) {
  const b = m.userData.bones; const s = Math.sin(t * Math.PI * 2 / 0.5) * amp;
  b.leg0.rotation.x = s; b.leg1.rotation.x = -s; b.leftArm.rotation.x = -s * 0.8;
  b.rightArm.rotation.x = axeUp ? 2.7 * axeUp : s * 0.8;
}
