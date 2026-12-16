"""Configurable exhibition hall.

python3 hall2.py preview      -> quick look at a full 6+6 layout
python3 hall2.py bg           -> empty hall background (no booths)
python3 hall2.py sprites      -> one booth sprite (+ tint mask) per row / x position, and hallLayout.json
"""
import sys, os, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import *
import lib


def shell(W, D, H, floor_m, wall_m, ceil_m, back_m=None):
    plane((0, D / 2, H), (W + 10, D + 10), ceil_m, rot=(180, 0, 0))
    box((0, D, H / 2), (W, 0.3, H), back_m or wall_m)
    box((-W / 2, D / 2 - 4, H / 2), (0.3, D + 12, H), wall_m)
    box((W / 2, D / 2 - 4, H / 2), (0.3, D + 12, H), wall_m)
    plane((0, D / 2 - 4, 0), (W + 10, D + 16), floor_m)


def ceiling_strips(xs, y0, y1, z, m, w=0.18):
    for x in xs:
        box((x, (y0 + y1) / 2, z - 0.02), (w, y1 - y0, 0.04), m)

OUT = os.path.join(HERE, 'out', 'hall2') + '/'  # copy *_color/_mask (as .webp) to public/demo/hall, hallLayout.json to src/lib
os.makedirs(OUT, exist_ok=True)
RES = (1600, 900)
ROWS = {'front': 7.0, 'back': 17.0}   # booth centre y per row
XS = [0.0, 2.5, 5.0, 7.5, 10.0, 12.5]  # rendered x positions (negative x = mirrored sprite)
BW = 4.4                               # booth width


def materials(mode):
    """mode: 'color' (neutral booth, tinted on the web) or 'mask' (only the brand-coloured parts)."""
    if mode == 'mask':
        hold = bpy.data.materials.new('hold')
        hold.use_nodes = True
        nt = hold.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        h = nt.nodes.new('ShaderNodeHoldout')
        nt.links.new(h.outputs[0], out.inputs[0])
        e = emission('mask_e', '#ffffff', 1.0)
        return dict(white=hold, col=e, glow=e, dark=hold, screen=hold, pot=hold, leaf=hold, truss=hold)
    return dict(
        white=mat('white', '#f6f4f0', rough=0.35),
        col=mat('brandgrey', '#ebebeb', rough=0.32),
        glow=emission('glow', '#ffffff', 3.0),
        dark=mat('top', '#1e1e21', rough=0.2),
        screen=mat('scr', '#08080c', rough=0.08, emit='#16161f', strength=0.5),
        pot=mat('pot', '#ece8e2', rough=0.3),
        leaf=mat('leaf', '#3a6b3c', rough=0.6),
        truss=mat('truss', '#9a9aa0', rough=0.3, metal=1),
    )


