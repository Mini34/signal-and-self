"""Build the original walkable workshop with Blender and export its static GLB."""

import math
import random
from itertools import pairwise
from pathlib import Path

import bpy
from mathutils import Vector

random.seed(17)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
out = Path(__file__).resolve().parents[1] / "assets" / "models" / "workshop.glb"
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
    ("wood", (0.29, 0.15, 0.075)),
    ("woodlight", (0.42, 0.245, 0.12)),
    ("floor", (0.13, 0.115, 0.09)),
    ("floor_alt", (0.16, 0.135, 0.10)),
    ("floor_seam", (0.115, 0.105, 0.082)),
    ("floor_glint", (0.20, 0.16, 0.105)),
    ("steel", (0.16, 0.20, 0.18), 0.75, 0.32),
    ("black", (0.025, 0.035, 0.032), 0.3, 0.4),
    ("cream", (0.63, 0.65, 0.52)),
    ("pcb", (0.035, 0.30, 0.19)),
    ("teal", (0.045, 0.72, 0.57), 0.1, 0.35, 1.5),
    ("amber", (0.95, 0.49, 0.12), 0.1, 0.4, 2),
    ("sky", (0.12, 0.18, 0.25), 0, 0.7, 0.22),
    ("sky2", (0.19, 0.25, 0.30), 0, 0.7, 0.22),
    ("sky3", (0.29, 0.29, 0.30), 0, 0.7, 0.22),
    ("sky4", (0.40, 0.30, 0.29), 0, 0.7, 0.22),
    ("sunset", (0.50, 0.31, 0.25), 0, 0.7, 0.24),
    ("paper", (0.72, 0.68, 0.51)),
    ("red", (0.67, 0.18, 0.10)),
    ("blue", (0.12, 0.32, 0.49)),
    ("leaf", (0.16, 0.31, 0.12)),
]:
    M[args[0]] = mat(*args)


