import bpy, bmesh, math, json, random
from mathutils import Vector, Euler
from bpy_extras.object_utils import world_to_camera_view

FONT_PATH = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
R = math.radians
META = {}
_font = None


def lin(hexstr):
    h = hexstr.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def reset(world='#0a0a0f', world_strength=0.3, samples=64, res=(1920, 1080), pct=100):
    global META
    META = {'screens': {}, 'anchors': {}, 'areas': {}}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 3
    sc.cycles.transmission_bounces = 4
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = pct
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 86
    try:
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    w = bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*lin(world), 1)
    bg.inputs[1].default_value = world_strength
    return sc


# ---------------- materials ----------------
def mat(name, color='#808080', rough=0.5, metal=0.0, emit=None, strength=0.0, coat=0.0, alpha=1.0, transmission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(emit), 1)
        b.inputs['Emission Strength'].default_value = strength
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    if transmission:
        b.inputs['Transmission Weight'].default_value = transmission
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    return m


def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*lin(color), 1)
    e.inputs[1].default_value = strength
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(e.outputs[0], o.inputs[0])
    return m


def marble(name='marble', a='#f2ece4', b='#c9bfb2', rough=0.14, scale=2.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 12
    noise.inputs['Distortion'].default_value = 3.5
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.45
    ramp.color_ramp.elements[0].color = (*lin(a), 1)
    ramp.color_ramp.elements[1].position = 0.62
    ramp.color_ramp.elements[1].color = (*lin(b), 1)
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Coat Weight'].default_value = 0.3
    return m


def wood(name='wood', a='#5a3a22', b='#3b2414', rough=0.35, scale=6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.inputs['Scale'].default_value = scale
    wave.inputs['Distortion'].default_value = 6
    wave.inputs['Detail'].default_value = 4
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*lin(a), 1)
    ramp.color_ramp.elements[1].color = (*lin(b), 1)
    nt.links.new(tc.outputs['Object'], wave.inputs['Vector'])
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    return m


def fabric(name, color, scale=60):
    m = mat(name, color, rough=0.92)
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Sheen Weight'].default_value = 0.6
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.15
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return m


# ---------------- geometry ----------------
def _finish(o, m, bevel=0.0, segs=3, name=None):
    if name:
        o.name = name
    if m:
        o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segs
        mod.limit_method = 'ANGLE'
    bpy.ops.object.shade_smooth_by_angle() if bevel else None
    return o


def box(loc, size, m=None, bevel=0.0, rot=(0, 0, 0), name=None):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=[R(a) for a in rot])
    o = bpy.context.object
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    return _finish(o, m, bevel, name=name)


def cyl(loc, r, h, m=None, verts=48, rot=(0, 0, 0), bevel=0.0, name=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=[R(a) for a in rot])
    o = bpy.context.object
    o = _finish(o, m, bevel, name=name)
    bpy.ops.object.shade_smooth_by_angle()
    return o


