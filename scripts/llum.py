"""Blender 4.5: blender -b --factory-startup --python-exit-code 1 -P scripts/llum.py

Regenera models/llum.blend i els quatre preajustos de dia de models/llum.json.
El nord de l'escena (+Y de Blender, -Z del joc) és una convenció del decorat.
"""
import json
from datetime import date
from math import asin, atan2, cos, degrees, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

MODELS = Path(__file__).resolve().parents[1] / 'models'
# Plaça de la Vila. https://do.diba.cat/data/ds/municipis/detall/08307
LAT, LON = 41.2240945, 1.7260084
DIA, UTC = date(2026, 7, 15), 2


def posicio_solar(hora):
    """Vector unitari est, nord, amunt. Aproximació sense refracció atmosfèrica.
    https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
    """
    g = tau / 365 * (DIA.timetuple().tm_yday - 1 + (hora - 12) / 24)
    eq = 229.18 * (.000075 + .001868*cos(g) - .032077*sin(g)
                   - .014615*cos(2*g) - .040849*sin(2*g))
    d = (.006918 - .399912*cos(g) + .070257*sin(g) - .006758*cos(2*g)
         + .000907*sin(2*g) - .002697*cos(3*g) + .00148*sin(3*g))
    h = radians(15 * (hora - UTC - 12) + eq/4 + LON)
    lat = radians(LAT)
    return Vector((-cos(d)*sin(h), cos(lat)*sin(d) - sin(lat)*cos(d)*cos(h),
                   sin(lat)*sin(d) + cos(lat)*cos(d)*cos(h)))


def lineal(hexadecimal):
    rgb = bytes.fromhex(hexadecimal[1:])
    return [((n/255 + .055) / 1.055)**2.4 for n in rgb]


# Referència de color i d'exposició per a pantalla. Intensitats relatives.
# Hora civil, horitzó, zenit, llum directa, força del sol, llum del cel.
FRANGES = {
    'mati': (8, '#f4d5b6', '#6998c4', '#ffddba', 2.85, .86),
    'migdia': (13, '#dce9ef', '#3980bd', '#fff6e9', 3.42, .78),
    'tarda': (17, '#eadeca', '#4b85bb', '#ffebcf', 3.29, .83),
    'vespre': (20, '#f1b58b', '#676e9a', '#ffad74', 2.35, .72),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Vilanova · 15 de juliol · CEST'
scene.frame_start, scene.frame_end = 8, 20
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.render.resolution_x, scene.render.resolution_y = 960, 540
scene.view_settings.view_transform = 'AgX'
scene.world = bpy.data.worlds.new('Cel de Vilanova')
scene.world.use_nodes = True
nodes = scene.world.node_tree
sky = nodes.nodes.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
sky.sun_disc = False  # La font directa és el llum SUN.
sky.altitude = 22
sky.dust_density = 1.35
sky.location = (-530, 250)
background = nodes.nodes.get('Background')
nodes.links.new(sky.outputs['Color'], background.inputs['Color'])
bpy.ops.object.light_add(type='SUN')
sun = bpy.context.object
sun.name = 'Sol · hora civil'
sun.data.angle = radians(.53)
franges = {}
for nom, (hora, baix, alt, color, energia, difusa) in FRANGES.items():
    v = posicio_solar(hora)
    elev, az = asin(v.z), atan2(v.x, v.y) % tau
    assert v.z > 0 and abs(v.length - 1) < 1e-6
    scene.timeline_markers.new(f'{nom} · {hora} h', frame=hora)
    sun.location = v * 3
    # Azimut des del nord, en sentit horari. Evita girs de 360° en travessar el sud.
    sun.rotation_euler = (elev - tau/4, 0, -az)
    assert (sun.rotation_euler.to_matrix() @ Vector((0, 0, 1)) - v).length < 1e-5
    sun.data.energy = energia
    sun.data.color = lineal(color)
    sky.sun_elevation = elev
    sky.sun_rotation = az
    cel = background.inputs['Strength']
    cel.default_value = difusa * .22
    for obj, path in [(sun, 'location'), (sun, 'rotation_euler'), (sun.data, 'energy'),
                      (sun.data, 'color'), (sky, 'sun_elevation'), (sky, 'sun_rotation'),
                      (cel, 'default_value')]:
        obj.keyframe_insert(data_path=path, frame=hora)
    franges[nom] = dict(hora=hora, elevacio=round(degrees(elev), 2),
                        azimut=round(degrees(az), 2), dir=[round(n, 6) for n in (v.x, v.z, -v.y)],
                        baix=baix, alt=alt, sol=color, intensitat=energia, difusa=difusa)

# Plantada reglamentària i tres testimonis per comparar ombra, blanc i gris mitjà.
with bpy.data.libraries.load(str(MODELS / 'bitlles.blend'), link=False) as (_, fitxer):
    fitxer.objects = ['Bitlla', 'Anella']
for i in range(6):
    for original in fitxer.objects:
        obj = original if i == 0 else original.copy()
        scene.collection.objects.link(obj)
        obj.location = ((i % 3 - 1) * .165, (i // 3) * .165, 0)


def mostra(nom, color):
    material = bpy.data.materials.new(nom)
    material.diffuse_color = (*color, 1)
    material.roughness = .82
    bpy.context.object.data.materials.append(material)


bpy.ops.mesh.primitive_plane_add(size=24)
mostra('Sauló · referència', (.42, .28, .155))
for i, valor in enumerate([.035, .18, .82]):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.046, location=(.31 + i*.12, -.04, .046))
    bpy.ops.object.shade_smooth()
    mostra(f'Reflectància {valor:g}', (valor,)*3)
bpy.ops.object.camera_add(location=(.87, -1.84, .83))
scene.camera = bpy.context.object
scene.camera.rotation_euler = (Vector((.09, .05, .23)) - scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
scene.frame_set(17)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.shading.color_type = 'MATERIAL'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / 'llum.blend'), compress=True)
(MODELS / 'llum.json').write_text(json.dumps(franges, indent=2) + '\n')
