"""
Render theme centrepieces as a transparent overlay for a real hotel photo,
from that photo's camera, so decor can be composited onto the photo.

  Blender -b -P scripts/blender/centrepieces_overlay.py -- --out overlay.png \
      --flowers "#c4122f,#e8475f,#f7d488" --vase "#c9a24a" [--samples 96]

Camera and table positions are for the hotel photo "Ballroom - Cluster Setup (2)":
level camera, f = 932 px at 2000 px width, horizon y = 578, eye 5.6 ft.
Table centres (camera frame, feet: X right, Z forward) were measured from the
photo using the table-top ellipses (6 ft rounds): see the module constants.
"""
import math
import random
import sys

import bpy
from mathutils import Vector

FT = 0.3048
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(n, d=None):
    return argv[argv.index(n) + 1] if n in argv else d

EYE = 5.6
TABLE_TOP = 2.5
TABLES = [(5.7, 19.9), (-4.9, 32.6), (24.6, 34.4)]  # (X, Z) in feet


def hex_lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


def pos(x, z, y):
    """camera frame (X right, Z forward, height y) -> Blender world (camera at origin looking +Y)."""
    return Vector((x * FT, z * FT, y * FT))


def principled(name, color, rough=0.5, metal=0.0, transmission=0.0, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hex_lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Transmission Weight'].default_value = transmission
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen
    return m


ROSE_MESH = {}


def rose_mesh(material):
    """One rose head (unit size ~1 ft across): three rings of cupped petals, built once per colour."""
    if material.name in ROSE_MESH:
        return ROSE_MESH[material.name]
    import bmesh
    bm = bmesh.new()
    rings = [(0.10, 3, 0.30), (0.22, 5, 0.38), (0.36, 6, 0.40), (0.48, 7, 0.34)]
    for ri, (r, n, h) in enumerate(rings):
        spread = 2 * math.pi / n * 0.72
        for k in range(n):
            a0 = k * 2 * math.pi / n + ri * 0.6
            grid = []
            for vi in range(5):
                v = vi / 4
                row = []
                for ui in range(5):
                    u = ui / 4 * 2 - 1
                    a = a0 + u * spread * (0.55 + 0.45 * v)
                    curl = (0.10 + 0.18 * ri / 3) * v * v  # petal tips roll outward
                    rad = r * (0.55 + 0.45 * v) + curl - 0.04 * (1 - u * u) * v
                    z = h * v - 0.05 * u * u
                    row.append(bm.verts.new((rad * math.cos(a), rad * math.sin(a), z)))
                grid.append(row)
            for vi in range(4):
                for ui in range(4):
                    bm.faces.new((grid[vi][ui], grid[vi][ui + 1], grid[vi + 1][ui + 1], grid[vi + 1][ui]))
    me = bpy.data.meshes.new('rose_' + material.name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    ROSE_MESH[material.name] = me
    return me


def bloom(loc, radius, material, rnd, facing=None):
    o = bpy.data.objects.new('rose', rose_mesh(material))
    bpy.context.collection.objects.link(o)
    o.location = loc
    s = radius * 2.1
    o.scale = (s, s, s)
    d = (facing or Vector((0, 0, 1))).normalized()
    q = d.to_track_quat('Z', 'Y')
    o.rotation_euler = q.to_euler()
    o.rotation_euler.rotate_axis('Z', rnd() * 6.28)
    m = o.modifiers.new('solid', 'SOLIDIFY')
    m.thickness = 0.02
    return o


def leaf(loc, direction, size, material):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.active_object
    o.scale = (size * 0.35, size, 1)
    o.rotation_euler = direction.to_track_quat('Y', 'Z').to_euler()
    o.modifiers.new('bend', 'SIMPLE_DEFORM').deform_method = 'BEND'
    o.data.materials.append(material)
    return o


def tall_centrepiece(tx, tz, mats, rnd):
    """Tall glass/gold stem with a ball of blooms (~5 ft overall above the cloth)."""
    base = pos(tx, tz, TABLE_TOP)
    # stem + foot
    bpy.ops.mesh.primitive_cylinder_add(radius=0.07 * FT, depth=2.3 * FT, location=base + Vector((0, 0, 1.15 * FT)))
    bpy.context.active_object.data.materials.append(mats['vase'])
    bpy.ops.mesh.primitive_cylinder_add(radius=0.45 * FT, depth=0.06 * FT, location=base + Vector((0, 0, 0.03 * FT)))
    bpy.context.active_object.data.materials.append(mats['vase'])
    bpy.ops.mesh.primitive_cylinder_add(radius=0.38 * FT, depth=0.18 * FT, location=base + Vector((0, 0, 2.35 * FT)))
    bpy.context.active_object.data.materials.append(mats['vase'])
    centre = base + Vector((0, 0, 3.05 * FT))
    R = 0.9 * FT
    n = 150
    for i in range(n):
        k = (i + 0.5) / n
        phi = math.acos(1 - 2 * k * 0.86)
        th = math.pi * (1 + math.sqrt(5)) * i
        dvec = Vector((math.sin(phi) * math.cos(th), math.sin(phi) * math.sin(th), math.cos(phi)))
        jitter = 1 + (rnd() - 0.5) * 0.12
        col = mats['flowers'][int(rnd() * len(mats['flowers']))]
        bloom(centre + dvec * R * jitter, (0.11 + rnd() * 0.035) * FT, col, rnd, facing=dvec)
    for i in range(60):
        k = rnd() * 0.95
        phi = math.acos(1 - 2 * k)
        th = rnd() * 6.283
        dvec = Vector((math.sin(phi) * math.cos(th), math.sin(phi) * math.sin(th), math.cos(phi)))
        leaf(centre + dvec * R * 0.98, (dvec + Vector((0, 0, -0.6))).normalized(), (0.22 + rnd() * 0.12) * FT, mats['leaf'])
    for i in range(18):
        a = i / 18 * 2 * math.pi
        dvec = Vector((math.cos(a), math.sin(a), -0.5 - rnd() * 0.4)).normalized()
        leaf(centre + Vector((math.cos(a), math.sin(a), -0.55)) * R * 0.85, dvec, (0.45 + rnd() * 0.2) * FT, mats['leaf'])
    # small low ring of blooms at the foot
    for i in range(8):
        a = i / 8 * 2 * math.pi
        bloom(base + Vector((math.cos(a) * 0.5 * FT, math.sin(a) * 0.5 * FT, 0.08 * FT)), 0.12 * FT, mats['flowers'][i % len(mats['flowers'])], rnd, facing=Vector((math.cos(a), math.sin(a), 1.2)))


def shadow_catcher(tx, tz, r):
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=r * FT, fill_type='NGON', location=pos(tx, tz, TABLE_TOP + 0.005))
    o = bpy.context.active_object
    o.is_shadow_catcher = True
    return o


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rnd = random.Random(5).random
    flowers = [principled(f'flower{i}', c.strip(), 0.6, sheen=0.5) for i, c in enumerate(arg('--flowers', '#c4122f,#e8475f,#f7d488').split(','))]
    mats = {
        'flowers': flowers,
        'leaf': principled('leaf', arg('--leaf', '#3f6b2c'), 0.45),
        'vase': principled('vase', arg('--vase', '#c9a24a'), 0.25, metal=1.0),
    }
    for tx, tz in TABLES:
        tall_centrepiece(tx, tz, mats, rnd)
        shadow_catcher(tx, tz, 3.0)
    # warm overhead lighting like the ballroom's chandeliers and downlights
    for i, (tx, tz) in enumerate(TABLES):
        L = bpy.data.lights.new(f'key{i}', 'AREA')
        L.size = 4 * FT
        L.energy = 220
        L.color = (1.0, 0.92, 0.8)
        o = bpy.data.objects.new(f'key{i}', L)
        o.location = pos(tx - 2, tz - 3, 11.5)
        bpy.context.collection.objects.link(o)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.95, 0.88, 0.78, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    sc.world = world
    cam = bpy.data.cameras.new('photo')
    cam.sensor_width = 36
    cam.lens = 932 * 36 / 2000
    cam.shift_y = -(666.5 - 578) / 2000
    co = bpy.data.objects.new('photo', cam)
    co.location = pos(0, 0, EYE)
    co.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception:
        pass
    sc.cycles.samples = int(arg('--samples', '96'))
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 2000, 1333
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = arg('--out')
    bpy.ops.render.render(write_still=True)
    print('rendered', arg('--out'))


main()
