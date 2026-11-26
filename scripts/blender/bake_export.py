"""
Bake the Cycles lighting of the photo-matched Ballroom 1 into lightmaps and
export the room for the web app.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/blender/bake_export.py -- \
      [--size 2048] [--samples 256] [--out public/models]

Writes
  <out>/br1.glb             room geometry, photo textures, UV0 = textures, UV1 = lightmap
  <out>/br1-lm-<group>.npy  raw float lightmaps (converted to PNG by lightmaps_to_png.py)

The room is split into three groups so the app can hide the ceiling in the
overview: room_floor, room_walls, room_ceiling.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import build_room as B  # noqa: E402

ROOT = B.ROOT
SIZE = int(B.arg('--size', '2048'))
SAMPLES = int(B.arg('--samples', '256'))
OUT = os.path.join(ROOT, B.arg('--out', 'public/models'))
os.makedirs(OUT, exist_ok=True)
# raw float lightmaps stay out of the web folder
NPY = os.path.abspath(B.arg('--npy', OUT))
os.makedirs(NPY, exist_ok=True)


def join_group(name, names):
    bpy.ops.object.select_all(action='DESELECT')
    objs = [bpy.data.objects[n] for n in names if n in bpy.data.objects]
    meshes = []
    for o in objs:
        if o.type == 'CURVE':
            bpy.context.view_layer.objects.active = o
            o.select_set(True)
            bpy.ops.object.convert(target='MESH')
            o.select_set(False)
        if o.type == 'MESH':
            meshes.append(o)
    for o in meshes:
        if 'UVMap' not in o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    return ob


def lightmap_uv(ob):
    me = ob.data
    for uv in list(me.uv_layers):
        if uv.name not in ('UVMap',):
            me.uv_layers.remove(uv)
    lm = me.uv_layers.new(name='Lightmap')
    me.uv_layers.active = lm
    me.uv_layers['UVMap'].active_render = True
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(ob, image):
    for slot in ob.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        nt = m.node_tree
        node = nt.nodes.get('LM_TARGET') or nt.nodes.new('ShaderNodeTexImage')
        node.name = 'LM_TARGET'
        node.image = image
        nt.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=12, use_clear=True)


def main():
    sc, groups = B.build()
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('GPU unavailable:', e)
    sc.cycles.samples = SAMPLES
    sc.render.bake.margin = 12

    room = []
    for g in ('floor', 'walls', 'ceiling'):
        ob = join_group(f'room_{g}', groups[g])
        lightmap_uv(ob)
        img = bpy.data.images.new(f'lm_{g}', SIZE, SIZE, float_buffer=True, alpha=False)
        bake(ob, img)
        px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        np.save(os.path.join(NPY, f'br1-lm-{g}.npy'), px.reshape(SIZE, SIZE, 4)[::-1, :, :3])  # top row first
        print('baked', g)
        room.append(ob)

    # the bake target nodes must not end up in the export
    for m in bpy.data.materials:
        if m.use_nodes and 'LM_TARGET' in m.node_tree.nodes:
            m.node_tree.nodes.remove(m.node_tree.nodes['LM_TARGET'])
    bpy.ops.object.select_all(action='DESELECT')
    for ob in room:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, 'br1.glb'),
        export_format='GLB',
        use_selection=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        # textures are applied by the app from public/textures (shared, cached, smaller GLB)
        export_image_format='NONE',
        export_lights=False,
        export_cameras=False,
    )
    print('exported', os.path.join(OUT, 'br1.glb'))


main()
