# Minecraft building blocks for Blender (bpy), driven entirely from code.
# Blender space: X east, Y north, Z up. 1 unit = 1 block. Characters face -Y in rest pose.
import bpy, bmesh, json, math, os
from mathutils import Vector, Matrix
from PIL import Image

MC = os.path.abspath('mc')
TMP = os.path.abspath('tmp_tex'); os.makedirs(TMP, exist_ok=True)

# ---------------------------------------------------------------- materials
_img_cache, _mat_cache = {}, {}

def image(path):
    if path not in _img_cache:
        im = bpy.data.images.load(path); im.colorspace_settings.name = 'sRGB'
        _img_cache[path] = im
    return _img_cache[path]

def tex_material(name, path, tint=None, alpha=False, emission=None, rough=0.9):
    key = (name, path, tint, alpha)
    if key in _mat_cache: return _mat_cache[key]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(path); t.interpolation = 'Closest'
    col = t.outputs['Color']
    if tint:
        mix = nt.nodes.new('ShaderNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs['Fac'].default_value = 1
        mix.inputs['Color2'].default_value = (*tint, 1)
        nt.links.new(col, mix.inputs['Color1']); col = mix.outputs['Color']
    nt.links.new(col, bsdf.inputs['Base Color'])
    if alpha:
        nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
        m.blend_method = 'CLIP' if hasattr(m, 'blend_method') else None
    if emission:
        nt.links.new(col, bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = emission
    _mat_cache[key] = m
    return m

def color_material(name, rgb, emission=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = 0.8
    if emission:
        b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = emission
    return m

def srgb(h):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c((h >> 16) & 255), c((h >> 8) & 255), c(h & 255))

# ---------------------------------------------------------------- box with Bedrock box-UV
# faces given in "local" coords (x right, y up, z toward back; front is -z), converted by M
M_BED = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))   # bedrock (x,y,z) -> blender (X,Y,Z), front -z -> -Y

def _face_defs(x0, y0, z0, x1, y1, z1):
    # TL, TR, BR, BL as seen from outside
    return {
        'east':   [(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, z1)],
        'west':   [(x0, y1, z0), (x0, y1, z1), (x0, y0, z1), (x0, y0, z0)],
        'top':    [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)],
        'bottom': [(x0, y0, z1), (x1, y0, z1), (x1, y0, z0), (x0, y0, z0)],
        'back':   [(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)],
        'front':  [(x1, y1, z0), (x0, y1, z0), (x0, y0, z0), (x1, y0, z0)],
    }

def add_box(bm, uvl, lo, hi, rects, W, H, offset=Vector((0, 0, 0)), scale=1/16, mat_index=None, flip=None):
    """lo/hi: bedrock-space corners (pixels). rects: face -> (u,v,w,h) in pixels, or None to skip."""
    fd = _face_defs(*lo, *hi)
    for name, corners in fd.items():
        r = rects.get(name)
        if r is None: continue
        u, v, w, h = r
        tl, tr, br, bl = [(u / W, 1 - v / H), ((u + w) / W, 1 - v / H), ((u + w) / W, 1 - (v + h) / H), (u / W, 1 - (v + h) / H)]
        fx = flip.get(name, (False, False)) if flip else (False, False)
        if fx[0]: tl, tr, br, bl = tr, tl, bl, br
        if fx[1]: tl, tr, br, bl = bl, br, tr, tl
        verts = [bm.verts.new(M_BED @ ((Vector(c) - offset) * scale)) for c in corners]
        f = bm.faces.new([verts[0], verts[3], verts[2], verts[1]])   # counter-clockwise from outside
        for loop, uvv in zip(f.loops, [tl, bl, br, tr]): loop[uvl].uv = uvv
        if mat_index is not None: f.material_index = mat_index

def bedrock_rects(cube):
    sx, sy, sz = cube['size']; u, v = cube['uv'] if isinstance(cube.get('uv'), list) else (0, 0)
    w, h, d = sx, sy, sz
    east, west = (u, v + d, d, h), (u + d + w, v + d, d, h)
    m = bool(cube.get('mirror'))
    rects = {'east': west if m else east, 'west': east if m else west, 'top': (u + d, v, w, d), 'bottom': (u + d + w, v, w, d),
             'front': (u + d, v + d, w, h), 'back': (u + 2 * d + w, v + d, w, h)}
    flip = {k: (m, False) for k in rects}; flip['bottom'] = (m, True)
    return rects, flip

