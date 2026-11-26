"""
360-degree tour of one seating layout, furnished the way the hotel's own
photos show each setup:

  theatre    charcoal stretch-covered chairs, stage with LED screen and lectern
  classroom  tables in black cloth with pleated black skirting, white covered
             chairs, yellow posy vases, bottles, glasses and pads; stage + screen
  cluster    floor-length white rounds, white covered chairs, posies, bottles
  ushape /   white tables with pleated white skirting, white covers, mixed
  boardroom  flower arrangements and table microphones
  reception  white cocktail tables, bar

  Blender -b -P scripts/blender/render_tour.py -- \
      --layout scripts/blender/layouts/br1-theatre-120.json --out public/tour \
      [--res 3072] [--samples 48] [--nodes back,mid,front]

Writes <out>/<venue>-<style>-<guests>/<node>.jpg and tour.json (viewpoints, in
the app's coordinates, for the viewer's links).
Coordinates: layouts use the app frame (x across, z toward the entrance,
chair rot 0 faces the stage); Blender's room has the stage wall at +y, so
y = -z.
"""
import json
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import build_room as B  # noqa: E402
import scene_cluster_p5 as S  # noqa: E402

FT = B.FT
TH = S.TH  # table height (ft)
EYE = 5.2
rnd = random.Random(7).random


# ---------------------------------------------------------------- materials
def materials():
    return {
        'cover_white': S.fabric('cover_white', '#f3f1ec', rough=0.7, sheen=0.8, bump=0.06),
        'cover_black': S.fabric('cover_black', '#232325', rough=0.65, sheen=0.9, bump=0.08),
        'linen_white': S.fabric('linen_white', '#f7f5f0', rough=0.85, sheen=0.5, bump=0.1, scale=260),
        'linen_black': S.fabric('linen_black', '#1d1d20', rough=0.8, sheen=0.7, bump=0.1, scale=260),
        'glass': S.glass('glass'),
        'label': B.mat('label', '#8a6a4d', 0.6),
        'flower': B.mat('flower', '#f6c519', 0.6),
        'pink': B.mat('pink', '#f2a7b8', 0.6),
        'peach': B.mat('peach', '#f6b98a', 0.6),
        'lily': B.mat('lily', '#fbf3ee', 0.55),
        'leaf': B.mat('leaf', '#4f7a2c', 0.5),
        'water': B.mat('water', '#9fd27a', 0.2),
        'paper': B.mat('paper', '#fbfaf6', 0.9),
        'wood': B.mat('podium_wood', '#3a261a', 0.4, coat=0.5),
        'stage': B.mat('stage_black', '#141416', 0.7),
        'drape': S.fabric('drape', '#18181a', rough=0.95, sheen=0.4, bump=0.05, scale=40),
        'mic': B.mat('mic', '#1a1a1a', 0.35, metal=0.6),
        'lacquer': B.mat('bar_lacquer', '#2a1a12', 0.25, coat=0.8),
        'screen': screen_material(),
    }


def screen_material():
    m = bpy.data.materials.new('led_screen')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.93, 0.95, 1.0, 1)
    em.inputs['Strength'].default_value = 2.2
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


# ---------------------------------------------------------------- helpers
def bxy(x, z):
    """app (x, z) -> Blender room (x, y) in feet"""
    return x, -z


def instance(proto, name, x, y, z, yaw):
    o = proto.copy()  # shares the mesh: hundreds of chairs stay light
    o.name = name
    bpy.context.collection.objects.link(o)
    o.location = B.to_b(x, y, z)
    o.rotation_euler = (0, 0, yaw)
    return o


def chair_proto(material, name):
    ch = S.covered_chair(name, 0, 0, 0, material)
    for m in list(ch.modifiers):
        bpy.context.view_layer.objects.active = ch
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.collection.objects.unlink(ch)
    return ch


def box(name, size, loc, material, rot=0.0, bevel=0.03):
    return S.rounded_box(name, size, loc, material, bevel=bevel, rot_z=rot, segments=2)


