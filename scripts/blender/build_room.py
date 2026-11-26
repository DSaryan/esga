"""
Build a photo-matched Ballroom 1 in Blender (Cycles) from the floor plan
measurements and the textures cut from the hotel's photos.

Run headless:
  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/blender/build_room.py -- \
      --out /tmp/render.png --camera p3 [--samples 96] [--res 1000] [--blend out.blend]

Conventions
  * Measurements are in feet (as on the floor plan) and converted to metres.
  * Blender X = across the ballroom (left wall at -W/2 when looking from the
    entrance), Blender Y = depth (entrance wall at -D/2, far/stage-side wall at
    +D/2), Z = up. This maps to the web app's three.js frame as
    three(x, y, z) = (X, Z, -Y), which is also what the glTF exporter produces.
  * Wall positions marked "p3" were measured from the hotel photo
    "Ballroom - Classroom Setup (2)" with a level-camera model
    (f = 932 px at 2000 px width, horizon y = 600, camera at the entrance wall).
"""
import json
import math
import os
import sys

import bpy

FT = 0.3048
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEX = os.path.join(ROOT, 'public', 'textures')
SPEC = json.load(open(os.path.join(os.path.dirname(__file__), 'spec.json')))

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default

W = next(s['width'] for s in SPEC['sections'] if s['id'] == 'br1')
D = SPEC['depth']
H = SPEC['clearHeight']
TRAY_TOP = SPEC['trayTop']


# ---------------------------------------------------------------- helpers
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    return sc


def hex_rgba(h, a=1.0):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


_mats = {}
def mat(name, color='#ffffff', rough=0.5, metal=0.0, coat=0.0, emit=None, emit_strength=0.0,
        image=None, repeat=(1, 1), mirror_wrap=False, emit_image=False, tint=None, alpha_image=False):
    """Principled material, optionally image-textured (repeat in UV space)."""
    key = (name,)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = hex_rgba(color)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if coat:
        bsdf.inputs['Coat Weight'].default_value = coat
        bsdf.inputs['Coat Roughness'].default_value = 0.08
    if emit:
        bsdf.inputs['Emission Color'].default_value = hex_rgba(emit)
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    if image:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(os.path.join(TEX, image), check_existing=True)
        tex.extension = 'MIRROR' if mirror_wrap else 'REPEAT'
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (repeat[0], repeat[1], 1)
        tc = nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], tex.inputs['Vector'])
        col = tex.outputs['Color']
        if tint:
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1.0
            nt.links.new(col, mix.inputs[6])          # colour A
            mix.inputs[7].default_value = hex_rgba(tint)  # colour B
            col = mix.outputs[2]
        nt.links.new(col, bsdf.inputs['Base Color'])
        if emit_image:
            nt.links.new(col, bsdf.inputs['Emission Color'])
            bsdf.inputs['Emission Strength'].default_value = emit_strength
    _mats[key] = m
    return m


def to_b(x, y, z):
    """feet (X across, Y depth, Z up) -> metres"""
    return (x * FT, y * FT, z * FT)


def box(name, size, loc, material, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=to_b(*loc), rotation=(0, 0, rot_z))
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0] * FT, size[1] * FT, size[2] * FT)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    return o


def plane(name, w, h, loc, material, facing='+Y'):
    """Textured quad centred at loc, visible from the `facing` side, with UVs
    0..1 running left->right and bottom->top as seen by a viewer facing it."""
    import bmesh
    from mathutils import Vector
    n = Vector({'+X': (1, 0, 0), '-X': (-1, 0, 0), '+Y': (0, 1, 0), '-Y': (0, -1, 0), '+Z': (0, 0, 1), '-Z': (0, 0, -1)}[facing])
    up = Vector((0, 1, 0)) if abs(n.z) > 0.5 else Vector((0, 0, 1))
    right = up.cross(n)
    c = Vector(to_b(*loc))
    hw, hh = w * FT / 2, h * FT / 2
    bm = bmesh.new()
    corners = [c - right * hw - up * hh, c + right * hw - up * hh, c + right * hw + up * hh, c - right * hw + up * hh]
    vs = [bm.verts.new(p) for p in corners]
    f = bm.faces.new(vs)
    uvl = bm.loops.layers.uv.new('UVMap')
    for loop, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uvl].uv = uv
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(material)
    return o