def sphere(loc, r, m=None, subdiv=3, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    if m:
        o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def torus(loc, R1, r2, m=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(location=loc, major_radius=R1, minor_radius=r2, major_segments=96, minor_segments=16, rotation=[R(a) for a in rot])
    o = bpy.context.object
    if m:
        o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def plane(loc, size, m=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=[R(a) for a in rot])
    o = bpy.context.object
    o.scale = (size[0], size[1], 1)
    bpy.ops.object.transform_apply(scale=True)
    if m:
        o.data.materials.append(m)
    return o


def text(s, loc, size, m, rot=(90, 0, 0), extrude=0.03, align='CENTER', spacing=1.0):
    global _font
    if _font is None:
        _font = bpy.data.fonts.load(FONT_PATH)
    bpy.ops.object.text_add(location=loc, rotation=[R(a) for a in rot])
    t = bpy.context.object
    t.data.body = s
    t.data.font = _font
    t.data.size = size
    t.data.extrude = extrude
    t.data.align_x = align
    t.data.align_y = 'CENTER'
    t.data.space_character = spacing
    t.data.materials.append(m)
    return t


def join(objs, name='joined'):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    return o


def instance(src, loc, rot_z=0):
    o = src.copy()
    o.location = loc
    o.rotation_euler = (0, 0, R(rot_z))
    bpy.context.collection.objects.link(o)
    return o


def plant(loc, pot_m, leaf_m, h=1.6, r=0.45):
    x, y, z = loc
    cyl((x, y, z + 0.35), r * 0.75, 0.7, pot_m, bevel=0.02)
    random.seed(int(x * 100 + y * 10))
    for i in range(7):
        a = random.random() * math.tau
        d = random.random() * r * 0.6
        hh = 0.8 + random.random() * (h - 0.8)
        sphere((x + math.cos(a) * d, y + math.sin(a) * d, z + hh), r * (0.45 + random.random() * 0.25), leaf_m, subdiv=2, scale=(1, 1, 1.3))


# ---------------- lights & camera ----------------
def area(loc, size, energy, color='#fff3e0', rot=(0, 0, 0), shape='RECTANGLE', size_y=None):
    l = bpy.data.lights.new('area', 'AREA')
    l.energy = energy
    l.color = lin(color)
    l.shape = shape
    l.size = size
    if size_y:
        l.size_y = size_y
    o = bpy.data.objects.new('area', l)
    o.location = loc
    o.rotation_euler = [R(a) for a in rot]
    bpy.context.collection.objects.link(o)
    return o


def spot(loc, target, energy, color='#ffffff', angle=35, blend=0.4, size=0.1):
    l = bpy.data.lights.new('spot', 'SPOT')
    l.energy = energy
    l.color = lin(color)
    l.spot_size = R(angle)
    l.spot_blend = blend
    l.shadow_soft_size = size
    o = bpy.data.objects.new('spot', l)
    o.location = loc
    o.visible_camera = False
    o.visible_glossy = False
    bpy.context.collection.objects.link(o)
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o


def point(loc, energy, color='#ffd9a0', radius=0.1):
    l = bpy.data.lights.new('pt', 'POINT')
    l.energy = energy
    l.color = lin(color)
    l.shadow_soft_size = radius
    o = bpy.data.objects.new('pt', l)
    o.location = loc
    bpy.context.collection.objects.link(o)
    return o


def camera(loc, pitch=90, yaw=0, lens=22, shift_y=0.0, shift_x=0.0):
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    c.shift_y = shift_y
    c.shift_x = shift_x
    c.sensor_fit = 'HORIZONTAL'
    o = bpy.data.objects.new('cam', c)
    o.location = loc
    o.rotation_euler = (R(pitch), 0, R(yaw))
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


# ---------------- meta (screens, anchors, areas) ----------------
def proj(p):
    sc = bpy.context.scene
    v = world_to_camera_view(sc, sc.camera, Vector(p))
    return [round(v.x * 100, 2), round((1 - v.y) * 100, 2)]


SCREEN_MAT = None


def screen(label, center, w, h, rot_z=0, bezel=0.08, depth=0.06, bezel_m=None):
    """Plain screen panel facing -Y (rotated by rot_z). Its 4 corners are exported for the web 'screen slot'."""
    global SCREEN_MAT
    if SCREEN_MAT is None:
        SCREEN_MAT = mat('screen', '#07070b', rough=0.08, emit='#1b1b2a', strength=0.6)
    bm = bezel_m or mat('bezel', '#111114', rough=0.3, metal=0.6)
    cx, cy, cz = center
    rz = R(rot_z)
    fwd = Vector((math.sin(rz), -math.cos(rz), 0))  # facing direction (toward camera side)
    right = Vector((math.cos(rz), math.sin(rz), 0))
    box((cx - fwd.x * 0, cy - fwd.y * 0, cz), (w + bezel * 2, depth, h + bezel * 2), bm, rot=(0, 0, rot_z))
    face = Vector(center) + fwd * (depth / 2 + 0.003)
    plane(tuple(face), (w, h), SCREEN_MAT, rot=(90, 0, rot_z))
    up = Vector((0, 0, 1))
    corners = [face - right * w / 2 + up * h / 2, face + right * w / 2 + up * h / 2, face + right * w / 2 - up * h / 2, face - right * w / 2 - up * h / 2]
    META['screens'][label] = [tuple(c) for c in corners]


def anchor(key, p):
    META['anchors'][key] = tuple(p)


def region(key, p0, p1):
    """3D box -> projected 2D rectangle (for clickable areas)."""
    xs, ys, zs = zip(p0, p1)
    pts = [(x, y, z) for x in xs for y in ys for z in zs]
    META['areas'][key] = pts


def render(path, meta_path):
    sc = bpy.context.scene
    bpy.context.view_layer.update()
    out = {
        'screens': {k: [proj(c) for c in v] for k, v in META['screens'].items()},
        'anchors': {k: proj(v) for k, v in META['anchors'].items()},
        'areas': {},
    }
    for k, pts in META['areas'].items():
        pp = [proj(p) for p in pts]
        x0 = max(0, min(p[0] for p in pp)); x1 = min(100, max(p[0] for p in pp))
        y0 = max(0, min(p[1] for p in pp)); y1 = min(100, max(p[1] for p in pp))
        out['areas'][k] = {'x': round((x0 + x1) / 2, 2), 'y': round((y0 + y1) / 2, 2), 'w': round(x1 - x0, 2), 'h': round(y1 - y0, 2)}
    with open(meta_path, 'w') as f:
        json.dump(out, f, indent=1)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return out