def pleated_table(name, x, y, w, d, rot, top, skirt):
    """Banquet table: cloth top and box-pleated skirting to the floor."""
    box(f'{name}_top', (w, d, 0.1), (x, y, TH - 0.05), top, rot=rot, bevel=0.02)
    # skirt: closed strip around the rectangle with pleats every ~0.28 ft
    c, s = math.cos(rot), math.sin(rot)
    per = []
    corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    for i in range(4):
        (ax, ay), (bx, by) = corners[i], corners[(i + 1) % 4]
        L = math.hypot(bx - ax, by - ay)
        n = max(2, int(L / 0.14))
        nx, ny = (by - ay) / L, -(bx - ax) / L  # outward normal
        for k in range(n):
            t = k / n
            off = 0.045 * (1 if (k // 1) % 2 else -0.4) + 0.03
            px, py = ax + (bx - ax) * t + nx * off, ay + (by - ay) * t + ny * off
            per.append((px, py))
    verts, faces = [], []
    m = len(per)
    for zz in (TH - 0.06, 0.04):
        for px, py in per:
            verts.append((x + px * c - py * s, y + px * s + py * c, zz))
    for k in range(m):
        faces.append((k, (k + 1) % m, m + (k + 1) % m, m + k))
    S.mesh_from(f'{name}_skirt', verts, faces, skirt, smooth=False)


def flower_arrangement(name, x, y, M, low=True):
    """Low mixed arrangement: lilies, roses and greenery, as on the U-shape tables."""
    cols = [M['pink'], M['peach'], M['lily'], M['pink'], M['flower']]
    S.lathe(name + '_vase', [(0.0, 0), (0.22, 0), (0.24, 0.2), (0.22, 0.24)], x, y, TH, M['glass'], 24)
    for k in range(9):
        a = rnd() * 6.28
        r = rnd() * 0.32
        z = TH + 0.35 + rnd() * (0.3 if low else 0.9)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=(0.1 + rnd() * 0.05) * FT, location=B.to_b(x + math.cos(a) * r, y + math.sin(a) * r, z))
        f = bpy.context.active_object
        f.name = f'{name}_f{k}'
        f.scale = (1, 1, 0.7)
        f.data.materials.append(cols[k % len(cols)])
    for k in range(7):
        a = k * 0.9 + rnd()
        S.rounded_box(f'{name}_leaf{k}', (0.6, 0.1, 0.02), (x + math.cos(a) * 0.3, y + math.sin(a) * 0.3, TH + 0.35 + rnd() * 0.25), M['leaf'], bevel=0.01, rot_z=a, tilt=0.5, segments=1)


def table_mic(name, x, y, yaw, M):
    box(f'{name}_base', (0.35, 0.5, 0.06), (x, y, TH + 0.03), M['mic'], rot=yaw, bevel=0.02)
    dx, dy = -math.sin(yaw), math.cos(yaw)
    for k in range(6):
        t = k / 5
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.025 * FT, location=B.to_b(x + dx * 0.5 * t * t, y + dy * 0.5 * t * t, TH + 0.06 + 1.1 * t))
        bpy.context.active_object.data.materials.append(M['mic'])


def place_settings(chairs_xy, M, kind, rect=None):
    """Glass, pad and (every other seat) a bottle in front of each chair at a table."""
    for i, (cx, cy, fx, fy) in enumerate(chairs_xy):
        px, py = cx + fx * 1.55, cy + fy * 1.55
        S.notepad(f'pad{kind}{i}', px, py, math.atan2(fy, fx) + math.pi / 2, M)
        S.goblet(f'gob{kind}{i}', px + fy * 0.45 + fx * 0.25, py - fx * 0.45 + fy * 0.25, M)
        if i % 2 == 0:
            S.bottle(f'bot{kind}{i}', px - fy * 0.5 + fx * 0.3, py + fx * 0.5 + fy * 0.3, M)


