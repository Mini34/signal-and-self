"""Photograph-informed, stylised Pico breadboard exhibit for the workshop."""

import math
from itertools import pairwise

import bpy


def build_pico_exhibit(cube, cyl, bar, empty, materials):
    """Place the exhibit on the rear bench; coordinates are in room space."""
    cube("Pico blue silicone mat", (-3.91, 4.39, 1.057), (1.98, 1.10, 0.025), "pico_mat", 0.018)
    # A long breadboard, with the contact apertures batched into one mesh.
    cube("Pico breadboard", (-3.98, 4.25, 1.095), (1.42, 0.48, 0.065), "cream", 0.014)
    cube("breadboard centre channel", (-3.98, 4.25, 1.129), (1.37, 0.025, 0.003), "steel")
    for y, colour in [(4.047, "red"), (4.065, "blue"), (4.435, "red"), (4.453, "blue")]:
        cube("breadboard power rail stripe", (-3.98, y, 1.129), (1.35, 0.003, 0.002), colour)
    vertices, faces = [], []
    for i in range(56):
        x = -4.66 + i * 0.0247
        for y in [4.081, 4.096, 4.116, 4.136, 4.156, 4.176, 4.196, 4.304, 4.324, 4.344, 4.364, 4.384, 4.404, 4.419]:
            j = len(vertices)
            vertices.extend([(x-.004, y-.004, 1.1298), (x+.004, y-.004, 1.1298),
                             (x+.004, y+.004, 1.1298), (x-.004, y+.004, 1.1298)])
            faces.append((j, j+1, j+2, j+3))
    mesh = bpy.data.meshes.new("breadboard socket mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("breadboard socket apertures", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(materials["black"])

    # Controller lies behind the left side; metal USB connector and pin headers.
    cube("Pico 2 W controller", (-4.49, 4.72, 1.09), (0.18, 0.39, 0.035), "pcb", 0.008)
    cube("Pico wireless shield", (-4.49, 4.69, 1.113), (0.115, 0.12, 0.012), "steel")
    cube("Pico processor", (-4.49, 4.80, 1.115), (0.07, 0.07, 0.014), "black")
    cube("Pico USB connector", (-4.49, 4.533, 1.115), (0.08, 0.055, 0.027), "steel")
    for x in [-4.565, -4.415]:
        for i in range(10):
            cube("Pico header pin", (x, 4.56+i*.035, 1.116), (.012, .012, .009), "pico_copper")
    empty("PicoPart_controller", (-4.49, 4.72, 1.15))

    # INA219 breakout and its terminal block at the breadboard's right end.
    cube("INA219 sensor PCB", (-3.41, 4.32, 1.153), (.18, .17, .018), "blue", .005)
    cube("INA219 terminal block", (-3.365, 4.32, 1.176), (.065, .13, .036), "black", .004)
    cube("INA219 sensor IC", (-3.445, 4.32, 1.166), (.045, .045, .009), "black")
    for y in [4.28, 4.36]:
        cyl("terminal screw", (-3.365, y, 1.196), .012, .004, "steel", verts=8)
    empty("PicoPart_sensor", (-3.41, 4.32, 1.215))

    # Display sits forward of the board, face upward like the photographed module.
    cube("OLED blue PCB", (-3.39, 4.02, 1.105), (.24, .19, .022), "blue", .006)
    cube("OLED black bezel", (-3.39, 4.01, 1.121), (.19, .14, .012), "black", .004)
    cube("OLED display face", (-3.39, 4.01, 1.129), (.15, .10, .004), "screen")
    trace = [(-3.451 + i * .010, 3.976 + .052 * (1 - math.exp(-i / 3)), 1.134)
             for i in range(13)]
    for start, end in pairwise(trace):
        bar(start, end, .0028, "pico_pixels").name = "OLED illustrative RC trace"
    for x in [-3.47, -3.42, -3.37, -3.32]:
        cube("OLED header", (x, 4.105, 1.13), (.016, .017, .012), "pico_copper")
    empty("PicoPart_display", (-3.39, 4.01, 1.16))
    # Local XY is the face of the display. The glTF axis conversion turns its
    # normal upward and its local top toward the back of the workshop.
    screen_anchor = empty("Screen_pico", (-3.39, 4.01, 1.137))
    screen_anchor.rotation_euler.x = -math.pi / 2

    # Capacitor and small RC parts, keeping their topology illustrative.
    cyl("1000 uF capacitor", (-4.48, 4.35, 1.19), .032, .12, "black", verts=12)
    cyl("capacitor silver top", (-4.48, 4.35, 1.251), .029, .003, "steel", verts=12)
    for x, y in [(-4.40, 4.19), (-4.28, 4.29), (-4.52, 4.14)]:
        bar((x-.035, y, 1.143), (x+.035, y, 1.143), .006, "steel")
        cyl("RC resistor body", (x, y, 1.143), .012, .045, "blue", axis="X", verts=8)
        for dx in [-.012, .002, .012]:
            cyl("resistor colour band", (x+dx, y, 1.143), .0125, .004, "pico_copper", axis="X", verts=8)
    empty("PicoPart_rc", (-4.43, 4.27, 1.27))

    cube("manual switch PCB", (-3.33, 4.76, 1.09), (.37, .12, .024), "pcb", .015)
    cube("manual slide switch", (-3.33, 4.76, 1.115), (.10, .065, .035), "black", .005)
    cube("PicoSwitchLever", (-3.315, 4.76, 1.14), (.027, .027, .025), "steel")
    for x in [-3.47, -3.19]:
        cyl("switch contact", (x, 4.76, 1.11), .019, .012, "pico_copper", verts=10)
    empty("PicoPart_switch", (-3.33, 4.76, 1.17))

    # Gold finned load at the right edge of the mat.
    cube("gold load resistor", (-3.04, 4.48, 1.10), (.13, .33, .065), "aries_gold", .008)
    for x in [-3.085, -3.055, -3.025, -2.995]:
        cube("load resistor fin", (x, 4.48, 1.14), (.009, .30, .024), "pico_copper")

    # Bezier tubes follow a few visible wire runs; ends are anchored to parts.
    def wire(name, points, material):
        curve = bpy.data.curves.new(name, "CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 8
        curve.bevel_depth = .006
        curve.bevel_resolution = 2
        spline = curve.splines.new("BEZIER")
        spline.bezier_points.add(len(points)-1)
        for point, coord in zip(spline.bezier_points, points):
            point.co = coord
            point.handle_left_type = "AUTO"
            point.handle_right_type = "AUTO"
        ob = bpy.data.objects.new(name, curve)
        bpy.context.collection.objects.link(ob)
        ob.data.materials.append(materials[material])
        return ob

    wires = [
        ("red", [(-4.42,4.68,1.13),(-4.20,4.59,1.34),(-4.27,4.20,1.15)]),
        ("pico_violet", [(-4.42,4.74,1.13),(-4.08,4.66,1.31),(-3.49,4.35,1.17)]),
        ("leaf", [(-4.42,4.78,1.13),(-4.06,4.58,1.26),(-4.22,4.18,1.15)]),
        ("pico_orange", [(-4.55,4.63,1.13),(-4.68,4.48,1.30),(-4.49,4.16,1.15)]),
        ("blue", [(-4.42,4.81,1.13),(-4.09,4.68,1.25),(-3.46,4.33,1.17)]),
        ("paper", [(-4.42,4.85,1.13),(-3.95,4.67,1.23),(-3.45,4.36,1.17)]),
        ("pico_orange", [(-3.46,4.30,1.17),(-3.58,4.14,1.28),(-3.47,4.105,1.14)]),
        ("pico_violet", [(-3.43,4.28,1.17),(-3.52,4.12,1.32),(-3.42,4.105,1.14)]),
        ("leaf", [(-3.40,4.28,1.17),(-3.58,4.02,1.23),(-3.37,4.105,1.14)]),
        ("red", [(-3.35,4.37,1.18),(-3.18,4.49,1.22),(-3.19,4.76,1.12)]),
        ("black", [(-3.47,4.76,1.12),(-3.73,4.71,1.22),(-4.42,4.86,1.13)]),
    ]
    jumpers = [wire(f"Pico jumper {i:02}", points, colour) for i, (colour, points) in enumerate(wires)]
    bpy.ops.object.select_all(action="DESELECT")
    for jumper in jumpers:
        jumper.select_set(True)
    bpy.context.view_layer.objects.active = jumpers[0]
    bpy.ops.object.convert(target="MESH")
