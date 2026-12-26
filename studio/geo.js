// Loads official Minecraft Bedrock .geo.json models (Mojang bedrock-samples) into three.js.
// Model space: 1 unit = 1 pixel, front faces -Z (as in Bedrock). The returned root is
// rotated to face +Z and scaled to blocks. Bones are exposed by name for animation.
import * as THREE from 'three';

function faceUV(geo, faceIndex, [u, v, w, h], W, H, flipX = false, flipY = false) {
  const uv = geo.attributes.uv;
  let u0 = u / W, u1 = (u + w) / W, v0 = 1 - v / H, v1 = 1 - (v + h) / H;
  if (flipX) [u0, u1] = [u1, u0];
  if (flipY) [v0, v1] = [v1, v0];
  const i = faceIndex * 4;
  uv.setXY(i, u0, v0); uv.setXY(i + 1, u1, v0); uv.setXY(i + 2, u0, v1); uv.setXY(i + 3, u1, v1);
}

function cubeMesh(cube, material, W, H) {
  const [sx, sy, sz] = cube.size; const inf = cube.inflate || 0;
  const geo = new THREE.BoxGeometry(sx + inf * 2, sy + inf * 2, sz + inf * 2);
  const [u, v] = Array.isArray(cube.uv) ? cube.uv : [0, 0];
  const m = !!cube.mirror; const w = sx, h = sy, d = sz;
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z. Front of the model is -z.
  const east = [u, v + d, d, h], west = [u + d + w, v + d, d, h];
  faceUV(geo, 0, m ? west : east, W, H, m);
  faceUV(geo, 1, m ? east : west, W, H, m);
  faceUV(geo, 2, [u + d, v, w, d], W, H, m);
  faceUV(geo, 3, [u + d + w, v, w, d], W, H, m, true);
  faceUV(geo, 5, [u + d, v + d, w, h], W, H, m);           // front (-z)
  faceUV(geo, 4, [u + 2 * d + w, v + d, w, h], W, H, m);   // back (+z)
  geo.attributes.uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, material);
  const [ox, oy, oz] = cube.origin;
  mesh.position.set(ox + sx / 2, oy + sy / 2, oz + sz / 2);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (cube.rotation) {
    const pv = cube.pivot || [ox + sx / 2, oy + sy / 2, oz + sz / 2];
    const holder = new THREE.Group(); holder.position.set(...pv);
    holder.rotation.set(...cube.rotation.map(r => THREE.MathUtils.degToRad(r)), 'ZYX');
    holder.rotation.x *= -1; holder.rotation.y *= -1;
    mesh.position.sub(new THREE.Vector3(...pv)); holder.add(mesh); return holder;
  }
  return mesh;
}

export function loadGeo(json, texture, { identifier, skip = [] } = {}) {
  // Supports both the 1.12+ format ("minecraft:geometry": [...]) and the legacy 1.8 format ("geometry.name": {...}).
  let list = json['minecraft:geometry'];
  if (!list) list = Object.entries(json).filter(([k]) => k.startsWith('geometry.')).map(([k, v]) => ({
    description: { identifier: k.split(':')[0], texture_width: v.texturewidth, texture_height: v.textureheight }, bones: v.bones }));
  const g = identifier ? list.find(x => x.description.identifier === identifier) : list[0];
  const W = g.description.texture_width || 64, H = g.description.texture_height || 64;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, alphaTest: 0.5, side: THREE.FrontSide });
  const bones = {}; const outer = new THREE.Group(); const model = new THREE.Group();
  outer.add(model); model.rotation.y = Math.PI; model.scale.setScalar(1 / 16);
  for (const b of g.bones) {
    const grp = new THREE.Group(); grp.name = b.name; grp.userData.pivot = b.pivot || [0, 0, 0];
    bones[b.name] = { group: grp, def: b };
  }
  for (const name in bones) {
    const { group, def } = bones[name];
    const pv = def.pivot || [0, 0, 0];
    const parentKey = def.parent && Object.keys(bones).find(k => k.toLowerCase() === def.parent.toLowerCase());
    const parent = parentKey && bones[parentKey];
    const ppv = parent ? (parent.def.pivot || [0, 0, 0]) : [0, 0, 0];
    group.position.set(pv[0] - ppv[0], pv[1] - ppv[1], pv[2] - ppv[2]);
    if (def.rotation) group.rotation.set(-THREE.MathUtils.degToRad(def.rotation[0]), -THREE.MathUtils.degToRad(def.rotation[1]), THREE.MathUtils.degToRad(def.rotation[2]), 'ZYX');
    group.userData.rest = group.rotation.clone();
    if (!skip.includes(name)) for (const c of def.cubes || []) {
      const mesh = cubeMesh(c, material, W, H);
      mesh.position.x -= pv[0]; mesh.position.y -= pv[1]; mesh.position.z -= pv[2];
      group.add(mesh);
    }
    (parent ? parent.group : model).add(group);
  }
  outer.userData.material = material;
  outer.userData.bones = Object.fromEntries(Object.entries(bones).map(([k, v]) => [k, v.group]));
  return outer;
}