# ---------------------------------------------------------------- decor themes
# The app's five decor themes. 'standard' is the hotel's own dressing (as in its
# photos); the others restyle covers, linen and flowers and add aisle and stage
# florals. Colours match src/data/photos.ts / the Gemini prompts.
THEMES = {
    'standard': None,
    'ivory-gold': dict(cover='#efe7d6', sash='#c9a24a', linen='#f1e9d8',
                       flowers=['#ffffff', '#f7f1e6', '#efe4cf', '#fbf8f2'], stand='gold', low=False, runner='#efe4cf'),
    'royal-maroon': dict(cover='#f3f1ec', sash='#6e1424', linen='#5a1322',
                         flowers=['#9e0f1f', '#b3122a', '#7a0d18', '#c4182e'], stand='gold', low=False, runner='#3c0a14'),
    'pastel-floral': dict(cover='#f3f1ec', sash='#e8bcbc', linen='#efd3d0',
                          flowers=['#f2c4c8', '#f6c9a8', '#fbeee4', '#e8a3ad'], stand='white', low=True, runner=None),
    'marigold-festive': dict(cover='#f3f1ec', sash='#e0761a', linen='#e8a23a',
                             flowers=['#f08a00', '#f6b400', '#e86a00', '#ffc61a'], stand='brass', low=True, runner=None),
}
THEME = THEMES.get(B.arg('--theme', 'standard'))


def theme_materials(M):
    T = THEME
    M['cover_theme'] = S.fabric('cover_theme', T['cover'], rough=0.7, sheen=0.8, bump=0.06)
    M['sash'] = S.fabric('sash', T['sash'], rough=0.35, sheen=1.0, bump=0.04, scale=120)
    M['linen_theme'] = S.fabric('linen_theme', T['linen'], rough=0.8, sheen=0.6, bump=0.1, scale=260)
    M['petals'] = [B.mat(f'petal_{c[1:]}', c, 0.55) for c in T['flowers']]
    metal = {'gold': '#c9a24a', 'brass': '#b5893a', 'white': '#f4f1ea'}[T['stand']]
    M['stand'] = B.mat(f"stand_{T['stand']}", metal, 0.3, metal=0.0 if T['stand'] == 'white' else 1.0)
    if T['runner']:
        M['runner'] = S.fabric('aisle_runner', T['runner'], rough=0.9, sheen=0.3, bump=0.05, scale=90)


def flower_ball(name, x, y, z, radius, M, n=None):
    """A dense, round arrangement: a foliage-and-bloom core covered in roses."""
    n = n or max(10, int(60 * radius * radius))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=radius * 0.88 * FT, location=B.to_b(x, y, z))
    core = bpy.context.active_object
    core.name = f'{name}_core'
    core.scale = (1, 1, 0.85)
    core.data.materials.append(M['petals'][1 % len(M['petals'])])
    tex = bpy.data.textures.get('rose_noise') or bpy.data.textures.new('rose_noise', 'CLOUDS')
    tex.noise_scale = 0.01
    rose = radius * 0.3
    for k in range(n):
        u, v = rnd(), rnd() * 0.95 - 0.15
        a, el = u * 6.283, math.asin(max(-1.0, min(1.0, v)))
        px = x + math.cos(a) * math.cos(el) * radius * 0.85
        py = y + math.sin(a) * math.cos(el) * radius * 0.85
        pz = z + math.sin(el) * radius * 0.75
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rose * (0.85 + rnd() * 0.3) * FT, location=B.to_b(px, py, pz))
        f = bpy.context.active_object
        f.name = f'{name}_r{k}'
        f.scale = (1, 1, 0.8)
        disp = f.modifiers.new('petals', 'DISPLACE')
        disp.texture = tex
        disp.strength = 0.02 * radius
        f.data.materials.append(M['petals'][k % len(M['petals'])])
    for k in range(8):
        a = k * 0.8 + rnd()
        S.rounded_box(f'{name}_lf{k}', (radius * 0.8, radius * 0.22, 0.02), (x + math.cos(a) * radius * 0.95, y + math.sin(a) * radius * 0.95, z - radius * 0.35),
                      M['leaf'], bevel=0.01, rot_z=a, tilt=0.7, segments=1)


def centrepiece(name, x, y, z0, M, scale=1.0):
    """Tall stand with a flower ball (Ivory & Gold, Royal Maroon) or a low dome
    (Pastel, Marigold)."""
    if THEME['low']:
        S.lathe(name + '_bowl', [(0.0, 0), (0.3, 0), (0.42, 0.12), (0.45, 0.2)], x, y, z0, M['stand'], 24)
        flower_ball(name, x, y, z0 + 0.45, 0.6 * scale, M)
    else:
        h = 2.1 * scale
        S.lathe(name + '_stand', [(0.0, 0), (0.32, 0), (0.28, 0.06), (0.06, 0.14), (0.05, h - 0.12), (0.3, h), (0.0, h)], x, y, z0, M['stand'], 20)
        flower_ball(name, x, y, z0 + h + 0.35, 0.75 * scale, M)


