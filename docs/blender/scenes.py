import sys, math, random
sys.path.insert(0, '.')
from lib import *

BRAND = '#e11d74'
GOLD = '#d9a441'
OUT = 'out/'


def shell(W=24, D=18, H=9, floor_m=None, wall_m=None, ceil_m=None, back_m=None):
    plane((0, D / 2, H), (W + 10, D + 10), ceil_m, rot=(180, 0, 0))
    box((0, D, H / 2), (W, 0.3, H), back_m or wall_m)
    box((-W / 2, D / 2 - 4, H / 2), (0.3, D + 12, H), wall_m)
    box((W / 2, D / 2 - 4, H / 2), (0.3, D + 12, H), wall_m)
    plane((0, D / 2 - 4, 0), (W + 10, D + 16), floor_m)


def ceiling_strips(xs, y0, y1, z, m, w=0.18):
    for x in xs:
        box((x, (y0 + y1) / 2, z - 0.02), (w, y1 - y0, 0.04), m)


# =====================================================================
def lobby():
    reset(world='#120a0e', world_strength=0.4)
    W, D, H = 26, 18, 9
    floor = marble('floor', '#efe7dc', '#bdb0a0', rough=0.12, scale=1.6)
    wall = mat('wall', '#e9e1d6', rough=0.8)
    walnut = wood('walnut', '#6b4428', '#3d2414')
    ceil = mat('ceil', '#1b1416', rough=0.9)
    gold = mat('gold', GOLD, rough=0.25, metal=1)
    led = emission('led', '#ffd9a8', 6)
    pink = emission('pink', BRAND, 9)
    white_e = emission('white_e', '#ffffff', 4)
    glass = mat('glass', '#1a1012', rough=0.05, coat=1.0)
    shell(W, D, H, floor, wall, ceil, walnut)

    # back feature wall: vertical walnut fins + LED wall + auditorium doors
    for i in range(-12, 13):
        if abs(i) <= 5:
            continue
        box((i, D - 0.25, H / 2), (0.12, 0.25, H), walnut)
    screen('Main LED wall', (0, D - 0.25, 5.4), 8.4, 4.72)
    box((0, D - 0.18, 1.25), (5.2, 0.2, 2.5), glass, name='doors')
    box((0, D - 0.12, 2.55), (5.4, 0.12, 0.06), led)
    box((-2.65, D - 0.12, 1.25), (0.06, 0.12, 2.6), gold)
    box((2.65, D - 0.12, 1.25), (0.06, 0.12, 2.6), gold)
    text('AUDITORIUM', (0, D - 0.35, 2.82), 0.32, white_e, spacing=1.25)
    anchor('auditorium', (0, D - 0.3, 1.3))

    # side portals
    for side, label, key in [(-1, 'EXHIBITION ZONE', 'hall'), (1, 'NETWORKING LOUNGE', 'lounge')]:
        x = side * (W / 2 - 0.2)
        box((x, 9, 1.8), (0.32, 5.2, 3.6), emission(f'portal{side}', '#ffd9a6', 0.9))
        for yy in (6.35, 11.65):
            box((x - side * 0.05, yy, 1.85), (0.4, 0.25, 3.7), gold)
        box((x - side * 0.05, 9, 3.75), (0.4, 5.55, 0.25), gold)
        box((x - side * 0.08, 9, 4.45), (0.1, 5.6, 0.9), walnut)
        text(label, (x - side * 0.16, 9, 4.45), 0.4, mat('gsign', GOLD, rough=0.2, metal=1), rot=(90, 0, -90 * side), spacing=1.15)
        anchor(key, (x - side * 0.3, 9, 1.6))

    # pillars
    for x in (-8.5, 8.5):
        for y in (13,):
            cyl((x, y, H / 2), 0.42, H, marble('pil', '#f6f1ea', '#cfc3b4', rough=0.2, scale=4))
            cyl((x, y, 0.15), 0.6, 0.3, gold)
            cyl((x, y, H - 0.4), 0.6, 0.3, gold)

    # red carpet runner to auditorium
    plane((0, 9, 0.004), (3.0, 18), fabric('runner', '#4a0a1e', 80))
    for yy in range(1, 17, 3):
        cyl((-1.9, yy, 0.45), 0.05, 0.9, gold); cyl((1.9, yy, 0.45), 0.05, 0.9, gold)
        sphere((-1.9, yy, 0.93), 0.07, gold); sphere((1.9, yy, 0.93), 0.07, gold)

    # reception / help desk (faceted curve) on the left
    desk_top = marble('deskTop', '#faf7f2', '#d8cfc2', rough=0.1, scale=5)
    dx, dy, drot = -6.2, 7.0, -18
    for a in (-28, 0, 28):
        rz = math.radians(a + drot)
        cx = dx + math.sin(rz) * 1.9
        cy = dy + abs(a) / 28 * 0.5 + math.sin(math.radians(drot)) * 0
        box((cx, cy, 0.55), (2.0, 0.8, 1.1), walnut, bevel=0.02, rot=(0, 0, a + drot))
        box((cx, cy - 0.02, 1.13), (2.1, 0.9, 0.06), desk_top, bevel=0.01, rot=(0, 0, a + drot))
        box((cx, cy - 0.41, 0.08), (1.9, 0.04, 0.05), pink, rot=(0, 0, a + drot))
    text('HELP DESK', (dx - 0.0, dy - 0.45, 0.62), 0.24, mat('goldtxt', GOLD, rough=0.2, metal=1), rot=(90, 0, drot), spacing=1.3)
    box((dx, dy + 1.6, 2.2), (3.4, 0.15, 1.3), walnut, bevel=0.02, rot=(0, 0, drot))
    text('INFORMATION', (dx + 0.05, dy + 1.5, 2.2), 0.3, white_e, rot=(90, 0, drot), spacing=1.2)
    anchor('helpdesk', (dx, dy, 1.6))

    # totems (portrait screens) flanking the doors
    for side, label in [(-1, 'Left totem'), (1, 'Right totem')]:
        x = side * 6.6
        box((x, 13.2, 0.15), (2.0, 0.8, 0.3), gold, bevel=0.02)
        screen(label, (x, 13.2, 1.95), 1.6, 2.84, rot_z=-side * 10, bezel=0.1, depth=0.25)

    # kiosks on the right
    for (x, y, label, key) in [(5.4, 6.4, 'RESOURCES', 'resource'), (7.8, 8.2, 'LEADERBOARD', 'leaderboard')]:
        box((x, y, 0.55), (1.1, 0.6, 1.1), walnut, bevel=0.03, rot=(0, 0, 15))
        box((x, y, 1.12), (1.16, 0.66, 0.04), gold, rot=(0, 0, 15))
        box((x, y + 0.1, 1.75), (1.0, 0.08, 1.2), mat('kscr', '#0d0d12', rough=0.1), rot=(0, 0, 15))
        text(label, (x - 0.02, y - 0.33, 0.85), 0.1, white_e, rot=(90, 0, 15), spacing=1.2)
        anchor(key, (x, y, 1.4))

    # floor medallion + benches in the foreground
    torus((0, 1.5, 0.006), 2.2, 0.05, gold)
    torus((0, 1.5, 0.006), 1.7, 0.03, gold)
    for side in (-1, 1):
        box((side * 5.0, 1.0, 0.25), (2.6, 0.7, 0.08), gold, bevel=0.01)
        box((side * 5.0, 1.0, 0.42), (2.5, 0.65, 0.28), fabric(f'bench{side}', '#6b1430', 90), bevel=0.08)
        plant((side * 7.0, 0.6, 0), mat('pot2', '#2b2622', rough=0.4), mat('leaf2', '#2f5d34', rough=0.6), h=1.6)
    # wainscot + gold lines on side walls
    for side in (-1, 1):
        x = side * (W / 2 - 0.2)
        box((x, 5, 0.6), (0.08, 26, 1.2), walnut)
        box((x - side * 0.02, 5, 1.22), (0.1, 26, 0.04), gold)
        box((x - side * 0.02, 5, 6.2), (0.1, 26, 0.04), gold)

    # ceiling lights + chandelier ring
    ceiling_strips([-10, -5, 5, 10], 1, 17, H, led)
    torus((0, 9, H - 1.6), 2.6, 0.07, emission('ring', '#ffe7c2', 12))
    torus((0, 9, H - 1.45), 2.1, 0.05, emission('ring2', '#ffe7c2', 8))
    for a in range(0, 360, 30):
        box((math.cos(math.radians(a)) * 2.6, 9 + math.sin(math.radians(a)) * 2.6, H - 0.8), (0.015, 0.015, 1.6), gold)

    # plants
    pot = mat('pot', '#2b2622', rough=0.4)
    leaf = mat('leaf', '#2f5d34', rough=0.6)
    for p in [(-11.5, 15.6, 0), (11.5, 15.6, 0), (-11.5, 2.5, 0), (11.5, 2.5, 0), (-9.5, 13, 0), (9.5, 13, 0)]:
        plant(p, pot, leaf, h=1.9)
    # floor inlay ring
    

    # lighting
    for y in (4, 9, 14):
        area((0, y, H - 0.3), 6, 1400, '#fff0dc')
    area((-9, 9, H - 0.3), 4, 600, '#ffe3c4')
    area((9, 9, H - 0.3), 4, 600, '#ffe3c4')
    area((0, 2, 3.5), 8, 500, '#ffffff', rot=(-80, 0, 0))
    spot((0, 11, 8.5), (0, D, 5.4), 900, '#ffffff', angle=60)
    area((0, -3, 3.5), 8, 600, '#ffffff', rot=(-80, 0, 0))
    camera((0, -6.5, 1.75), pitch=90, lens=19, shift_y=0.03)


