"""Renders every building and unit alone, on a transparent ground, for the interface and the game.
Usage: blender -b --factory-startup -P sprites.py -- OUTDIR SIZE SAMPLES"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from kit import *
import kit, assets as A

out, size, samples = sys.argv[sys.argv.index('--') + 1:]
LIST = [('nef', A.nef, -.32, 13.5, 2.6), ('condenseur', A.condenseur, .2, 6.6, 2), ('saline', A.saline, -.05, 8.2, 1.4), ('dortoir', A.dortoir, -.32, 7.6, 1.2), ('phare', A.phare, 0, 6.2, 2.5),
        ('carene', A.carene, -.6, 4.3, .7), ('skiff', A.skiff, -.6, 3.6, 1.2), ('racleuse', A.racleuse, -.6, 5.0, .7), ('ossuaire', A.ossuaire, -.7, 8.0, 2.4),
        ('pelerin', A.pelerin, -.8, 1.9, .6), ('harponneur', lambda l, r: A.pelerin(l, r, spear=True), -.8, 2.0, .6)]
only = os.environ.get('ONLY'); LIST = [x for x in LIST if not only or x[0] in only.split(',')]
os.makedirs(out, exist_ok=True)
for name, make, rot, span, mid in LIST:
    reset(); sc = bpy.context.scene; make((0, 0, 0), rot)
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.4; sun.angle = .025; sun.color = (1, .74, .5)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = Vector((.78, .36, -.72)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.36, .33, .52, 1); bg.inputs[1].default_value = 1.0
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = span; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    e = math.radians(42); d = Vector((0, -math.cos(e), math.sin(e))); co.location = Vector((0, 0, mid)) + d * 40; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(samples); sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = int(size); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = .25
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = os.path.join(os.path.abspath(out), name + '.png')
    bpy.ops.render.render(write_still=True)
