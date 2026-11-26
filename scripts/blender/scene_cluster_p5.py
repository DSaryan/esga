"""
Photo-matched hero render: Ballroom 3 in cluster style, from the camera of the
hotel photo "Ballroom - Cluster Setup (2)" (round tables, covered chairs, podium).

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/blender/scene_cluster_p5.py -- \
      --out render.png [--samples 128] [--res 1600]

Ballroom 3 is the mirror image of Ballroom 1 (its outer wall is on the east
side), so the Ballroom 1 build is mirrored in X; photo textures that would read
backwards (carved panel, sketch, sconce panels) get their UVs flipped back.

Camera (from the photo, level camera f = 932 px at 2000 px, horizon y = 600):
the rug's edges vanish at x = 45 and x = 1910, i.e. the camera looks ~45 deg
across the room from the north-west corner towards the outer wall.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_room as B  # noqa: E402

FT = B.FT
W, D, H = B.W, B.D, B.H
TH = 2.5  # table height


# ---------------------------------------------------------------- mirror the room
def mirror_room():
    bpy.ops.object.select_all(action='SELECT')
    for o in bpy.context.selected_objects:
        o.matrix_world = Matrix.Scale(-1, 4, (1, 0, 0)) @ o.matrix_world
    # bake the mirror into mesh data so normals and lights stay correct
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVE'):
            o.select_set(True)
    bpy.context.view_layer.objects.active = next(o for o in bpy.data.objects if o.type == 'MESH')
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        mats = {m.name for m in o.data.materials if m}
        if mats & {'carved', 'sketch', 'red_sconce'} and o.data.uv_layers:
            for d in o.data.uv_layers.active.data:
                d.uv = (1 - d.uv[0], d.uv[1])


# ---------------------------------------------------------------- materials
def fabric(name, color, rough=0.75, sheen=0.6, bump=0.12, scale=180.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = B.hex_rgba(color)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Sheen Weight'].default_value = sheen
    bsdf.inputs['Sheen Roughness'].default_value = 0.4
    # fine weave + soft creases
    tc = nt.nodes.new('ShaderNodeTexCoord')
    wave = nt.nodes.new('ShaderNodeTexNoise')
    wave.inputs['Scale'].default_value = scale
    nt.links.new(tc.outputs['Object'], wave.inputs['Vector'])
    crease = nt.nodes.new('ShaderNodeTexNoise')
    crease.inputs['Scale'].default_value = 3.0
    crease.inputs['Detail'].default_value = 2.0
    nt.links.new(tc.outputs['Object'], crease.inputs['Vector'])
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'ADD'
    nt.links.new(wave.outputs['Fac'], add.inputs[0])
    nt.links.new(crease.outputs['Fac'], add.inputs[1])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    nt.links.new(add.outputs['Value'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def glass(name, tint='#f2f7f5', rough=0.02):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = B.hex_rgba(tint)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Transmission Weight'].default_value = 1.0
    b.inputs['IOR'].default_value = 1.5
    return m


# ---------------------------------------------------------------- geometry helpers
def mesh_from(name, verts, faces, material, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector(B.to_b(*v)) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(material)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return o


def lathe(name, prof, cx, cy, z0, material, segs=40):
    verts, faces = [], []
    for i, (r, z) in enumerate(prof):
        for s in range(segs):
            a = 2 * math.pi * s / segs
            verts.append((cx + math.cos(a) * r, cy + math.sin(a) * r, z0 + z))
    for i in range(len(prof) - 1):
        for s in range(segs):
            a, b = i * segs + s, i * segs + (s + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    return mesh_from(name, verts, faces, material)


def rounded_box(name, size, loc, material, bevel=0.12, rot_z=0.0, tilt=0.0, segments=4):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0] * FT, size[1] * FT, size[2] * FT)
    bpy.ops.object.transform_apply(scale=True)
    mod = o.modifiers.new('bevel', 'BEVEL')
    mod.width = bevel * FT
    mod.segments = segments
    o.rotation_euler = (tilt, 0, rot_z)
    o.location = B.to_b(*loc)
    o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# ---------------------------------------------------------------- furniture
def table_cloth(name, cx, cy, r, material):
    """Floor-length round cloth: flat top, rounded edge, skirt with soft folds."""
    segs = 96
    rows = 16
    verts, faces = [], []
    # top disc (centre + rings)
    verts.append((cx, cy, TH))
    for k in (0.5, 0.92, 1.0):
        for s in range(segs):
            a = 2 * math.pi * s / segs
            verts.append((cx + math.cos(a) * r * k, cy + math.sin(a) * r * k, TH))
    for s in range(segs):
        faces.append((0, 1 + s, 1 + (s + 1) % segs))
    for ring in range(2):
        o0, o1 = 1 + ring * segs, 1 + (ring + 1) * segs
        for s in range(segs):
            faces.append((o0 + s, o1 + s, o1 + (s + 1) % segs, o0 + (s + 1) % segs))
    base = len(verts) - segs  # last ring = cloth edge
    start = len(verts)
    for j in range(1, rows + 1):
        t = j / rows
        z = TH * (1 - t) + 0.02 * t - (0.05 if j == 1 else 0)
        for s in range(segs):
            a = 2 * math.pi * s / segs
            fold = 0.075 * math.sin(a * 22 + math.sin(a * 5) * 1.3) * t ** 1.4
            rr = r + 0.06 + 0.28 * t ** 1.7 + fold
            verts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr, z))
    prev = base
    for j in range(rows):
        cur = start + j * segs
        for s in range(segs):
            faces.append((prev + s, cur + s, cur + (s + 1) % segs, prev + (s + 1) % segs))
        prev = cur
    o = mesh_from(name, verts, faces, material)
    o.modifiers.new('sub', 'SUBSURF').levels = 1
    return o


def covered_chair(name, x, y, facing, material):
    """Banquet chair in a fitted spandex cover, as in the photo: the cover runs
    down the back to the floor, the back narrows and rounds at the top, and the
    seat skirt flares slightly. facing = yaw of the direction the sitter faces."""
    objs = []
    seat = rounded_box(f'{name}_seat', (1.5, 1.45, 1.55), (0, -0.05, 0.775), material, bevel=0.16)
    flare = seat.modifiers.new('flare', 'SIMPLE_DEFORM')
    flare.deform_method = 'TAPER'
    flare.factor = -0.12
    flare.deform_axis = 'Z'
    objs.append(seat)
    back = rounded_box(f'{name}_back', (1.42, 0.34, 3.5), (0, 0.6, 1.75), material, bevel=0.17)
    taper = back.modifiers.new('taper', 'SIMPLE_DEFORM')
    taper.deform_method = 'TAPER'
    taper.factor = 0.16
    taper.deform_axis = 'Z'
    back.rotation_euler = (-0.06, 0, 0)
    objs.append(back)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    ch = bpy.context.active_object
    ch.name = name
    ch.rotation_euler = (0, 0, facing)
    ch.location = B.to_b(x, y, 0.775)  # the joined object's origin is the seat centre
    return ch


def bottle(name, x, y, M):
    prof = [(0.0, 0), (0.12, 0), (0.125, 0.04), (0.125, 0.62), (0.1, 0.72), (0.045, 0.85), (0.045, 0.98), (0.05, 1.0), (0.0, 1.0)]
    lathe(name, prof, x, y, TH, M['glass'], 28)
    lathe(name + '_label', [(0.128, 0.18), (0.128, 0.5)], x, y, TH, M['label'], 28)
    lathe(name + '_cap', [(0.055, 0.98), (0.06, 1.03), (0.0, 1.06)], x, y, TH, M['label'], 16)


def goblet(name, x, y, M):
    prof = [(0, 0), (0.11, 0), (0.11, 0.012), (0.02, 0.03), (0.016, 0.26), (0.06, 0.31), (0.115, 0.43), (0.12, 0.57),
            (0.113, 0.57), (0.107, 0.44), (0.055, 0.33), (0.0, 0.32)]
    lathe(name, prof, x, y, TH, M['glass'], 28)


def posy(name, x, y, M, rnd):
    """Small glass bowl with yellow chrysanthemums, as on the photo's tables."""
    lathe(name + '_bowl', [(0.0, 0), (0.12, 0), (0.2, 0.1), (0.21, 0.22), (0.17, 0.3), (0.165, 0.3)], x, y, TH, M['glass'], 28)
    for k in range(5):
        a = k * 1.3
        r = 0.0 if k == 0 else 0.13
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.11 * FT, location=B.to_b(x + math.cos(a) * r, y + math.sin(a) * r, TH + 0.42 + rnd() * 0.06))
        f = bpy.context.active_object
        f.name = f'{name}_f{k}'
        f.scale = (1, 1, 0.6)
        disp = f.modifiers.new('petals', 'DISPLACE')
        tex = bpy.data.textures.get('petal_noise') or bpy.data.textures.new('petal_noise', 'CLOUDS')
        tex.noise_scale = 0.012
        disp.texture = tex
        disp.strength = 0.012
        f.data.materials.append(M['flower'])
    for k in range(3):
        a = k * 2.1 + 0.4
        rounded_box(f'{name}_leaf{k}', (0.32, 0.08, 0.02), (x + math.cos(a) * 0.18, y + math.sin(a) * 0.18, TH + 0.33), M['leaf'], bevel=0.01, rot_z=a)


