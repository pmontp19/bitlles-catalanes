"""Tanca de Vilanova. Blender 4.5, metres, Z vertical. Vegeu docs/world-taste.md."""
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1] / 'models'
GREEN, EDGE, DARK = 0x266449, 0x4C8064, 0x183E35
ZINC, RUST, CREAM = 0xAAA493, 0x76513A, 0xF5E9CE
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def linear(rgb):
    def channel(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(channel(((rgb >> shift) & 255) / 255) for shift in (16, 8, 0)) + (1.,)


class Piece:
    """Una malla per peça repetible. Les taques de pintura i òxid van al color de vèrtex."""
    def __init__(self):
        self.verts, self.faces, self.colors, self.smooth = [], [], [], []

    def vertex(self, point, paint):
        self.verts.append(tuple(point))
        self.colors.append(linear(paint))
        return len(self.verts) - 1

    def connect(self, a, b, smooth=False):
        for i in range(len(a)):
            self.faces.append((a[i - 1], a[i], b[i], b[i - 1]))
            if smooth:
                self.smooth.append(len(self.faces) - 1)

    def spindle(self, origin, axis, profile, sides=10, caps=True):
        # Cada mostra del perfil indica desplaçament, radi i color de l'anell.
        u = Y if axis == X else X
        v = axis.cross(u)
        prev = None
        for h, radius, paint in profile:
            row = []
            for i in range(sides):
                angle = tau * i / sides
                p = Vector(origin) + h * axis + radius * (cos(angle) * u + sin(angle) * v)
                color = paint.get(i, paint[-1]) if isinstance(paint, dict) else paint
                row.append(self.vertex(p, color))
            if prev:
                self.connect(prev, row, True)
            elif caps:
                self.faces.append(tuple(reversed(row)))
            prev = row
        if caps:
            self.faces.append(tuple(prev))

    def panel(self, x, z, width, height, radius, layers):
        # Perfils d'esmalt arrodonits amb cantell de xapa plegada. La cara mira cap a -Y.
        prev = None
        for depth, inset, color in layers:
            row = []
            for k, (dx, dz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for j in range(3):
                    a = (2 * k + j) * tau / 8
                    p = (x + dx * (width / 2 - radius) + cos(a) * (radius - inset),
                         -depth, z + dz * (height / 2 - radius) + sin(a) * (radius - inset))
                    row.append(self.vertex(p, color))
            if prev:
                self.connect(prev, row)
            else:
                self.faces.append(tuple(reversed(row)))
            prev = row
        self.faces.append(tuple(prev))

    def number(self, x, value):
        # Convertim el dígit de la tipografia interna de Blender en tinta sobre l'esmalt.
        text = bpy.data.curves.new("Xifra", type='FONT')
        text.body = str(value)
        text.align_x = 'CENTER'
        text.align_y = 'CENTER'
        text.resolution_u = 4
        obj = bpy.data.objects.new("Xifra", text)
        bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.update()
        mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        points = [v.co for v in mesh.vertices]
        low, high = min(p.y for p in points), max(p.y for p in points)
        scale = .172 / (high - low)
        start = len(self.verts)
        for p in points:
            self.vertex((x + p.x * scale, -.070, 1.117 + (p.y - (low + high) / 2) * scale), DARK)
        for face in mesh.polygons:
            self.faces.append(tuple(start + i for i in face.vertices))
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.curves.remove(text)

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        for i in self.smooth:
            mesh.polygons[i].use_smooth = True
        attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
        for item, color in zip(attr.data, self.colors):
            item.color = color
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


bpy.ops.wm.read_factory_settings(use_empty=True)
post = Piece()
post.spindle((0, 0, 0), Z, [
    (0, .068, 0x857663), (.031, .067, 0xA49982), (.039, .059, 0xCDC0A7),
    (.041, .043, DARK), (.055, .043, { -1: GREEN, 2: RUST, 7: ZINC }),
    (.061, .031, DARK), (.112, .031, {-1: GREEN, 4: RUST, 8: EDGE}),
    (.31, .031, GREEN), (1.24, .031, GREEN), (1.266, .031, DARK),
    (1.27, .036, EDGE), (1.347, .036, GREEN), (1.35, .038, DARK),
    (1.362, .038, DARK), (1.368, .034, EDGE), (1.372, .018, GREEN),
])
for height in (.18, 1.18):
    post.spindle((0, 0, height), Z, [(-.011, .033, DARK), (.009, .033, 0x80988A),
                                     (.011, .032, ZINC)], caps=False)
    post.spindle((0, -.031, height), -Y, [(0, .01, DARK), (.008, .009, ZINC)], 6)
upright = post.finish("Muntant")

bar = Piece()
bar.spindle((0, 0, 0), X, [(-.5, .026, GREEN), (.5, .026, GREEN)], 10)
rail = bar.finish("Passama")

signs = Piece()
for i in range(5):
    x = (i - 2) * 2.2
    for dx in (-.099, .099):
        signs.panel(x + dx, 1.277, .027, .122, .007, [(.014, 0, DARK), (.044, .002, ZINC)])
        signs.spindle((x + dx, -.068, 1.239), -Y, [(0, .01, DARK), (.004, .008, ZINC)], 6)
    signs.panel(x, 1.12, .284, .306, .031, [
        (.042, .004, DARK), (.048, 0, GREEN), (.061, 0, EDGE), (.065, .005, DARK),
        (.066, .013, DARK), (.068, .015, CREAM),
    ])
    signs.number(x, 5 + i)
plates = signs.finish("Plaques")

ROOT.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT / "entorn.glb"), export_format='GLB',
    export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=True,
    export_yup=True)

# El GLB conté només els originals. Al taller veiem el tram sencer amb còpies vinculades.
for original, places in ((upright, [(x, 0, 0) for x in range(-7, 8, 2)]), (rail, [(0, 0, 1.32)])):
    for i, position in enumerate(places):
        obj = original if i == 0 else original.copy()
        if i:
            bpy.context.collection.objects.link(obj)
        obj.location = position
rail.scale.x = 14
bpy.context.view_layer.objects.active = plates
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.shading.color_type = 'VERTEX'
        view.region_3d.view_location = (0, 0, .9)
        view.region_3d.view_distance = 4.7
        view.region_3d.view_rotation = Vector((.24, 1, -.16)).to_track_quat('-Z', 'Y')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "entorn.blend"), compress=True)
