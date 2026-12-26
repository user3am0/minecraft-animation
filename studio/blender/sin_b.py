# "Sin", the channel's girl, as a Blender voxel rig (port of sin.js). Faces -Y.
import bpy, bmesh, random
from mathutils import Vector
from PIL import Image
from mcb import TMP, tex_material, empty, mesh_object

def hexrgb(h): return ((h >> 16) & 255, (h >> 8) & 255, h & 255)

def noise_png(name, base, shade, w=8, h=8, amt=0.25, seed=1):
    r = random.Random(seed); im = Image.new('RGBA', (w, h))
    for y in range(h):
        for x in range(w): im.putpixel((x, y), (*hexrgb(shade if r.random() < amt else base), 255))
    p = f'{TMP}/sin_{name}.png'; im.save(p); return p

PAL = dict(skin=0xf6e6dc, skinShade=0xe9d3c6, hair=0xf5b3cc, hairShade=0xe597b6, hairLight=0xfacfe0,
           eye=0x3b3a48, eyeHi=0x7d7b93, blush=0xf2aeb8, wing=0xf3f3f6, wingShade=0xcfd2dc)
EXPRESSIONS = ['neutral', 'happy', 'sad', 'cry', 'shocked', 'closed', 'scared']

def face_png(expr):
    im = Image.new('RGBA', (16, 16), (*hexrgb(PAL['skin']), 255))
    def px(x, y, c, w=1, h=1):
        for i in range(w):
            for j in range(h): im.putpixel((x + i, y + j), (*hexrgb(c), 255))
    px(0, 15, PAL['skinShade'], 16, 1)
    L, R = 3, 10
    if expr in ('closed', 'happy'):
        for x in (L, R):
            px(x, 10, PAL['eye'], 3, 1)
            if expr == 'happy': px(x, 9, PAL['eye']); px(x + 2, 9, PAL['eye'])
    elif expr in ('shocked', 'scared'):
        for x in (L, R): px(x, 7, PAL['eye'], 3, 5); px(x + 1, 8, 0xffffff)
    else:
        for x in (L, R): px(x, 8, PAL['eye'], 3, 4); px(x, 8, PAL['eyeHi']); px(x + 2, 11, PAL['eyeHi'])
    if expr in ('sad', 'cry', 'scared'):
        px(L, 6, PAL['hairShade'], 3, 1); px(R, 6, PAL['hairShade'], 3, 1); px(L + 2, 5, PAL['hairShade']); px(R, 5, PAL['hairShade'])
    if expr == 'cry':
        for x in (L + 1, R + 1): px(x, 12, 0x9fd3f5, 1, 3)
    else:
        px(2, 12, PAL['blush'], 2, 1); px(12, 12, PAL['blush'], 2, 1)
    Mo = 0xb9707e
    if expr == 'happy': px(7, 13, Mo, 2, 1); px(6, 12, Mo); px(9, 12, Mo)
    elif expr in ('shocked', 'scared'): px(7, 13, PAL['eye'], 2, 2)
    elif expr in ('sad', 'cry'): px(7, 13, Mo, 2, 1); px(6, 14, Mo); px(9, 14, Mo)
    else: px(7, 13, Mo, 2, 1)
    p = f'{TMP}/sin_face_{expr}.png'; im.save(p); return p

def T(x, y, z): return Vector((x, -z, y)) / 16.0   # three.js px -> blender blocks

def _box(bm, uvl, w, h, d, x, y, z):
    c = T(x, y, z); hw, hd, hh = w / 32, d / 32, h / 32
    X0, X1, Y0, Y1, Z0, Z1 = c.x - hw, c.x + hw, c.y - hd, c.y + hd, c.z - hh, c.z + hh
    quads = [[(X0, Y0, Z0), (X1, Y0, Z0), (X1, Y0, Z1), (X0, Y0, Z1)], [(X1, Y1, Z0), (X0, Y1, Z0), (X0, Y1, Z1), (X1, Y1, Z1)],
             [(X1, Y0, Z0), (X1, Y1, Z0), (X1, Y1, Z1), (X1, Y0, Z1)], [(X0, Y1, Z0), (X0, Y0, Z0), (X0, Y0, Z1), (X0, Y1, Z1)],
             [(X0, Y0, Z1), (X1, Y0, Z1), (X1, Y1, Z1), (X0, Y1, Z1)], [(X0, Y1, Z0), (X1, Y1, Z0), (X1, Y0, Z0), (X0, Y0, Z0)]]
    for q in quads:
        f = bm.faces.new([bm.verts.new(p) for p in q])
        for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): loop[uvl].uv = uv

class Part:
    def __init__(self, name, parent):
        self.name = name; self.parent = parent; self.groups = {}
    def add(self, mat, w, h, d, x, y, z):
        if mat.name not in self.groups:
            bm = bmesh.new(); self.groups[mat.name] = (bm, bm.loops.layers.uv.new(), mat)
        bm, uvl, _ = self.groups[mat.name]; _box(bm, uvl, w, h, d, x, y, z)
    def finish(self):
        for i, (bm, uvl, mat) in enumerate(self.groups.values()): mesh_object(f'{self.name}.{i}', bm, [mat], self.parent)