def booth_unit(x, y, M, lights=True):
    """One booth. Front edge at y-1.5, back wall at y+1.4. Returns overlay quads (world corners)."""
    w = BW
    box((x, y + 1.4, 1.6), (w, 0.2, 3.2), M['white'], bevel=0.02)
    for s in (-1, 1):
        box((x + s * (w / 2 - 0.06), y + 0.5, 1.6), (0.12, 1.8, 3.2), M['white'], bevel=0.02)
        box((x + s * (w / 2 - 0.06), y - 0.42, 1.6), (0.17, 0.06, 3.2), M['col'])
    # header fascia (brand colour) – the name is drawn on its face by the web app
    box((x, y + 1.15, 3.55), (w + 0.1, 0.5, 0.66), M['col'], bevel=0.015)
    hy = y + 1.15 - 0.251
    header = [(x - w / 2 + 0.05, hy, 3.86), (x + w / 2 - 0.05, hy, 3.86), (x + w / 2 - 0.05, hy, 3.24), (x - w / 2 + 0.05, hy, 3.24)]
    # screen (filled with the booth banner on the web)
    sw, sh = 2.9, 1.63
    box((x, y + 1.27, 1.95), (sw + 0.1, 0.05, sh + 0.1), M['dark'])
    sy = y + 1.27 - 0.03
    plane((x, sy, 1.95), (sw, sh), M['screen'], rot=(90, 0, 0))
    scr = [(x - sw / 2, sy - 0.002, 1.95 + sh / 2), (x + sw / 2, sy - 0.002, 1.95 + sh / 2), (x + sw / 2, sy - 0.002, 1.95 - sh / 2), (x - sw / 2, sy - 0.002, 1.95 - sh / 2)]
    # counter
    cy = y - 0.75
    box((x, cy, 0.55), (2.0, 0.65, 1.1), M['white'], bevel=0.03)
    box((x, cy - 0.335, 0.58), (2.02, 0.02, 0.8), M['col'])
    box((x, cy, 1.13), (2.12, 0.75, 0.05), M['dark'], bevel=0.01)
    box((x, cy - 0.3, 0.07), (1.9, 0.04, 0.04), M['glow'])
    plant((x + 1.75, y - 0.95, 0), M['pot'], M['leaf'], h=1.35, r=0.33)
    if lights:
        for s in (-1.3, 1.3):
            spot((x + s, y - 1.6, 4.6), (x + s * 0.5, y + 0.6, 1.2), 700, '#fff6ea', angle=50, blend=0.5)
    return header, scr


def shell_hall(mode='full'):
    """mode 'full' = visible hall; 'lightonly' = hall only lights the booth (invisible to camera)."""
    W, D, H = 36, 32, 11
    floor = mat('concrete', '#a9a5a0', rough=0.22, coat=0.4)
    nt = floor.node_tree
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 8
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*lin('#8f8b85'), 1); ramp.color_ramp.elements[1].color = (*lin('#b3afa8'), 1)
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    wall = mat('wall', '#f1eee9', rough=0.8)
    ceil = mat('ceil', '#2a2a2e', rough=0.8)
    before = set(bpy.data.objects)
    shell(W, D, H, floor, wall, ceil, wall)
    shell_objs = [o for o in bpy.data.objects if o not in before]
    floor_obj = min(shell_objs, key=lambda o: o.location.z)
    if mode == 'full':
        truss = mat('truss2', '#9a9aa0', rough=0.3, metal=1)
        white_e = emission('white_e', '#ffffff', 5)
        aisle = fabric('aisle', '#4a0a1e', 80)
        plane((0, 2.4, 0.006), (W, 2.2), aisle)
        plane((0, 11.4, 0.006), (W, 1.8), aisle)
        for y in (5, 14, 23):
            box((0, y, 8.6), (W - 4, 0.25, 0.25), truss)
        box((0, D - 0.2, 7.4), (11.0, 0.1, 2.0), mat('banner', '#7f1d3a', rough=0.6))
        text('EXHIBITION ZONE', (0, D - 0.28, 7.4), 0.8, white_e, spacing=1.15)
        ceiling_strips([-14, -7, 0, 7, 14], 1, 30, H, emission('cs', '#ffffff', 3), w=0.25)
    else:
        for o in shell_objs:
            if o is floor_obj and mode != 'mask':
                o.is_shadow_catcher = True
            else:
                o.visible_camera = False
    for y in (3, 10, 17, 24):
        area((0, y, H - 0.3), 12, 1500, '#fffaf2', size_y=3, shape='RECTANGLE')
    camera((0, -8.2, 8.8), pitch=67, lens=18, shift_y=0.06)


def layout_x(n):
    """Same rule as the web app: booth centres for n booths in a row."""
    s = max(4.75, min(5.8, 28.0 / max(n, 1)))
    return [(i - (n - 1) / 2) * s for i in range(n)]


def preview():
    reset(world='#1a1a1e', world_strength=0.6, samples=12, res=RES, pct=50)
    shell_hall('full')
    M = materials('color')
    for row, y in ROWS.items():
        for x in layout_x(6):
            booth_unit(x, y, M)
    bpy.context.scene.render.filepath = OUT + 'preview.jpg'
    bpy.ops.render.render(write_still=True)


