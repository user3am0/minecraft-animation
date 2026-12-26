// "Herobrine Saved the Village That Hated Him" — 48 s vertical short.
// Every frame is a pure function of time t, so 20 machines can render any frame range.
import * as THREE from 'three';
import { buildScene } from './scene.js';
import { loadCast, prepare, lerp, clamp01, ease, easeOut, easeIn, seg, humanWalk, sitPose, kneelPose, villagerWalk, golemWalk, ravagerRun, pillagerAim, vindicatorRun } from './characters.js';

export const FPS = 30;
export const DURATION = 48;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const head = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
const noise = (t, f = 1) => Math.sin(t * 13.1 * f) * 0.5 + Math.sin(t * 7.3 * f + 1.7) * 0.3 + Math.sin(t * 23.7 * f + 0.4) * 0.2;

// Key places
const DOOR_SPOT = [-11.5, 3.6];
const NORTH = [-4, -22];
const SIN_HOME = [2.5, 3.4];
const P1 = [-6, 9];
const LAND = [-1.5, 5.8];
const H2 = [-2.0, 6.05];
const RAV_START = [-16, 12];
const D = (() => { const dx = LAND[0] - RAV_START[0], dz = LAND[1] - RAV_START[1]; const l = Math.hypot(dx, dz); return [dx / l, dz / l]; })();
const RAV_HEAD = Math.atan2(D[0], D[1]);
const CONTACT = [H2[0] - D[0] * 0.95, H2[1] - D[1] * 0.95];
const FLOWER_DROP = [-1.0, 5.5];

// Sound cues live in cues.json (mixed by audio.py in the stitch job).

