"""Bitllot tornejat per al joc. Les cotes del perfil són en mil·límetres."""

from math import cos, exp, sin, tau

import bpy


# Radi i alçada sobre l'eix Z. Partim de clubProfileDetall i del bitllot de
# docs/referencies/bitlles-i-bitllot-tombats.jpg. Les tres ranures coincideixen
# amb les marques de clubTexture, a 196, 188 i 18 mm de la punta del mànec.
_PROFILE = (
    (0, -120), (7, -119.6), (14, -118.3), (21, -115.9), (27, -112.4),
    (32, -108), (35.8, -102.8), (38.2, -97), (39.5, -91), (40, -85),
    (40, -75), (40, -65), (40, -55), (39.8, -45),
    (39.55, -37.5), (39.5, -37), (38.75, -36.25), (38.75, -35.75),
    (39.4, -35), (39.4, -34.5), (39.1, -29.5), (39, -29),
    (38.2, -28.25), (38.2, -27.75), (38.9, -27), (38.85, -26.5),
    (38, -20), (36.2, -9), (33, 0), (29.2, 8), (26, 15),
    (23.6, 21), (22, 27), (20.6, 38), (20.15, 49), (20, 60),
    (19.8, 84), (19.55, 111), (19.5, 130), (19.65, 137), (20, 140),
    (20.35, 141.2), (19.95, 142), (20.95, 142.8), (21.5, 144),
    (22, 148), (21.5, 152), (20.4, 154.7), (18.2, 157.1),
    (15, 158.7), (9, 159.7), (0, 160),
)

# Petites marques de cops al cul i de fregament al topall. L'angle és en radians.
_WEAR = (
    (0.32, -103, .23, 6, .48), (1.84, -92, .19, 5, .42),
    (2.76, -74, .15, 7, .33), (3.85, -108, .27, 4, .45),
    (5.21, -85, .21, 6, .51), (4.72, -53, .16, 5, .23),
    (1.16, 151, .28, 3, .24), (4.45, 154, .22, 3, .22),
)


def _surface(angle, z):
    """Desgast continu a la costura, sense soroll aleatori ni textures addicionals."""
    dent = 0.0
    for a, height, width, length, depth in _WEAR:
        if abs(z - height) < 3 * length:
            arc = 2 * sin((angle - a) / 2)
            dent += depth * exp(-((arc / width) ** 2 + ((z - height) / length) ** 2))
    groove = max(0, 1 - min(abs(z - h) for h in (-36, -28, 142)) / 1.15)
    grain = .021 * sin(7 * angle + .016 * z) + .012 * sin(13 * angle - .028 * z)
    tone = .96 + grain - .22 * groove - .25 * dent
    return dent, (tone, tone - .015 * groove, tone - .035 * groove, 1.0)


def build_club():
    """Crea un únic sòlid tancat, en metres, amb UV i color lineal per cantonada."""
    sides = 40
    vertices, shades, rings = [], [], []
    for radius, z in _PROFILE:
        ring = []
        for i in range(sides if radius else 1):
            angle = tau * i / sides
            dent, color = _surface(angle, z)
            r = (radius - round(dent, 3)) / 1000 if radius else 0
            ring.append(len(vertices))
            vertices.append((r * sin(angle), -r * cos(angle), z / 1000))
            shades.append(color)
        rings.append(ring)

    # Compartim els vèrtexs de la costura i els dos pols. Només separem les UV.
    faces, u_coords = [], []
    for lower, upper in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            u0, u1 = i / sides, (i + 1) / sides
            if len(lower) == 1:
                faces.append((lower[0], upper[j], upper[i]))
                u_coords.extend(((u0 + u1) / 2, u1, u0))
            elif len(upper) == 1:
                faces.append((lower[i], lower[j], upper[0]))
                u_coords.extend((u0, u1, (u0 + u1) / 2))
            else:
                faces.append((lower[i], lower[j], upper[j], upper[i]))
                u_coords.extend((u0, u1, u1, u0))

    mesh = bpy.data.meshes.new("Bitllot")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.shade_smooth()
    mesh.uv_layers.new(name="UVMap")
    layer = mesh.uv_layers.active
    for loop in mesh.loops:
        v = loop.vertex_index
        layer.data[loop.index].uv = (u_coords[loop.index], (vertices[v][2] + .12) / .28)
    colors = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    layer = mesh.uv_layers.active
    for loop in mesh.loops:
        colors.data[loop.index].color = shades[loop.vertex_index]

    club = bpy.data.objects.new("Bitllot", mesh)
    bpy.context.collection.objects.link(club)
    return club