def cylinder(name, r, h, loc, material, verts=8, rot_z=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r * FT, depth=h * FT, location=to_b(*loc), rotation=(0, 0, rot_z))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    return o


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True


def gold_leaf_material():
    """Gold leaf: metallic gold with leaf-to-leaf tone variation and a faint glow
    from the hidden cove LEDs (procedural, so no stretched photo highlights)."""
    m = bpy.data.materials.new('gold_leaf')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 60.0
    noise.inputs['Detail'].default_value = 6.0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = hex_rgba('#8d6a2c')
    ramp.color_ramp.elements[1].color = hex_rgba('#c9a45a')
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 0.35
    bsdf.inputs['Metallic'].default_value = 0.75
    bsdf.inputs['Roughness'].default_value = 0.45
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.15
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return m


# ---------------------------------------------------------------- materials
def materials():
    return {
        'wall': mat('wall', '#ecdcbc', 0.85),
        'moulding': mat('moulding', '#f3e8d2', 0.6),
        'lacquer': mat('lacquer', '#141210', 0.25, coat=0.6),
        'ceiling': mat('ceiling', '#f7f4ee', 0.9),
        'marble': mat('marble', '#ffffff', 0.12, coat=0.7, image='marble.jpg', repeat=(1, 1), mirror_wrap=True, tint='#6a6a6a'),
        'rug': mat('rug', '#ffffff', 0.95, image='rug.jpg'),
        'gold_inlay': mat('gold_inlay', '#c9971f', 0.25, coat=0.5),
        'white_inlay': mat('white_inlay', '#e9e5dc', 0.2, coat=0.5),
        'metal_strip': mat('metal_strip', '#bdb6a8', 0.3, metal=1.0),
        'frieze': mat('frieze', '#ffffff', 0.6, image='frieze.jpg', repeat=(1, 1)),
        'red_sconce': mat('red_sconce', '#ffffff', 0.8, image='red.jpg'),
        'red_plain': mat('red_plain', '#a2232b', 0.85),
        'carved': mat('carved', '#ffffff', 0.55, image='carved.jpg'),
        'fabric': mat('fabric', '#ffffff', 0.95, image='fabric.jpg', mirror_wrap=True, tint='#d6bf93'),
        'sketch': mat('sketch', '#ffffff', 0.6, image='sketch.jpg'),
        'mirror': mat('mirror', '#d8d4cc', 0.04, metal=1.0),
        'gold_leaf': gold_leaf_material(),
        'jali_ceiling': mat('jali_ceiling', '#ffffff', 0.8, image='jali-ceiling.jpg', mirror_wrap=True, emit_image=True, emit_strength=2.2),
        'iron': mat('iron', '#2a2520', 0.4, metal=0.8),
        'shade': mat('shade', '#ffd23a', 0.3, emit='#ffbf1f', emit_strength=26),
        'cove': mat('cove', '#fff4e4', 0.5, emit='#fff0d8', emit_strength=30),
        'downlight': mat('downlight', '#ffffff', 0.4, emit='#fff1dc', emit_strength=60),
        'door_wood': mat('door_wood', '#2b1d15', 0.45, coat=0.4),
        'glass_dark': mat('glass_dark', '#1c1a18', 0.05, metal=0.3),
    }


# ---------------------------------------------------------------- floor
def floor(M):
    plane('marble', W, D, (0, 0, 0), M['marble'], facing='+Z')
    inset = SPEC['rugInset']
    rw, rd = W - 2 * inset, D - 2 * inset
    plane('rug', rw, rd, (0, 0, 0.03), M['rug'], facing='+Z')
    # rectangular frames around the rug
    def frame(name, a, b, material, z):
        t = b - a
        for sd in (-1, 1):
            plane(f'{name}_h{sd}', rw + 2 * b, t, (0, sd * (rd / 2 + a + t / 2), z), material, facing='+Z')
            plane(f'{name}_v{sd}', t, rd + 2 * a, (sd * (rw / 2 + a + t / 2), 0, z), material, facing='+Z')
    frame('strip', 0.0, 0.05, M['metal_strip'], 0.012)
    for i, band in enumerate(SPEC['inlay']):
        frame(f'inlay{i}', band['from'], band['to'], M['gold_inlay'] if band['color'] == '#c9971f' else M['white_inlay'], 0.01)
    # marble repeats roughly every 3.8 x 2.9 ft
    m = M['marble'].node_tree.nodes['Mapping']
    m.inputs['Scale'].default_value = (W / 3.8, D / 2.9, 1)


