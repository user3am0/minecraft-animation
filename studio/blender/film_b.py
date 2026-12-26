# "She Was the Only One Who Was Kind to Herobrine" — 30 s vertical Short, built and rendered
# entirely from code in Blender (Cycles, motion blur, depth of field, bloom).
# Usage: blender -b -P blender/film_b.py -- --mode keys|full|frames --shard 0 --shards 20 [--frames 1.5,3.2]
import bpy, sys, os, math, random, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Euler, Matrix
from PIL import Image
import mcb
from mcb import World, build_geo_rig, merged_texture, tex_material, color_material, empty, quad, solid_box, srgb, MC, TMP
from sin_b import build_sin, EXPRESSIONS

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser(); ap.add_argument('--mode', default='keys'); ap.add_argument('--shard', type=int, default=0)
ap.add_argument('--shards', type=int, default=1); ap.add_argument('--frames', default='')
A = ap.parse_args(argv)

FPS = 30; DUR = 30.0; NF = int(FPS * DUR)
CUTS = [0, 2.0, 4.0, 6.5, 9.5, 11.5, 13.5, 15.5, 17.0, 18.5, 20.5, 22.5, 25.0, 27.0, 30.0]

# ------------------------------------------------------------------ scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS; scene.frame_start = 0; scene.frame_end = NF - 1

# ------------------------------------------------------------------ world (voxels)
W = World()
for x in range(-34, 35):
    for y in range(-34, 30):
        W.set(x, y, 0, 'grass')
        W.set(x, y, -1, 'dirt')
for x in range(-24, 24): W.set(x, 0, 0, 'path'); W.set(x, -1, 0, 'path')   # village road (y = -1..0)
for y in range(-12, 0): W.set(-3, y, 0, 'path')                            # path to the tree
for y in range(-6, -1): W.set(12, y, 0, 'path')                            # path to Sin's house

def villager_house(x0, y0, w=5, d=5, door_x=None):
    """walls on z=1..3, door on the south side (y0), roof above."""
    x1, y1 = x0 + w - 1, y0 + d - 1
    for z in range(1, 4):
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                edge = x in (x0, x1) or y in (y0, y1)
                if not edge: continue
                corner = x in (x0, x1) and y in (y0, y1)
                W.set(x, y, z, 'oak_log' if corner else ('cobble' if z == 1 else 'oak_planks'))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1): W.set(x, y, 0, 'cobble')
    for i in range(0, 3):
        for x in range(x0 - 1 + i, x1 + 2 - i):
            for y in range(y0 - 1, y1 + 2): W.set(x, y, 4 + i, 'oak_planks' if i < 2 else 'oak_log')
    dx = door_x if door_x is not None else x0 + w // 2
    W.set(dx, y0, 1, None); W.set(dx, y0, 2, None)
    W.set(x0 + 1, y0, 2, 'pink_glass') if False else None
    return (dx, y0)

DOOR_A = villager_house(-12, 2)       # the house that slams the door (door at x=-10, y=2)
DOOR_B = villager_house(2, 3)
DOOR_C = villager_house(-22, 4)
# Sin's pink cottage south of the road, door facing north
def pink_house(x0, y0):
    x1, y1 = x0 + 4, y0 + 4
    for z in range(1, 4):
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                if x in (x0, x1) or y in (y0, y1):
                    W.set(x, y, z, 'stripped_cherry' if (x in (x0, x1) and y in (y0, y1)) else 'cherry_planks')
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1): W.set(x, y, 0, 'cherry_planks')
    W.set(x0 + 2, y1, 1, None); W.set(x0 + 2, y1, 2, None)
    W.set(x0 + 1, y1, 2, 'pink_glass'); W.set(x0 + 3, y1, 2, 'pink_glass'); W.set(x0, y0 + 2, 2, 'pink_glass'); W.set(x1, y0 + 2, 2, 'pink_glass')
    for i in range(3):
        for x in range(x0 - 1 + i, x1 + 2 - i):
            for y in range(y0 - 1, y1 + 2): W.set(x, y, 4 + i, 'pink_wool')
    return (x0 + 2, y1 + 1)
SIN_DOOR = pink_house(10, -10)        # door at x=12, y=-6 side

def oak_tree(x, y, h=5):
    for z in range(1, h + 1): W.set(x, y, z, 'oak_log')
    for z in (h - 1, h):
        for a in range(-2, 3):
            for b in range(-2, 3):
                if abs(a) == 2 and abs(b) == 2: continue
                if not W.get(x + a, y + b, z): W.set(x + a, y + b, z, 'oak_leaves')
    for z in (h + 1, h + 2):
        for a in range(-1, 2):
            for b in range(-1, 2):
                if z == h + 2 and abs(a) + abs(b) == 2: continue
                if not W.get(x + a, y + b, z): W.set(x + a, y + b, z, 'oak_leaves')
def cherry_tree(x, y):
    for z in range(1, 6): W.set(x, y, z, 'cherry_log')
    for z in (4, 5, 6):
        r = 3 if z < 6 else 2
        for a in range(-r, r + 1):
            for b in range(-r, r + 1):
                if a * a + b * b > r * r + 1: continue
                if not W.get(x + a, y + b, z): W.set(x + a, y + b, z, 'cherry_leaves')
TREE = (-5, -14)
oak_tree(*TREE); oak_tree(-28, -8); oak_tree(20, 12); oak_tree(-16, 16); oak_tree(24, -20)
cherry_tree(17, -8)
for x in range(-20, -15):
    for y in range(-7, -4): W.set(x, y, 0, 'farmland'); W.plant(x, y, 1, 'wheat_stage_7')
rnd = random.Random(4)
GRASS_T = srgb(0x8ec45f)
for i in range(420):
    x, y = rnd.randint(-33, 33), rnd.randint(-33, 28)
    if W.get(x, y, 0) != 'grass' or W.get(x, y, 1): continue
    if abs(y) <= 2 and -26 < x < 26: continue
    r = rnd.random()
    W.plant(x, y, 1, 'tallgrass', GRASS_T) if r < 0.7 else W.plant(x, y, 1, rnd.choice(['flower_rose', 'flower_dandelion', 'flower_cornflower', 'flower_oxeye_daisy', 'flower_tulip_pink']))