def cube(n, loc, scale, ma, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = n
    o.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(M[ma])
    if bevel:
        mod = o.modifiers.new("soft edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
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


# shell, floor planks and structure
cube("floor", (0, 0, -0.12), (12, 10.8, 0.24), "floor")
for i in range(20):
    x = i * 0.6 - 5.7
    cube(
        "floor plank",
        (x, 0, 0.002),
        (0.588, 10.6, 0.012),
        "floor_alt" if i % 3 == 0 else "floor",
    )
    cube("fine plank seam", (x + 0.294, 0, 0.01), (0.006, 10.6, 0.004), "floor_seam")
    for y in [-3.4 + ((i % 3) * 0.48), -0.5 + ((i % 3) * 0.48), 2.4 + ((i % 3) * 0.48)]:
        cube("plank end", (x, y, 0.011), (0.58, 0.006, 0.004), "floor_seam")
    if i % 3 == 0:
        cube("wood grain", (x - 0.16, 0, 0.012), (0.006, 10.4, 0.003), "floor_glint")
cube("back wall", (0, 5.52, 2.25), (12, 0.18, 4.5), "wall")
cube("left wall", (-5.92, 0, 2.25), (0.16, 11, 4.5), "evergreen")
cube("right wall", (5.92, 0, 2.25), (0.16, 11, 4.5), "evergreen")
# back industrial glazing above counter
# Bands form a restrained dusk gradient behind the window grid.
for z, ma in [
    (2.10, "sunset"),
    (2.43, "sky4"),
    (2.76, "sky3"),
    (3.09, "sky2"),
    (3.42, "sky"),
    (3.75, "sky"),
    (4.08, "sky"),
]:
    cube("dusk sky", (0, 5.405, z), (11.1, 0.035, 0.335), ma)
# Two offset, varied skyline layers; pinpoints suggest lit offices at a distance.
for layer in range(2):
    x = -5.47
    while x < 5.45:
        width = random.uniform(0.17, 0.42)
        h = random.uniform(0.18, 0.65) if layer == 0 else random.uniform(0.12, 0.40)
        cube(
            "distant tower",
            (x + width / 2, 5.36 - layer * 0.015, 2.10 + h / 2),
            (width, 0.02, h),
            "black" if layer else "steel",
        )
        if width > 0.23:
            for zz in [2.20, 2.32, 2.44, 2.56]:
                if zz < 2.10 + h and random.random() > 0.32:
                    for dx in [-0.055, 0.055]:
                        cube(
                            "office light",
                            (x + width / 2 + dx, 5.32 - layer * 0.015, zz),
                            (0.018, 0.01, 0.018),
                            "amber",
                        )
        x += width + random.uniform(0.025, 0.09)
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
for y in [3.89, 4.04, 4.23, 4.46, 4.72, 4.95]:
    cube("bench wood grain", (0, y, 1.047), (11.2, 0.008, 0.004), "wood")
# divisions on bench
for x in [-3.85, -1.35, 1.20, 3.65]:
    cube("cutting mat", (x, 4.34, 1.05), (2.05, 0.86, 0.02), "evergreen")
# pico board, components and wiring
cube("Pico board", (-4.0, 4.16, 1.10), (0.72, 0.36, 0.07), "pcb", 0.02)
for x in [-4.25, -4.05, -3.85, -3.65]:
    cube("chip", (x, 4.16, 1.145), (0.12, 0.14, 0.025), "black")
for i in range(9):
    x = -4.29 + i * 0.075
    cube("pin", (x, 3.99, 1.15), (0.022, 0.05, 0.025), "amber")
    cube("pin", (x, 4.33, 1.15), (0.022, 0.05, 0.025), "amber")
cube("breadboard", (-3.15, 4.22, 1.10), (0.60, 0.34, 0.06), "cream", 0.02)
for i in range(4):
    bar(
        (-3.9 + i * 0.1, 4.22, 1.16),
        (-3.35 + i * 0.1, 4.23, 1.22 + i * 0.03),
        0.012,
        ["red", "blue", "amber", "teal"][i],
    )
# microgrid display
cube("microgrid frame", (-1.5, 4.75, 1.68), (1.9, 0.13, 1.15), "black", 0.04)
cube("microgrid screen", (-1.5, 4.67, 1.68), (1.73, 0.015, 0.98), "evergreen")
for x in [-2.18, -1.65, -1.15, -0.8]:
    cube("grid node", (x, 4.65, 1.66), (0.10, 0.02, 0.10), "teal")
bar((-2.18, 4.64, 1.66), (-0.8, 4.64, 1.66), 0.012, "teal")
for x in [-1.95, -1.25]:
    bar((x, 4.64, 1.66), (x, 4.64, 1.98), 0.01, "teal")
    cube("grid node", (x, 4.63, 1.98), (0.08, 0.02, 0.08), "teal")
# scope with waveform
cube("oscilloscope", (1.10, 4.45, 1.47), (1.55, 0.55, 0.82), "cream", 0.05)
cube("scope screen", (0.82, 4.16, 1.49), (0.95, 0.02, 0.57), "black", 0.02)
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
cube("CAN display", (3.45, 4.075, 1.37), (1.04, 0.02, 0.35), "wall")
for i in range(8):
    cube(
        "CAN signal",
        (3.02 + i * 0.12, 4.05, 1.36 + (0.07 if i % 2 else -0.07)),
        (0.08, 0.02, 0.025),
        "amber",
    )
for z in [1.22, 1.43]:
    for x in [4.13, 4.31]:
        cyl("knob", (x, 4.04, z), 0.05, 0.06, "steel", "Y")
# Aries floor robot at left, against side
# Open, machined robot frame with visible rollers, bracing and wiring.
cube("robot undertray", (-4.65, 0.65, 0.31), (1.32, 1.20, 0.09), "black", 0.02)
for x in [-5.22, -4.08]:
    for z in [0.34, 0.64]:
        bar((x, 0.08, z), (x, 1.22, z), 0.035, "steel")
    for y in [0.08, 1.22]:
        bar((x, y, 0.32), (x, y, 0.67), 0.032, "steel")
for y in [0.08, 1.22]:
    for z in [0.34, 0.64]:
        bar((-5.22, y, z), (-4.08, y, z), 0.035, "steel")
    bar((-5.20, y, 0.35), (-4.10, y, 0.63), 0.018, "steel")
for x in [-5.32, -3.98]:
    for y in [0.12, 1.18]:
        cyl("wheel hub", (x, y, 0.27), 0.24, 0.20, "black", "X", 16)
        cyl(
            "wheel rim",
            (x + (0.105 if x < -4.65 else -0.105), y, 0.27),
            0.155,
            0.025,
            "steel",
            "X",
            16,
        )
        for j in range(8):
            angle = j * math.tau / 8
            roller = cyl(
                "green roller",
                (x, y + 0.205 * math.cos(angle), 0.27 + 0.205 * math.sin(angle)),
                0.048,
                0.23,
                "leaf",
                "X",
                10,
            )
            roller.rotation_euler[0] = 0.45
cube("robot raised deck", (-4.65, 0.65, 0.65), (0.88, 0.78, 0.06), "steel")
cube("robot electronics", (-4.65, 0.65, 0.72), (0.70, 0.55, 0.10), "pcb")
for x in [-4.9, -4.5]:
    bar((x, 0.3, 0.52), (x, 0.98, 0.77), 0.018, "amber")
    bar((x + 0.08, 0.27, 0.52), (x + 0.08, 0.97, 0.78), 0.012, "red")
for x in [-4.87, -4.60, -4.35]:
    cyl("robot component", (x, 0.65, 0.81), 0.065, 0.09, "black", verts=12)
cube("red number plate", (-4.65, -0.002, 0.52), (0.48, 0.025, 0.22), "red", 0.015)
# Abstract cream digit strokes read as a race-team plate without a texture.
for x in [-4.75, -4.58]:
    cube("number stroke", (x, -0.02, 0.52), (0.025, 0.008, 0.13), "cream")
cube("number crossbar", (-4.58, -0.02, 0.52), (0.12, 0.008, 0.025), "cream")
# right side desk and trailhead laptop, oriented toward aisle
cube("side desk", (4.9, 0.75, 0.91), (1.75, 2.8, 0.14), "woodlight", 0.025)
for x in [4.2, 5.6]:
    for y in [-0.45, 1.95]:
        cube("desk leg", (x, y, 0.45), (0.10, 0.10, 0.9), "steel")
cube("laptop base", (4.72, 0.75, 1.02), (0.9, 0.75, 0.05), "black", 0.025)
cube("laptop lid", (5.13, 0.75, 1.36), (0.07, 0.78, 0.7), "black", 0.02)
cube("laptop screen", (5.08, 0.75, 1.36), (0.012, 0.66, 0.57), "wall")
for z in [1.19, 1.34, 1.49]:
    cube("laptop UI", (5.065, 0.75, z), (0.012, 0.48, 0.025), "teal")
# workshop detail side wall panels, shelves and hanging lamps
cube("schematic panel", (-5.80, 3.0, 2.55), (0.03, 2.4, 1.35), "black")
for y in [2.1, 2.6, 3.1, 3.6]:
    bar((-5.77, y, 2.35), (-5.77, y, 2.85), 0.012, "teal")
for z in [2.35, 2.6, 2.85]:
    bar((-5.77, 2.1, z), (-5.77, 3.8, z), 0.01, "teal")
for x in [-4.8, -2.4, 0, 2.4, 4.8]:
    bar((x, 3.8, 4.4), (x, 3.8, 3.78), 0.025, "steel")
    cyl("pendant shade", (x, 3.8, 3.76), 0.25, 0.12, "black", verts=16)
    cyl("warm lamp", (x, 3.8, 3.68), 0.19, 0.025, "amber", verts=16)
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
# exposed pipes and ceiling bars
for x in [-4.8, 0, 4.8]:
    bar((x, -5, 4.35), (x, 5.4, 4.35), 0.045, "steel")
for y in [-3, 0, 3]:
    bar((-5.8, y, 4.34), (5.8, y, 4.34), 0.035, "steel")
# glTF export uses Blender Z-up => glTF Y-up and Blender Y => glTF -Z
for name, loc, approach in [
    ("pico", (-3.8, 4.15, 1.35), (-3.8, 2.45, 1.62)),
    ("microgrid", (-1.5, 4.52, 1.70), (-1.5, 2.65, 1.62)),
    ("quality", (1.1, 4.1, 1.5), (1.1, 2.4, 1.62)),
    ("can", (3.65, 4.0, 1.4), (3.65, 2.25, 1.62)),
    ("aries", (-4.65, 0.65, 0.7), (-2.45, 0.65, 1.62)),
    ("trailhead", (4.7, 0.75, 1.35), (3.0, 0.75, 1.62)),
]:
    empty("Station_" + name, loc)
    empty("Approach_" + name, approach)
# merge mesh objects by material into one drawable each, preserving empties
bpy.ops.object.select_all(action="DESELECT")
for material in M.values():
    objs = [
        o
        for o in bpy.context.scene.objects
        if o.type == "MESH"
        and len(o.data.materials)
        and o.data.materials[0] == material
    ]
    if not objs:
        continue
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