# =====================================================================
def auditorium():
    reset(world='#08060a', world_strength=0.15)
    W, D, H = 26, 24, 11
    floor = fabric('carpet', '#2a1220', 90)
    wall = fabric('wallfab', '#1d1218', 40)
    ceil = mat('ceil', '#0c0a0c', rough=0.9)
    stage_wood = wood('stagewood', '#7a4f2e', '#4a2c18', rough=0.25, scale=3)
    seatm = fabric('seat', '#8c1238', 120)
    seatframe = mat('seatframe', '#151515', rough=0.4, metal=0.6)
    gold = mat('gold', GOLD, rough=0.25, metal=1)
    pink = emission('pink', BRAND, 10)
    warm = emission('warm', '#ffcf96', 5)
    shell(W, D, H, floor, wall, ceil, wall)

    # stage
    box((0, 20.5, 0.6), (20, 7, 1.2), stage_wood, bevel=0.02)
    box((0, 17.02, 0.08), (20, 0.06, 0.06), warm)
    for i in range(-9, 10):
        box((i * 1.1, 23.7, 5.5), (0.06, 0.2, 11), pink if i % 3 == 0 else mat('fin', '#120c10', rough=0.6))
    screen('Stage screen', (0, 23.4, 6.2), 12.0, 6.75, bezel=0.12)
    screen('Left screen', (-10.4, 21.0, 5.6), 4.0, 2.25, rot_z=32)
    screen('Right screen', (10.4, 21.0, 5.6), 4.0, 2.25, rot_z=-32)
    # podium
    box((6.5, 19.0, 1.8), (1.1, 0.7, 1.25), mat('pod', '#16121a', rough=0.3, metal=0.3), bevel=0.04)
    box((6.5, 18.64, 1.9), (0.9, 0.02, 0.6), pink)
    cyl((6.5, 19.1, 2.55), 0.015, 0.4, seatframe, rot=(30, 0, 0))
    anchor('stage', (0, 17.3, 1.6))
    region('screen', (-6.0, 23.3, 2.85), (6.0, 23.3, 9.55))

    # tiered seating
    parts = [box((0, 0, 0.45), (0.56, 0.55, 0.12), seatm, bevel=0.03),
             box((0, 0.27, 0.85), (0.56, 0.1, 0.75), seatm, bevel=0.04),
             box((-0.3, 0.05, 0.4), (0.04, 0.6, 0.55), seatframe),
             box((0.3, 0.05, 0.4), (0.04, 0.6, 0.55), seatframe)]
    chair = join(parts, 'chair')
    chair.location = (100, 100, 0)
    rows = 10
    for r in range(rows):
        y = 14.5 - r * 1.15
        z = r * 0.32
        box((0, y + 0.1, z / 2 - 0.01 if z else -0.02), (W, 1.15, max(z, 0.02)), floor)
        n = 22
        for c in range(n):
            off = (c - (n - 1) / 2) * 0.62
            if abs(off) < 0.7:
                continue
            x = off + (0.55 if off > 0 else -0.55)
            instance(chair, (x, y + 0.05, z), 180)
        box((0, y - 0.55, z + 0.01), (1.1, 0.04, 0.02), warm)
    # ceiling & lights
    ceiling_strips([-9, -4.5, 4.5, 9], 2, 16, H, emission('cs', '#ffd8a8', 2.5), w=0.12)
    for x in (-7, -3.5, 0, 3.5, 7):
        spot((x, 12, 10.5), (x * 0.5, 20, 1.2), 2600, '#fff4e6', angle=28, blend=0.6)
    spot((-11, 15, 9), (0, 21, 6), 1800, '#ff5aa8', angle=40)
    spot((11, 15, 9), (0, 21, 6), 1800, '#7c5cff', angle=40)
    area((0, 7, 10.6), 14, 2600, '#ffe0c0', size_y=10)
    camera((0, -2.2, 5.6), pitch=82, lens=20, shift_y=0.06)