def sash_proto():
    """Satin band round the chair back with a bow and tails, built in the chair
    prototype's frame (origin at the seat centre) so it can share its transform."""
    parts = [S.rounded_box('sash_band', (1.5, 0.46, 0.3), (0, 0.6, 2.4), None, bevel=0.06, segments=2)]
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.2 * FT, location=B.to_b(side * 0.22, 0.86, 2.42))
        b = bpy.context.active_object
        b.scale = (1.3, 0.45, 0.8)
        parts.append(b)
        parts.append(S.rounded_box(f'sash_tail{side}', (0.18, 0.03, 1.1), (side * 0.12, 0.86, 1.8), None, bevel=0.01, rot_z=0, tilt=0, segments=1))
    for o in parts:
        o.data.materials.clear()
        o.data.materials.append(M_SASH[0])
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    sp = bpy.context.active_object
    sp.name = 'sash_proto'
    bpy.context.scene.cursor.location = B.to_b(0, -0.05, 0.775)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.collection.objects.unlink(sp)
    return sp


M_SASH = [None]


def themed_extras(L, M, chairs):
    """Aisle florals (and runner) for row setups, and florals either side of the stage."""
    style, back = L['style'], L['depth'] / 2
    if style in ('theatre', 'classroom') and chairs:
        gap = min(abs(c[0]) for c in chairs)  # nearest seat to the centre line
        ys = sorted(c[1] for c in chairs)
        y0, y1 = ys[0], ys[-1]
        if M.get('runner'):
            box('aisle_runner', (min(3.6, max(2.4, 2 * gap - 2.2)), y1 - y0 + 4, 0.02), (0, (y0 + y1) / 2, 0.02), M['runner'], bevel=0.0)
        k, yy = 0, y0 + 2
        while yy < y1:
            for side in (-1, 1):
                centrepiece(f'aisle{k}_{side}', side * (gap - 0.9), yy, 0, M, scale=1.15)
            k += 1
            yy += 8
    if L['stage'].get('screen'):
        st = B.SPEC['stage']
        front = back - (st['wallGap'] + st['d'] + 1.6 if L['stage'].get('stage') else 3.0)
        for side in (-1, 1):
            centrepiece(f'stagefl{side}', side * 8.5, front, 0, M, scale=1.6)


# ---------------------------------------------------------------- staging
def stage_set(L, M):
    spec, width, depth = L['stage'], L['width'], L['depth']
    back = depth / 2  # Blender y of the stage wall
    st, ri = B.SPEC['stage'], B.SPEC['riser']
    screen_w = 18 if width > 60 else 15
    screen_h = screen_w * 9 / 16
    if spec.get('screen'):
        dw = min(width - 6, screen_w + 14)
        box('drape', (dw, 0.8, B.SPEC['clearHeight'] - 0.05), (0, back - 0.55, B.SPEC['clearHeight'] / 2), M['drape'], bevel=0.02)
        sy = (3.6 if spec.get('stage') else 2.8) + screen_h / 2
        box('screen', (screen_w, 0.06, screen_h), (0, back - 0.97, sy), M['screen'], bevel=0.0)
    if spec.get('stage'):
        box('riser', (ri['w'], ri['d'], ri['h']), (0, back - ri['wallGap'] - ri['d'] / 2, ri['h'] / 2), M['stage'])
        box('stage', (st['w'], st['d'], st['h']), (0, back - st['wallGap'] - st['d'] / 2, st['h'] / 2), M['stage'])
    if spec.get('podium'):
        on = spec.get('stage')
        x = -(st['w'] / 2 - 2.5) if on else -9
        y = back - (st['wallGap'] + 5 if on else 6)
        z0 = st['h'] if on else 0
        box('podium_base', (2.0, 1.6, 0.18), (x, y, z0 + 0.09), M['wood'])
        box('podium_post', (0.9, 0.55, 3.4), (x, y, z0 + 1.9), M['wood'], bevel=0.2)
        S.rounded_box('podium_top', (2.3, 1.5, 0.12), (x, y + 0.1, z0 + 3.75), M['wood'], bevel=0.04, rot_z=math.pi, tilt=0.3)
    if spec.get('bar'):
        box('bar', (14, 2.4, 3.5), (0, back - 4, 1.75), M['lacquer'], bevel=0.08)
        box('bar_top', (14.4, 2.8, 0.12), (0, back - 4, 3.56), M['stage'], bevel=0.03)