def build_sin():
    M = lambda n, *a, **k: tex_material('sin_' + n, noise_png(n, *a, **k), rough=0.8)
    skin = M('skin', PAL['skin'], PAL['skinShade'], 8, 8, 0.12, 3)
    hair = M('hair', PAL['hair'], PAL['hairShade'], 8, 16, 0.3, 7)
    hairL = M('hairL', PAL['hairLight'], PAL['hair'], 8, 8, 0.3, 9)
    wing = M('wing', PAL['wing'], PAL['wingShade'], 8, 8, 0.3, 17)
    hoodie = M('hoodie', 0xfbfafc, 0xe9e4ee, 8, 8, 0.15, 11)
    pink = M('pink', 0xf48fb8, 0xe673a3, 4, 4, 0.25, 12)
    jog = M('jog', 0xc9b8e8, 0xb6a3d9, 8, 8, 0.2, 14)
    sole = M('sole', 0xffffff, 0xeeeeee, 4, 2, 0.2, 15)

    root = empty('Sin'); rig = empty('Sin.rig', root)
    S = {'root': root, 'rig': rig}
    body = empty('Sin.body', rig, T(0, 8, 0)); S['body'] = body
    p = Part('Sin.body', body)
    p.add(hoodie, 8, 9, 4, 0, 4.5, 0); p.add(pink, 8.2, 1.2, 4.2, 0, 0.6, 0); p.add(pink, 0.5, 7.4, 0.2, 0, 5.1, 2.05)
    p.add(hoodie, 4.2, 1.6, 0.3, 0, 3, 2.15); p.add(pink, 4.2, 0.3, 0.32, 0, 3.8, 2.16)
    for s in (-1, 1): p.add(pink, 0.3, 2.2, 0.3, s * 1.2, 7.4, 2.2)
    p.add(hoodie, 8.4, 2.2, 1.6, 0, 7.8, -2.6); p.finish()
    S['legs'] = []
    for i, x in enumerate((-2, 2)):
        g = empty(f'Sin.leg{i}', rig, T(x, 8, 0)); p = Part(f'Sin.leg{i}', g)
        p.add(jog, 3.8, 6.5, 3.8, 0, -3.25, 0); p.add(sole, 0.3, 6.5, 0.3, 1.95 if x > 0 else -1.95, -3.25, 0)
        p.add(pink, 3.9, 1.4, 4.3, 0, -7.0, 0.25); p.add(sole, 4.0, 0.6, 4.4, 0, -7.7, 0.25); p.add(sole, 2.0, 0.4, 0.3, 0, -6.5, 2.3)
        p.finish(); S['legs'].append(g)
    S['arms'] = []
    for i, s in enumerate((-1, 1)):
        g = empty(f'Sin.arm{i}', rig, T(s * 5.5, 15.5, 0)); p = Part(f'Sin.arm{i}', g)
        p.add(hoodie, 3.2, 6.6, 3.2, 0, -1.8, 0); p.add(pink, 0.25, 6.6, 0.8, s * 1.6, -1.8, 0)
        p.add(pink, 3.3, 0.8, 3.3, 0, -5.0, 0); p.add(skin, 3, 1.6, 3, 0, -6.2, 0); p.finish(); S['arms'].append(g)
    head = empty('Sin.head', rig, T(0, 17, 0)); S['head'] = head
    p = Part('Sin.head', head)
    p.add(skin, 8, 8, 8, 0, 4, 0)
    p.add(hairL, 9, 1.4, 9, 0, 8.6, 0); p.add(hair, 9, 9, 1.2, 0, 4.3, -4.6)
    for s in (-1, 1): p.add(hair, 1.2, 8.6, 9, s * 4.6, 4.2, 0)
    for i, h in enumerate([3, 3, 3.6, 3, 3, 3.6, 3, 3]): p.add(hair, 1.05, h, 1, -3.5 + i, 8 - h / 2, 4.5)
    p.add(hair, 9.4, 14, 1.6, 0, -3, -4.2)
    for s in (-1, 1): p.add(hair, 2.0, 10, 1.8, s * 4.0, 2, 3.3); p.add(hairL, 1.4, 1.6, 1.6, s * 4.0, -3.8, 3.35)
    p.finish()
    S['wings'] = []
    for s in (-1, 1):
        w = empty(f'Sin.wing{s}', head, T(s * 5.2, 7, -0.5)); w.rotation_euler = (0, s * 0.5, s * 0.35)
        p = Part(f'Sin.wing{s}', w)
        p.add(wing, 1, 4.5, 1, s * 0.6, 1.2, 0); p.add(wing, 1, 3.2, 1, s * 1.5, 1.8, 0); p.add(wing, 1, 2, 1, s * 2.4, 2.3, 0)
        p.finish(); S['wings'].append(w)
    # expression planes on the face (front of head is -Y), one per expression, toggled by keyframes
    S['faces'] = {}
    for e in EXPRESSIONS:
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new(); y = -4.03 / 16; zc = 4 / 16; h = 8 / 32
        f = bm.faces.new([bm.verts.new(v) for v in [(-h, y, zc - h), (h, y, zc - h), (h, y, zc + h), (-h, y, zc + h)]])
        for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): loop[uvl].uv = uv
        S['faces'][e] = mesh_object(f'Sin.face.{e}', bm, [tex_material('sin_face_' + e, face_png(e), rough=0.7)], head)
    return S