# =====================================================================
BOOTH_COLORS = ['#be185d', '#d97706', '#0891b2', '#7c3aed']


def hall():
    reset(world='#1a1a1e', world_strength=0.6)
    W, D, H = 30, 26, 10
    floor = mat('concrete', '#a9a5a0', rough=0.22, coat=0.4)
    nt = floor.node_tree
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 8
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*lin('#8f8b85'), 1); ramp.color_ramp.elements[1].color = (*lin('#b3afa8'), 1)
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    wall = mat('wall', '#f1eee9', rough=0.8)
    ceil = mat('ceil', '#2a2a2e', rough=0.8)
    white = mat('white', '#f7f5f2', rough=0.35)
    truss = mat('truss', '#9a9aa0', rough=0.3, metal=1)
    runner = fabric('runner', '#4a0a1e', 80)
    white_e = emission('white_e', '#ffffff', 5)
    shell(W, D, H, floor, wall, ceil, wall)
    plane((0, 8, 0.006), (3.2, 26), runner)

    xs = [-10.5, -3.5, 3.5, 10.5]
    for i, x in enumerate(xs):
        col = BOOTH_COLORS[i]
        cm = mat(f'b{i}', col, rough=0.35)
        ce = emission(f'be{i}', col, 3)
        y = 11
        box((x, y + 1.6, 1.7), (5.6, 0.25, 3.4), white, bevel=0.02)
        for s in (-1, 1):
            box((x + s * 2.75, y + 0.95, 1.7), (0.12, 1.4, 3.4), white, bevel=0.02)
            box((x + s * 2.75, y + 0.24, 1.7), (0.16, 0.06, 3.4), cm)
        box((x, y + 1.45, 3.75), (5.7, 0.5, 0.7), cm, bevel=0.02)
        text(f'BOOTH {i + 1:02d}', (x, y + 1.18, 3.75), 0.34, white_e, spacing=1.2)
        screen(f'Booth {i + 1} screen', (x, y + 1.45, 2.05), 3.4, 1.91, bezel=0.06)
        box((x, y - 0.6, 0.55), (2.4, 0.7, 1.1), white, bevel=0.03)
        box((x, y - 0.96, 0.55), (2.42, 0.02, 0.9), cm)
        box((x, y - 0.6, 1.13), (2.5, 0.8, 0.05), mat(f'top{i}', '#222222', rough=0.2))
        box((x, y - 0.6, 0.06), (2.3, 0.6, 0.04), ce)
        for s in (-1.6, 0, 1.6):
            cyl((x + s, y + 1.0, 4.25), 0.07, 0.25, truss, rot=(30, 0, 0))
            spot((x + s, y + 0.8, 4.2), (x + s * 0.6, y, 1.0), 500, '#fff6ea', angle=45)
        plant((x + 2.2, y - 1.2, 0), mat('pot', '#ece8e2', rough=0.3), mat('leaf', '#3a6b3c', rough=0.6), h=1.4, r=0.35)
        region(f'booth{i + 1}', (x - 2.8, y - 1.7, 0), (x + 2.8, y + 1.7, 4.1))
    # far booths (decor)
    for i, x in enumerate([-9, -3, 3, 9]):
        y = 21
        cm = mat(f'fb{i}', BOOTH_COLORS[(i + 2) % 4], rough=0.4)
        box((x, y + 1.2, 1.5), (4.6, 0.2, 3.0), white)
        box((x, y + 1.0, 3.3), (4.7, 0.4, 0.55), cm)
        box((x, y - 0.3, 0.5), (2.0, 0.6, 1.0), white)
    # hanging banner + trusses
    for y in (6, 16):
        box((0, y, 7.6), (26, 0.25, 0.25), truss)
    box((0, 16, 6.5), (8.0, 0.08, 1.6), mat('banner', '#7f1d3a', rough=0.6))
    text('EXHIBITION ZONE', (0, 15.94, 6.5), 0.62, white_e, spacing=1.15)
    ceiling_strips([-12, -6, 0, 6, 12], 1, 25, H, emission('cs', '#ffffff', 3), w=0.25)
    for y in (4, 10, 16, 22):
        area((0, y, H - 0.3), 10, 1300, '#fffaf2', size_y=3, shape='RECTANGLE')
    camera((0, -3.5, 2.1), pitch=88, lens=19, shift_y=0.08)