# ---------------------------------------------------------------- furniture
def furnish(L, M):
    style = L['style']
    dark_chairs = style == 'theatre'
    if THEME:
        theme_materials(M)
        M_SASH[0] = M['sash']
    proto = chair_proto(M['cover_theme'] if THEME else M['cover_black'] if dark_chairs else M['cover_white'], 'chair_proto')
    sash = sash_proto() if THEME else None
    chairs = []
    for i, c in enumerate(L['chairs']):
        x, y = bxy(c['x'], c['z'])
        instance(proto, f'chair{i}', x, y, 0.775, c['rot'] + math.pi)
        if sash:
            instance(sash, f'sash{i}', x, y, 0.775, c['rot'] + math.pi)
        fx, fy = -math.sin(c['rot']), math.cos(c['rot'])  # facing direction in Blender
        chairs.append((x, y, fx, fy))

    for ti, t in enumerate(L['tables']):
        x, y = bxy(t['x'], t['z'])
        if t['kind'] == 'round':
            S.table_cloth(f'cloth{ti}', x, y, t['r'], M['linen_theme'] if THEME else M['linen_white'])
            near = [c for c in chairs if math.hypot(c[0] - x, c[1] - y) < t['r'] + 2.2]
            place_settings(near, M, f't{ti}_')
            if THEME:
                centrepiece(f'cp{ti}', x, y, TH, M)
            else:
                S.posy(f'posy{ti}', x, y, M, rnd)
        elif t['kind'] == 'rect':
            black = style == 'classroom'
            rot = t['rot']
            lin = M['linen_theme'] if THEME else M['linen_black' if black else 'linen_white']
            pleated_table(f'table{ti}', x, y, t['w'], t['d'], rot, lin, lin)
            # chairs at this table: within the table's footprint grown by 2.4 ft
            c_, s_ = math.cos(rot), math.sin(rot)
            near = []
            for ch in chairs:
                lx = (ch[0] - x) * c_ + (ch[1] - y) * s_
                ly = -(ch[0] - x) * s_ + (ch[1] - y) * c_
                if abs(lx) < t['w'] / 2 + 0.3 and abs(ly) < t['d'] / 2 + 2.4:
                    near.append(ch)
            place_settings(near, M, f'r{ti}_')
            if t.get('centerpiece') or black:
                n = max(1, int(t['w'] // 6))
                for k in range(n):
                    ox = (k + 0.5) / n * t['w'] - t['w'] / 2
                    px, py = x + ox * c_, y + ox * s_
                    if THEME:
                        flower_ball(f'arr{ti}_{k}', px, py, TH + 0.3, 0.45, M)
                    elif black:
                        S.posy(f'posy{ti}_{k}', px, py, M, rnd)
                    else:
                        flower_arrangement(f'arr{ti}_{k}', px, py, M)
            if style in ('ushape', 'boardroom'):
                for k, ch in enumerate(near[::3]):
                    table_mic(f'mic{ti}_{k}', ch[0] + ch[2] * 1.2 + ch[3] * 0.6, ch[1] + ch[3] * 1.2 - ch[2] * 0.6, math.atan2(-ch[2], ch[3]), M)
        elif t['kind'] == 'cocktail':
            r = t['r']
            S.lathe(f'cocktail{ti}', [(0.0, 3.6), (r, 3.6), (r + 0.05, 3.5), (0.45, 2.3), (0.4, 2.1), (0.7, 1.0), (0.95, 0.03), (0.0, 0.03)], x, y, 0, M['linen_theme'] if THEME else M['linen_white'], 40)
            if THEME:
                flower_ball(f'cposy{ti}', x, y, 3.9, 0.38, M)
            else:
                S.posy(f'cposy{ti}', x, y, M, rnd)  # sits at table height; lifted below
                for o in bpy.data.objects:
                    if o.name.startswith(f'cposy{ti}'):
                        o.location.z += (3.6 - TH) * FT
    return chairs



# ---------------------------------------------------------------- viewpoints
def clearance(L, x, z):
    d = 99.0
    for c in L['chairs']:
        d = min(d, math.hypot(c['x'] - x, c['z'] - z) - 1.0)
    for t in L['tables']:
        if t['kind'] == 'rect':
            r = t['rot']
            lx = (x - t['x']) * math.cos(r) - (z - t['z']) * math.sin(r)
            lz = (x - t['x']) * math.sin(r) + (z - t['z']) * math.cos(r)
            dx, dz = max(abs(lx) - t['w'] / 2, 0), max(abs(lz) - t['d'] / 2, 0)
            d = min(d, math.hypot(dx, dz))
        else:
            d = min(d, math.hypot(t['x'] - x, t['z'] - z) - t['r'])
    return d


def viewpoints(L):
    """Back (by the entrance), middle and front of the room, each the clear spot
    nearest the centre line. yaw follows render_pano: 0 looks toward the
    entrance (-y), pi toward the stage."""
    D, W = L['depth'], L['width']
    want = {'back': (D / 2 - 5, math.pi), 'mid': (0.0, math.pi), 'front': (-D / 2 + 22, 0.0)}
    out = {}
    for name, (z0, yaw) in want.items():
        best = None
        for dz in (0, -2, 2, -4, 4, -6, 6):
            for k in range(0, int(W / 2 - 3) * 2):
                for x in ((k / 2, -k / 2) if k else (0.0,)):
                    if clearance(L, x, z0 + dz) >= 1.8:
                        best = (x, z0 + dz)
                        break
                if best:
                    break
            if best:
                break
        out[name] = dict(x=best[0], z=best[1], yaw=yaw)
    return out


# ---------------------------------------------------------------- main
def main():
    L = json.load(open(B.arg('--layout')))
    tour_id = f"{L['venue']}-{L['style']}-{L['guests']}-{B.arg('--theme', 'standard')}"
    outdir = os.path.join(os.path.abspath(B.arg('--out', 'public/tour')), tour_id)
    os.makedirs(outdir, exist_ok=True)
    sc, _ = B.build()
    M = materials()
    chairs = furnish(L, M)
    stage_set(L, M)
    if THEME:
        themed_extras(L, M, chairs)
    for o in bpy.data.objects:  # no hard chandelier shadow blob under a viewpoint
        if o.name.startswith(('chand_body', 'arm', 'shade')):
            o.visible_shadow = False
    res = int(B.arg('--res', '3072'))
    B.render_setup(sc, int(B.arg('--samples', '48')), res, dict(w=2, h=1))
    cam = bpy.data.cameras.new('pano')
    cam.type = 'PANO'
    cam.panorama_type = 'EQUIRECTANGULAR'
    cam.clip_start = 0.05
    cam.clip_end = 200
    co = bpy.data.objects.new('pano', cam)
    bpy.context.collection.objects.link(co)
    sc.camera = co
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 88
    vps = viewpoints(L)
    wanted = B.arg('--nodes', 'back,mid,front').split(',')
    for name in wanted:
        v = vps[name]
        x, y = bxy(v['x'], v['z'])
        co.location = B.to_b(x, y, EYE)
        co.rotation_euler = (math.pi / 2, 0, math.pi + v['yaw'])
        sc.render.filepath = os.path.join(outdir, f'{name}.jpg')
        bpy.ops.render.render(write_still=True)
        print('rendered', sc.render.filepath)
    meta = dict(id=tour_id, venue=L['venue'], style=L['style'], guests=L['guests'], theme=B.arg('--theme', 'standard'), eyeHeight=EYE,
                nodes=[dict(id=n, x=vps[n]['x'], y=-vps[n]['z'], yaw=vps[n]['yaw']) for n in wanted])
    json.dump(meta, open(os.path.join(outdir, 'tour.json'), 'w'), indent=1)
    print('wrote', tour_id)


main()
