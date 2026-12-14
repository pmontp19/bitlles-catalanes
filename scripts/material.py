"""Genera els models de joc. Executar des de Blender amb --background --python."""
import sys
from pathlib import Path
from math import cos, sin, tau, exp
import bpy

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'scripts'))
from bitllot import build_club

# Radi, alçada (mm) i enfosquiment dels solcs. Vegeu docs/referencies/bitlles-primer-pla.jpg.
PROFILE = [
    (0,0,1),(43,0,1),(45,2,1),(45,21,.55),(45,24,.78),(45,28,1),
    (45,60,1),(44.8,94,1),(44.7,99,1),(44.35,100,.64),(44.7,101,1),(44.7,103,1),
    (44.6,124,1),(44.6,126,1),(44.25,127,.64),(44.6,128,1),(44.58,130,1),(44,175,1),(43,215,1),
    (42.5,239,1),(42.3,243,.85),(40.5,245,.38),(40.5,247,.48),
    (42.3,250,.88),(43,255,1),(43,262,1),(42,270,1),(40,279,1),
    (36,291,1),(32,303,1),(28,319,1),(26,336,1),(25,354,1),
    (25,370,1),(25.15,380,1),(25.2,382,1),(24.9,383,.64),(25.2,384,1),(25.3,386,1),(25.7,398,1),(25.8,400,1),
    (25.45,401,.65),(25.8,402,1),(25.9,404,1),(26.3,418,1),(26.2,423,.92),(25.5,425,.78),
    (22,428,.41),(21.8,430,.48),(24,433,.83),(28,437,1),(30.5,442,1),
    (32,449,1),(32.5,458,1),(32.5,470,1),(32,480,1),(30,488,1),
    (27,495,1),(23,501,1),(18,505,1),(12,508,1),(7,509.7,1),
    (4,510,.87),(3,509,.46),(2.8,503,.15),(0,502,.09)]
RING = [(43,0,.4),(45,0,.7),(46,1,.96),(46.4,2,1),(46.4,20,1),
        (46,22,.95),(45.5,23,.9),(44,23,.6),(43,0,.4)]


def torn(name, profile, segments=40):
    verts, tones, faces, uv = [], [], [], []
    rings = []
    for r, z, shade in profile:
        ring = []
        for i in range(segments if r else 1):
            a = tau*i/segments
            wear = sum(exp(-((z-h)/7)**2 - (1-cos(a-b))*68)
                       for h,b in [(24,1.4),(100,4),(246,3.8),(280,1),(439,5),(495,2)])
            radius = (r - .52*wear + .13*sin(3*a+z*.02)) if r else 0
            ring.append(len(verts))
            verts.append((radius*cos(a)/1000,radius*sin(a)/1000,z/1000))
            value = shade*(.96 + .04*sin(7*a+.04*z) - .18*wear)
            tones.append((value, value*(1-.12*wear), value*(1-.23*wear), 1))
        rings.append(ring)
    height = max(z for _,z,_ in profile)/1000
    for lower, upper in zip(rings,rings[1:]):
        for i in range(segments):
            poly, coords = [], []
            for row, k in [(lower,i),(lower,i+1),(upper,i+1),(upper,i)]:
                idx = row[k%len(row)]
                if idx in poly:
                    continue
                poly.append(idx)
                coords.append(((k if len(row)>1 else i+.5)/segments,verts[idx][2]/(height)))
            faces.append(poly)
            uv.extend(coords)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    mesh.shade_smooth()
    mesh.uv_layers.new()
    color = mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
    layer = mesh.uv_layers.active
    for loop in mesh.loops:
        layer.data[loop.index].uv = uv[loop.index]
        color.data[loop.index].color = tones[loop.vertex_index]
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj


bpy.ops.wm.read_factory_settings(use_empty=True)
pin = torn('Bitlla', PROFILE)
ring = torn('Anella', RING)
club = build_club()
(ROOT/'models').mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'models/material.glb'),
    export_format='GLB', export_materials='NONE', export_vertex_color='ACTIVE',
    export_all_vertex_colors=True, export_yup=True)
# Presentació de taller. El joc aplica els materials PBR segons la pista i la peça.
club.location = (.15, 0, .12)
for obj in [pin,ring,club]:
    mat = bpy.data.materials.new(obj.name)
    mat.diffuse_color = (.09,.075,.065,1) if obj==ring else (.53,.255,.094,1)
    mat.metallic = .85 if obj==ring else 0
    obj.data.materials.append(mat)
    obj.select_set(True)
bpy.context.view_layer.objects.active = pin
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        region = area.spaces.active.region_3d
        region.view_location = (.06,0,.255)
        region.view_distance = .92
        area.spaces.active.shading.color_type = 'MATERIAL'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'models/bitlles.blend'),compress=True)