W.set(-8, 1, 1, 'hay'); W.set(6, 2, 1, 'hay')
W.build()

# lanterns (emissive cubes) by the doors
lan_m = tex_material('lantern', f'{MC}/blocks/lantern.png', alpha=True, emission=3.0)
for (lx, ly) in [(DOOR_A[0] + 1.6, DOOR_A[1] - 0.6), (DOOR_B[0] - 1.4, DOOR_B[1] - 0.6), (SIN_DOOR[0] + 1.5, SIN_DOOR[1] + 0.4)]:
    solid_box('lantern', (0.38, 0.38, 0.45), lan_m, None, (lx, ly, 1.22))
    L = bpy.data.lights.new('lanternL', 'POINT'); L.energy = 25; L.color = (1.0, 0.7, 0.35); L.shadow_soft_size = 0.2
    lo = bpy.data.objects.new('lanternL', L); scene.collection.objects.link(lo); lo.location = (lx, ly, 1.6)

# doors (pivoting oak door with official textures)
def make_door(name, hinge, facing_south=True):
    piv = empty(name, None, hinge)
    lo = tex_material('door_lo', f'{MC}/blocks/door_wood_lower.png', alpha=True)
    up = tex_material('door_up', f'{MC}/blocks/door_wood_upper.png', alpha=True)
    for zc, m in ((0.5, lo), (1.5, up)):
        for off in (-0.09, 0.09):
            q = quad(f'{name}_{zc}_{off}', m.node_tree.nodes['Image Texture'].image.filepath, 1.0, 1.0, piv)
            q.location = (0.5, off, zc)
    return piv
doorA = make_door('doorA', (DOOR_A[0], DOOR_A[1] + 0.1, 1))

# ------------------------------------------------------------------ cast
steve = f'{MC}/entity/steve.png'
im = Image.open(steve).convert('RGBA')
for (x, y) in [(9, 12), (10, 12), (13, 12), (14, 12)]: im.putpixel((x, y), (255, 255, 255, 255))
im.save(f'{TMP}/herobrine.png')
face = im.crop((8, 8, 16, 16)).resize((8, 8), Image.NEAREST)
sm = face.copy()
for x in range(1, 7): sm.putpixel((x, 5), (176, 122, 92, 255)); sm.putpixel((x, 6), (176, 122, 92, 255))
for (x, y) in [(3, 6), (4, 6), (2, 5), (5, 5)]: sm.putpixel((x, y), (90, 48, 32, 255))
for (x, y) in [(1, 4), (2, 4), (5, 4), (6, 4)]: sm.putpixel((x, y), (255, 255, 255, 255))
sm.save(f'{TMP}/hero_smile.png')

hero = build_geo_rig('hero', 'humanoid.custom', f'{TMP}/herobrine.png')
# glowing eyes: emissive quads over the eye pixels (head bone local, blocks)
eye_m = color_material('hero_eyes', (1, 1, 1), emission=3.0)
head = hero.bones['head']
for sx in (-1, 1):
    e = solid_box('hero_eye', (2 / 16, 0.004, 1 / 16), eye_m, head, (sx * 2 / 16, -4.05 / 16, 3.5 / 16))
smile = quad('hero_smile', f'{TMP}/hero_smile.png', 0.5, 0.5, head, alpha=False); smile.location = (0, -4.02 / 16, 4 / 16)

villTex = merged_texture('villager', [f'{MC}/entity/villager2/villager.png', f'{MC}/entity/villager2/biomes/biome_plains.png'])
villTex2 = merged_texture('villager_farmer', [f'{MC}/entity/villager2/villager.png', f'{MC}/entity/villager2/biomes/biome_plains.png', f'{MC}/entity/villager2/professions/farmer.tga']) if os.path.exists(f'{MC}/entity/villager2/professions/farmer.tga') else villTex
vA = build_geo_rig('villA', 'villager_v2', villTex2, skip=('brim',))      # the one who slams the door
vB = build_geo_rig('villB', 'villager_v2', villTex, skip=('brim',))
vC = build_geo_rig('villC', 'villager_v2', villTex, skip=('brim',))
pill = build_geo_rig('pill', 'pillager', f'{MC}/entity/pillager.png')
# crossbow made of small boxes in the pillager's right hand
wood = color_material('cb_wood', srgb(0x6b4a2b)); iron = color_material('cb_iron', srgb(0x9a9a9a))
ra = pill.bones['rightarm']
solid_box('cb1', (0.06, 0.6, 0.06), wood, ra, (0.03, -0.3, -0.62))
solid_box('cb2', (0.56, 0.06, 0.06), wood, ra, (0.03, -0.55, -0.62))
sin = build_sin()

rose_tex = f'{MC}/blocks/flower_rose.png'
rose_sin = quad('rose_sin', rose_tex, 0.5, 0.5, sin['arms'][0]); rose_sin.location = (0, -0.16, -0.48); rose_sin.rotation_euler = (0, 0, math.pi / 2)
rose_hero = quad('rose_hero', rose_tex, 0.5, 0.5, hero.bones['leftArm']); rose_hero.location = (0.0, -0.12, -0.72); rose_hero.rotation_euler = (0, 0, math.pi / 2)
arrow_m = color_material('arrow', srgb(0x7a5a36))
arrow = solid_box('arrow', (0.04, 0.7, 0.04), arrow_m, None, (0, 0, -10))
arrow_tip = solid_box('arrow_tip', (0.08, 0.1, 0.08), iron, arrow, (0, -0.35, 0))

# teleport effect: glowing sphere + particle cubes
fx_m = color_material('fx', (0.75, 0.9, 1.0), emission=12.0)
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=24, ring_count=12, location=(0, 0, -20))
flash = bpy.context.active_object; flash.name = 'flash'; flash.data.materials.append(fx_m)
rp = random.Random(9)
parts = []
for i in range(40):
    c = solid_box(f'p{i}', (0.08, 0.08, 0.08), fx_m, None, (0, 0, -20))
    a = rp.random() * math.tau; e = rp.random() * 1.2
    parts.append((c, Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) + 0.3)) * (1.5 + rp.random() * 2.5), rp.random() * 6))