# ---------------------------------------------------------------- walls
def wall_band(name, length, origin, along, normal, M, frieze=True):
    """Shared wall dressing: slab, skirting, dado rail, frieze, cornice.
    origin = wall centre at floor (feet); along/normal = unit vectors in XY."""
    ox, oy = origin
    ax, ay = along
    nx, ny = normal
    rot = math.atan2(ay, ax)
    def at(u, d):
        return (ox + ax * u + nx * d, oy + ay * u + ny * d)
    # slab just outside the room
    x, y = at(0, -0.5)
    box(f'{name}_slab', (length + 2, 1, H), (x, y, H / 2), M['wall'], rot)
    x, y = at(0, 0.07)
    box(f'{name}_skirt', (length, 0.14, 0.5), (x, y, 0.25), M['lacquer'], rot)
    x, y = at(0, 0.06)
    box(f'{name}_dado', (length, 0.12, 0.22), (x, y, 3.0), M['lacquer'], rot)
    if frieze:
        x, y = at(0, 0.04)
        fz = plane(f'{name}_frieze', length, 1.45, (x, y, 11.9), M['frieze'], facing=face(normal))
        set_uv_repeat(fz, length / 9.4, 1)
    x, y = at(0, 0.18)
    box(f'{name}_cornice', (length, 0.36, 0.65), (x, y, 12.68), M['moulding'], rot)
    return at, rot


def face(normal):
    nx, ny = normal
    if abs(nx) > abs(ny):
        return '+X' if nx > 0 else '-X'
    return '+Y' if ny > 0 else '-Y'


def set_uv_repeat(o, ru, rv):
    uv = o.data.uv_layers.active.data
    for d in uv:
        d.uv = (d.uv[0] * ru, d.uv[1] * rv)


def pilaster(name, x, y, M):
    cylinder(f'{name}', 0.55, H, (x, y, H / 2), M['lacquer'], 8, math.pi / 8)
    for i, z in enumerate((0.45, 3.0, 3.25, 7.6, 9.6, 9.85, 10.9)):
        cylinder(f'{name}_ring{i}', 0.64, 0.12, (x, y, z), M['lacquer'], 8, math.pi / 8)


def framed(name, at, rot, normal, u, w, z0, z1, inner, M, frame_w=0.35, d=0.0):
    """Cream moulded frame with an inner textured panel, flat on the wall."""
    x, y = at(u, 0.06 + d)
    box(f'{name}_frame', (w + 2 * frame_w, 0.12, z1 - z0 + 2 * frame_w), (x, y, (z0 + z1) / 2), M['moulding'], rot)
    x, y = at(u, 0.125 + d)
    plane(f'{name}_panel', w, z1 - z0, (x, y, (z0 + z1) / 2), inner, facing=face(normal))


# Outer long wall, positions = distance from the entrance wall (ft).
# South half measured on p3 (close to its camera), north half on p5 (close to its camera).
LONG_WALL = dict(
    pilasters=(1.0, 11.5, 17.8, 45.5, 50.5, 64.0),
    red=(20.8, 36.75),
    carved=28.95,
    fabric_art=(6.2, 59.4),
    mirrors=(55.0,),
)


def left_wall(M):
    """Outer wall of Ballroom 1 (p3 left). u = distance from the entrance wall (ft)."""
    origin, along, normal = (-W / 2, 0), (0, 1), (1, 0)
    at0, rot = wall_band('wallL', D, origin, along, normal, M)
    at = lambda u, d: at0(u - D / 2, d)
    L = LONG_WALL
    for i, u in enumerate(L['pilasters']):
        x, y = at(u, 0.38)
        pilaster(f'pilL{i}', x, y, M)
    for i, u in enumerate(L['red']):
        framed(f'redL{i}', at, rot, normal, u, 3.6, 3.4, 10.4, M['red_sconce'], M)
    framed('carvedL', at, rot, normal, L['carved'], 9.5, 3.3, 9.9, M['carved'], M, frame_w=0.25)
    for i, u in enumerate(L['fabric_art']):
        framed(f'fabL{i}', at, rot, normal, u, 6.0, 3.4, 10.4, M['fabric'], M)
        x, y = at(u, 0.2)
        box(f'artL{i}', (2.4, 0.08, 3.0), (x, y, 7.0), M['sketch'], rot)
    for i, u in enumerate(L['mirrors']):
        mirror_panel(f'mirL{i}', at, rot, normal, u, 2.2, M)
    sconces(at, list(L['red']), 7.9, M)