# =====================================================================
def lounge():
    reset(world='#0e0b0a', world_strength=0.25)
    W, D, H = 22, 16, 6.5
    floor = wood('oak', '#9a6b43', '#6e4a2c', rough=0.3, scale=14)
    wall = fabric('green', '#1e3b32', 30)
    ceil = mat('ceil', '#151210', rough=0.9)
    shell(W, D, H, floor, wall, ceil, wood('panel', '#5a3a22', '#3b2414'))
    gold = mat('gold', GOLD, rough=0.25, metal=1)
    white_e = emission('white_e', '#fff6e8', 4)
    rug = fabric('rug', '#c9b79c', 70)
    tops = marble('tabletop', '#f5f1ea', '#cfc5b8', rough=0.12, scale=6)
    screen('Lounge screen', (0, D - 0.3, 3.1), 6.4, 3.6)
    text('NETWORKING LOUNGE', (0, D - 0.35, 5.35), 0.42, white_e, spacing=1.2)
    sofa_cols = ['#b5552e', '#c9a227', '#2f6f73']
    for i, (cx, cy) in enumerate([(-6, 8), (0, 6.5), (6, 8)]):
        sm = fabric(f'sofa{i}', sofa_cols[i], 110)
        plane((cx, cy, 0.004), (4.6, 3.6), rug)
        box((cx, cy + 1.1, 0.42), (3.2, 0.95, 0.45), sm, bevel=0.12)
        box((cx, cy + 1.5, 0.85), (3.2, 0.28, 0.75), sm, bevel=0.12)
        for s in (-1, 1):
            box((cx + s * 1.65, cy + 1.15, 0.62), (0.3, 1.0, 0.6), sm, bevel=0.12)
            box((cx + s * 1.9, cy - 0.2, 0.42), (0.85, 0.85, 0.45), sm, bevel=0.15)
        cyl((cx, cy - 0.1, 0.42), 0.7, 0.06, tops, bevel=0.01)
        cyl((cx, cy - 0.1, 0.2), 0.06, 0.4, gold)
        cyl((cx, cy - 0.1, 0.02), 0.4, 0.04, gold)
        if cx != 0:
            sphere((cx, cy - 0.1, 3.6), 0.35, emission(f'lamp{i}', '#ffd49a', 9))
            cyl((cx, cy - 0.1, 5.1), 0.008, 2.8, gold)
        point((cx, cy - 0.1, 3.6), 250, '#ffcf8f', 0.35)
    anchor('chat', (0, 6.4, 0.7))
    # bar
    box((9.2, 11, 0.55), (1.0, 5, 1.1), wood('bar', '#4a2c18', '#2c190d'), bevel=0.03)
    box((9.2, 11, 1.13), (1.15, 5.1, 0.05), tops)
    box((8.68, 11, 0.06), (0.02, 4.9, 0.04), emission('barled', '#ffb35c', 8))
    pot = mat('pot', '#ece8e2', rough=0.3); leaf = mat('leaf', '#2f5d34', rough=0.6)
    for p in [(-10, 14.6, 0), (10, 14.6, 0), (-10, 3, 0), (-3, 13.8, 0), (3, 13.8, 0)]:
        plant(p, pot, leaf, h=1.8)
    for x in (-8, -4, 4, 8):
        box((x, D - 0.25, 3.2), (0.08, 0.1, 6.4), emission('fin', '#ffcf96', 3))
    area((0, 8, H - 0.2), 8, 450, '#ffe0b8')
    area((0, 2, 3), 6, 250, '#ffe9d0', rot=(-80, 0, 0))
    camera((0, -2.6, 1.75), pitch=86, lens=22, shift_y=0.05)


