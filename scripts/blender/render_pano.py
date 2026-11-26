"""
360-degree (equirectangular) panoramas of the Ballroom 3 cluster scene, for the
app's virtual tour, until real 360 photos of the ballrooms are shot.

  Blender -b -P scripts/blender/render_pano.py -- --outdir public/tour/br3-cluster \
      [--theme ivory|maroon] [--nodes a,b,c,d] [--res 4096] [--samples 96]

Writes <outdir>/<theme>-<node>.jpg (2:1 equirectangular, eye height 5.2 ft).
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import build_room as B  # noqa: E402
import scene_cluster_p5 as S  # noqa: E402

# Viewpoints in the Ballroom 3 frame (feet), with the initial yaw of the view.
NODES = {
    'a': ((-12.0, 26.0), 0.43),    # entrance corner by the podium, facing the room
    'b': ((5.0, 14.2), 0.0),       # among the front tables, clear of the chandelier
    'c': ((-4.4, -4.0), 0.2),      # centre of the room
    'd': ((4.4, -22.0), math.pi),  # far end, looking back
}
THEMES = {
    'ivory': dict(linen='#f7f5f0', flower='#f6c519'),
    'maroon': dict(linen='#6e1526', flower='#c41e3a'),
}


def apply_theme(name):
    t = THEMES[name]
    for mname, key in (('table_linen', 'linen'), ('flower', 'flower')):
        m = bpy.data.materials.get(mname)
        if m and m.use_nodes and 'Principled BSDF' in m.node_tree.nodes:
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = B.hex_rgba(t[key])


def main():
    B.TRAY = dict(x=0.0, y=17.0, w=23.5, d=18.2, slope=3.0, slope_top=15.5)
    B.JALI = dict(x=0.0, y=29.3, w=25.4, d=5.0)
    sc, _ = B.build()
    S.mirror_room()
    S.furniture()
    res = int(B.arg('--res', '4096'))
    B.render_setup(sc, int(B.arg('--samples', '96')), res, dict(w=2, h=1))
    sc.view_settings.white_balance_temperature = float(B.arg('--wb', '5200'))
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
    outdir = os.path.abspath(B.arg('--outdir'))
    os.makedirs(outdir, exist_ok=True)
    theme = B.arg('--theme', 'ivory')
    apply_theme(theme)
    # the chandelier would throw a hard blob of shadow right under a viewpoint
    for o in bpy.data.objects:
        if o.name.startswith(('chand_body', 'arm', 'shade')):
            o.visible_shadow = False
    for n in B.arg('--nodes', ','.join(NODES)).split(','):
        (x, y), yaw = NODES[n]
        co.location = B.to_b(x, y, 5.2)
        # yaw 0 looks toward -Y (towards the far end of the room)
        co.rotation_euler = (math.pi / 2, 0, math.pi + yaw)
        sc.render.filepath = os.path.join(outdir, f'{theme}-{n}.jpg')
        bpy.ops.render.render(write_still=True)
        print('rendered', sc.render.filepath)


main()