def partition_wall(M):
    """Operable partition to Ballroom 2 (p3 right): framed fabric panels on a
    4.15 ft module, every fourth panel red."""
    origin, along, normal = (W / 2, 0), (0, 1), (-1, 0)
    at0, rot = wall_band('wallR', D, origin, along, normal, M)
    at = lambda u, d: at0(u - D / 2, d)
    k = -5
    while True:
        u = 22.0 + 4.15 * k
        if u > D - 1.5:
            break
        if u > 1.5:
            framed(f'partP{k}', at, rot, normal, u, 2.7, 3.5, 10.3, M['red_plain'] if k % 4 == 0 else M['fabric'], M, frame_w=0.32)
        k += 1


def far_wall(M):
    """Wall opposite the entrance (p3 far wall), X measured across from the left."""
    origin, along, normal = (0, D / 2), (1, 0), (0, -1)
    at, rot = wall_band('wallF', W, origin, along, normal, M)
    for i, x in enumerate((-18.4, -4.5, -0.3, 16.8)):
        px, py = at(x, 0.38)
        pilaster(f'pilF{i}', px, py, M)
    for i, (x, w) in enumerate(((-15.6, 2.2), (-7.5, 2.1), (2.6, 2.2), (13.7, 1.9))):
        mirror_panel(f'mirF{i}', at, rot, normal, x, w, M)
    framed('fabF', at, rot, normal, -12.4, 4.0, 3.4, 10.4, M['fabric'], M)
    px, py = at(-12.4, 0.2)
    box('artF', (2.2, 0.08, 2.8), (px, py, 7.0), M['sketch'], rot)
    door(at, rot, normal, 8.2, 5.9, M)
    sconces(at, [-15.6, -7.5, 2.6, 13.7], 7.6, M)


def entrance_wall(M):
    origin, along, normal = (0, -D / 2), (-1, 0), (0, 1)
    at, rot = wall_band('wallE', W, origin, along, normal, M)
    for i, x in enumerate((-18.4, -6.0, 6.0, 18.4)):
        px, py = at(x, 0.38)
        pilaster(f'pilE{i}', px, py, M)
    door(at, rot, normal, -12.2, 5.9, M)
    door(at, rot, normal, 12.2, 5.9, M)
    mirror_panel('mirE', at, rot, normal, 0, 3.0, M)


def mirror_panel(name, at, rot, normal, u, w, M):
    x, y = at(u, 0.08)
    box(f'{name}_frame', (w + 0.5, 0.16, 7.4), (x, y, 6.6), M['moulding'], rot)
    x, y = at(u, 0.17)
    plane(f'{name}_glass', w, 7.0, (x, y, 6.6), M['mirror'], facing=face(normal))


def door(at, rot, normal, u, w, M):
    x, y = at(u, 0.09)
    box(f'door{u}_frame', (w + 0.6, 0.18, 7.6), (x, y, 3.8), M['lacquer'], rot)
    for s in (-1, 1):
        x, y = at(u + s * w / 4, 0.2)
        box(f'door{u}_leaf{s}', (w / 2 - 0.12, 0.1, 7.0), (x, y, 3.6), M['door_wood'], rot)
        x, y = at(u + s * w / 4, 0.26)
        box(f'door{u}_glass{s}', (w / 2 - 0.7, 0.02, 5.2), (x, y, 3.9), M['glass_dark'], rot)
    # wrought-iron grille transom above the doors
    x, y = at(u, 0.1)
    box(f'door{u}_transom', (w + 0.6, 0.14, 2.0), (x, y, 8.8), M['lacquer'], rot)
    x, y = at(u, 0.18)
    g = plane(f'door{u}_grille', w, 1.6, (x, y, 8.8), M['jali_ceiling'], facing=face(normal))
    set_uv_repeat(g, 1, 0.35)


