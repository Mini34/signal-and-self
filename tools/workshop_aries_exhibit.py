"""A photo-informed, original approximation of the Aries robot exhibit."""

import math

import bpy
from mathutils import Vector


def build_aries_exhibit(cube, cyl, bar, materials):
    """Build a compact open-frame robot, with its numbered side facing the aisle."""
    alloy = "aries_alloy"
    gold = "aries_gold"
    elastic = "aries_elastic"

    def beam(name, a, b, width, depth, material=alloy):
        a, b = Vector(a), Vector(b)
        obj = cube(name, (a + b) / 2, (width, depth, (b - a).length), material)
        obj.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
        return obj

    # Open perimeter members leave the mechanisms visible from the aisle.
    for x in (-5.30, -4.00):
        points = [(x, 0.00, 0.20), (x, 0.12, 0.95),
                  (x, 0.25, 1.08), (x, 1.23, 1.08),
                  (x, 1.34, 0.97), (x, 1.38, 0.25),
                  (x, 1.22, 0.08), (x, 0.18, 0.08)]
        for a, b in zip(points, points[1:] + points[:1]):
            beam("Aries alloy frame outline", a, b, 0.065, 0.065)
        for a, b in [((x, .15, .32), (x, .42, 1.04)),
                     ((x, .42, 1.04), (x, .71, .55)),
                     ((x, .71, .55), (x, .98, 1.04)),
                     ((x, .98, 1.04), (x, 1.32, .33)),
                     ((x, .15, .32), (x, 1.32, .32))]:
            beam("Aries open frame brace", a, b, .045, .045)
        # Fasteners reinforce the machined-plate character without filling the openings.
        for y, z in ((.16, .24), (.20, .92), (.30, 1.08), (.62, 1.08),
                     (.98, 1.08), (1.27, .94), (1.30, .26), (.75, .12)):
            cyl("Aries frame fastener", (x + .036, y, z), .013, .012, "black", axis="X", verts=8)

    # Cross-members define an open chassis and its raised mechanism.
    for y, z in ((.20, .15), (1.20, .15), (.25, .90), (1.20, .90)):
        beam("Aries cross member", (-5.30, y, z), (-4.00, y, z), .045, .045)
    for x in (-5.08, -4.22):
        beam("Aries lower rail", (x, .17, .17), (x, 1.25, .17), .07, .07, "black")

    # Mecanum wheels: black angled rollers on four individual gold hubs.
    for x, outward in ((-5.30, -1), (-4.00, 1)):
        for y in (.21, 1.17):
            z = .20
            cyl("Aries wheel hub", (x, y, z), .17, .095, gold, axis="X", verts=16)
            cyl("Aries hub center", (x + outward * .055, y, z), .055, .025, "black", axis="X", verts=12)
            for i in range(8):
                angle = math.tau * i / 8
                cy, cz = y + .14 * math.cos(angle), z + .14 * math.sin(angle)
                # Roller axes alternate across the two sides, like a mecanum drive.
                axis = Vector((.075, outward * -.042 * math.sin(angle), outward * .042 * math.cos(angle)))
                center = Vector((x, cy, cz))
                bar(center - axis, center + axis, .037, "black").name = "Aries angled wheel roller"

    # Put the number plate on the aisle side and export the lettering as a mesh.
    cube("Aries red team plate", (-3.955, .78, .60), (.032, .68, .25), "red", .006)
    font = bpy.data.curves.new("Aries number lettering", "FONT")
    font.body = "18444"
    font.align_x = "CENTER"
    font.align_y = "CENTER"
    font.size = .178
    font.extrude = .001
    label = bpy.data.objects.new("Aries team number 18444", font)
    bpy.context.collection.objects.link(label)
    label.location = (-3.936, .78, .60)
    label.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    font.materials.append(materials["cream"])
    bpy.ops.object.select_all(action="DESELECT")
    label.select_set(True)
    bpy.context.view_layer.objects.active = label
    bpy.ops.object.convert(target="MESH")

    # Interchangeable roller studies share the same physical axes. Their named
    # pivot empties let the runtime switch designs and spin each assembly.
    def node(name, loc, parent=None):
        obj = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(obj)
        obj.location = loc
        if parent:
            obj.parent = parent
        return obj

    def attach(obj, parent):
        # Primitive helpers set rotation immediately before this call. Force
        # evaluation so matrix_world includes those authored rotations.
        bpy.context.view_layer.update()
        world = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_world = world
        return obj

    for variant in ("Early", "Revised"):
        group = node("AriesIntake" + variant, (0, 0, 0))
        for label, y, z in (("Lower", .24, .52), ("Upper", .48, .88)):
            pivot = node("Aries" + variant + label, (-4.65, y, z), group)
            for x in (-4.98, -4.32):
                # Rubber wheel face, thin radial metal spokes and green hub.
                width = .045 if variant == "Early" else .085
                radius = .106 if variant == "Early" else .125
                for xx in (x - width / 2, x + width / 2):
                    bpy.ops.mesh.primitive_torus_add(major_segments=20, minor_segments=8, location=(xx, y, z), major_radius=radius - .012, minor_radius=.012)
                    rim = bpy.context.object
                    rim.name = "Aries " + variant + " rubber rim"
                    rim.rotation_euler[1] = math.pi / 2
                    rim.data.materials.append(materials["black"])
                    attach(rim, pivot)
                attach(cyl("Aries " + variant + " green hub", (x, y, z), .035, width + .02, "leaf", axis="X", verts=12), pivot)
                for i in range(6):
                    t = math.tau * i / 6
                    for xx in (x - width / 2, x + width / 2):
                        spoke = bar((xx, y, z), (xx, y + radius * .9 * math.cos(t), z + radius * .9 * math.sin(t)), .013 if variant == "Early" else .006, alloy)
                        spoke.name = "Aries " + variant + " wheel spoke"
                        attach(spoke, pivot)
            for i in range(8):
                theta = math.tau * i / 8
                y0, z0 = y + .10 * math.cos(theta), z + .10 * math.sin(theta)
                y1, z1 = y + .10 * math.cos(theta + math.pi / 2), z + .10 * math.sin(theta + math.pi / 2)
                attach(bar((-4.98, y0, z0), (-4.32, y1, z1), .007, elastic), pivot)
            attach(beam("Aries intake axle", (-5.05, y, z), (-4.25, y, z), .025, .025, "steel"), pivot)

    # A small open shell makes the perforations actual holes, not painted dots.
    ball = node("AriesGameBall", (-4.65, -.23, .122))
    radius, rings, segments = .105, 18, 36
    verts = []
    for j in range(rings + 1):
        phi = math.pi * j / rings
        for i in range(segments):
            theta = math.tau * i / segments
            verts.append((radius * math.sin(phi) * math.cos(theta), radius * math.sin(phi) * math.sin(theta), radius * math.cos(phi)))
    faces = []
    for j in range(rings):
        for i in range(segments):
            # Repeating staggered rectangular apertures on the spherical shell.
            hole = 2 <= j <= 15 and j % 4 in (1, 2) and (i + (3 if (j // 4) % 2 else 0)) % 9 in (3, 4)
            if not hole:
                faces.append((j*segments+i, j*segments+(i+1)%segments, (j+1)*segments+(i+1)%segments, (j+1)*segments+i))
    mesh = bpy.data.meshes.new("Aries perforated ball shell")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    shell = bpy.data.objects.new("Aries purple perforated shell", mesh)
    bpy.context.collection.objects.link(shell)
    shell.parent = ball
    shell.data.materials.append(materials["pico_violet"])
    for poly in mesh.polygons:
        poly.use_smooth = True
    # Empty route markers remain in world coordinates for use by the runtime.
    for name, loc in {
        "AriesFeed": (-4.65, -.23, .122),
        "AriesCatch": (-4.65, .18, .35),
        "AriesRampEntry": (-4.65, .38, .38),
        "AriesRampExit": (-4.65, .75, .51),
        "AriesCarry0": (-4.65, 1.07, .60),
        "AriesCarry1": (-4.65, .85, .55),
        "AriesCarry2": (-4.65, .63, .47),
    }.items():
        node(name, loc)

    # The inclined feed ramp is flanked by rails, with small drivetrain details.
    ramp = cube("Aries inclined aluminum ramp", (-4.65, .73, .35), (.52, .83, .035), alloy)
    ramp.rotation_euler[0] = .37
    for x in (-4.93, -4.37):
        beam("Aries ramp guide", (x, .34, .20), (x, 1.11, .50), .035, .035)
    for x in (-5.08, -4.22):
        cyl("Aries drive gear", (x, .94, .34), .105, .045, gold, axis="X", verts=16)
        cyl("Aries drive gear center", (x + .025, .94, .34), .033, .018, "black", axis="X")
    for i, material in enumerate(("red", "blue", "black")):
        bar((-5.02 + i * .025, .58, .20), (-4.85 + i * .025, .99, .42), .009, material).name = "Aries wiring"