# =====================================================================
def resource():
    reset(world='#1a1726', world_strength=0.5)
    W, D, H = 22, 14, 7
    floor = marble('floor', '#2a2733', '#14121b', rough=0.15, scale=2)
    wall = mat('wall', '#3b3560', rough=0.7)
    shell(W, D, H, floor, wall, mat('ceil', '#100e18'), wall)
    shelf = wood('shelf', '#6b4428', '#3d2414')
    white_e = emission('white_e', '#ffffff', 4)
    violet = emission('violet', '#a78bfa', 7)
    random.seed(4)
    book_cols = ['#7c2d12', '#1e3a8a', '#14532d', '#78350f', '#581c87', '#9f1239', '#e7e5e4', '#0f172a']
    bmats = [mat(f'bk{i}', c, rough=0.6) for i, c in enumerate(book_cols)]
    for sx in (-7.5, 7.5):
        box((sx, D - 0.2, 2.6), (6.0, 0.12, 5.2), shelf)
        for ex in (-3.0, 3.0):
            box((sx + ex, D - 0.5, 2.6), (0.1, 0.65, 5.2), shelf)
        for row in range(5):
            z = 0.45 + row * 0.95
            box((sx, D - 0.55, z - 0.06), (5.8, 0.5, 0.05), shelf)
            x = sx - 2.8
            while x < sx + 2.7:
                w = 0.06 + random.random() * 0.07
                h = 0.55 + random.random() * 0.25
                box((x + w / 2, D - 0.6, z + h / 2), (w, 0.36, h), random.choice(bmats))
                x += w + 0.01
        box((sx, D - 0.18, 5.4), (6.2, 0.1, 0.06), violet)
    text('RESOURCE CENTER', (0, D - 0.35, 5.6), 0.5, white_e, spacing=1.2)
    for side, label, key, ttl in [(-1, 'Brochures kiosk', 'brochures', 'BROCHURES'), (1, 'Video kiosk', 'videos', 'VIDEO LIBRARY')]:
        x = side * 3.2
        box((x, 8, 0.1), (2.6, 1.2, 0.2), mat('base', '#d9a441', rough=0.25, metal=1))
        box((x, 8.2, 1.6), (2.4, 0.3, 2.8), mat('kiosk', '#111018', rough=0.3, metal=0.2), bevel=0.05)
        screen(label, (x, 8.0, 1.75), 2.0, 1.125, bezel=0.04, depth=0.04)
        text(ttl, (x, 8.02, 2.75), 0.2, white_e, spacing=1.2)
        box((x, 7.9, 0.25), (2.4, 0.02, 0.04), violet)
        anchor(key, (x, 8.0, 0.9))
    box((0, 5.2, 0.75), (2.4, 1.2, 0.06), marble('tt', '#f5f1ea', '#cfc5b8', rough=0.1, scale=6), bevel=0.01)
    cyl((0, 5.2, 0.37), 0.1, 0.74, mat('g', GOLD, rough=0.25, metal=1))
    for y in (3, 7, 11):
        area((0, y, H - 0.2), 7, 1200, '#f3eeff')
    for sx in (-7.5, 7.5):
        area((sx, D - 3, 5.5), 5, 700, '#fff3e0', rot=(-60, 0, 0))
    spot((0, 4, 6.5), (0, D, 2.5), 1500, '#ffffff', angle=70)
    camera((0, -2.0, 1.7), pitch=88, lens=21, shift_y=0.07)