def sconces(at, us, z, M):
    """Warm point lights where the photographed torch sconces are."""
    for u in us:
        x, y = at(u, 0.8)
        L = bpy.data.lights.new(f'sconce{u}', 'POINT')
        L.energy = 18
        L.color = (1.0, 0.9, 0.78)
        L.shadow_soft_size = 0.05
        o = bpy.data.objects.new(f'sconce{u}', L)
        o.location = to_b(x, y, z)
        bpy.context.collection.objects.link(o)


# ---------------------------------------------------------------- ceiling
# p3: outer edge of the gold tray 16.6-34.8 ft from the entrance, 23.5 ft wide
TRAY = dict(x=-0.6, y=-D / 2 + 25.7, w=23.5, d=18.2, slope=3.0, slope_top=15.5)
# Flush jali band near the far wall (p5, seen close): ~57-63 ft from the entrance, ~25 ft wide
JALI = dict(x=-0.4, y=-D / 2 + 59.8, w=25.4, d=5.6)


def ceiling(M):
    import bmesh
    # flat ceiling with two openings, built from a grid of quads
    bm = bmesh.new()
    def rect_holes():
        return [TRAY, JALI]
    step = 0.5
    xs = [(-W / 2 + i * step) for i in range(int(W / step) + 1)] + [W / 2]
    ys = [(-D / 2 + i * step) for i in range(int(D / step) + 1)] + [D / 2]
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            cx = (xs[i] + xs[i + 1]) / 2
            cy = (ys[j] + ys[j + 1]) / 2
            if any(abs(cx - r['x']) < r['w'] / 2 and abs(cy - r['y']) < r['d'] / 2 for r in rect_holes()):
                continue
            vs = [bm.verts.new(to_b(x, y, H)) for x, y in ((xs[i], ys[j]), (xs[i], ys[j + 1]), (xs[i + 1], ys[j + 1]), (xs[i + 1], ys[j]))]
            bm.faces.new(vs)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    me = bpy.data.meshes.new('ceiling')
    bm.to_mesh(me)
    o = bpy.data.objects.new('ceiling', me)
    bpy.context.collection.objects.link(o)
    me.materials.append(M['ceiling'])

    # gold tray: a sloped gold-leaf coffer rising from the 13 ft ceiling, then a
    # short white upstand hiding the cove LED, then the white tray ceiling
    t = TRAY
    inner = dict(t, w=t['w'] - 2 * t['slope'], d=t['d'] - 2 * t['slope'])
    sloped_frame('tray_slope', t, inner, H, t['slope_top'], M['gold_leaf'])
    recess('tray_up', inner, t['slope_top'], TRAY_TOP, M['ceiling'])
    plane('tray_top', inner['w'], inner['d'], (t['x'], t['y'], TRAY_TOP), M['ceiling'], facing='-Z')
    for sd in (-1, 1):
        plane(f'cove_h{sd}', inner['w'] - 0.4, 0.15, (t['x'], t['y'] + sd * (inner['d'] / 2 - 0.25), t['slope_top'] + 0.05), M['cove'], facing='+Z')
        plane(f'cove_v{sd}', 0.15, inner['d'] - 0.4, (t['x'] + sd * (inner['w'] / 2 - 0.25), t['y'], t['slope_top'] + 0.05), M['cove'], facing='+Z')
    # jali: dark frame, backlit panel 1 ft up
    j = JALI
    recess('jali', j, H - 0.05, H + 0.6, M['lacquer'])
    p = plane('jali_panel', j['w'], j['d'], (j['x'], j['y'], H + 0.6), M['jali_ceiling'], facing='-Z')
    set_uv_repeat(p, j['w'] / 7, j['d'] / 7)
    # downlights on a grid, clear of the openings
    k = 0
    x = -W / 2 + 3.5
    while x < W / 2 - 2:
        y = -D / 2 + 3.5
        while y < D / 2 - 2:
            if not any(abs(x - r['x']) < r['w'] / 2 + 1 and abs(y - r['y']) < r['d'] / 2 + 1 for r in (TRAY, JALI)):
                cylinder(f'dl{k}', 0.2, 0.04, (x, y, H - 0.02), M['downlight'], 16)
                L = bpy.data.lights.new(f'dl{k}', 'SPOT')
                L.energy = 55
                L.spot_size = math.radians(80)
                L.spot_blend = 0.6
                L.color = (1.0, 1.0, 1.0)
                L.shadow_soft_size = 0.05
                o = bpy.data.objects.new(f'dl{k}', L)
                o.location = to_b(x, y, H - 0.1)
                bpy.context.collection.objects.link(o)
                k += 1
            y += 7.0
        x += 7.0
    chandelier(t['x'], t['y'], M)
    # Fill: light bouncing up off white tablecloths and the floor (and the
    # photographer's HDR blend) keeps the real ceiling bright and neutral.
    L = bpy.data.lights.new('ceiling_fill', 'AREA')
    L.shape = 'RECTANGLE'
    L.size = (W - 2) * FT
    L.size_y = (D - 2) * FT
    L.energy = 900
    L.color = (1.0, 0.98, 0.95)
    o = bpy.data.objects.new('ceiling_fill', L)
    o.location = to_b(0, 0, 6.0)
    o.rotation_euler = (math.pi, 0, 0)  # facing up
    bpy.context.collection.objects.link(o)


