"""Build the original walkable workshop with Blender and export its static GLB."""

import argparse
import math
import random
import sys
from itertools import pairwise
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from workshop_aries_exhibit import build_aries_exhibit
from workshop_pico_exhibit import build_pico_exhibit
from workshop_surface_materials import apply_workshop_surface_materials
from workshop_room_finishes import add_workshop_room_finishes

random.seed(17)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--output",
    type=Path,
    default=Path(__file__).resolve().parents[1] / "assets" / "models" / "workshop.glb",
)
script_args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
out = parser.parse_args(script_args).output
out.parent.mkdir(parents=True, exist_ok=True)


def mat(n, c, metal=0, rough=0.6, emit=0):
    m = bpy.data.materials.new(n)
    m.diffuse_color = (*c, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*c, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if emit:
        p.inputs["Emission Color"].default_value = (*c, 1)
        p.inputs["Emission Strength"].default_value = emit
    return m


M = {}
for args in [
    ("evergreen", (0.035, 0.105, 0.085)),
    ("wall", (0.085, 0.15, 0.125)),
    ("ceiling", (0.064, 0.083, 0.084), 0, 0.84),
    ("ceiling_beam", (0.038, 0.054, 0.053), 0, 0.76),
    ("wood", (0.29, 0.15, 0.075)),
    ("woodlight", (0.42, 0.245, 0.12)),
    ("floor", (0.13, 0.115, 0.09)),
    ("floor_alt", (0.16, 0.135, 0.10)),
    ("floor_seam", (0.077, 0.066, 0.051)),
    ("steel", (0.16, 0.20, 0.18), 0.49, 0.39),
    ("black", (0.025, 0.035, 0.032), 0.3, 0.4),
    ("graphite", (0.075, 0.091, 0.088), 0.46, 0.36),
    ("cream", (0.63, 0.65, 0.52)),
    ("pcb", (0.035, 0.30, 0.19)),
    ("teal", (0.045, 0.72, 0.57), 0.1, 0.35, 1.5),
    ("amber", (0.95, 0.49, 0.12), 0.1, 0.4, 2),
    ("sky", (0.21, 0.25, 0.30), 0, 0.8, 0.5),
    ("city_far", (0.105, 0.15, 0.20), 0, 0.95, 0.30),
    ("city_mid", (0.075, 0.105, 0.14), 0, 0.95, 0.18),
    ("city_near", (0.035, 0.055, 0.07), 0, 0.95, 0.10),
    ("city_glass", (0.12, 0.20, 0.24), 0.12, 0.68, 0.35),
    ("city_warm", (0.85, 0.47, 0.19), 0, 0.75, 0.75),
    ("city_cool", (0.37, 0.61, 0.65), 0, 0.75, 0.55),
    ("screen", (0.012, 0.030, 0.028), 0, 0.47),
    ("screen_rule", (0.065, 0.24, 0.19), 0, 0.66, 0.22),
    ("paper", (0.72, 0.68, 0.51)),
    ("red", (0.67, 0.18, 0.10)),
    ("blue", (0.12, 0.32, 0.49)),
    ("leaf", (0.16, 0.31, 0.12)),
    ("aries_alloy", (0.40, 0.43, 0.45), 0.49, 0.38),
    ("aries_gold", (0.70, 0.43, 0.10), 0.44, 0.46),
    ("aries_elastic", (0.55, 0.41, 0.24), 0, 0.8),
    ("pico_mat", (0.053, 0.18, 0.31), 0, 0.87),
    ("pico_copper", (0.66, 0.39, 0.11), 0.57, 0.43),
    ("pico_violet", (0.25, 0.08, 0.37), 0, 0.62),
    ("pico_orange", (0.86, 0.25, 0.057), 0, 0.63),
    ("pico_pixels", (0.07, 0.42, 0.92), 0, 0.52, 1.35),
]:
    M[args[0]] = mat(*args)


def cube(n, loc, scale, ma, bevel=0, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = n
    o.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(M[ma])
    if bevel:
        mod = o.modifiers.new("soft edges", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def cyl(n, loc, r, depth, ma, axis="Z", verts=12):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=depth, location=loc
    )
    o = bpy.context.object
    o.name = n
    o.data.materials.append(M[ma])
    if axis == "Y":
        o.rotation_euler[0] = math.pi / 2
    if axis == "X":
        o.rotation_euler[1] = math.pi / 2
    return o


def bar(a, b, r, ma):
    mid = (Vector(a) + Vector(b)) / 2
    d = Vector(b) - Vector(a)
    o = cyl("cable", mid, r, d.length, ma, verts=8)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return o


def empty(name, loc):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return o


def pendant(x, y):
    bar((x, y, 4.4), (x, y, 3.78), 0.025, "steel")
    bpy.ops.mesh.primitive_cone_add(
        vertices=20, radius1=0.27, radius2=0.105, depth=0.20, location=(x, y, 3.78)
    )
    shade = bpy.context.object
    shade.name = "spun metal pendant"
    shade.data.materials.append(M["black"])
    cyl("pendant rim", (x, y, 3.68), 0.272, 0.024, "steel", verts=20)
    cyl("warm lamp", (x, y, 3.663), 0.212, 0.021, "amber", verts=20)


# Shell and staggered floor boards. The material grain runs along each board.
cube("subfloor", (0, 0, -0.12), (12, 10.8, 0.24), "floor_seam")
for i in range(20):
    x = i * 0.6 - 5.7
    offset = (i % 4) * 0.47
    edges = (-5.35, -3.72 + offset, -1.02 + offset, 1.69 + offset, 5.35)
    for j, (start, end) in enumerate(pairwise(edges)):
        cube(
            "floor plank",
            (x, (start + end) / 2, 0.005),
            (0.592, end - start - 0.008, 0.012),
            "floor_alt" if (2 * i + j) % 5 in (0, 3) else "floor",
        )
cube("back wall", (0, 5.52, 2.25), (12, 0.18, 4.5), "wall")
cube("left wall", (-5.92, 0, 2.25), (0.16, 11, 4.5), "evergreen")
cube("right wall", (5.92, 0, 2.25), (0.16, 11, 4.5), "evergreen")
cube("ceiling deck", (0, 0, 4.55), (12, 11, 0.16), "ceiling")
for y in [-4.6, -2.3, 0, 2.3, 4.6]:
    cube("ceiling beam", (0, y, 4.39), (11.7, 0.18, 0.19), "ceiling_beam", 0.012)
# The emissive skyline behind the glazing leaves the instruments readable.
sky = cube("dusk sky", (0, 5.405, 3.09), (11.1, 0.035, 2.32), "sky")
# A layered, invented city at dusk: silhouettes rise into the open sky, with
# setbacks, rooflines and sparse warm windows. All detail stays behind glazing.
city_rng = random.Random(43)
for layer, (y, material, base, h_range, width_range) in enumerate([
    (5.375, "city_far", 2.02, (0.42, 1.23), (0.19, 0.42)),
    (5.350, "city_mid", 2.02, (0.30, 0.96), (0.24, 0.50)),
    (5.325, "city_near", 2.02, (0.17, 0.57), (0.30, 0.63)),
]):
    x = -5.50 - layer * 0.11
    index = 0
    while x < 5.40:
        w = city_rng.uniform(*width_range)
        h = city_rng.uniform(*h_range)
        cx = x + w / 2
        cube("city silhouette", (cx, y, base + h / 2), (w, 0.014, h), material)
        if layer < 2 and index % 3 == 0:
            cube("tower setback", (cx, y, base + h + 0.045), (w * 0.62, 0.014, 0.09), material)
        if layer == 0 and index % 7 == 2:
            cube("tower antenna", (cx, y, base + h + 0.15), (0.015, 0.014, 0.22), material)
        if layer == 1:
            # A few vertical bands catch the last light and distinguish the
            # tower faces without turning the skyline into a bright billboard.
            if index % 3 == 1:
                cube("glass facade strip", (cx - w * 0.24, y - 0.009, base + h * 0.53),
                     (0.018, 0.004, h * 0.78), "city_glass")
            for wz in range(3, int(h / 0.105)):
                for wx in range(1, max(2, int(w / 0.085))):
                    if city_rng.random() < 0.27:
                        cube("lit office window", (x + wx * 0.075, y - 0.010, base + wz * 0.105),
                             (0.018, 0.005, 0.025), "city_warm" if city_rng.random() < 0.7 else "city_cool")
        x += w + city_rng.uniform(0.015, 0.055)
        index += 1
# A slender communications tower gives the skyline a legible focal silhouette,
# while remaining an original, imagined city rather than a literal landmark.
cube("city needle shaft", (2.92, 5.337, 2.89), (0.065, 0.018, 1.74), "city_mid")
cube("city needle crown", (2.92, 5.327, 3.48), (0.25, 0.022, 0.065), "city_mid")
cube("city needle beacon", (2.92, 5.315, 3.78), (0.022, 0.009, 0.035), "city_warm")
for x in [i * 1.38 - 5.52 for i in range(9)]:
    cube("window mullion", (x, 5.30, 3.12), (0.06, 0.10, 2.4), "black")
for z in [1.95, 3.05, 4.25]:
    cube("window rail", (0, 5.28, z), (11.2, 0.10, 0.06), "black")
# bench cabinetry across rear, clear depth
for x in [-4.45, -2.65, -0.85, 0.95, 2.75, 4.55]:
    cube("cabinet", (x, 4.55, 0.48), (1.62, 1.1, 0.92), "evergreen", 0.025)
    for z in [0.24, 0.50, 0.76]:
        cube("drawer face", (x, 3.985, z), (1.48, 0.026, 0.20), "wall", 0.01)
        cube("drawer pull", (x, 3.96, z + 0.025), (0.45, 0.035, 0.025), "steel")
cube("long oak worktop", (0, 4.47, 0.98), (11.45, 1.42, 0.12), "woodlight", 0.025)
cube("worktop dark edge", (0, 3.76, 0.97), (11.45, 0.05, 0.09), "wood")
# divisions on bench
for x in [-1.35, 1.20, 3.65]:
    cube("cutting mat", (x, 4.34, 1.05), (2.05, 0.86, 0.02), "evergreen")
build_pico_exhibit(cube, cyl, bar, empty, M)
# microgrid display
cube("microgrid frame", (-1.5, 4.75, 1.68), (1.9, 0.13, 1.15), "black", 0.04)
cube("microgrid screen", (-1.5, 4.67, 1.68), (1.73, 0.015, 0.98), "screen")
cube("grid title rule", (-1.5, 4.656, 2.05), (1.58, 0.005, 0.022), "screen_rule")
for x in [-2.14, -1.7, -1.26, -0.82]:
    cube("grid metric card", (x, 4.656, 1.36), (0.32, 0.005, 0.19), "screen_rule")
    cube("grid metric bar", (x - 0.04, 4.65, 1.36), (0.14, 0.005, 0.014), "teal")
for x in [-2.18, -1.65, -1.15, -0.8]:
    cube("grid node", (x, 4.65, 1.66), (0.10, 0.02, 0.10), "teal")
bar((-2.18, 4.64, 1.66), (-0.8, 4.64, 1.66), 0.012, "teal")
for x in [-1.95, -1.25]:
    bar((x, 4.64, 1.66), (x, 4.64, 1.98), 0.01, "teal")
    cube("grid node", (x, 4.63, 1.98), (0.08, 0.02, 0.08), "teal")
# scope with waveform
cube("oscilloscope", (1.10, 4.45, 1.47), (1.55, 0.55, 0.82), "cream", 0.05)
cube("scope screen", (0.82, 4.16, 1.49), (0.95, 0.02, 0.57), "screen", 0.02)
for x in [0.46, 0.58, 0.70, 0.82, 0.94, 1.06, 1.18]:
    cube("scope vertical rule", (x, 4.147, 1.49), (0.004, 0.005, 0.48), "screen_rule")
for z in [1.29, 1.39, 1.49, 1.59, 1.69]:
    cube("scope horizontal rule", (0.82, 4.147, z), (0.87, 0.005, 0.004), "screen_rule")
pts = []
for i in range(41):
    x = 0.39 + i * 0.021
    pts.append((x, 4.135, 1.48 + 0.14 * math.sin(i * 0.47)))
for a, b in pairwise(pts):
    bar(a, b, 0.012, "teal")
for x in [1.42, 1.61, 1.80]:
    for z in [1.25, 1.46, 1.66]:
        cyl("scope knob", (x, 4.13, z), 0.045, 0.04, "steel", "Y")
# CAN analyser
cube("CAN instrument", (3.65, 4.39, 1.35), (1.75, 0.61, 0.6), "black", 0.06)
# Keep a quiet inset as the mount for the live CAN texture. The previous
# baked guides and signal marks looked like a second, conflicting display.
cube("CAN display bezel", (3.45, 4.075, 1.37), (1.065, 0.026, 0.381), "steel", 0.018)
cube("CAN display", (3.45, 4.056, 1.37), (1.01, 0.012, 0.326), "screen", 0.008)
for z in [1.22, 1.43]:
    for x in [4.13, 4.31]:
        cyl("knob", (x, 4.04, z), 0.05, 0.06, "steel", "Y")
# Bench infrastructure: a continuous backsplash and service rail make the
# four exhibits read as working positions on one shared fabrication bench.
cube("bench backsplash", (0, 5.10, 1.14), (11.3, 0.08, 0.22), "wood")
cube("bench power rail", (0, 5.04, 1.30), (11.1, 0.07, 0.12), "steel")
for x in [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5]:
    cube("power outlet", (x, 4.995, 1.30), (0.19, 0.018, 0.085), "black")
    for dx in [-0.045, 0.045]:
        cube("outlet socket", (x + dx, 4.98, 1.30), (0.017, 0.01, 0.04), "cream")
# Monitor stands and test leads give each instrument a physical connection to
# the counter. These remain behind the work area and do not obstruct approach.
cube("grid monitor foot", (-1.5, 4.72, 1.08), (0.64, 0.38, 0.04), "black")
cube("grid monitor stem", (-1.5, 4.75, 1.22), (0.10, 0.10, 0.27), "steel")
for x in [0.60, 1.60]:
    cube("scope foot", (x, 4.44, 1.08), (0.20, 0.36, 0.045), "black")
for x in [3.05, 4.25]:
    cube("analyser foot", (x, 4.39, 1.08), (0.20, 0.34, 0.045), "steel")
bar((1.64, 4.10, 1.23), (1.76, 3.96, 1.09), 0.014, "red")
bar((1.76, 3.96, 1.09), (2.06, 3.93, 1.08), 0.014, "red")
bar((4.12, 4.00, 1.22), (4.33, 3.91, 1.08), 0.014, "blue")
bar((4.33, 3.91, 1.08), (4.61, 3.92, 1.08), 0.014, "blue")
# A few recognisable tools and papers suggest active work at this scale.
cube("work notebook", (-2.75, 4.03, 1.085), (0.43, 0.29, 0.025), "paper")
cube("notebook spine", (-2.95, 4.03, 1.10), (0.025, 0.29, 0.015), "black")
for y in [3.96, 4.01, 4.06, 4.11]:
    cube("notebook rule", (-2.72, y, 1.101), (0.30, 0.006, 0.002), "steel")
cube("component tray", (2.45, 4.45, 1.085), (0.42, 0.30, 0.05), "black")
for x in [2.31, 2.45, 2.59]:
    cyl("tray component", (x, 4.45, 1.12), 0.035, 0.04, "amber", verts=8)

add_workshop_room_finishes(cube, cyl, bar, M)

# The floor exhibit models Aries from its competition and mechanism photos.
cube("robot bay mat", (-4.66, 0.64, 0.013), (1.87, 1.9, 0.008), "black")
build_aries_exhibit(cube, cyl, bar, M)
# right side desk and trailhead laptop, oriented toward aisle
cube("side desk", (4.9, 0.75, 0.91), (1.75, 2.8, 0.14), "woodlight", 0.025)
for x in [4.2, 5.6]:
    for y in [-0.45, 1.95]:
        cube("desk leg", (x, y, 0.45), (0.10, 0.10, 0.9), "steel")
cube("laptop base", (4.72, 0.75, 1.02), (0.9, 0.75, 0.05), "black", 0.025)
cube("laptop lid", (5.13, 0.75, 1.36), (0.07, 0.78, 0.7), "black", 0.02)
# The laptop's live Trailhead display replaces the old decorative status UI.
# A thin inset surround leaves the active texture unobstructed.
cube("laptop screen bezel", (5.08, 0.75, 1.36), (0.022, 0.665, 0.575), "steel", 0.012)
cube("laptop screen", (5.066, 0.75, 1.36), (0.012, 0.635, 0.545), "screen", 0.006)
# Desk hardware and a small stack of field notes complete the side station.
cube("desk cross rail", (4.9, 0.75, 0.20), (1.50, 0.10, 0.09), "steel")
cube("desk notes", (4.63, 1.48, 1.005), (0.48, 0.35, 0.035), "paper")
cube("desk notes cover", (4.63, 1.48, 1.025), (0.48, 0.35, 0.012), "blue")
# Individual low-profile keycaps sit in a recessed graphite keyboard well.
# The laptop faces the aisle along -X, so key rows advance along X and columns
# span the laptop width along Y.
cube("laptop keyboard well", (4.68, 0.75, 1.050), (0.48, 0.62, 0.014), "black", 0.012)
for row in range(5):
    x = 4.50 + row * 0.082
    for col in range(8):
        y = 0.51 + col * 0.068
        cube("laptop keycap", (x, y, 1.063), (0.054, 0.052, 0.010), "graphite", 0.004, segments=1)
# A separate inset touch surface gives the compact deck a clear, usable shape.
cube("laptop trackpad surround", (4.36, 0.75, 1.051), (0.145, 0.27, 0.010), "steel", 0.012)
cube("laptop trackpad", (4.352, 0.75, 1.057), (0.125, 0.245, 0.008), "black", 0.010)

# workshop detail side wall panels, shelves and hanging lamps
cube("schematic panel", (-5.80, 3.0, 2.55), (0.03, 2.4, 1.35), "black")
for y in [2.1, 2.6, 3.1, 3.6]:
    bar((-5.77, y, 2.35), (-5.77, y, 2.85), 0.012, "teal")
for z in [2.35, 2.6, 2.85]:
    bar((-5.77, 2.1, z), (-5.77, 3.8, z), 0.01, "teal")
for x in [-4.8, -2.4, 0, 2.4, 4.8]:
    pendant(x, 3.8)
pendant(-4.55, 0.27)
pendant(4.6, 0.76)
# side shelves, colored books and component drawers
for z in [2.2, 2.95, 3.7]:
    cube("shelf", (5.78, -2.2, z), (0.28, 3.5, 0.06), "wood")
for i in range(12):
    cube(
        "book",
        (5.6, -3.65 + i * 0.23, 2.55),
        (0.32, 0.16, 0.62),
        ["evergreen", "wood", "cream", "wall"][i % 4],
    )
for i in range(5):
    cube("parts box", (5.58, -3.5 + i * 0.58, 3.28), (0.35, 0.48, 0.42), "steel", 0.02)
    cube("parts label", (5.38, -3.5 + i * 0.58, 3.28), (0.015, 0.23, 0.08), "paper")
# Side-wall fabrication archive: a shallow pegboard and labeled component
# storage belong to the room perimeter, safely above the floor and clear of
# project screens. Muted metals keep the exhibits as the focal point.
cube("fabrication pegboard", (-5.805, -2.75, 2.55), (0.035, 2.5, 1.48), "wood")
for yy in [-3.80, -3.53, -3.26, -2.99, -2.72, -2.45, -2.18, -1.91, -1.64]:
    for zz in [2.05, 2.31, 2.57, 2.83, 3.09]:
        cyl("pegboard hole", (-5.78, yy, zz), 0.012, 0.008, "black", "X", 8)
# Clearly recognizable hand-tool silhouettes on the pegboard.
for yy, length in [(-3.50, 0.46), (-3.13, 0.58), (-2.74, 0.40)]:
    bar((-5.755, yy, 2.30), (-5.755, yy, 2.30 + length), 0.025, "steel")
    cube("tool grip", (-5.745, yy, 2.33), (0.04, 0.075, 0.20), "black", 0.008)
    cube("tool head", (-5.745, yy, 2.30 + length), (0.045, 0.16, 0.055), "steel", 0.01)
# A low shelf above the side desk displays a few material samples, not loose
# props on the walkable floor or in front of project controls.
cube("sample shelf", (5.75, 1.10, 2.62), (0.30, 2.0, 0.07), "woodlight")
for i, yy in enumerate([0.33, 0.70, 1.07, 1.44, 1.81]):
    cube("sample binder", (5.64, yy, 2.83), (0.22, 0.24, 0.38),
         ["blue", "cream", "evergreen", "wood", "steel"][i], 0.008)
    cube("sample binder label", (5.515, yy, 2.85), (0.009, 0.14, 0.055), "paper")
# Structural brackets and warm indirect strips add architectural depth.
for yy in [-3.7, -2.25, -0.8, 0.65, 2.1]:
    cube("shelf bracket", (5.77, yy, 2.48), (0.27, 0.045, 0.25), "steel")
for xx in [-4.14, 0.0, 4.14]:
    cube("ceiling light bounce", (xx, 4.94, 4.29), (1.1, 0.025, 0.035), "city_warm")
# exposed pipes and ceiling bars
for x in [-4.8, 0, 4.8]:
    bar((x, -5, 4.24), (x, 5.4, 4.24), 0.045, "steel")
for y in [-3, 0, 3]:
    bar((-5.8, y, 4.16), (5.8, y, 4.16), 0.035, "steel")
# glTF export uses Blender Z-up => glTF Y-up and Blender Y => glTF -Z
for name, loc, approach in [
    ("pico", (-3.91, 4.38, 1.24), (-3.53, 2.91, 2.37)),
    ("microgrid", (-1.5, 4.52, 1.70), (-1.5, 2.85, 1.70)),
    ("quality", (1.1, 4.1, 1.5), (1.16, 2.72, 1.68)),
    ("can", (3.65, 4.0, 1.4), (3.65, 2.25, 1.62)),
    ("aries", (-4.65, 0.65, 0.7), (-2.62, -0.95, 1.62)),
    ("trailhead", (4.7, 0.75, 1.35), (3.48, 0.75, 1.57)),
]:
    empty("Station_" + name, loc)
    empty("Approach_" + name, approach)
empty("Focus_pico", (-3.91, 4.39, 1.13))
empty("Focus_quality", (1.10, 4.13, 1.47))
empty("Focus_microgrid", (-1.50, 4.612, 1.68))
empty("Focus_can", (3.45, 4.035, 1.37))
empty("Focus_trailhead", (5.05, 0.75, 1.36))
# Overlay anchors sit just ahead of their quiet screen insets.
empty("Screen_quality", (0.82, 4.114, 1.49))
empty("Screen_microgrid", (-1.50, 4.612, 1.68))
empty("Screen_can", (3.45, 4.035, 1.37))
trailhead_screen = empty("Screen_trailhead", (5.05, 0.75, 1.36))
trailhead_screen.rotation_euler[2] = -math.pi / 2

bpy.context.view_layer.update()
apply_workshop_surface_materials(M, bpy.context.scene.objects, sky)
# Batch only within each independently animated pivot, preserving its parent
# transform and material boundaries. Never join across moving assemblies.
for pivot_name in ("AriesEarlyLower", "AriesEarlyUpper", "AriesRevisedLower", "AriesRevisedUpper", "AriesGameBall"):
    pivot = bpy.data.objects.get(pivot_name)
    if pivot is None:
        raise RuntimeError("Missing animated assembly: " + pivot_name)
    for material in M.values():
        parts = [o for o in pivot.children if o.type == "MESH" and o.data.materials and o.data.materials[0] == material]
        if not parts:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for part in parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        parts[0].name = pivot_name + "_" + material.name
        parts[0].select_set(False)

# merge mesh objects by material into one drawable each, preserving empties
def _parents(obj):
    while obj:
        yield obj
        obj = obj.parent

bpy.ops.object.select_all(action="DESELECT")
for material in M.values():
    objs = [
        o
        for o in bpy.context.scene.objects
        if o.type == "MESH"
        and o.name != "PicoSwitchLever"
        and not any(a.name.startswith("AriesIntake") or a.name == "AriesGameBall" for a in _parents(o))
        and len(o.data.materials)
        and o.data.materials[0] == material
    ]
    if not objs:
        continue
    if len(objs) > 1:
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
    objs[0].name = "Geometry_" + material.name
    objs[0].select_set(False)
bpy.ops.export_scene.gltf(
    filepath=str(out), export_format="GLB", export_yup=True, export_apply=True
)
print("Exported", out, out.stat().st_size)
