// "Sin" — the channel's angel girl, built as a Minecraft-proportion voxel rig.
// Units: 1 = one Minecraft pixel (1/16 block). The returned group is scaled to blocks.
import * as THREE from 'three';

const PAL = {
  skin: 0xf6e6dc, skinShade: 0xe9d3c6,
  hair: 0xf5b3cc, hairShade: 0xe597b6, hairLight: 0xfacfe0,
  dress: 0xf7f4ef, dressShade: 0xe4ded6,
  frill: 0xefe2b8, frillShade: 0xd9c78f,
  emblem: 0x9a6a55,
  eye: 0x3b3a48, eyeHi: 0x7d7b93, blush: 0xf2aeb8, mouth: 0xd8939c,
  gold: 0xe8c75a, wing: 0xf3f3f6, wingShade: 0xcfd2dc,
};

function noiseTex(base, shade, w = 8, h = 8, amt = 0.25, seed = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const b = new THREE.Color(base), d = new THREE.Color(shade);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const col = b.clone().lerp(d, rnd() < amt ? 1 : 0);
    g.fillStyle = '#' + col.getHexString(); g.fillRect(x, y, 1, 1);
  }
  return finish(c);
}
function finish(c) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace; return t;
}
const mat = (tex, extra = {}) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0, ...extra });