def sloped_frame(name, outer, inner, z0, z1, material):
    """Four sloped quads from an outer rectangle at z0 up to an inner one at z1."""
    import bmesh
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    def corners(r, z):
        x0, x1 = r['x'] - r['w'] / 2, r['x'] + r['w'] / 2
        y0, y1 = r['y'] - r['d'] / 2, r['y'] + r['d'] / 2
        return [to_b(x0, y0, z), to_b(x1, y0, z), to_b(x1, y1, z), to_b(x0, y1, z)]
    o, i = corners(outer, z0), corners(inner, z1)
    for k in range(4):
        a, b = o[k], o[(k + 1) % 4]
        c, d = i[(k + 1) % 4], i[k]
        vs = [bm.verts.new(v) for v in (a, d, c, b)]  # winding: visible from below
        f = bm.faces.new(vs)
        span = math.dist(a, b) / FT / 6
        for loop, uv in zip(f.loops, ((0, 0), (0, 1), (span, 1), (span, 0))):
            loop[uvl].uv = uv
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(material)
    return ob


def recess(name, r, z0, z1, material):
    h = z1 - z0
    z = (z0 + z1) / 2
    box(f'{name}_n', (r['w'], 0.15, h), (r['x'], r['y'] + r['d'] / 2, z), material)
    box(f'{name}_s', (r['w'], 0.15, h), (r['x'], r['y'] - r['d'] / 2, z), material)
    box(f'{name}_e', (0.15, r['d'], h), (r['x'] + r['w'] / 2, r['y'], z), material)
    box(f'{name}_w', (0.15, r['d'], h), (r['x'] - r['w'] / 2, r['y'], z), material)


# ---------------------------------------------------------------- chandelier
def chandelier(cx, cy, M):
    """Wrought iron, three tiers of S-scroll arms, amber tulip shades opening up."""
    # p3: ~5.8 ft across, hanging from 15.2 ft down to a finial at 9.7 ft, four tiers
    tiers = [(12, 2.9, 11.1), (10, 2.3, 11.95), (8, 1.65, 12.8), (6, 1.05, 13.65)]
    prof = [(0.04, 16.0), (0.06, 15.2), (0.06, 14.3), (0.16, 14.2), (0.12, 13.9), (0.2, 13.3), (0.26, 12.6), (0.36, 11.8), (0.3, 11.2), (0.14, 10.8), (0.22, 10.5), (0.1, 10.1), (0.03, 9.7)]
    lathe(f'chand_body', prof, (cx, cy), M['iron'], 20)
    shade_prof = [(0.05, 0), (0.1, 0.05), (0.21, 0.24), (0.29, 0.5), (0.31, 0.6)]
    for ti, (n, r, z) in enumerate(tiers):
        for k in range(n):
            a = 2 * math.pi * k / n + ti * 0.35
            ex, ey = cx + math.cos(a) * r, cy + math.sin(a) * r
            arm(f'arm{ti}_{k}', (cx, cy, z), a, r, M['iron'])
            lathe(f'shade{ti}_{k}', [(px, z + 0.2 + py) for px, py in shade_prof], (ex, ey), M['shade'], 14)
            L = bpy.data.lights.new(f'bulb{ti}_{k}', 'POINT')
            L.energy = 16
            L.color = (1.0, 0.9, 0.78)
            L.shadow_soft_size = 0.03
            o = bpy.data.objects.new(f'bulb{ti}_{k}', L)
            o.location = to_b(ex, ey, z + 0.45)
            bpy.context.collection.objects.link(o)