smoke_m = color_material('smoke', (0.55, 0.55, 0.6))
smokes = []
for i in range(14):
    c = solid_box(f's{i}', (0.22, 0.22, 0.22), smoke_m, None, (0, 0, -20))
    a = rp.random() * math.tau
    smokes.append((c, Vector((math.cos(a), math.sin(a), 0.6 + rp.random())) * (0.6 + rp.random())))

# ------------------------------------------------------------------ lighting & look
wd = bpy.data.worlds.new('sky'); scene.world = wd; wd.use_nodes = True
sky = wd.node_tree.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA'
sky.sun_elevation = math.radians(9); sky.sun_rotation = math.radians(250); sky.sun_disc = True; sky.sun_intensity = 0.35; sky.altitude = 200; sky.air_density = 1.4; sky.dust_density = 2.0
bg = wd.node_tree.nodes['Background']; bg.inputs['Strength'].default_value = 0.45
wd.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color'])
sunL = bpy.data.lights.new('sun', 'SUN'); sunL.energy = 3.4; sunL.color = (1.0, 0.72, 0.45); sunL.angle = math.radians(3)
sun = bpy.data.objects.new('sun', sunL); scene.collection.objects.link(sun)
sun.rotation_euler = Euler((math.radians(81), 0, math.radians(250 - 90)), 'XYZ')
fillL = bpy.data.lights.new('fill', 'SUN'); fillL.energy = 0.8; fillL.color = (0.55, 0.65, 1.0)
fill = bpy.data.objects.new('fill', fillL); scene.collection.objects.link(fill); fill.rotation_euler = Euler((math.radians(50), 0, math.radians(60)), 'XYZ')
heroL = bpy.data.lights.new('heroGlow', 'POINT'); heroL.energy = 0; heroL.color = (0.8, 0.92, 1.0); heroL.shadow_soft_size = 0.3
heroGlow = bpy.data.objects.new('heroGlow', heroL); scene.collection.objects.link(heroGlow)

camd = bpy.data.cameras.new('cam'); camd.sensor_fit = 'VERTICAL'; camd.sensor_height = 24; camd.dof.use_dof = True
cam = bpy.data.objects.new('cam', camd); scene.collection.objects.link(cam); scene.camera = cam
cam.rotation_mode = 'QUATERNION'

