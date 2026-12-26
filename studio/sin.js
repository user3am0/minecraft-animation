// "Sin" — the channel's girl, built as a Minecraft-proportion voxel rig.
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
  // 16x16 HD face (the head is 8 px, so each face pixel is half a skin pixel)
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  const px = (x, y, col, w = 1, h = 1) => { g.fillStyle = '#' + new THREE.Color(col).getHexString(); g.fillRect(x, y, w, h); };
  px(0, 0, PAL.skin, 16, 16);
  px(0, 15, PAL.skinShade, 16, 1);
  const L = 3, R = 10; // eye x positions (3 px wide each)
  const eyeOpen = (x) => { px(x, 8, PAL.eye, 3, 4); px(x, 8, PAL.eyeHi, 1, 1); px(x + 2, 11, PAL.eyeHi, 1, 1); };
  if (expr === 'closed' || expr === 'happy') {
    [L, R].forEach(x => { px(x, 10, PAL.eye, 3, 1); if (expr === 'happy') { px(x, 9, PAL.eye, 1, 1); px(x + 2, 9, PAL.eye, 1, 1); } });
  } else if (expr === 'shocked' || expr === 'scared') {
    [L, R].forEach(x => { px(x, 7, PAL.eye, 3, 5); px(x + 1, 8, 0xffffff, 1, 1); });
  } else {
    [L, R].forEach(eyeOpen);
  }
  if (expr === 'sad' || expr === 'cry' || expr === 'scared') { px(L, 6, PAL.hairShade, 3, 1); px(R, 6, PAL.hairShade, 3, 1); px(L + 2, 5, PAL.hairShade, 1, 1); px(R, 5, PAL.hairShade, 1, 1); }
  if (expr === 'cry') { [L + 1, R + 1].forEach(x => px(x, 12, 0x9fd3f5, 1, 3)); }
  else { px(2, 12, PAL.blush, 2, 1); px(12, 12, PAL.blush, 2, 1); }
  const M = 0xb9707e;
  if (expr === 'happy') { px(7, 13, M, 2, 1); px(6, 12, M, 1, 1); px(9, 12, M, 1, 1); }
  else if (expr === 'shocked' || expr === 'scared') { px(7, 13, PAL.eye, 2, 2); }
  else if (expr === 'sad' || expr === 'cry') { px(7, 13, M, 2, 1); px(6, 14, M, 1, 1); px(9, 14, M, 1, 1); }
  else { px(7, 13, M, 2, 1); }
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
  const wing = mat(noiseTex(PAL.wing, PAL.wingShade, 8, 8, 0.3, 17));

  // ---- cute sporty outfit: white hoodie with pink stripes, lavender joggers, pink sneakers
  const hoodie = mat(noiseTex(0xfbfafc, 0xe9e4ee, 8, 8, 0.15, 11));
  const pink = mat(noiseTex(0xf48fb8, 0xe673a3, 4, 4, 0.25, 12));
  const jogger = mat(noiseTex(0xc9b8e8, 0xb6a3d9, 8, 8, 0.2, 14));
  const sole = mat(noiseTex(0xffffff, 0xeeeeee, 4, 2, 0.2, 15));
  // body (pivot at hips)
  const body = new THREE.Group(); body.position.y = 8; rig.add(body);
  box(8, 9, 4, hoodie, 0, 4.5, 0, body);
  box(8.2, 1.2, 4.2, pink, 0, 0.6, 0, body);                 // pink waistband
  box(0.5, 7.4, 0.2, pink, 0, 5.1, 2.05, body);              // zipper line
  box(4.2, 1.6, 0.3, hoodie, 0, 3, 2.15, body);              // front pocket
  box(4.2, 0.3, 0.32, pink, 0, 3.8, 2.16, body);
  [-1, 1].forEach(s => box(0.3, 2.2, 0.3, pink, s * 1.2, 7.4, 2.2, body)); // hood strings
  box(8.4, 2.2, 1.6, hoodie, 0, 7.8, -2.6, body);            // folded hood on the back

  // legs: joggers + pink sneakers
  const legs = [];
  [-2, 2].forEach(x => {
    const g = new THREE.Group(); g.position.set(x, 8, 0); rig.add(g);
    box(3.8, 6.5, 3.8, jogger, 0, -3.25, 0, g);
    box(0.3, 6.5, 0.3, sole, x > 0 ? 1.95 : -1.95, -3.25, 0, g); // side stripe
    box(3.9, 1.4, 4.3, pink, 0, -7.0, 0.25, g);                  // sneaker
    box(4.0, 0.6, 4.4, sole, 0, -7.7, 0.25, g);                  // white sole
    box(2.0, 0.4, 0.3, sole, 0, -6.5, 2.3, g);                   // laces
    legs.push(g);
  });

  // slim arms (3px) in hoodie sleeves with a pink stripe, skin hands
  const arms = [];
  [-1, 1].forEach(s => {
    const g = new THREE.Group(); g.position.set(s * 5.5, 15.5, 0); rig.add(g);
    box(3.2, 6.6, 3.2, hoodie, 0, -1.8, 0, g);
    box(0.25, 6.6, 0.8, pink, s * 1.6, -1.8, 0, g);
    box(3.3, 0.8, 3.3, pink, 0, -5.0, 0, g);                       // cuff
    box(3, 1.6, 3, skin, 0, -6.2, 0, g);                           // hand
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
    box(2.0, 10, 1.8, hair, s * 4.0, 2, 3.3, head);
    box(1.4, 1.6, 1.6, hairLight, s * 4.0, -3.8, 3.35, head);  // lighter tips
  });
  // little head wings
  [-1, 1].forEach(s => {
    const w = new THREE.Group(); w.position.set(s * 5.2, 7, -0.5); w.rotation.z = s * -0.5; w.rotation.y = s * 0.35; head.add(w);
    box(1, 4.5, 1, wing, s * 0.6, 1.2, 0, w);
    box(1, 3.2, 1, wing, s * 1.5, 1.8, 0, w);
    box(1, 2, 1, wing, s * 2.4, 2.3, 0, w);
    root.userData['wing' + (s < 0 ? 'L' : 'R')] = w;
  });

  root.userData = { ...root.userData, rig, body, head, headMesh, arms, legs, faceMats };
  root.setExpression = (e) => { headMesh.material[4] = faceMats[e] || faceMats.neutral; };

  // Pose is a pure function of time t (seconds) — safe for parallel rendering.
  root.pose = (t, { walk = 0, talk = 0 } = {}) => {
    const sw = Math.sin(t * Math.PI * 2 / 0.75) * walk;
    arms[0].rotation.x = sw * 0.45; arms[1].rotation.x = -sw * 0.45;
    arms[0].rotation.z = -0.06; arms[1].rotation.z = 0.06;
    legs[0].rotation.x = -sw * 0.5; legs[1].rotation.x = sw * 0.5;
    rig.position.y = Math.abs(Math.cos(t * Math.PI * 2 / 0.75)) * 0.5 * walk;
    head.rotation.z = Math.sin(t * 1.3) * 0.03;
    const flap = Math.sin(t * 3) * 0.12;
    root.userData.wingL.rotation.z = 0.5 + flap; root.userData.wingR.rotation.z = -0.5 - flap;
  };
  return root;
}