def lathe(name, prof, center, material, segs):
    import bmesh
    bm = bmesh.new()
    rings = []
    for (r, z) in prof:
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            ring.append(bm.verts.new(to_b(center[0] + math.cos(a) * r, center[1] + math.sin(a) * r, z)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            a, b = rings[i][s], rings[i][(s + 1) % segs]
            c, d = rings[i + 1][(s + 1) % segs], rings[i + 1][s]
            bm.faces.new((a, b, c, d))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(material)
    smooth(o)
    return o


def arm(name, base, a, r, material):
    """S-scroll arm as a bevelled curve."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 0.035 * FT
    cu.bevel_resolution = 2
    sp = cu.splines.new('NURBS')
    pts = [(0.12, 0.35), (r * 0.35, -0.25), (r * 0.75, -0.3), (r * 1.02, -0.05), (r, 0.12)]
    sp.points.add(len(pts) - 1)
    for i, (d, dz) in enumerate(pts):
        x = base[0] + math.cos(a) * d
        y = base[1] + math.sin(a) * d
        sp.points[i].co = (*to_b(x, y, base[2] + dz), 1)
    sp.use_endpoint_u = True
    sp.order_u = 3
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    cu.materials.append(material)
    return o


# ---------------------------------------------------------------- camera / render
CAMERAS = {
    # Hotel photo "Classroom Setup (2)": level camera at the entrance wall, 5 ft up.
    'p3': dict(pos=(0.4, -D / 2 + 0.8, 5.0), f_px=932, cx=1024, cy=600, w=2000, h=1333),
}


def camera(sc, name):
    c = CAMERAS[name]
    cam = bpy.data.cameras.new(name)
    cam.sensor_fit = 'HORIZONTAL'
    cam.sensor_width = 36
    cam.lens = c['f_px'] * 36 / c['w']
    # principal point offsets (lens shift, as a fraction of the image width)
    cam.shift_x = (c['w'] / 2 - c['cx']) / c['w']
    cam.shift_y = -(c['h'] / 2 - c['cy']) / c['w']
    cam.clip_end = 200
    o = bpy.data.objects.new(name, cam)
    o.location = to_b(*c['pos'])
    o.rotation_euler = (math.pi / 2, 0, 0)  # looking along +Y, level
    bpy.context.collection.objects.link(o)
    sc.camera = o
    return c


def render_setup(sc, samples, res_w, c):
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:  # CPU fallback
        print('GPU unavailable:', e)
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8
    sc.render.resolution_x = res_w
    sc.render.resolution_y = int(res_w * c['h'] / c['w'])
    # The hotel photos are bright, neutral, HDR-processed interiors.
    sc.view_settings.view_transform = arg('--view', 'Khronos PBR Neutral')
    if sc.view_settings.view_transform == 'AgX':
        sc.view_settings.look = 'AgX - Punchy'
    sc.view_settings.exposure = float(arg('--exposure', '-0.2'))
    # neutralise the warm cast from cream walls and the rug, as the photographer did
    if hasattr(sc.view_settings, 'use_white_balance'):
        sc.view_settings.use_white_balance = True
        sc.view_settings.white_balance_temperature = float(arg('--wb', '4500'))
    world = bpy.data.worlds.new('world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.018, 0.015, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    sc.world = world


def build():
    """Build the room; returns the scene and {group: [object names]} for baking."""
    sc = reset()
    M = materials()
    groups = {}
    def track(group, fn):
        before = set(bpy.data.objects.keys())
        fn(M)
        groups.setdefault(group, []).extend(sorted(set(bpy.data.objects.keys()) - before))
    track('floor', floor)
    for fn in (left_wall, partition_wall, far_wall, entrance_wall):
        track('walls', fn)
    track('ceiling', ceiling)
    return sc, groups


def main():
    sc, _ = build()
    c = camera(sc, arg('--camera', 'p3'))
    render_setup(sc, int(arg('--samples', '96')), int(arg('--res', '1000')), c)
    if arg('--blend'):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg('--blend')))
    out = arg('--out')
    if out:
        sc.render.filepath = os.path.abspath(out)
        bpy.ops.render.render(write_still=True)
        print('rendered', out)


if __name__ == '__main__':
    main()