def notepad(name, x, y, rot, M):
    rounded_box(name, (0.62, 0.85, 0.02), (x, y, TH + 0.012), M['paper'], bevel=0.008, rot_z=rot, segments=1)


def podium(x, y, rot, M):
    """Curved bronze lectern on a dark base (photo foreground)."""
    rounded_box('podium_base', (2.0, 1.6, 0.18), (x, y, 0.09), M['wood'], bevel=0.05, rot_z=rot)
    rounded_box('podium_post', (0.9, 0.55, 3.4), (x, y, 1.9), M['bronze'], bevel=0.22, rot_z=rot)
    rounded_box('podium_top', (2.3, 1.5, 0.12), (x, y - 0.1, 3.75), M['wood'], bevel=0.04, rot_z=rot, tilt=0.3)


def furniture():
    M = {
        'cover': fabric('chair_cover', '#f3f1ec', rough=0.7, sheen=0.8, bump=0.06),
        'linen': fabric('table_linen', '#f7f5f0', rough=0.85, sheen=0.5, bump=0.1, scale=260),
        'glass': glass('glass'),
        'label': B.mat('label', '#8a6a4d', 0.6),
        'flower': B.mat('flower', '#f6c519', 0.6),
        'leaf': B.mat('leaf', '#4f7a2c', 0.5),
        'paper': B.mat('paper', '#fbfaf6', 0.9),
        'wood': B.mat('podium_wood', '#3a261a', 0.4, coat=0.5),
        'bronze': B.mat('bronze', '#9b6a3a', 0.28, metal=0.9),
    }
    import random
    rnd = random.Random(3).random
    # Cluster 60: ten round tables of six, staggered in three columns (Ballroom 3 frame).
    R = 2.75
    tables = [(-8.8, 20.0), (8.8, 20.0), (0.0, 10.5), (-8.8, 1.0), (8.8, 1.0), (0.0, -8.5), (-8.8, -18.0), (8.8, -18.0), (0.0, 26.5), (0.0, -24.5)]
    for ti, (tx, ty) in enumerate(tables):
        table_cloth(f'cloth{ti}', tx, ty, R, M['linen'])
        for k in range(6):
            a = 2 * math.pi * k / 6 + 0.35 * (ti % 2)
            cx, cy = tx + math.cos(a) * (R + 0.9), ty + math.sin(a) * (R + 0.9)
            facing = math.atan2(ty - cy, tx - cx) - math.pi / 2  # chair local -Y faces the table
            covered_chair(f'chair{ti}_{k}', cx, cy, facing + math.pi, M['cover'])
            px, py = tx + math.cos(a) * (R - 0.75), ty + math.sin(a) * (R - 0.75)
            notepad(f'pad{ti}_{k}', px, py, a + math.pi / 2, M)
            goblet(f'gob{ti}_{k}', tx + math.cos(a + 0.28) * (R - 0.45), ty + math.sin(a + 0.28) * (R - 0.45), M)
            if k % 2 == 0:
                bottle(f'bot{ti}_{k}', tx + math.cos(a - 0.3) * (R - 1.25), ty + math.sin(a - 0.3) * (R - 1.25), M)
        posy(f'posy{ti}', tx, ty, M, rnd)
    podium(-0.2, 25.9, math.radians(-30), M)