# ---------------------------------------------------------------- Bedrock .geo.json models
def load_geo_json(name):
    d = json.load(open(f'{MC}/models/{name}.geo.json'))
    if 'minecraft:geometry' in d:
        g = d['minecraft:geometry'][0]; W = g['description'].get('texture_width', 64); H = g['description'].get('texture_height', 64)
    else:
        k = [k for k in d if k.startswith('geometry.')][0]; g = d[k]; W = g.get('texturewidth', 64); H = g.get('textureheight', 64)
    return g, W, H

def merged_texture(name, layers):
    out = f'{TMP}/{name}.png'
    base = Image.open(layers[0]).convert('RGBA')
    for l in layers[1:]:
        o = Image.open(l).convert('RGBA')
        if o.size != base.size: o = o.resize(base.size, Image.NEAREST)
        base.alpha_composite(o)
    base.save(out); return out

class Rig:
    """A character: root empty + named bone empties. Rest rotations are zero, so animation
    values are absolute. Forward limb swing = negative rotation_euler.x."""
    def __init__(self, name):
        self.name = name; self.root = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(self.root)
        self.bones = {}; self.meshes = []

def empty(name, parent=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.empty_display_size = 0.1
    if parent: e.parent = parent
    e.location = loc; e.rotation_mode = 'XYZ'
    return e

def mesh_object(name, bm, mats, parent):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = parent
    return o

def build_geo_rig(rigname, geoname, tex_path, skip=()):
    g, W, H = load_geo_json(geoname)
    mat = tex_material(rigname + '_mat', tex_path, alpha=True, rough=0.85)
    rig = Rig(rigname)
    defs = {b['name']: b for b in g['bones']}
    lower = {k.lower(): k for k in defs}
    order = []
    def visit(n):
        if n in order: return
        p = defs[n].get('parent')
        if p: p = lower.get(p.lower())
        if p and p not in order: visit(p)
        order.append(n)
    for n in defs: visit(n)
    for n in order:
        b = defs[n]
        if n in skip: continue
        pv = Vector(b.get('pivot', [0, 0, 0]))
        p = b.get('parent'); p = lower.get(p.lower()) if p else None
        if p in skip: continue
        parent = rig.bones[p] if p in rig.bones else rig.root
        ppv = Vector(defs[p].get('pivot', [0, 0, 0])) if p in rig.bones else Vector((0, 0, 0))
        e = empty(f'{rigname}.{n}', parent, M_BED @ ((pv - ppv) / 16))
        rig.bones[n] = e
        cubes = [c for c in b.get('cubes', []) if not b.get('neverRender')]
        if cubes:
            bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
            for c in cubes:
                inf = c.get('inflate', 0); o = Vector(c['origin']); s = Vector(c['size'])
                lo = o - Vector((inf, inf, inf)); hi = o + s + Vector((inf, inf, inf))
                rects, flip = bedrock_rects(c)
                add_box(bm, uvl, lo, hi, rects, W, H, offset=pv, flip=flip)
            mo = mesh_object(f'{rigname}.{n}.mesh', bm, [mat], e); rig.meshes.append(mo)
    rig.material = mat
    return rig

# ---------------------------------------------------------------- voxel world
OPAQUE_EXCLUDE = {'oak_leaves', 'cherry_leaves', 'pink_glass', 'glass'}

def block_materials():
    B = f'{MC}/blocks'
    GRASS = srgb(0x8ec45f); LEAF = srgb(0x6aa84a)
    T = lambda n, **k: tex_material(n, f'{B}/{n}.png', **k)
    side = lambda s, top, bot=None: {'side': s, 'top': top, 'bottom': bot or top}
    return {
        'grass': side(T('grass_side_carried'), T('grass_top', tint=GRASS), T('dirt')),
        'dirt': side(T('dirt'), T('dirt')),
        'path': side(T('grass_path_side'), T('grass_path_top'), T('dirt')),
        'cobble': side(T('cobblestone'), T('cobblestone')),
        'oak_planks': side(T('planks_oak'), T('planks_oak')),
        'oak_log': side(T('log_oak'), T('log_oak_top')),
        'oak_leaves': side(T('leaves_oak', tint=LEAF, alpha=True), T('leaves_oak', tint=LEAF, alpha=True)),
        'cherry_planks': side(T('cherry_planks'), T('cherry_planks')),
        'stripped_cherry': side(T('stripped_cherry_log_side'), T('stripped_cherry_log_top')),
        'cherry_log': side(T('cherry_log_side'), T('cherry_log_top')),
        'cherry_leaves': side(T('cherry_leaves', alpha=True), T('cherry_leaves', alpha=True)),
        'pink_wool': side(T('wool_colored_pink'), T('wool_colored_pink')),
        'pink_glass': side(T('glass_pink', alpha=True), T('glass_pink', alpha=True)),
        'hay': side(T('hay_block_side'), T('hay_block_top')),
        'farmland': side(T('dirt'), T('farmland_wet'), T('dirt')),
    }

class World:
    def __init__(self):
        self.b = {}; self.plants = []
    def set(self, x, y, z, t):
        if t: self.b[(x, y, z)] = t
        else: self.b.pop((x, y, z), None)
    def get(self, x, y, z): return self.b.get((x, y, z))
    def fill(self, x0, y0, z0, x1, y1, z1, t):
        for x in range(min(x0, x1), max(x0, x1) + 1):
            for y in range(min(y0, y1), max(y0, y1) + 1):
                for z in range(min(z0, z1), max(z0, z1) + 1): self.set(x, y, z, t)
    def plant(self, x, y, z, tex, tint=None): self.plants.append((x, y, z, tex, tint))

    def build(self):
        mats = block_materials(); allm = []
        idx = {}
        def mi(m):
            if m.name not in idx: idx[m.name] = len(allm); allm.append(m)
            return idx[m.name]
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
        opaque = lambda t: t is not None and t not in OPAQUE_EXCLUDE
        N = {'east': (1, 0, 0), 'west': (-1, 0, 0), 'north': (0, 1, 0), 'south': (0, -1, 0), 'top': (0, 0, 1), 'bottom': (0, 0, -1)}
        for (x, y, z), t in self.b.items():
            d = mats[t]
            for f, (a, c, e) in N.items():
                nb = self.get(x + a, y + c, z + e)
                if opaque(nb) or (nb == t and t in OPAQUE_EXCLUDE): continue
                m = d['top'] if f == 'top' else d['bottom'] if f == 'bottom' else d['side']
                # quad corners in blender space, ordered counter-clockwise seen from outside, starting bottom-left
                X0, Y0, Z0, X1, Y1, Z1 = x, y, z, x + 1, y + 1, z + 1
                q = {
                    'south': [(X0, Y0, Z0), (X1, Y0, Z0), (X1, Y0, Z1), (X0, Y0, Z1)],
                    'north': [(X1, Y1, Z0), (X0, Y1, Z0), (X0, Y1, Z1), (X1, Y1, Z1)],
                    'east':  [(X1, Y0, Z0), (X1, Y1, Z0), (X1, Y1, Z1), (X1, Y0, Z1)],
                    'west':  [(X0, Y1, Z0), (X0, Y0, Z0), (X0, Y0, Z1), (X0, Y1, Z1)],
                    'top':   [(X0, Y0, Z1), (X1, Y0, Z1), (X1, Y1, Z1), (X0, Y1, Z1)],
                    'bottom':[(X0, Y1, Z0), (X1, Y1, Z0), (X1, Y0, Z0), (X0, Y0, Z0)],
                }[f]
                vs = [bm.verts.new(p) for p in q]
                fc = bm.faces.new(vs); fc.material_index = mi(m)
                for loop, uv in zip(fc.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): loop[uvl].uv = uv
        o = mesh_object('world', bm, allm, None)
        # plants: crossed quads
        pm = {}
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new(); pall = []
        for (x, y, z, texn, tint) in self.plants:
            key = (texn, tint)
            if key not in pm:
                pm[key] = len(pall); pall.append(tex_material('plant_' + texn, f'{MC}/blocks/{texn}.png', tint=tint, alpha=True))
            for ang in (math.pi / 4, -math.pi / 4):
                dx, dy = math.cos(ang) * 0.5, math.sin(ang) * 0.5
                cx, cy = x + 0.5, y + 0.5
                vs = [bm.verts.new(p) for p in [(cx - dx, cy - dy, z), (cx + dx, cy + dy, z), (cx + dx, cy + dy, z + 1), (cx - dx, cy - dy, z + 1)]]
                fc = bm.faces.new(vs); fc.material_index = pm[key]
                for loop, uv in zip(fc.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): loop[uvl].uv = uv
        if pall: mesh_object('plants', bm, pall, None)
        else: bm.free()
        return o

# ---------------------------------------------------------------- simple textured quad (items, faces)
def quad(name, tex_path, w, h, parent=None, alpha=True, emission=None, double=True):
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
    vs = [bm.verts.new(p) for p in [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]]
    f = bm.faces.new(vs)
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): loop[uvl].uv = uv
    m = tex_material(name + '_m', tex_path, alpha=alpha, emission=emission)
    return mesh_object(name, bm, [m], parent)

def solid_box(name, size, mat, parent=None, loc=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    o = mesh_object(name, bm, [mat], parent); o.location = loc
    return o
