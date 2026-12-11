"""Small authored finishes for the walkable studio's central bench view."""

import math

import bpy


def _material(name, color, metallic=0.0, roughness=0.5, emission=0.0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return material


def add_workshop_room_finishes(cube, cyl, bar, materials):
    """Add a concise task light, bench inlay, and tactile samples/tools."""
    materials["finish_brass"] = _material("Bench inlay · satin brass", (0.52, 0.29, 0.105), 0.72, 0.28)
    materials["finish_graphite"] = _material("Bench insert · graphite", (0.018, 0.027, 0.031), 0.23, 0.36)
    materials["finish_ceramic"] = _material("Material sample · warm ceramic", (0.63, 0.46, 0.29), 0.08, 0.74)
    materials["finish_cool"] = _material("Material sample · anodized blue", (0.07, 0.19, 0.28), 0.48, 0.34)
    materials["finish_warm"] = _material("Task lamp · warm diffuser", (1.0, 0.46, 0.12), 0.0, 0.38, 2.1)

    materials["finish_rubber"] = _material("Aisle mat · textured rubber", (0.075, 0.083, 0.071), 0.0, 0.91)
    materials["finish_mat_edge"] = _material("Aisle mat · graphite edging", (0.095, 0.105, 0.089), 0.0, 0.84)

    # The shallow inlaid mat keeps the working aisle legible from the entry.
    # Its top remains below the rendered floor-travel marker.
    cube("rubber aisle mat", (-0.42, 2.86, 0.014), (7.32, 1.62, 0.006), "finish_rubber")
    for y in (2.08, 3.64):
        cube("mat binding", (-0.42, y, 0.017), (7.25, 0.023, 0.002), "finish_mat_edge")
    for x in (-4.05, 3.21):
        cube("mat binding", (x, 2.86, 0.017), (0.023, 1.58, 0.002), "finish_mat_edge")
    cube("recessed cabinet plinth", (0.0, 4.01, 0.049), (10.8, 0.16, 0.097), "finish_graphite")

    # Fine brass reveals run just inside the long front edge of the oak top.
    # They sit above the wood and outside the Pico mat and every route anchor.
    for x, length in [(-2.0, 6.95), (3.7, 3.68)]:
        cube("Brass worktop reveal", (x, 3.82, 1.043), (length, 0.012, 0.006), "finish_brass")
    cube("Graphite bench nosing", (0, 3.758, 0.974), (11.25, 0.026, 0.042), "finish_graphite", 0.009)
    # Short end-cap marks make the work zones feel deliberately fabricated.
    for x in [-2.64, -0.08, 2.42, 4.88]:
        cube("Work zone end mark", (x, 3.99, 1.047), (0.018, 0.18, 0.006), "finish_brass")

    # Compact articulated task lamp at the far-left end. Its complete envelope
    # stays left of the Pico work mat (which starts at x = -4.90) and clear
    # of the central aisle.
    base = (-5.37, 4.31, 1.066)
    cyl("Task lamp weighted foot", base, 0.12, 0.028, "black", verts=24)
    cyl("Task lamp brass collar", (-5.37, 4.31, 1.086), 0.064, 0.018, "finish_brass", verts=20)
    points = [(-5.37, 4.31, 1.10), (-5.42, 4.31, 1.42), (-5.10, 4.31, 1.72)]
    bar(points[0], points[1], 0.019, "finish_brass")
    bar(points[1], points[2], 0.016, "steel")
    for point in points[1:]:
        cyl("Task lamp hinge", point, 0.033, 0.032, "black", verts=16)
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.145, radius2=0.072, depth=0.105,
                                    location=(-5.10, 4.31, 1.68))
    shade = bpy.context.object
    shade.name = "Spun task lamp shade"
    shade.data.materials.append(materials["black"])
    shade.rotation_euler[1] = math.radians(-18)
    cyl("Task lamp diffuser", (-5.087, 4.31, 1.627), 0.132, 0.012, "finish_warm", verts=24)
    cyl("Task lamp shade rim", (-5.087, 4.31, 1.616), 0.144, 0.012, "finish_brass", verts=24)

    # Three labeled-by-material swatches and a precision driver rest on the
    # open right corner, away from screens, pickups and the central walk area.
    cube("Sample tray shadowline", (5.13, 4.20, 1.052), (0.94, 0.46, 0.018), "finish_graphite", 0.016)
    for x, material in [(4.82, "finish_ceramic"), (5.13, "finish_cool"), (5.44, "finish_brass")]:
        cube("Finish sample tile", (x, 4.20, 1.067), (0.24, 0.29, 0.018), material, 0.006)
        cube("Sample tile reveal", (x, 4.044, 1.068), (0.13, 0.008, 0.002), "cream")
    bar((4.74, 4.58, 1.085), (5.45, 4.58, 1.085), 0.012, "steel")
    cyl("Driver handle", (4.77, 4.58, 1.102), 0.026, 0.15, "red", axis="X", verts=16)
    bar((4.84, 4.58, 1.102), (5.40, 4.58, 1.102), 0.008, "steel")