# ---------------------------------------------------------------- camera
def camera_p5(sc):
    cam = bpy.data.cameras.new('p5')
    cam.sensor_fit = 'HORIZONTAL'
    cam.sensor_width = 36
    cam.lens = 932 * 36 / 2000
    cam.shift_x = (1000 - 1000) / 2000
    cam.shift_y = -(666.5 - 600) / 2000
    cam.clip_end = 200
    o = bpy.data.objects.new('p5', cam)
    # north-west corner of Ballroom 3, 5.2 ft up, looking south-east (see module doc)
    o.location = B.to_b(-17.2, 30.4, 5.2)
    yaw = math.atan2(-0.698, -0.716)
    o.rotation_euler = (math.pi / 2, 0, yaw)
    bpy.context.collection.objects.link(o)
    sc.camera = o
    return dict(w=2000, h=1333)


def main():
    # Ceiling of Ballroom 3 as seen in this photo (Ballroom 1 frame, before the
    # mirror): gold tray with the chandelier at ~17 ft north of centre, the
    # backlit jali band beyond it against the far wall.
    B.TRAY = dict(x=0.0, y=17.0, w=23.5, d=18.2, slope=3.0, slope_top=15.5)
    B.JALI = dict(x=0.0, y=29.3, w=25.4, d=5.0)
    sc, _ = B.build()
    mirror_room()
    furniture()
    c = camera_p5(sc)
    B.render_setup(sc, int(B.arg('--samples', '128')), int(B.arg('--res', '1600')), c)
    # this photo is warmer than the classroom one
    sc.view_settings.white_balance_temperature = float(B.arg('--wb', '5200'))
    out = B.arg('--out')
    if B.arg('--blend'):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(B.arg('--blend')))
    if out:
        sc.render.filepath = os.path.abspath(out)
        bpy.ops.render.render(write_still=True)
        print('rendered', out)


if __name__ == '__main__':
    main()