def bg():
    reset(world='#1a1a1e', world_strength=0.6, samples=48, res=RES)
    shell_hall('full')
    bpy.context.scene.render.filepath = OUT + 'hall_empty.jpg'
    bpy.ops.render.render(write_still=True)


def bbox_pct(pts):
    pp = [proj(p) for p in pts]
    return min(p[0] for p in pp), min(p[1] for p in pp), max(p[0] for p in pp), max(p[1] for p in pp)


def sprites(only=None):
    meta = {'res': RES, 'rows': {}, 'sprites': {}}
    for row, y in ROWS.items():
        for x in XS:
            key = f'{row}_{int(x * 10)}'
            if only and key not in only:
                continue
            for mode in (('mask',) if MASK_ONLY else ('color', 'mask')):
                reset(world='#1a1a1e', world_strength=0.6, samples=40 if mode == 'color' else 8, res=RES)
                sc = bpy.context.scene
                sc.render.film_transparent = True
                sc.render.image_settings.file_format = 'PNG'
                sc.render.image_settings.color_mode = 'RGBA'
                if mode == 'mask':
                    sc.cycles.use_denoising = False
                    sc.view_settings.view_transform = 'Standard'
                    sc.view_settings.look = 'None'
                shell_hall('mask' if mode == 'mask' else 'lightonly')
                M = materials(mode)
                header, scr = booth_unit(x, y, M, lights=True)
                bpy.context.view_layer.update()
                # crop to the booth (+ room for its floor shadow)
                x0, y0, x1, y1 = bbox_pct([(x + dx, y + dy, z) for dx in (-2.9, 2.9) for dy in (-2.4, 1.6) for z in (0, 4.0)])
                x0, y0, x1, y1 = max(0, x0 - 0.5), max(0, y0 - 0.5), min(100, x1 + 0.5), min(100, y1 + 0.5)
                sc.render.use_border = True
                sc.render.use_crop_to_border = True
                sc.render.border_min_x, sc.render.border_max_x = x0 / 100, x1 / 100
                sc.render.border_min_y, sc.render.border_max_y = 1 - y1 / 100, 1 - y0 / 100
                sc.render.filepath = OUT + f'{key}_{mode}.png'
                bpy.ops.render.render(write_still=True)
                if mode == 'color' or MASK_ONLY:
                    bx = bbox_pct([(x + dx, y + dy, z) for dx in (-BW / 2, BW / 2) for dy in (-1.5, 1.5) for z in (0, 3.9)])
                    meta['sprites'][key] = {
                        'row': row, 'x': x,
                        'box': [round(v, 3) for v in (x0, y0, x1, y1)],
                        'hit': [round(v, 3) for v in bx],
                        'base': proj((x, y - 1.5, 0)),
                        'header': [proj(p) for p in header],
                        'screen': [proj(p) for p in scr],
                    }
        # linear x mapping for the row (camera has no yaw/roll)
        reset(res=RES)
        shell_hall('lightonly')
        a = proj((0, y - 1.5, 0)); b = proj((10, y - 1.5, 0))
        meta['rows'][row] = {'y': y, 'x0': a[0], 'perMetre': round((b[0] - a[0]) / 10, 4), 'baseY': a[1]}
    path = OUT + 'hallLayout.json'
    if only and os.path.exists(path):
        old = json.load(open(path))
        old['sprites'].update(meta['sprites']); old['rows'].update(meta['rows'])
        meta = old
    json.dump(meta, open(path, 'w'), indent=1)
    print('LAYOUT', json.dumps(meta['rows']))


MASK_ONLY = False
if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'masks':
        MASK_ONLY = True
        what = 'sprites'
    if what == 'preview':
        preview()
    elif what == 'bg':
        bg()
    elif what == 'sprites':
        sprites(sys.argv[2:] or None)