# =====================================================================
def helpdesk():
    reset(world='#120d0a', world_strength=0.35)
    W, D, H = 20, 14, 7
    floor = marble('floor', '#efe7dc', '#bdb0a0', rough=0.12, scale=1.8)
    wall = mat('wall', '#efe8de', rough=0.8)
    walnut = wood('walnut', '#6b4428', '#3d2414')
    shell(W, D, H, floor, wall, mat('ceil', '#1b1416'), walnut)
    gold = mat('gold', GOLD, rough=0.25, metal=1)
    pink = emission('pink', BRAND, 9)
    white_e = emission('white_e', '#ffffff', 5)
    for i in range(-9, 10):
        if abs(i) <= 4:
            continue
        box((i, D - 0.25, H / 2), (0.12, 0.25, H), walnut)
    screen('Help desk screen', (0, D - 0.3, 3.6), 6.4, 3.6)
    text('INFORMATION', (0, D - 0.35, 6.0), 0.5, white_e, spacing=1.25)
    top = marble('top', '#faf7f2', '#d8cfc2', rough=0.1, scale=5)
    for a in (-30, 0, 30):
        rz = math.radians(a)
        cx = math.sin(rz) * 2.8
        cy = 8.6 + abs(a) / 30 * 0.8
        box((cx, cy, 0.55), (2.9, 0.8, 1.1), mat('deskw', '#f4efe8', rough=0.35), bevel=0.03, rot=(0, 0, a))
        box((cx, cy, 1.13), (3.0, 0.9, 0.06), top, bevel=0.01, rot=(0, 0, a))
        box((cx, cy - 0.42 * math.cos(rz), 0.6), (2.7, 0.02, 0.05), pink, rot=(0, 0, a))
    text('?  HOW CAN WE HELP', (0, 8.18, 0.8), 0.17, mat('gt', GOLD, rough=0.2, metal=1), spacing=1.15)
    anchor('desk', (0, 8.6, 1.5))
    pot = mat('pot', '#2b2622', rough=0.4); leaf = mat('leaf', '#2f5d34', rough=0.6)
    for p in [(-8.5, 12.5, 0), (8.5, 12.5, 0), (-5, 10, 0), (5, 10, 0)]:
        plant(p, pot, leaf, h=1.7)
    torus((0, 8.6, H - 1.0), 2.2, 0.06, emission('ring', '#ffe7c2', 12))
    for y in (4, 9):
        area((0, y, H - 0.2), 6, 900, '#fff0dc')
    area((0, 2, 3), 6, 300, '#ffffff', rot=(-80, 0, 0))
    camera((0, 1.0, 1.65), pitch=89, lens=22, shift_y=0.06)



