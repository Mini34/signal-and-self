"""Model the workshop glazing, with independently spaced skyline layers."""

import math
import random

import bpy


def _office_windows(quads, materials):
    for material, panels in quads.items():
        vertices = []
        faces = []
        for x, y, z, width, height in panels:
            start = len(vertices)
            vertices.extend([
                (x - width / 2, y, z), (x + width / 2, y, z),
                (x + width / 2, y, z + height), (x - width / 2, y, z + height),
            ])
            faces.append((start, start + 1, start + 2, start + 3))
        mesh = bpy.data.meshes.new(material + " panes")
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(materials[material])
        windows = bpy.data.objects.new(material + " panes", mesh)
        bpy.context.collection.objects.link(windows)


def add_workshop_window_view(cube, materials):
    """Leave the window opening clear and model the view at useful distances."""
    cube("wall below glazing", (0, 5.52, 0.96), (12, 0.18, 1.92), "wall")
    cube("wall over glazing", (0, 5.52, 4.38), (12, 0.18, 0.25), "wall")
    for x in (-5.76, 5.76):
        cube("window corner post", (x, 5.50, 3.06), (0.51, 0.24, 2.42), "evergreen")
    for x in [i * 1.38 - 5.52 for i in range(9)]:
        cube("window mullion", (x, 5.34, 3.09), (0.068, 0.20, 2.35), "graphite", 0.006)
    for z in (1.94, 3.09, 4.24):
        cube("window rail", (0, 5.29, z), (11.23, 0.17, 0.067), "graphite", 0.006)
    cube("wood sill", (0, 5.282, 1.89), (11.36, 0.44, 0.10), "woodlight", 0.017)
    cube("wood window lintel", (0, 5.31, 4.29), (11.36, 0.38, 0.12), "wood", 0.013)

    sky = cube("dusk sky", (0, 69, 17), (280, 0.05, 64), "sky")
    rng = random.Random(43)
    panes = {"city_warm": [], "city_cool": []}
    # The near roofs, office blocks, and hazy skyline separate as the visitor moves.
    for depth, extent, base, span, heights, material in (
        (44, 106, -5.0, (2.0, 4.5), (7.8, 14.6), "city_far"),
        (24, 64, -4.9, (1.2, 3.3), (6.3, 10.4), "city_mid"),
        (12, 41, -4.7, (1.6, 4.1), (5.12, 6.85), "city_near"),
    ):
        x = -extent
        while x < extent:
            width = rng.uniform(*span)
            layer_depth = rng.uniform(0.55, 1.85)
            y = depth + rng.uniform(-0.85, 0.85)
            height = rng.uniform(*heights)
            center = x + width / 2
            cube("city building", (center, y, base + height / 2), (width, layer_depth, height), material)
            if material != "city_near" and rng.random() < 0.46:
                upper = rng.uniform(0.13, 0.66)
                cube("city setback", (center, y, base + height + upper / 2),
                     (width * 0.63, layer_depth * 0.74, upper), material)
            face = y - layer_depth / 2 - 0.013
            if material == "city_mid" and rng.random() < 0.4:
                cube("office glazing", (center, face, base + height * 0.68),
                     (width * 0.73, 0.018, height * 0.58), "city_glass")
                face -= 0.018
            if material != "city_far":
                for row in range(math.ceil((height - 1.8) / 0.58)):
                    z = base + height - 0.53 - row * 0.58
                    if z < -0.9:
                        break
                    for column in range(math.floor(width / 0.49)):
                        if rng.random() < 0.32:
                            color = "city_warm" if rng.random() < 0.74 else "city_cool"
                            panes[color].append((x + 0.31 + column * 0.49, face, z, 0.16, 0.20))
            x += width + rng.uniform(0.20, 0.9)

    # The tapered relay tower is an original landmark for the fictional waterfront.
    x, y = 12.7, 38.9
    for z, size in [(3.0, (0.71, 0.66, 13.1)), (8.42, (1.47, 1.12, 0.28)),
                    (9.16, (0.44, 0.4, 1.46)), (10.08, (0.10, 0.09, 0.56))]:
        cube("relay tower silhouette", (x, y, z), size, "city_mid", 0.04)
    cube("relay tower light", (x, y - 0.13, 10.43), (0.15, 0.12, 0.14), "city_warm")
    _office_windows(panes, materials)
    return sky