export async function createFilm(renderer) {
  const S = await buildScene(renderer, { night: true, film: true });
  const { scene, sin } = S;
  const cast = await loadCast();
  const hero = cast.makeHerobrine(); scene.add(hero);
  S.villagers.forEach(v => prepare(v));
  const villagers = [...S.villagers, cast.makeVillager()]; villagers.slice(3).forEach(v => scene.add(v));
  const golems = [cast.makeGolem(), cast.makeGolem()]; golems.forEach(g => scene.add(g));
  const pillagers = Array.from({ length: 6 }, () => cast.makePillager()); pillagers.forEach(p => scene.add(p));
  const ravager = cast.makeVindicator(); scene.add(ravager); // the charging brute is a Vindicator with an axe
  const actors = [hero, ...villagers, ...golems, ...pillagers, ravager];
  [hero, ...villagers, ...golems, ...pillagers, ravager].forEach(a => { a.rotation.order = 'YXZ'; if (!a.reset) a.reset = () => {}; });

  // props
  const loader = new THREE.TextureLoader();
  const ftex = loader.load('./mc/blocks/flower_rose.png'); ftex.magFilter = ftex.minFilter = THREE.NearestFilter; ftex.colorSpace = THREE.SRGBColorSpace;
  const flower = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: ftex, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x330808 }));
  const makeArrow = () => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.62), new THREE.MeshStandardMaterial({ color: 0x7a5a36 })); shaft.position.z = -0.31; g.add(shaft);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.09), new THREE.MeshStandardMaterial({ color: 0x8f8f8f, metalness: 0.5 })); tip.position.z = -0.02; g.add(tip);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.1), new THREE.MeshStandardMaterial({ color: 0xeeeeee })); fl.position.z = -0.58; g.add(fl);
    g.traverse(o => o.castShadow = true); return g;
  };
  const arrowFly = makeArrow(); scene.add(arrowFly);
  const arrowBack = makeArrow(); arrowBack.scale.setScalar(16); hero.userData.bones.body.add(arrowBack);
  arrowBack.position.set(1.5, 19, 1.2); arrowBack.rotation.set(-0.25, Math.PI + 0.2, 0);

  // effects
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; scene.add(ring);
  const DEB = 36; const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x6b4a2e }), DEB);
  debris.castShadow = true; scene.add(debris);
  let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const debV = Array.from({ length: DEB }, () => { const a = rnd() * Math.PI * 2, s = 2 + rnd() * 4; return [Math.cos(a) * s, 4 + rnd() * 5, Math.sin(a) * s, rnd() * 10]; });
  const heroLight = new THREE.PointLight(0xcfefff, 0, 9, 1.5); scene.add(heroLight);
  const torches = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff9a3c, 0, 8, 1.6); scene.add(l); return l; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler();

  const cam = new THREE.PerspectiveCamera(45, 9 / 16, 0.05, 250);
  const state = { flash: 0, cta: 0, vignette: 0.35 };

  function put(m, x, z, th, y = 0) { m.visible = true; m.position.set(x, 1 + y, z); m.rotation.y = th; }
  function camera(pos, look, fov = 45, shake = 0, t = 0, roll = 0) {
    cam.fov = fov; cam.updateProjectionMatrix();
    cam.position.copy(pos); if (shake) cam.position.add(V(noise(t, 1) * shake, noise(t + 3, 1.2) * shake, noise(t + 7, 0.9) * shake));
    cam.up.set(Math.sin(roll), Math.cos(roll), 0); cam.lookAt(look);
  }
  const attach = (obj, parent, x, y, z, s = 1, ry = 0) => { parent.add(obj); obj.position.set(x, y, z); obj.scale.setScalar(s); obj.rotation.set(0, ry, 0); obj.visible = true; };
  const orbit = (tx, ty, tz, yaw, dist, h, fov, shake = 0, t = 0) => camera(V(tx + Math.sin(yaw) * dist, ty + h, tz + Math.cos(yaw) * dist), V(tx, ty, tz), fov, shake, t);
  const flowerToHeroHand = () => attach(flower, hero.userData.bones.leftArm, 0, -10.5, -2.5, 8, Math.PI / 2);
  const flowerToSinHand = () => attach(flower, sin.userData.arms[0], 0, -7.5, 2.0, 8, Math.PI / 2);
  const flowerOnGround = () => { attach(flower, scene, FLOWER_DROP[0], 1.25, FLOWER_DROP[1], 0.5, 0.6); };
  const fly = (m, start, dir, t, dist, dur, peak, spin) => { // ballistic knock-back, then lying on the ground
    const k = clamp01(t / dur); const x = start[0] + dir[0] * dist * easeOut(k), z = start[1] + dir[1] * dist * easeOut(k);
    m.position.set(x, 1 + Math.sin(Math.PI * k) * peak, z); m.rotation.x = -spin * easeOut(k);
  };

  function resetAll() {
    actors.forEach(a => { a.reset(); a.visible = false; a.position.y = 1; });
    sin.visible = false; sin.position.y = 1; sin.rotation.set(0, 0, 0); sin.setExpression('neutral'); sin.userData.head.rotation.x = 0;
    flower.visible = false; arrowFly.visible = false; arrowBack.visible = false; ring.material.opacity = 0; debris.visible = false;
    heroLight.intensity = 0; torches.forEach(l => l.intensity = 0);
    hero.setGlow(1); hero.setSmile(false); state.flash = 0; state.cta = 0;
    Object.values(S.villagerHomes).forEach(h => h.door.rotation.y = 0); S.home.door.rotation.y = 0;
  }
  const sinPose = (t, walk = 0) => sin.pose(t, { walk });

  // ---------- SHOTS ----------
  const SHOTS = [
    // 1 — the door slams in his face (hook)
    [0, 1.5, (lt, t) => {
      put(hero, DOOR_SPOT[0], DOOR_SPOT[1], Math.PI); hero.userData.bones.head.rotation.x = -0.05;
      S.villagerHomes[0].door.rotation.y = -1.7 * (1 - seg(lt, 0.3, 0.55, easeIn));
      put(villagers[0], -11.5, 0.6, 0); villagers[0].visible = lt < 0.5;
      hero.setGlow(1 + 0.2 * Math.sin(lt * 6));
      orbit(-11.5, 2.6, 3.6, Math.PI + 1.0, lerp(2.7, 2.4, lt / 1.5), -0.1, 40, lt > 0.5 && lt < 0.75 ? 0.04 : 0, t);
    }],
    // 2 — alone in the street, villagers turn away
    [1.5, 3.5, (lt, t) => {
      const turn = seg(lt, 0, 0.5); const walk = clamp01((lt - 0.4) / 1.6);
      put(hero, lerp(-11.5, -9.2, walk), DOOR_SPOT[1], lerp(Math.PI, Math.PI / 2, turn));
      if (lt > 0.4) { const bob = humanWalk(hero, lt, 0.7, 0.35); hero.position.y += bob; }
      hero.userData.bones.head.rotation.x = 0.35 * seg(lt, 0.2, 0.8);
      put(villagers[1], lerp(-16, -18.5, seg(lt, 0.3, 2)), 4.6, lerp(Math.PI / 2, -Math.PI / 2, seg(lt, 0, 0.35))); villagerWalk(villagers[1], lt);
      orbit(hero.position.x, 1.8, hero.position.z, 0.35, 9, 4, 44);
    }],
    // 3 — sitting alone under a tree at the edge of the village
    [3.5, 5.5, (lt, t) => {
      put(hero, NORTH[0], NORTH[1], 0, sitPose(hero)); hero.userData.bones.head.rotation.x = 0.4;
      orbit(-4, 1.4, -22, 0.25, lerp(6.0, 5.3, lt / 2), 4.0, 42);
    }],
    // 4 — she brings him a flower
    [5.5, 8, (lt, t) => {
      put(hero, NORTH[0], NORTH[1], 0, sitPose(hero)); hero.userData.bones.head.rotation.x = lerp(0.4, -0.3, seg(lt, 1.3, 1.9));
      const w = seg(lt, 0, 1.4, x => x); sin.visible = true; sin.position.set(NORTH[0], 1, lerp(-17.6, -20.4, w)); sin.rotation.y = Math.PI;
      sinPose(lt, lt < 1.4 ? 1 : 0); sin.setExpression(lt > 1.6 ? 'happy' : 'neutral');
      sin.userData.arms[0].rotation.x = -1.3 * seg(lt, 1.6, 2.1);
      flowerToSinHand();
      orbit(-4, 1.6, -21.0, Math.PI / 2, 6.2, 0.5, 44);
    }],
    // 5 — his eyes soften
    [8, 10, (lt, t) => {
      put(hero, NORTH[0], NORTH[1], 0, sitPose(hero)); hero.userData.bones.head.rotation.x = -0.12;
      hero.userData.bones.leftArm.rotation.x = 1.05; flowerToHeroHand();
      hero.setGlow(lerp(1, 0.35, seg(lt, 0.3, 1.6)));
      orbit(-4, 2.13, -22, 0, lerp(1.7, 1.45, lt / 2), 0.05, 38);
    }],
    // 6 — the raid horn: torches in the distance
    [10, 12, (lt, t) => {
      for (let i = 0; i < 6; i++) { const p = pillagers[i]; const x = -44 + (i % 3) * 2.2 + lt * 1.3, z = 25 - Math.floor(i / 3) * 2.4 - lt * 0.6; put(p, x, z, head(0, 0, 1.3, -0.6)); humanWalk(p, lt + i * 0.2, 1, 0.5, ['leftLeg', 'rightLeg', 'leftarm', 'rightarm']); }
      put(ravager, -40.5 + lt * 1.3, 21.5 - lt * 0.6, head(0, 0, 1.3, -0.6)); vindicatorRun(ravager, lt, 0.5);
      torches.forEach((l, i) => { l.intensity = 3; l.position.set(pillagers[i * 2].position.x, 2.6, pillagers[i * 2].position.z); });
      orbit(-38, 1.5, 22, 2.36, 17, 4.5, 40);
    }],
    // 7 — golems fight; the ravager knocks one down
    [12, 15, (lt, t) => {
      const g = golems[0];
      if (lt < 1.5) {
        put(g, -18, 14, -Math.PI / 2); const up = seg(lt, 0, 0.35), down = seg(lt, 0.4, 0.6, easeIn);
        g.userData.bones.arm0.rotation.x = g.userData.bones.arm1.rotation.x = 2.5 * up - 2.2 * down;
        const p = pillagers[1]; put(p, -20.2, 14, Math.PI / 2);
        if (lt > 0.6) fly(p, [-20.2, 14], [-1, 0], lt - 0.6, 4, 0.7, 1.5, Math.PI / 2);
        orbit(-19.1, 2.0, 14, 0, 9, 0.4, 42, lt > 0.6 && lt < 0.85 ? 0.08 : 0, t);
      } else {
        const l2 = lt - 1.5; put(g, -18, 14, -Math.PI / 2);
        const run = seg(l2, 0, 0.7, x => x); put(ravager, lerp(-27, -19.1, run), 14, Math.PI / 2); vindicatorRun(ravager, l2, l2 < 0.7 ? 0.8 : 0, l2 < 0.5 ? 0 : (l2 < 0.8 ? 1 : 1 - 1.4 * seg(l2, 0.8, 0.95)));
        g.rotation.x = -1.45 * seg(l2, 0.8, 1.3, easeIn);
        put(golems[1], -16, 11.5, -Math.PI / 2 + 0.3); golemWalk(golems[1], l2, 0.3);
        orbit(-18.3, 1.4, 14, 0.05, 12, 1.2, 44, l2 > 0.8 && l2 < 1.1 ? 0.1 : 0.02, t);
      }
    }],
    // 8 — a crossbow aims at her
    [15, 17, (lt, t) => {
      const th = head(P1[0], P1[1], SIN_HOME[0], SIN_HOME[1]); put(pillagers[0], P1[0], P1[1], th); pillagerAim(pillagers[0], seg(lt, 0.1, 0.8));
      sin.visible = true; sin.position.set(SIN_HOME[0], 1, SIN_HOME[1]); sin.rotation.y = head(SIN_HOME[0], SIN_HOME[1], P1[0], P1[1]); sinPose(lt); sin.setExpression('scared');
      const f = [Math.sin(th), Math.cos(th)], r = [-Math.cos(th), Math.sin(th)];
      camera(V(P1[0] - f[0] * 2.4 + r[0] * 1.0, 2.75, P1[1] - f[1] * 2.4 + r[1] * 1.0), V(SIN_HOME[0], 1.9, SIN_HOME[1]), 40, 0.01, t);
    }],
    // 9 — her fear
    [17, 18.5, (lt, t) => {
      const th = head(SIN_HOME[0], SIN_HOME[1], P1[0], P1[1]); const f = [Math.sin(th), Math.cos(th)];
      const back = 0.25 * seg(lt, 0.4, 1.0);
      sin.visible = true; sin.position.set(SIN_HOME[0] - f[0] * back, 1, SIN_HOME[1] - f[1] * back); sin.rotation.y = th; sinPose(lt);
      sin.setExpression(lt < 0.7 ? 'scared' : 'cry');
      orbit(SIN_HOME[0], 2.2, SIN_HOME[1], th, 1.9, 0.05, 38);
    }],
    // 10 — he sees it. His eyes ignite.
    [18.5, 20, (lt, t) => {
      const st = seg(lt, 0.25, 0.85); put(hero, NORTH[0], NORTH[1], 0, lerp(sitPose(hero), 0, st));
      const b = hero.userData.bones; b.leftLeg.rotation.x = b.rightLeg.rotation.x = 1.45 * (1 - st); b.leftArm.rotation.x = b.rightArm.rotation.x = 0.5 * (1 - st);
      b.leftArm.rotation.x = Math.max(b.leftArm.rotation.x, 0.6); flowerToHeroHand();
      hero.setGlow(lerp(0.35, 2.2, seg(lt, 0.85, 1.35))); heroLight.intensity = 1.5 * seg(lt, 0.85, 1.35); heroLight.position.set(NORTH[0], 2.8, NORTH[1] + 0.8);
      orbit(-4, lerp(2.0, 2.55, ease(lt / 1.5)), -22, 0, lerp(4.2, 2.1, ease(lt / 1.5)), 0.05, 40, lt > 0.85 ? 0.02 : 0, t);
    }],
    // 11 — he lands between her and the raiders
    [20, 21, (lt, t) => {
      const th = head(LAND[0], LAND[1], P1[0], P1[1]); const fall = seg(lt, 0, 0.45, easeIn);
      put(hero, LAND[0], LAND[1], th, lerp(11, 0, fall)); hero.setGlow(2.2);
      const b = hero.userData.bones; const crouch = lt > 0.45 ? Math.sin(Math.PI * clamp01((lt - 0.45) / 0.5)) : 0;
      b.leftLeg.rotation.x = 0.9 * crouch; b.rightLeg.rotation.x = -0.3 * crouch; b.body.rotation.x = 0.35 * crouch; hero.position.y -= 0.25 * crouch;
      b.leftArm.rotation.x = lt < 0.45 ? -2.6 : 0.6 * crouch; b.rightArm.rotation.x = lt < 0.45 ? -2.6 : -0.4 * crouch;
      flowerToHeroHand();
      const k = clamp01((lt - 0.45) / 0.55);
      ring.position.set(LAND[0], 1.05, LAND[1]); ring.scale.setScalar(0.5 + 9 * easeOut(k)); ring.material.opacity = lt > 0.45 ? 0.9 * (1 - k) : 0;
      if (lt > 0.45) { debris.visible = true; const tau = lt - 0.45; debV.forEach(([vx, vy, vz, sp], i) => { const y = Math.max(1.1, 1.1 + vy * tau - 9.8 * tau * tau * 0.5); e3.set(sp * tau, sp * tau * 0.7, 0); q.setFromEuler(e3); m4.compose(V(LAND[0] + vx * tau * 0.5, y, LAND[1] + vz * tau * 0.5), q, V(1, 1, 1)); debris.setMatrixAt(i, m4); }); debris.instanceMatrix.needsUpdate = true; }
      state.flash = lt > 0.45 ? Math.max(0, 1 - (lt - 0.45) / 0.25) : 0;
      heroLight.intensity = 2; heroLight.position.set(LAND[0], 3, LAND[1]);
      put(pillagers[0], P1[0], P1[1], head(P1[0], P1[1], LAND[0], LAND[1])); pillagerAim(pillagers[0], 1);
      orbit(LAND[0], 2.0, LAND[1], th + 0.5, 5, -0.7, 48, lt > 0.45 && lt < 0.75 ? 0.12 : 0, t);
    }],
    // 12 — catches the arrow; a wave of light throws the raiders back
    [21, 24, (lt, t) => {
      const th = head(LAND[0], LAND[1], P1[0], P1[1]); put(hero, LAND[0], LAND[1], th); hero.setGlow(2);
      const b = hero.userData.bones; flowerToHeroHand(); b.leftArm.rotation.x = 0.3;
      b.rightArm.rotation.x = 1.5 * seg(lt, 0.1, 0.3) + 0.9 * seg(lt, 0.9, 1.25) ; b.rightArm.rotation.z = -0.15;
      const pd = [LAND[0] - P1[0], LAND[1] - P1[1]]; const pl = Math.hypot(...pd); const pdir = [pd[0] / pl, pd[1] / pl];
      // arrow flight 0.05 -> 0.35, then held in his hand until he crushes it at 1.25
      if (lt > 0.05 && lt < 1.25) {
        arrowFly.visible = true; const k = clamp01((lt - 0.05) / 0.3);
        const from = V(P1[0] + pdir[0] * 0.6, 2.25, P1[1] + pdir[1] * 0.6), to = V(LAND[0] - pdir[0] * 0.55, 2.3, LAND[1] - pdir[1] * 0.55);
        arrowFly.position.lerpVectors(from, to, k); arrowFly.lookAt(to.clone().add(V(pdir[0], 0, pdir[1])));
      }
      const pls = [[0, P1], [2, [-7.6, 10.3]], [3, [-6.9, 7.3]]];
      pls.forEach(([i, p]) => {
        const pi = pillagers[i]; put(pi, p[0], p[1], head(p[0], p[1], LAND[0], LAND[1])); if (i === 0) pillagerAim(pi, lt < 0.5 ? 1 : 1 - seg(lt, 0.5, 0.9));
        if (lt > 1.3) { const dx = p[0] - LAND[0], dz = p[1] - LAND[1], l = Math.hypot(dx, dz); fly(pi, p, [dx / l, dz / l], lt - 1.3, 6, 0.8, 1.8, Math.PI / 2); }
      });
      const k = clamp01((lt - 1.3) / 0.7); ring.position.set(LAND[0], 1.6, LAND[1]); ring.scale.setScalar(0.5 + 14 * easeOut(k)); ring.material.opacity = lt > 1.3 ? 0.85 * (1 - k) : 0;
      state.flash = lt > 1.3 ? Math.max(0, 0.7 - (lt - 1.3) / 0.3) : 0; heroLight.intensity = 1.5 + 3 * (lt > 1.3 ? 1 - k : 0); heroLight.position.set(LAND[0], 3, LAND[1]);
      if (lt < 1.2) { const m = [(LAND[0] + P1[0]) / 2, (LAND[1] + P1[1]) / 2]; const perp = [pdir[1], -pdir[0]];
        const f = [Math.sin(th), Math.cos(th)], r = [-Math.cos(th), Math.sin(th)];
        if (lt < 0.4) camera(V(LAND[0] - f[0] * 2.0 + r[0] * 0.55, 2.95, LAND[1] - f[1] * 2.0 + r[1] * 0.55), V(P1[0], 2.0, P1[1]), 40, 0, t);
        else orbit(LAND[0], 2.3, LAND[1], th + 0.5, 2.6, 0.1, 40); }
      else { const f = [Math.sin(th), Math.cos(th)]; camera(V(LAND[0] - f[0] * 4.5, 5.5, LAND[1] - f[1] * 4.5), V(P1[0] + f[0] * 1.5, 1.0, P1[1] + f[1] * 1.5), 48, lt < 1.7 ? 0.1 * (1 - (lt - 1.2) / 0.5) : 0, t); }
    }],
    // 13 — the ravager charges at her
    [24, 26.5, (lt, t) => {
      put(hero, LAND[0], LAND[1], head(LAND[0], LAND[1], RAV_START[0], RAV_START[1])); hero.setGlow(2); flowerToHeroHand(); hero.userData.bones.leftArm.rotation.x = 0.3;
      const k = seg(lt, 0, 2.5, x => x); const stopDist = 4; const total = Math.hypot(CONTACT[0] - RAV_START[0], CONTACT[1] - RAV_START[1]) - stopDist;
      put(ravager, RAV_START[0] + D[0] * total * k, RAV_START[1] + D[1] * total * k, RAV_HEAD); vindicatorRun(ravager, lt, 0.85, seg(lt, 1.6, 2.2));
      sin.visible = true; sin.position.set(SIN_HOME[0], 1, SIN_HOME[1]); sin.rotation.y = head(SIN_HOME[0], SIN_HOME[1], ravager.position.x, ravager.position.z); sinPose(lt); sin.setExpression('scared');
      { const rx = ravager.position.x - SIN_HOME[0], rz = ravager.position.z - SIN_HOME[1], rl = Math.hypot(rx, rz); const r = [rx / rl, rz / rl]; camera(V(SIN_HOME[0] - r[0] * 1.6 - r[1] * 0.9, 2.6, SIN_HOME[1] - r[1] * 1.6 + r[0] * 0.9), V(ravager.position.x, 1.6, ravager.position.z), 42, 0.03 + 0.04 * k, t); }
    }],
    // 14 — he stops it with one hand; an arrow hits his back
    [26.5, 28.5, (lt, t) => {
      const th = head(H2[0], H2[1], CONTACT[0], CONTACT[1]); const step = seg(lt, 0, 0.25);
      put(hero, lerp(LAND[0], H2[0], step), lerp(LAND[1], H2[1], step), th); hero.setGlow(2); flowerToHeroHand();
      const b = hero.userData.bones; b.rightArm.rotation.x = 1.55 * seg(lt, 0.05, 0.25); b.leftArm.rotation.x = -0.3;
      const k = seg(lt, 0, 0.3, x => x); const startD = 3; put(ravager, CONTACT[0] - D[0] * startD * (1 - k), CONTACT[1] - D[1] * startD * (1 - k), RAV_HEAD); vindicatorRun(ravager, lt, lt < 0.3 ? 0.85 : 0, lt < 0.3 ? 1 : 0.55); ravager.userData.bones.body.rotation.x = lt > 0.3 ? -0.08 : 0;
      if (lt > 0.3) { const push = Math.sin(Math.PI * clamp01((lt - 0.3) / 0.3)) * 0.12; hero.position.x += D[0] * push; hero.position.z += D[1] * push; }
      if (lt > 1.2) { arrowBack.visible = true; const fl = Math.sin(Math.PI * clamp01((lt - 1.2) / 0.4)); b.body.rotation.x = -0.18 * fl; b.head.rotation.x = -0.3 * fl; }
      const perp = [D[1], -D[0]];
      if (lt < 1.1) orbit((H2[0] + CONTACT[0]) / 2, 1.7, (H2[1] + CONTACT[1]) / 2, Math.atan2(perp[0], perp[1]), 8, 0.8, 42, lt > 0.3 && lt < 0.55 ? 0.1 : 0.01, t);
      else camera(V(H2[0] + D[0] * 2.2 + perp[0] * 0.7, 2.6, H2[1] + D[1] * 2.2 + perp[1] * 0.7), V(CONTACT[0], 1.8, CONTACT[1]), 42, lt < 1.5 ? 0.05 : 0.01, t);
    }],
    // 15 — he throws it; the raiders flee; he falls to one knee
    [28.5, 31, (lt, t) => {
      const th = head(H2[0], H2[1], CONTACT[0], CONTACT[1]); put(hero, H2[0], H2[1], th); hero.setGlow(lerp(2, 1, seg(lt, 1.2, 2))); arrowBack.visible = true;
      const b = hero.userData.bones; b.rightArm.rotation.x = 1.55 + 1.0 * seg(lt, 0, 0.25) - 2.2 * seg(lt, 0.4, 1.0);
      const kn = seg(lt, 1.2, 1.8); hero.position.y += kneelPose(hero, kn);
      if (lt < 1.7) { flowerToHeroHand(); b.leftArm.rotation.x = Math.max(b.leftArm.rotation.x, 0.3); }
      else { const k = seg(lt, 1.7, 2.0, easeIn); attach(flower, scene, lerp(H2[0] + 0.5, FLOWER_DROP[0], k), lerp(2.0, 1.25, k), lerp(H2[1] - 0.3, FLOWER_DROP[1], k), 0.5, 0.6); }
      const k = seg(lt, 0.15, 1.0, x => x); const dist = 7 * easeOut(k);
      ravager.visible = true; ravager.position.set(CONTACT[0] - D[0] * dist, 1 + Math.sin(Math.PI * k) * 2.6, CONTACT[1] - D[1] * dist); ravager.rotation.y = RAV_HEAD; ravager.rotation.x = -(Math.PI * 2 + Math.PI / 2) * easeOut(k);
      if (k >= 1) { ravager.rotation.x = -Math.PI / 2; ravager.position.y = 1.2; }
      [[4, [-6, -0.5]], [5, [-9, 4]]].forEach(([i, p]) => { const x = p[0] - 3.2 * seg(lt, 0.6, 2.5, x => x); put(pillagers[i], x, p[1], -Math.PI / 2); if (lt > 0.6) humanWalk(pillagers[i], lt, 1.6, 0.8, ['leftLeg', 'rightLeg', 'leftarm', 'rightarm']); });
      camera(V(H2[0] + D[0] * 6, 10, H2[1] + D[1] * 6), V(CONTACT[0] - D[0] * 3.5, 1, CONTACT[1] - D[1] * 3.5), 46, lt > 0.95 && lt < 1.2 ? 0.08 : 0, t);
    }],
    // 16 — the village sees the truth
    [31, 34, (lt, t) => {
      put(hero, H2[0], H2[1], head(H2[0], H2[1], 2, 4)); hero.position.y += kneelPose(hero, 1); hero.setGlow(0.8); arrowBack.visible = true; flowerOnGround();
      S.villagerHomes[0].door.rotation.y = -1.7 * seg(lt, 0.05, 0.5);
      put(villagers[0], -11.5, lerp(1.2, 2.8, seg(lt, 0.4, 1.3)), 0); if (lt > 0.4 && lt < 1.3) villagerWalk(villagers[0], lt);
      put(villagers[1], -6.5, 7.0, head(-6.5, 7, H2[0], H2[1])); put(villagers[2], -8.2, 8.2, head(-8.2, 8.2, H2[0], H2[1]));
      if (lt < 1.5) orbit(-11.5, 2.2, 2.4, 0, 3.6, 0.1, 40);
      else orbit(-7.35, 2.2, 7.6, 1.85, 4.2, 0.2, 42, 0, t);
    }],
    // 17 — she gives the flower back
    [34, 37, (lt, t) => {
      const sinTo = [-0.3, 5.1]; const thH = head(H2[0], H2[1], sinTo[0], sinTo[1]);
      put(hero, H2[0], H2[1], thH); hero.position.y += kneelPose(hero, 1); hero.setGlow(0.6); arrowBack.visible = true;
      const b = hero.userData.bones; b.head.rotation.x = lerp(0.35, -0.1, seg(lt, 1.4, 2.0));
      const w = seg(lt, 0, 0.8, x => x); sin.visible = true; sin.position.set(lerp(1.2, sinTo[0], w), 1, lerp(4.3, sinTo[1], w)); sin.rotation.y = head(sinTo[0], sinTo[1], H2[0], H2[1]); sinPose(lt, lt < 0.8 ? 1 : 0);
      const pick = Math.sin(Math.PI * seg(lt, 0.8, 1.4, x => x)); sin.userData.head.rotation.x = 0.4 * pick; sin.userData.arms[0].rotation.x = -0.6 * pick - 1.25 * seg(lt, 1.5, 2.1);
      sin.setExpression(lt > 1.5 ? 'happy' : 'neutral');
      if (lt < 1.1) flowerOnGround(); else if (lt < 2.45) flowerToSinHand(); else { b.leftArm.rotation.x = 1.0; flowerToHeroHand(); }
      if (lt > 2.2) b.leftArm.rotation.x = Math.max(b.leftArm.rotation.x, 1.0 * seg(lt, 2.2, 2.45));
      const M = [(H2[0] + sinTo[0]) / 2, (H2[1] + sinTo[1]) / 2]; const ax = [sinTo[0] - H2[0], sinTo[1] - H2[1]]; const al = Math.hypot(...ax); const pp = [-ax[1] / al, ax[0] / al];
      { const yaw = Math.atan2(pp[0], pp[1]) + (pp[1] < 0 ? Math.PI : 0); orbit(M[0], 1.6, M[1], yaw, 6, 0.4, 40); }
    }],
    // 18 — the villagers welcome him
    [37, 40, (lt, t) => {
      const st = seg(lt, 0.3, 1.0); put(hero, H2[0], H2[1], head(H2[0], H2[1], -0.3, 5.1)); hero.position.y += kneelPose(hero, 1 - st); hero.setGlow(0.5); arrowBack.visible = true;
      hero.userData.bones.leftArm.rotation.x = 0.9; flowerToHeroHand();
      sin.visible = true; sin.position.set(-0.3, 1, 5.1); sin.rotation.y = head(-0.3, 5.1, H2[0], H2[1]); sinPose(lt); sin.setExpression('happy');
      const walk = seg(lt, 0, 1.8, x => x);
      [[1, [-6.5, 7.0], [-3.8, 7.3]], [2, [-8.2, 8.2], [-4.7, 8.4]], [0, [-11.5, 2.8], [-5.0, 5.6]]].forEach(([i, a, z]) => {
        const v = villagers[i]; put(v, lerp(a[0], z[0], walk), lerp(a[1], z[1], walk), head(lerp(a[0], z[0], walk), lerp(a[1], z[1], walk), H2[0], H2[1])); if (lt < 1.8) villagerWalk(v, lt);
        if (lt > 1.9) v.userData.bones.head.rotation.x = 0.35 * Math.max(0, Math.sin((lt - 1.9) * 9)) * (1 - seg(lt, 2.6, 2.9));
      });
      orbit(-3.6, 1.6, 7, 0.6, 10, 3, 44, 0, t);
    }],
    // 19 — his first smile; crane up over the village
    [40, 44, (lt, t) => {
      const th = head(H2[0], H2[1], -0.3, 5.1); put(hero, H2[0], H2[1], th); hero.setGlow(0.3); hero.setSmile(lt > 0.5);
      heroLight.intensity = 2.2 * (1 - seg(lt, 1.8, 3)); heroLight.position.set(H2[0] + Math.sin(th) * 1.2, 2.9, H2[1] + Math.cos(th) * 1.2); arrowBack.visible = true; hero.userData.bones.leftArm.rotation.x = 0.9; flowerToHeroHand();
      sin.visible = true; sin.position.set(-0.3, 1, 5.1); sin.rotation.y = head(-0.3, 5.1, H2[0], H2[1]); sinPose(lt); sin.setExpression('happy');
      [[1, [-3.8, 7.3]], [2, [-4.7, 8.4]], [0, [-5.0, 5.6]]].forEach(([i, p]) => put(villagers[i], p[0], p[1], head(p[0], p[1], H2[0], H2[1])));
      const f = [Math.sin(th), Math.cos(th)]; const face = V(H2[0], 2.72, H2[1]);
      const c0 = face.clone().add(V(f[0] * 0.95, 0, f[1] * 0.95)); const c1 = V(9, 15, 21);
      const k = seg(lt, 1.8, 4.0); const c0b = V(H2[0] + f[0] * 1.6, 2.75, H2[1] + f[1] * 1.6); camera(c0b.clone().lerp(c1, k), face.clone().lerp(V(-2, 1, 5), k), lerp(38, 46, k));
    }],
    // 20 — call to action
    [44, 48, (lt, t) => {
      const th = head(H2[0], H2[1], -0.3, 5.1); put(hero, H2[0], H2[1], th); hero.setGlow(0.3); hero.setSmile(true); arrowBack.visible = true; hero.userData.bones.leftArm.rotation.x = 0.9; flowerToHeroHand();
      sin.visible = true; sin.position.set(-0.3, 1, 5.1); sin.rotation.y = head(-0.3, 5.1, H2[0], H2[1]); sinPose(lt); sin.setExpression('happy');
      [[1, [-3.8, 7.3]], [2, [-4.7, 8.4]], [0, [-5.0, 5.6]]].forEach(([i, p]) => put(villagers[i], p[0], p[1], head(p[0], p[1], H2[0], H2[1])));
      camera(V(9 + lt * 0.15, 15 - lt * 0.1, 21), V(-2, 1, 5), 46);
      state.cta = seg(lt, 0.1, 0.6);
    }],
  ];

  function frame(t) {
    resetAll();
    const shot = SHOTS.find(([a, b]) => t >= a && t < b) || SHOTS[SHOTS.length - 1];
    shot[2](t - shot[0], t);
    return state;
  }
  return { scene, cam, frame, state, SHOTS };
}