// Face expressions drawn on an 8x8 grid (front of head, under the bangs)
export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'cry', 'shocked', 'closed', 'scared'];
function faceTexture(expr) {
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d');
  const px = (x, y, col) => { g.fillStyle = '#' + new THREE.Color(col).getHexString(); g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px(x, y, PAL.skin);
  const eyes = (fn) => { fn(1); fn(5); };
  if (expr === 'closed' || expr === 'happy') {
    eyes(x => { px(x, 5, PAL.eye); px(x + 1, 5, PAL.eye); });
  } else if (expr === 'shocked' || expr === 'scared') {
    eyes(x => { px(x, 4, PAL.eye); px(x + 1, 4, PAL.eye); px(x, 5, PAL.eye); px(x + 1, 5, PAL.eyeHi); });
  } else {
    eyes(x => { px(x, 4, PAL.eyeHi); px(x + 1, 4, PAL.eye); px(x, 5, PAL.eye); px(x + 1, 5, PAL.eye); });
  }
  if (expr === 'sad' || expr === 'cry' || expr === 'scared') { px(1, 3, PAL.hairShade); px(6, 3, PAL.hairShade); }
  if (expr === 'cry') { px(1, 6, 0x9fd3f5); px(6, 6, 0x9fd3f5); px(1, 7, 0x9fd3f5); px(6, 7, 0x9fd3f5); }
  else { px(1, 6, PAL.blush); px(6, 6, PAL.blush); }
  if (expr === 'happy') { px(3, 6, PAL.mouth); px(4, 6, PAL.mouth); }
  else if (expr === 'shocked' || expr === 'scared') { px(3, 7, PAL.eye); px(4, 7, PAL.eye); }
  else if (expr === 'sad' || expr === 'cry') { px(3, 7, PAL.mouth); px(4, 7, PAL.mouth); }
  else { px(4, 7, PAL.mouth); }
  return finish(c);
}

function box(w, h, d, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}

export function createSin() {
  const root = new THREE.Group();          // feet at y=0
  const rig = new THREE.Group(); root.add(rig);
  rig.scale.setScalar(1 / 16);

  const skin = mat(noiseTex(PAL.skin, PAL.skinShade, 8, 8, 0.12, 3));
  const hair = mat(noiseTex(PAL.hair, PAL.hairShade, 8, 16, 0.3, 7));
  const hairLight = mat(noiseTex(PAL.hairLight, PAL.hair, 8, 8, 0.3, 9));
  const dress = mat(noiseTex(PAL.dress, PAL.dressShade, 8, 12, 0.15, 11));
  const frill = mat(noiseTex(PAL.frill, PAL.frillShade, 8, 2, 0.4, 13));
  const emblem = mat(noiseTex(PAL.emblem, PAL.emblem, 2, 2, 0, 1));
  const wing = mat(noiseTex(PAL.wing, PAL.wingShade, 8, 8, 0.3, 17));
  const gold = new THREE.MeshStandardMaterial({ color: PAL.gold, emissive: PAL.gold, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.6 });

  // ---- body (pivot at hips, y = 12)
  const body = new THREE.Group(); body.position.y = 8; rig.add(body);
  box(8, 9, 4, dress, 0, 4.5, 0, body);
  // frill collar
  for (let i = 0; i < 9; i++) box(1.1, 1.4, 4.6, frill, -4 + i, 8.4 + (i % 2) * 0.25, 0, body);
  box(1, 2, 0.3, emblem, 0, 5.6, 2.1, body);
  box(2, 0.6, 0.3, emblem, 0, 6.2, 2.1, body);
  // flared stepped skirt (hangs from hips; legs move inside it)
  const skirt = new THREE.Group(); body.add(skirt);
  [[8.6, 2, 4.6, -1], [9.6, 2, 5.6, -3], [10.6, 2, 6.6, -5], [11.6, 2, 7.6, -7]]
    .forEach(([w, h, d, y]) => box(w, h, d, dress, 0, y, 0, skirt));
  root.userData.skirt = skirt;

  // ---- legs (hidden by skirt, shoes peek out)
  const legs = [];
  [-2, 2].forEach(x => {
    const g = new THREE.Group(); g.position.set(x, 8, 0); rig.add(g);
    box(3.6, 8, 3.6, skin, 0, -4, 0, g);
    box(3.8, 1.2, 4, mat(noiseTex(0xf1e9e0, 0xd8cfc4, 4, 2, 0.3, 21)), 0, -7.4, 0.2, g);
    legs.push(g);
  });

  // ---- slim arms (3px), pivot at shoulder
  const arms = [];
  [-1, 1].forEach(s => {
    const g = new THREE.Group(); g.position.set(s * 5.5, 15.5, 0); rig.add(g);
    box(3, 8, 3, skin, 0, -2.5, 0, g);
    arms.push(g);
  });

  // ---- head, pivot at neck (y = 24)
  const head = new THREE.Group(); head.position.y = 17; rig.add(head);
  const faceMats = {};
  EXPRESSIONS.forEach(e => faceMats[e] = mat(faceTexture(e)));
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8),
    [skin, skin, skin, skin, faceMats.neutral, skin]);
  headMesh.position.y = 4; headMesh.castShadow = true; head.add(headMesh);

  // hair shell
  box(9, 1.4, 9, hairLight, 0, 8.6, 0, head);            // top
  box(9, 9, 1.2, hair, 0, 4.3, -4.6, head);               // back of head
  [-1, 1].forEach(s => box(1.2, 8.6, 9, hair, s * 4.6, 4.2, 0, head)); // sides
  // bangs: straight fringe with a few longer strands
  const bangs = [3, 3, 3.6, 3, 3, 3.6, 3, 3];
  bangs.forEach((h, i) => box(1.05, h, 1, hair, -3.5 + i, 8 - h / 2, 4.5, head));
  // long hair: back curtain and two front strands to the thighs
  box(9.4, 14, 1.6, hair, 0, -3, -4.2, head);
  [-1, 1].forEach(s => {
    box(2.0, 15, 1.8, hair, s * 2.9, -0.5, 3.3, head);
    box(1.4, 2.5, 1.6, hairLight, s * 2.9, -9.2, 3.35, head);  // lighter tips
  });
  // little head wings
  [-1, 1].forEach(s => {
    const w = new THREE.Group(); w.position.set(s * 5.2, 7, -0.5); w.rotation.z = s * -0.5; w.rotation.y = s * 0.35; head.add(w);
    box(1, 4.5, 1, wing, s * 0.6, 1.2, 0, w);
    box(1, 3.2, 1, wing, s * 1.5, 1.8, 0, w);
    box(1, 2, 1, wing, s * 2.4, 2.3, 0, w);
    root.userData['wing' + (s < 0 ? 'L' : 'R')] = w;
  });
  // halo
  const halo = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.32, 8, 48), gold);
  halo.rotation.x = Math.PI / 2 - 0.25; halo.position.set(0, 12.2, -0.6); head.add(halo);
  const haloLight = new THREE.PointLight(PAL.gold, 0.6, 3); haloLight.position.copy(halo.position); head.add(haloLight);

  root.userData = { ...root.userData, rig, body, head, headMesh, arms, legs, halo, faceMats };
  root.setExpression = (e) => { headMesh.material[4] = faceMats[e] || faceMats.neutral; };

  // Pose is a pure function of time t (seconds) — safe for parallel rendering.
  root.pose = (t, { walk = 0, talk = 0 } = {}) => {
    const sw = Math.sin(t * Math.PI * 2 / 0.75) * walk;
    arms[0].rotation.x = sw * 0.45; arms[1].rotation.x = -sw * 0.45;
    arms[0].rotation.z = -0.06; arms[1].rotation.z = 0.06;
    legs[0].rotation.x = -sw * 0.5; legs[1].rotation.x = sw * 0.5;
    skirt.rotation.x = Math.sin(t * Math.PI * 2 / 0.75 + 0.6) * 0.05 * walk;
    rig.position.y = Math.abs(Math.cos(t * Math.PI * 2 / 0.75)) * 0.5 * walk;
    head.rotation.z = Math.sin(t * 1.3) * 0.03;
    halo.position.y = 12.2 + Math.sin(t * 2) * 0.35;
    halo.rotation.z = t * 0.5;
    const flap = Math.sin(t * 3) * 0.12;
    root.userData.wingL.rotation.z = 0.5 + flap; root.userData.wingR.rotation.z = -0.5 - flap;
  };
  return root;
}