# =====================================================================
def booth():
    """Single exhibitor booth (template). Brand panels are plain screens filled per booth on the web."""
    reset(world='#0c0b10', world_strength=0.35)
    W, D, H = 30, 26, 10
    floor = mat('hallfloor', '#6f6b66', rough=0.25, coat=0.3)
    shell(W, D, H, floor, mat('wall', '#2a2830', rough=0.8), mat('ceil', '#141318', rough=0.9), mat('back', '#1d1b22', rough=0.8))
    white = mat('white', '#f4f2ee', rough=0.35)
    wood_m = wood('boothwood', '#8a6240', '#5c3c22', rough=0.3, scale=5)
    carpet = fabric('carpet', '#3a3a40', 90)
    truss = mat('truss', '#b8b8c0', rough=0.25, metal=1)
    glass = mat('glass', '#ffffff', rough=0.05, transmission=1.0)
    led = emission('led', '#ffffff', 6)
    warm = emission('warm', '#ffd9a8', 5)
    by = 12  # booth back wall y
    # platform
    box((0, by - 3.2, 0.06), (9.4, 7.0, 0.12), carpet, bevel=0.01)
    box((0, by - 6.72, 0.06), (9.4, 0.04, 0.04), emission('ledsoft', '#ffffff', 1.5))
    # back wall with header, video screen, side brand panel, shelves
    box((0, by, 1.75), (9.0, 0.3, 3.5), white, bevel=0.02)
    screen('Header', (0, by - 0.25, 4.05), 9.0, 0.9, bezel=0.04, depth=0.3)
    screen('Video wall', (0.6, by - 0.18, 1.95), 3.6, 2.025, bezel=0.06)
    screen('Brand panel', (-3.3, by - 0.18, 1.85), 1.9, 2.9, bezel=0.03, depth=0.05)
    anchor('video', (0.6, by - 0.2, 1.95))
    anchor('about', (0, by - 0.4, 4.05))
    # product shelves (right)
    sx = 3.45
    box((sx, by - 0.35, 1.75), (1.6, 0.5, 3.3), wood_m, bevel=0.02)
    prods = [mat('silk1', '#b91c4a', rough=0.35), mat('silk2', '#d4a017', rough=0.35), mat('silk3', '#0e7490', rough=0.35), mat('silk4', '#7c3aed', rough=0.35)]
    for i, z in enumerate((0.55, 1.35, 2.15, 2.95)):
        box((sx, by - 0.5, z - 0.05), (1.5, 0.45, 0.04), white)
        for j, x in enumerate((-0.45, 0.0, 0.45)):
            m = prods[(i + j) % 4]
            if (i + j) % 2:
                cyl((sx + x, by - 0.5, z + 0.18), 0.12, 0.36, m, verts=32, rot=(0, 90, 0)) if False else cyl((sx + x, by - 0.5, z + 0.12), 0.13, 0.24, m, verts=32)
            else:
                box((sx + x, by - 0.5, z + 0.09), (0.36, 0.3, 0.14), m, bevel=0.02)
                box((sx + x, by - 0.5, z + 0.21), (0.34, 0.28, 0.1), prods[(i + j + 1) % 4], bevel=0.02)
    anchor('products', (sx, by - 0.6, 1.75))
    # reception counter (front) with brand front panel
    cy = by - 4.4
    box((0, cy, 0.55), (2.6, 0.75, 1.1), white, bevel=0.03)
    box((0, cy, 1.13), (2.75, 0.85, 0.06), mat('countertop', '#1d1d1f', rough=0.2), bevel=0.01)
    screen('Counter front', (0, cy - 0.38, 0.6), 2.4, 0.86, bezel=0.0, depth=0.02)
    box((0, cy - 0.33, 0.1), (2.5, 0.04, 0.04), led)
    anchor('chat', (0, cy, 1.45))
    # tablet kiosk (enquiry)
    kx, ky = -2.2, by - 4.6
    cyl((kx, ky, 0.55), 0.04, 1.1, truss)
    cyl((kx, ky, 0.02), 0.25, 0.04, truss)
    box((kx, ky - 0.05, 1.2), (0.42, 0.05, 0.3), mat('tab', '#0b0b10', rough=0.1, emit='#4f46e5', strength=1.5), rot=(-25, 0, 0))
    anchor('enquire', (kx, ky, 1.25))
    # brochure stand (left)
    bx, byy = -3.9, by - 3.0
    box((bx, byy, 0.75), (0.6, 0.35, 1.5), wood_m, bevel=0.02, rot=(0, 0, 18))
    bcols = ['#f4f2ee', '#be185d', '#d4a017', '#0e7490']
    for k, z in enumerate((0.45, 0.8, 1.15)):
        for q in (-0.15, 0.15):
            box((bx + q, byy - 0.2, z), (0.22, 0.02, 0.3), mat(f'br{k}{q}', bcols[(k + int(q > 0)) % 4], rough=0.5), rot=(-12, 0, 18))
    anchor('brochures', (bx, byy - 0.1, 1.0))
    # meeting corner (right front)
    mx, my = 3.3, by - 4.2
    cyl((mx, my, 0.74), 0.55, 0.04, mat('mtop', '#f4f2ee', rough=0.15), bevel=0.005)
    cyl((mx, my, 0.37), 0.05, 0.72, truss)
    chair_m = fabric('chair', '#be185d', 100)
    for a in (200, 320, 80):
        r = math.radians(a)
        cx2, cy2 = mx + math.cos(r) * 0.9, my + math.sin(r) * 0.9
        box((cx2, cy2, 0.45), (0.5, 0.5, 0.1), chair_m, bevel=0.04, rot=(0, 0, a + 90))
        box((cx2 + math.cos(r) * 0.22, cy2 + math.sin(r) * 0.22, 0.75), (0.5, 0.08, 0.55), chair_m, bevel=0.04, rot=(0, 0, a + 90))
        cyl((cx2, cy2, 0.2), 0.03, 0.4, truss)
    anchor('meeting', (mx, my, 1.0))
    plant((4.4, by - 1.0, 0.12), mat('pot', '#ece8e2', rough=0.3), mat('leaf', '#3a6b3c', rough=0.6), h=1.5, r=0.38)
    plant((-4.4, by - 0.9, 0.12), mat('pot2', '#ece8e2', rough=0.3), mat('leaf2', '#3a6b3c', rough=0.6), h=1.3, r=0.32)
    # truss frame + spotlights
    for x in (-4.6, 4.6):
        for y in (by - 6.6, by + 0.1):
            box((x, y, 2.6), (0.18, 0.18, 5.2), truss)
    for y in (by - 6.6, by + 0.1):
        box((0, y, 5.15), (9.4, 0.18, 0.18), truss)
    for x in (-4.6, 4.6):
        box((x, by - 3.25, 5.15), (0.18, 6.9, 0.18), truss)
    for x in (-3, -1, 1, 3):
        cyl((x, by - 6.5, 4.95), 0.08, 0.25, mat('spotbody', '#222222', rough=0.4), rot=(40, 0, 0))
        spot((x, by - 6.5, 4.9), (x * 0.6, by, 1.8), 1300, '#fff6ea', angle=42, blend=0.5)
    spot((sx, by - 2.5, 4.9), (sx, by - 0.5, 1.7), 900, '#fff1dc', angle=30)
    spot((0, by - 4.4, 4.9), (0, by - 4.4, 1.1), 500, '#ffffff', angle=40)
    area((0, by - 8, 4.5), 9, 1800, '#ffffff', rot=(-70, 0, 0))
    area((0, by - 3, 9.6), 12, 1600, '#fff4e6')
    area((0, by - 3, 5.6), 7, 700, '#ffffff')
    for x in (-12, 12):
        area((x, by - 4, 9.5), 8, 500, '#ffe9d2')
    # background hall hint
    for x in (-11, 11):
        box((x, by + 4, 1.6), (4.2, 0.2, 3.2), mat(f'bg{x}', '#3a3740', rough=0.6))
        box((x, by + 3.85, 3.4), (4.3, 0.3, 0.5), emission(f'bgh{x}', '#7c3aed' if x < 0 else '#d97706', 1.2))
    camera((0, by - 12.5, 2.2), pitch=87, lens=30, shift_y=0.05)


SCENES = {'lobby': lobby, 'auditorium': auditorium, 'hall': hall, 'lounge': lounge, 'resource': resource, 'helpdesk': helpdesk, 'booth': booth}

if __name__ == '__main__':
    name = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[1]
    preview = 'preview' in sys.argv
    SCENES[name]()
    sc = bpy.context.scene
    if preview:
        sc.cycles.samples = 12
        sc.render.resolution_percentage = 40
    else:
        sc.cycles.samples = 48
        sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    import os
    os.makedirs(OUT, exist_ok=True)
    out = render(OUT + name + ('_p' if preview else '') + '.jpg', OUT + name + '.json')
    print('META', out)