r = scene.render
r.engine = 'CYCLES'; scene.cycles.device = 'CPU'
r.resolution_x, r.resolution_y = (720, 1280) if A.mode == 'full' else (540, 960)
r.resolution_percentage = 100
scene.cycles.samples = 24 if A.mode == 'keys' else 32
scene.cycles.use_adaptive_sampling = True; scene.cycles.adaptive_threshold = 0.04
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 2; scene.cycles.glossy_bounces = 1; scene.cycles.transparent_max_bounces = 8
scene.cycles.caustics_reflective = False; scene.cycles.caustics_refractive = False
r.use_motion_blur = True; r.motion_blur_shutter = 0.5
try: r.motion_blur_position = 'START'
except Exception: pass
r.use_persistent_data = True
scene.view_settings.view_transform = 'AgX'
try: scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
scene.view_settings.exposure = 0.0
r.image_settings.file_format = 'PNG'
# bloom on emissive things (Herobrine's eyes, teleport)
scene.use_nodes = True
nt = scene.node_tree
rl = nt.nodes['Render Layers']; comp = nt.nodes['Composite']
gl = nt.nodes.new('CompositorNodeGlare'); gl.glare_type = 'FOG_GLOW'; gl.quality = 'HIGH'; gl.threshold = 1.6; gl.size = 6
lens = nt.nodes.new('CompositorNodeLensdist'); lens.inputs['Dispersion'].default_value = 0.01
vig = nt.nodes.new('CompositorNodeEllipseMask'); vig.width = 0.95; vig.height = 0.98
blur = nt.nodes.new('CompositorNodeBlur'); blur.size_x = 120; blur.size_y = 120; blur.use_relative = False
mix = nt.nodes.new('CompositorNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs['Fac'].default_value = 0.35
nt.links.new(rl.outputs['Image'], gl.inputs['Image']); nt.links.new(gl.outputs['Image'], lens.inputs['Image'])
nt.links.new(vig.outputs['Mask'], blur.inputs['Image'])
nt.links.new(lens.outputs['Image'], mix.inputs[1]); nt.links.new(blur.outputs['Image'], mix.inputs[2])
nt.links.new(mix.outputs['Image'], comp.inputs['Image'])

# ------------------------------------------------------------------ helpers for the timeline
def clamp01(x): return max(0.0, min(1.0, x))
def ease(x): x = clamp01(x); return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2
def easeOut(x): return 1 - (1 - clamp01(x)) ** 3
def easeIn(x): return clamp01(x) ** 3
def seg(t, a, b, f=ease): return f(clamp01((t - a) / (b - a)))
def lerp(a, b, k): return a + (b - a) * k
def heading(fx, fy, tx, ty): return math.atan2(-(tx - fx), (ty - fy)) + math.pi   # rotation_euler.z so that -Y faces target
def V(*a): return Vector(a)

ALL = []
def track(o, props=('location', 'rotation_euler')):
    ALL.append((o, props)); return o

class Actor:
    def __init__(self, rig_root, bones, rest_h=0.0):
        self.root = rig_root; self.b = bones; self.rest_h = rest_h
        track(self.root, ('location', 'rotation_euler', 'scale'))
        for e in bones.values(): track(e, ('rotation_euler', 'location')); e['rest'] = tuple(e.location)
    def reset(self):
        self.root.location = (0, 0, -30); self.root.rotation_euler = (0, 0, 0); self.root.scale = (1, 1, 1)
        for e in self.b.values(): e.rotation_euler = (0, 0, 0); e.location = e['rest']
    def put(self, x, y, h, z=0.0):
        self.root.location = (x, y, 1 + z); self.root.rotation_euler = (0, 0, h)

H = Actor(hero.root, hero.bones)
VA, VB, VC = Actor(vA.root, vA.bones), Actor(vB.root, vB.bones), Actor(vC.root, vC.bones)
P = Actor(pill.root, pill.bones)
sinB = {'rig': sin['rig'], 'body': sin['body'], 'head': sin['head'], 'arm0': sin['arms'][0], 'arm1': sin['arms'][1], 'leg0': sin['legs'][0], 'leg1': sin['legs'][1], 'wingL': sin['wings'][0], 'wingR': sin['wings'][1]}
SN = Actor(sin['root'], sinB)
wing_rest = {k: tuple(sinB[k].rotation_euler) for k in ('wingL', 'wingR')}
ACTORS = [H, VA, VB, VC, P, SN]
for o in [doorA, arrow, flash, heroGlow] + [p[0] for p in parts] + [s[0] for s in smokes]: track(o, ('location', 'rotation_euler', 'scale'))
VIS = [smile, rose_sin, rose_hero] + list(sin['faces'].values())
for o in VIS: track(o, ('hide_render',))
track(cam, ('location', 'rotation_quaternion'))
CAMDATA = []  # (frame, lens, focus, fstop)

def walk(a, t, amp=0.6, period=0.8, names=('leftLeg', 'rightLeg', 'leftArm', 'rightArm')):
    s = math.sin(t * math.tau / period) * amp
    b = a.b
    if names[0] in b: b[names[0]].rotation_euler.x = -s
    if names[1] in b: b[names[1]].rotation_euler.x = s
    if names[2] in b: b[names[2]].rotation_euler.x = s * 0.8
    if names[3] in b: b[names[3]].rotation_euler.x = -s * 0.8
    return abs(math.cos(t * math.tau / period)) * 0.035 * amp / 0.6
def sin_walk(t, amp=1.0):
    s = math.sin(t * math.tau / 0.6) * amp
    sinB['arm0'].rotation_euler.x = s * 0.5; sinB['arm1'].rotation_euler.x = -s * 0.5
    sinB['leg0'].rotation_euler.x = -s * 0.55; sinB['leg1'].rotation_euler.x = s * 0.55
    sinB['rig'].location.z = abs(math.cos(t * math.tau / 0.6)) * 0.03 * amp
def sin_idle(t):
    sinB['head'].rotation_euler.y = math.sin(t * 1.3) * 0.04
    fl = math.sin(t * 3) * 0.15
    sinB['wingL'].rotation_euler = (wing_rest['wingL'][0], wing_rest['wingL'][1] - fl, wing_rest['wingL'][2])
    sinB['wingR'].rotation_euler = (wing_rest['wingR'][0], wing_rest['wingR'][1] + fl, wing_rest['wingR'][2])
    sinB['arm0'].rotation_euler.y = 0.06; sinB['arm1'].rotation_euler.y = -0.06
def breathe(a, t, bone='body'):
    if 'head' in a.b: a.b['head'].rotation_euler.x += math.sin(t * 1.7) * 0.015
def sit(a):
    b = a.b; b['leftLeg'].rotation_euler.x = -1.45; b['rightLeg'].rotation_euler.x = -1.45
    b['leftLeg'].rotation_euler.z = 0.12; b['rightLeg'].rotation_euler.z = -0.12
    b['leftArm'].rotation_euler.x = -0.55; b['rightArm'].rotation_euler.x = -0.55
    return -0.62
def villager_walk(a, t, amp=0.5):
    s = math.sin(t * math.tau / 0.9) * amp; a.b['leg0'].rotation_euler.x = -s; a.b['leg1'].rotation_euler.x = s
def expr(e):
    for k, o in sin['faces'].items(): o.hide_render = (k != e)

state = {}
PREVQ = [None]
def camera(pos, look, fov=40, fstop=4.0, roll=0.0, shake=0.0, t=0.0):
    p = Vector(pos)
    if shake: p += Vector((math.sin(t * 37) * shake, math.sin(t * 29 + 1) * shake, math.sin(t * 43 + 2) * shake * 0.6))
    d = Vector(look) - p
    q = d.to_track_quat('-Z', 'Y')
    if roll: q = q @ Euler((0, 0, roll)).to_quaternion()
    pq = state.get('_prevq') or PREVQ[0]
    if pq is not None and q.dot(pq) < 0: q = -q
    PREVQ[0] = q.copy()
    cam.location = p; cam.rotation_quaternion = q
    lens = 12.0 / math.tan(math.radians(fov) / 2)
    state['cam'] = (lens, d.length, fstop)
def orbit(target, yaw, dist, h, fov=40, fstop=4.0, shake=0.0, t=0.0, roll=0.0):
    tx, ty, tz = target
    camera((tx + math.sin(yaw) * dist, ty - math.cos(yaw) * dist, tz + h), target, fov, fstop, roll, shake, t)
# yaw = 0 -> camera south of target looking north; character facing -Y (rot 0) faces the camera at yaw 0.
def face_yaw(h): return h   # camera yaw that looks at the front of a character with heading h

# ------------------------------------------------------------------ key positions
DA = (DOOR_A[0] + 0.5, DOOR_A[1] - 1.1)     # where Herobrine stands at the door (south of it)
SEAT = (TREE[0] + 1.8, TREE[1] + 1.6)       # under the oak, facing north (toward the village)
SIN_HOME = (SIN_DOOR[0] + 0.5, SIN_DOOR[1] + 1.4)
PILL_FROM = (3.0, -5.8); PILL_AT = (7.6, -4.4)
SIN_AT = (SIN_HOME[0] - 0.6, SIN_HOME[1])
FL = (Vector(PILL_AT) - Vector(SIN_AT)).normalized()   # flee direction (away from Sin)
SAVE = (lerp(SIN_AT[0], PILL_AT[0], 0.5), lerp(SIN_AT[1], PILL_AT[1], 0.5))   # where Herobrine appears, between them
def behind_sin_cam():
    d = Vector((PILL_AT[0] - SIN_AT[0], PILL_AT[1] - SIN_AT[1])).normalized(); side = Vector((-d.y, d.x))
    if side.y < 0: side = -side
    c = Vector(SIN_AT) - d * 3.0 + side * 1.5
    return (c.x, c.y, 2.45)
H_NORTH = math.pi                            # heading that faces +Y

def S_hero_at_door(t, lt):
    H.put(*DA, heading(*DA, DA[0], DA[1] + 5)); breathe(H, t)
    # door swings shut 0.35..0.6
    doorA.rotation_euler.z = lerp(1.7, 0.0, seg(lt, 1.2, 1.45, easeIn))
    if lt > 1.45: doorA.rotation_euler.z = 0.04 * math.sin((lt - 1.45) * 40) * math.exp(-(lt - 1.45) * 8)
    VA.put(DA[0] - 1.0, DOOR_A[1] + 1.3, heading(DA[0] - 1.0, DOOR_A[1] + 1.3, *DA))
    VA.b['head'].rotation_euler.x = 0.05
    H.b['head'].rotation_euler.x = -0.12 + 0.12 * seg(lt, 0.2, 0.6)
    camera((DA[0] + 0.3, DOOR_A[1] + 2.6, 2.35), (DA[0], DA[1], lerp(2.55, 2.5, lt / 2)), lerp(34, 30, ease(lt / 0.6)), 2.8, shake=0.04 if 0.6 < lt < 0.9 else 0, t=t)

def S_walk_away(t, lt):
    th = lerp(heading(*DA, DA[0], DA[1] + 5), heading(*DA, DA[0] + 5, DA[1] - 2), seg(lt, 0, 0.5))
    k = clamp01((lt - 0.3) / 1.7)
    x, y = DA[0] + 2.6 * k, DA[1] - 1.0 * k
    H.put(x, y, th); bob = walk(H, lt, 0.45 * seg(lt, 0.2, 0.5), 0.9); H.root.location.z += bob
    H.b['head'].rotation_euler.x = 0.35
    VB.put(DOOR_B[0] + 0.5, DOOR_B[1] - 1.0, heading(DOOR_B[0], DOOR_B[1], x, y))
    VB.b['head'].rotation_euler.x = 0.1
    orbit((x, y, 1.6), math.radians(25), 7.5, 2.2, 36, 5.6)

def S_alone(t, lt):
    H.put(*SEAT, H_NORTH, sit(H)); H.b['head'].rotation_euler.x = 0.45 + math.sin(t * 1.5) * 0.02
    orbit((SEAT[0], SEAT[1], 1.3), math.radians(200), lerp(6.5, 5.2, ease(lt / 2.5)), lerp(2.6, 2.0, ease(lt / 2.5)), 36, 4.0)

def S_rose(t, lt):
    H.put(*SEAT, H_NORTH, sit(H)); H.b['head'].rotation_euler.x = lerp(0.45, -0.25, seg(lt, 1.5, 2.1))
    k = seg(lt, 0, 1.5, lambda x: x)
    sx, sy = SEAT[0], lerp(SEAT[1] + 4.5, SEAT[1] + 1.45, ease(k))
    SN.put(sx, sy, heading(sx, sy, *SEAT)); expr('happy' if lt > 1.6 else 'neutral'); sin_idle(t)
    if lt < 1.5: sin_walk(lt, 1 - seg(lt, 1.2, 1.5))
    sinB['arm0'].rotation_euler.x = -1.25 * seg(lt, 1.7, 2.2)
    rose_sin.hide_render = False
    mid = (SEAT[0], SEAT[1] + 0.75, 1.65)
    orbit(mid, math.radians(-90), 7.2, 0.35, 40, 4.0)

def S_take(t, lt):
    H.put(*SEAT, H_NORTH, sit(H)); H.b['head'].rotation_euler.x = -0.22
    H.b['leftArm'].rotation_euler.x = -0.55 - 0.7 * seg(lt, 0.2, 0.7)
    rose_hero.hide_render = lt < 0.6
    SN.put(SEAT[0], SEAT[1] + 1.45, heading(SEAT[0], SEAT[1] + 1.45, *SEAT)); expr('happy'); sin_idle(t)
    sinB['arm0'].rotation_euler.x = -1.25 * (1 - seg(lt, 0.6, 1.1))
    rose_sin.hide_render = lt >= 0.6
    state['glow'] = lerp(3.0, 1.2, seg(lt, 0.6, 1.8))
    # close-up on his face from the girl's side
    orbit((SEAT[0], SEAT[1] + 0.15, 1.85), math.radians(180 + 35), lerp(2.8, 2.2, ease(lt / 2)), 0.15, 38, 2.4)

def S_wave(t, lt):
    th0 = heading(SEAT[0], SEAT[1] + 1.45, *SEAT)
    SN.put(SEAT[0], SEAT[1] + 1.45, th0); expr('happy'); sin_idle(t)
    sinB['arm1'].rotation_euler.x = -2.6 * seg(lt, 0.1, 0.4) * (1 - seg(lt, 1.2, 1.5)); sinB['arm1'].rotation_euler.y = -0.3 * math.sin(lt * 14) * seg(lt, 0.3, 0.5) * (1 - seg(lt, 1.1, 1.3))
    H.put(*SEAT, H_NORTH, sit(H)); H.b['leftArm'].rotation_euler.x = -1.25; rose_hero.hide_render = False
    orbit((SEAT[0], SEAT[1] + 1.45, 2.1), math.radians(25), lerp(2.3, 2.0, ease(lt / 2)), 0.0, 36, 2.2)

def S_ambush(t, lt):
    SN.put(SIN_HOME[0] - 0.6, SIN_HOME[1], heading(SIN_HOME[0] - 0.6, SIN_HOME[1], SIN_HOME[0], SIN_HOME[1] - 3)); expr('happy'); sin_idle(t)
    k = clamp01(lt / 1.2); px, py = lerp(PILL_FROM[0], PILL_AT[0], ease(k)), lerp(PILL_FROM[1], PILL_AT[1], ease(k))
    P.put(px, py, heading(px, py, SIN_HOME[0] - 0.6, SIN_HOME[1]))
    if lt < 1.2: walk(P, lt, 0.5, 0.8, ('leftLeg', 'rightLeg', 'leftarm', 'rightarm'))
    aim = seg(lt, 1.1, 1.7)
    P.b['rightarm'].rotation_euler.x = -1.5 * aim; P.b['leftarm'].rotation_euler.x = -1.4 * aim; P.b['leftarm'].rotation_euler.z = -0.5 * aim
    # low angle over the pillager's shoulder
    th = P.root.rotation_euler.z; fx, fy = math.sin(th), -math.cos(th)
    camera((px - fx * 2.4 + fy * 0.9, py - fy * 2.4 - fx * 0.9, 2.2), (SIN_HOME[0] - 0.6, SIN_HOME[1], 2.0), 38, 3.2)

def S_scared(t, lt):
    sx, sy = SIN_HOME[0] - 0.6, SIN_HOME[1]
    h = heading(sx, sy, PILL_AT[0], PILL_AT[1]); back = 0.3 * seg(lt, 0.3, 0.9)
    fx, fy = math.sin(h), -math.cos(h)
    SN.put(sx - fx * back, sy - fy * back, h); expr('scared' if lt < 0.8 else 'cry'); sin_idle(t)
    sinB['arm0'].rotation_euler.x = -0.9 * seg(lt, 0.2, 0.5); sinB['arm1'].rotation_euler.x = -0.9 * seg(lt, 0.2, 0.5)
    orbit((sx, sy, 2.3), h, 1.45, 0.02, 36, 1.8)

def S_flare(t, lt):
    st = seg(lt, 0.2, 0.8)
    H.put(*SEAT, H_NORTH, lerp(sit(H), 0, st))
    b = H.b; b['leftLeg'].rotation_euler.x *= (1 - st); b['rightLeg'].rotation_euler.x *= (1 - st)
    b['leftLeg'].rotation_euler.z *= (1 - st); b['rightLeg'].rotation_euler.z *= (1 - st)
    b['rightArm'].rotation_euler.x *= (1 - st); b['leftArm'].rotation_euler.x = -1.1; rose_hero.hide_render = False
    b['head'].rotation_euler.z = -0.5 * seg(lt, 0.0, 0.3)   # turns toward Sin's house
    state['glow'] = lerp(1.5, 14.0, seg(lt, 0.8, 1.3)); state['glowlight'] = 40 * seg(lt, 0.8, 1.3)
    orbit((SEAT[0], SEAT[1], lerp(1.9, 2.6, st)), math.radians(185), lerp(3.4, 1.5, ease(lt / 1.5)), 0.05, 38, 2.0, shake=0.02 if lt > 0.9 else 0, t=t)

def teleport_fx(lt, at, center):
    k = clamp01((lt - at) / 0.6)
    if lt >= at - 0.15:
        s = (1 - abs(clamp01((lt - at + 0.15) / 0.35) * 2 - 1)) * 1.4
        flash.location = (center[0], center[1], 2.0); flash.scale = (s, s, s * 1.3)
    for c, v, spin in parts:
        if lt > at:
            tau = lt - at; p = Vector((center[0], center[1], 1.8)) + v * tau + Vector((0, 0, -2.5 * tau * tau))
            c.location = p; c.rotation_euler = (spin * tau, spin * tau * 0.7, 0); sc = max(0.0, 1 - tau / 1.0); c.scale = (sc, sc, sc)

def S_save(t, lt):
    sx, sy = SIN_HOME[0] - 0.6, SIN_HOME[1]
    SN.put(sx, sy, heading(sx, sy, *PILL_AT)); expr('scared' if lt < 1.2 else 'shocked'); sin_idle(t)
    P.put(*PILL_AT, heading(*PILL_AT, sx, sy)); P.b['rightarm'].rotation_euler.x = -1.5; P.b['leftarm'].rotation_euler.x = -1.4; P.b['leftarm'].rotation_euler.z = -0.5
    teleport_fx(lt, 0.15, SAVE)
    if lt > 0.25:
        H.put(*SAVE, heading(*SAVE, *PILL_AT)); state['glow'] = 12.0; state['glowlight'] = 30
        H.b['leftArm'].rotation_euler.x = -0.3; rose_hero.hide_render = False
        # arrow: fired at 0.9, caught at 1.15
        H.b['rightArm'].rotation_euler.x = -1.55 * seg(lt, 0.85, 1.05)
        if 0.9 < lt:
            k = clamp01((lt - 0.9) / 0.25)
            a0 = Vector((PILL_AT[0] + FL.x * -0.5, PILL_AT[1] + FL.y * -0.5, 2.1)); a1 = Vector((SAVE[0] - FL.x * 0.55, SAVE[1] - FL.y * 0.55, 2.15))
            arrow.location = a0.lerp(a1, k); d = (a1 - a0).normalized()
            arrow.rotation_euler = d.to_track_quat('Y', 'Z').to_euler()
    state['glowpos'] = (SAVE[0], SAVE[1] - 0.6, 2.6)
    d = (Vector(SIN_AT) - Vector(PILL_AT)).normalized(); rt = Vector((d.y, -d.x))
    c = Vector(PILL_AT) - d * 2.4 + rt * 1.15
    camera((c.x, c.y, 2.7), (SAVE[0], SAVE[1], 2.05), 40, 3.5, shake=0.05 if 0.15 < lt < 0.5 else 0, t=t)

def S_scare_off(t, lt):
    sx, sy = SIN_HOME[0] - 0.6, SIN_HOME[1]
    SN.put(sx, sy, heading(sx, sy, *PILL_AT)); expr('shocked'); sin_idle(t)
    H.put(*SAVE, heading(*SAVE, *PILL_AT)); state['glow'] = lerp(12, 4, seg(lt, 0.8, 1.8)); state['glowlight'] = lerp(30, 4, seg(lt, 0.8, 1.8)); state['glowpos'] = (SAVE[0], SAVE[1] - 0.6, 2.6)
    H.b['leftArm'].rotation_euler.x = -0.3; rose_hero.hide_render = False
    # snaps the arrow, then steps forward: the pillager panics and runs
    H.b['rightArm'].rotation_euler.x = -1.55 + 1.2 * seg(lt, 0.2, 0.45)
    if lt < 0.35: arrow.location = (SAVE[0] - FL.x * 0.55, SAVE[1] - FL.y * 0.55, 2.15)
    step = seg(lt, 0.5, 0.9); H.root.location.x -= FL.x * 0.6 * step; H.root.location.y -= FL.y * 0.6 * step
    if 0.5 < lt < 0.9: walk(H, lt, 0.4)
    if lt < 0.7:
        P.put(*PILL_AT, heading(*PILL_AT, sx, sy)); P.b['rightarm'].rotation_euler.x = -1.5 * (1 - seg(lt, 0.4, 0.7))
        P.b['head'].rotation_euler.x = -0.2 * seg(lt, 0.4, 0.6)
    else:
        k = clamp01((lt - 0.7) / 1.3)
        P.put(PILL_AT[0] + FL.x * 6.0 * k, PILL_AT[1] + FL.y * 6.0 * k, heading(PILL_AT[0], PILL_AT[1], PILL_AT[0] + FL.x, PILL_AT[1] + FL.y)); walk(P, lt, 0.9, 0.45, ('leftLeg', 'rightLeg', 'leftarm', 'rightarm'))
    for i, (c, v) in enumerate(smokes):
        if 1.85 < lt:
            tau = lt - 1.85; c.location = Vector((PILL_AT[0] + FL.x * 5.6, PILL_AT[1] + FL.y * 5.6, 1.4)) + v * tau; s = max(0, 1 - tau * 1.5); c.scale = (s, s, s)
    pn = Vector((P.root.location.x, P.root.location.y)) if P.root.location.z > -5 else Vector(PILL_AT) + FL * 5.6
    tgt = Vector(SAVE).lerp(Vector(PILL_AT), 0.35).lerp(pn, seg(lt, 0.65, 1.0))
    side = Vector((-FL.y, FL.x)); side = side if side.y > 0 else -side
    c = tgt + side * lerp(6.0, 7.5, seg(lt, 0.7, 2.0)) - FL * 1.5
    camera((c.x, c.y, 2.7), (tgt.x, tgt.y, 1.8), 40, 5.6)

def S_village_sees(t, lt):
    sx, sy = SIN_HOME[0] - 0.6, SIN_HOME[1]
    H.put(*SAVE, heading(*SAVE, sx, sy)); state['glow'] = 2.5; rose_hero.hide_render = False; H.b['leftArm'].rotation_euler.x = -0.3
    # villagers come out and stare
    VB.put(lerp(DOOR_B[0] + 0.5, 7.5, seg(lt, 0, 1.4)), lerp(DOOR_B[1] - 0.8, 0.5, seg(lt, 0, 1.4)), heading(7.5, 0.5, *SAVE)); villager_walk(VB, lt) if lt < 1.4 else None
    VC.put(lerp(9.5, 10.5, seg(lt, 0.2, 1.4)), 1.2, heading(10.5, 1.2, *SAVE)); villager_walk(VC, lt) if lt < 1.4 else None
    # Sin runs and hugs his leg
    k = seg(lt, 0.9, 1.6); hx, hy = lerp(sx, SAVE[0] - FL.x * 0.55, k), lerp(sy, SAVE[1] - FL.y * 0.55, k)
    SN.put(hx, hy, heading(hx, hy, *SAVE)); sin_idle(t); expr('happy' if lt > 1.5 else 'shocked')
    if 0.9 < lt < 1.6: sin_walk(lt, 1.2)
    if lt > 1.5:
        sinB['arm0'].rotation_euler.x = -1.3; sinB['arm1'].rotation_euler.x = -1.3; expr('closed')
        H.b['head'].rotation_euler.x = 0.45 * seg(lt, 1.6, 2.0)
    if lt < 1.0:
        orbit((9.0, 0.85, 2.3), heading(7.5, 0.5, *SAVE), 4.2, 0.1, 38, 2.8)
    else:
        orbit((SAVE[0] - 0.3, SAVE[1], 1.8), math.radians(140), 4.4, 0.5, 38, 2.8)

def S_invite(t, lt):
    # the villager who slammed the door now opens it and waves him in
    doorA.rotation_euler.z = lerp(0, 1.7, seg(lt, 0.1, 0.6))
    VA.put(DA[0], lerp(DA[1] + 2.0, DA[1] + 0.2, seg(lt, 0.5, 1.2)), heading(DA[0], DA[1] + 2, DA[0] + 3, DA[1] - 2))
    if 0.5 < lt < 1.2: villager_walk(VA, lt)
    VA.b['head'].rotation_euler.x = 0.25 * max(0, math.sin((lt - 1.2) * 9)) * seg(lt, 1.2, 1.3) * (1 - seg(lt, 1.9, 2.0))
    H.put(DA[0] + 2.2, DA[1] - 1.6, heading(DA[0] + 2.2, DA[1] - 1.6, DA[0], DA[1])); state['glow'] = 1.5; rose_hero.hide_render = False; H.b['leftArm'].rotation_euler.x = -0.4
    smile.hide_render = lt < 1.1
    SN.put(DA[0] + 2.9, DA[1] - 2.1, heading(DA[0] + 2.9, DA[1] - 2.1, DA[0], DA[1])); expr('happy'); sin_idle(t)
    if lt < 1.0: orbit((DA[0], DA[1] + 0.6, 2.3), math.radians(-35), 3.6, 0.2, 38, 2.8)
    else:
        hp = (DA[0] + 2.2, DA[1] - 1.6, 2.55)
        orbit(hp, heading(DA[0] + 2.2, DA[1] - 1.6, DA[0], DA[1]), lerp(2.1, 1.8, ease((lt - 1) / 1)), -0.05, 36, 2.2)

def S_end(t, lt):
    k = seg(lt, 0.0, 2.2)
    H.put(lerp(DA[0] + 2.2, DA[0] + 0.5, k), lerp(DA[1] - 1.6, DA[1] - 0.6, k), heading(DA[0] + 2.2, DA[1] - 1.6, DA[0], DA[1]))
    if lt < 2.2: walk(H, lt, 0.45)
    state['glow'] = 1.5; smile.hide_render = False; rose_hero.hide_render = False
    SN.put(lerp(DA[0] + 2.9, DA[0] + 1.4, k), lerp(DA[1] - 2.1, DA[1] - 1.2, k), heading(DA[0] + 2.9, DA[1] - 2.1, DA[0], DA[1])); expr('happy'); sin_idle(t)
    if lt < 2.2: sin_walk(lt)
    VA.put(DA[0] - 0.9, DA[1] - 0.4, heading(DA[0] - 0.9, DA[1] - 0.4, DA[0] + 1, DA[1] - 2)); doorA.rotation_euler.z = 1.7
    VB.put(7.5, 0.5, heading(7.5, 0.5, DA[0], DA[1])); VC.put(4.5, -0.6, heading(4.5, -0.6, DA[0], DA[1]))
    c0 = Vector((DA[0] + 4.5, DA[1] - 6.5, 2.4)); c1 = Vector((DA[0] + 12, DA[1] - 18, 13))
    look = Vector((DA[0] + 0.5, DA[1], 1.8)).lerp(Vector((DA[0] + 3, DA[1] - 1, 1.5)), ease(lt / 3))
    camera(c0.lerp(c1, ease(lt / 3)), look, 40, 8.0)

SHOTS = [S_hero_at_door, S_walk_away, S_alone, S_rose, S_take, S_wave, S_ambush, S_scared, S_flare, S_save, S_scare_off, S_village_sees, S_invite, S_end]
assert len(SHOTS) == len(CUTS) - 1

def reset():
    for a in ACTORS: a.reset()
    doorA.rotation_euler = (0, 0, 1.7); doorA.location = (DOOR_A[0], DOOR_A[1] + 0.1, 1); doorA.scale = (1, 1, 1)
    arrow.location = (0, 0, -10); arrow.rotation_euler = (0, 0, 0); arrow.scale = (1, 1, 1)
    flash.location = (0, 0, -20); flash.scale = (1, 1, 1); flash.rotation_euler = (0, 0, 0)
    heroGlow.location = (0, 0, -20); heroGlow.rotation_euler = (0, 0, 0); heroGlow.scale = (1, 1, 1)
    for c, *_ in parts + smokes: c.location = (0, 0, -20); c.scale = (1, 1, 1); c.rotation_euler = (0, 0, 0)
    for o in VIS: o.hide_render = True
    expr('neutral')
    state.clear(); state['glow'] = 3.0; state['glowlight'] = 0; state['glowpos'] = None

# ------------------------------------------------------------------ bake the timeline into keyframes
import collections
rec = collections.defaultdict(list)   # (obj, path, index) -> [values]
glow_vals, glowlight_vals, cam_vals = [], [], []
def shot_index(t):
    for i in range(len(CUTS) - 1):
        if CUTS[i] <= t < CUTS[i + 1]: return i
    return len(CUTS) - 2
for f in range(NF):
    t = f / FPS; i = shot_index(t)
    reset(); SHOTS[i](t, t - CUTS[i])
    # hero glow light follows his head when not given
    gp = state['glowpos']
    if state['glowlight'] and gp: heroGlow.location = gp
    for o, props in ALL:
        for pth in props:
            v = getattr(o, pth)
            if pth == 'hide_render': rec[(o.name, pth, 0)].append(1.0 if v else 0.0)
            else:
                for k in range(len(v)): rec[(o.name, pth, k)].append(float(v[k]))
    glow_vals.append(state['glow']); glowlight_vals.append(state['glowlight']); cam_vals.append(state['cam'])

cut_frames = set(int(round(c * FPS)) - 1 for c in CUTS[1:-1])
def write_curve(id_data, path, index, values, constant=False):
    if id_data.animation_data is None: id_data.animation_data_create()
    act = id_data.animation_data.action
    if act is None: act = bpy.data.actions.new(id_data.name + 'Act'); id_data.animation_data.action = act
    fc = act.fcurves.new(path, index=index)
    fc.keyframe_points.add(len(values))
    co = []
    for fr, v in enumerate(values): co += [fr, v]
    fc.keyframe_points.foreach_set('co', co)
    interp = [0 if (constant or fr in cut_frames) else 1 for fr in range(len(values))]   # 0 = CONSTANT, 1 = LINEAR
    fc.keyframe_points.foreach_set('interpolation', interp)
    fc.update()
objs = {o.name: o for o, _ in ALL}
for (name, pth, k), vals in rec.items():
    if max(vals) - min(vals) < 1e-7:
        o = objs[name]
        if pth == 'hide_render': o.hide_render = bool(vals[0])
        else: getattr(o, pth)[k] = vals[0]
        continue
    write_curve(objs[name], pth, k, vals, constant=(pth == 'hide_render'))
eye_bsdf = eye_m.node_tree.nodes['Principled BSDF']
write_curve(eye_m.node_tree, 'nodes["Principled BSDF"].inputs["Emission Strength"].default_value', 0, glow_vals)
write_curve(heroL, 'energy', 0, glowlight_vals)
write_curve(camd, 'lens', 0, [c[0] for c in cam_vals])
write_curve(camd, 'dof.focus_distance', 0, [c[1] for c in cam_vals])
write_curve(camd, 'dof.aperture_fstop', 0, [c[2] for c in cam_vals], constant=True)

# ------------------------------------------------------------------ render
if A.mode == 'keys':
    frames = []
    for i in range(len(CUTS) - 1):
        a, b = CUTS[i], CUTS[i + 1]
        frames += [int((a + 0.15) * FPS), int((a + b) / 2 * FPS), int((b - 0.15) * FPS)]
elif A.mode == 'frames':
    frames = [int(float(x) * FPS) for x in A.frames.split(',') if x]
else:
    frames = list(range(NF))
per = -(-len(frames) // A.shards); mine = frames[A.shard * per: A.shard * per + per]
os.makedirs('frames', exist_ok=True)
print(f'shard {A.shard + 1}/{A.shards}: {len(mine)} frames', flush=True)
import time
for f in mine:
    t0 = time.time()
    scene.frame_set(f)
    r.filepath = os.path.abspath(f'frames/f_{f:05d}.png')
    bpy.ops.render.render(write_still=True)
    print(f'frame {f} {time.time() - t0:.1f}s', flush=True)
