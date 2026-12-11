"""Render a studio still from the workshop's photo-informed Pico exhibit."""

import argparse
import math
import sys
from pathlib import Path
from tempfile import mkdtemp

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from workshop_pico_exhibit import build_pico_exhibit


MATERIALS = {}
MATERIAL_SETTINGS = {
    "pico_mat": ((0.095, 0.24, 0.29), 0.76, 0),
    "cream": ((0.74, 0.74, 0.67), 0.62, 0),
    "steel": ((0.39, 0.44, 0.45), 0.27, 0.72),
    "red": ((0.62, 0.035, 0.025), 0.4, 0),
    "blue": ((0.035, 0.17, 0.46), 0.42, 0),
    "black": ((0.012, 0.017, 0.022), 0.42, 0),
    "pcb": ((0.025, 0.19, 0.105), 0.46, 0.08),
    "pico_copper": ((0.67, 0.42, 0.12), 0.29, 0.65),
    "screen": ((0.002, 0.006, 0.009), 0.8, 0),
    "pico_pixels": ((0.025, 0.65, 1), 0.3, 0),
    "pico_violet": ((0.25, 0.07, 0.38), 0.42, 0),
    "leaf": ((0.07, 0.34, 0.13), 0.42, 0),
    "pico_orange": ((0.95, 0.23, 0.035), 0.42, 0),
    "paper": ((0.81, 0.78, 0.65), 0.48, 0),
    "aries_gold": ((0.65, 0.35, 0.06), 0.28, 0.7),
}


def material(name, color, roughness, metallic=0, emission=0):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_nodes = True
    shader = result.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if emission:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return result


def cube(name, loc, scale, material_key, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(MATERIALS[material_key])
    if bevel:
        modifier = obj.modifiers.new("Machined soft edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def cylinder(name, loc, radius, depth, material_key, axis="Z", verts=24):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=loc,
    )
    obj = bpy.context.object
    obj.name = name
    if axis == "X":
        obj.rotation_euler[1] = math.pi / 2
    obj.data.materials.append(MATERIALS[material_key])
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def bar(start, end, radius, material_key):
    start, end = Vector(start), Vector(end)
    direction = end - start
    obj = cylinder("wire segment", (start + end) / 2, radius, direction.length, material_key)
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    return obj


def empty(name, loc):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    return obj


def aim(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def area(name, loc, power, color, size):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = power
    light.color = color
    light.shape = "DISK"
    light.size = size
    obj = bpy.data.objects.new(name, light)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    aim(obj, (-4, 4.3, 1))


def studio_floor():
    surface = material("charcoal work surface", (0.024, 0.036, 0.038), 0.82)
    tree = surface.node_tree
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 220
    noise.inputs["Detail"].default_value = 2
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.008
    tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], tree.nodes["Principled BSDF"].inputs["Normal"])
    bpy.ops.mesh.primitive_plane_add(size=200, location=(-3.9, 4.4, 1.036))
    bpy.context.object.data.materials.append(surface)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="PNG output path")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    output = args.output
    if output is None:
        staging = Path(__file__).resolve().parents[1] / ".build/workshop-blender"
        staging.mkdir(parents=True, exist_ok=True)
        output = Path(mkdtemp(prefix="pico-opening-", dir=staging)) / "studio.png"
    output.parent.mkdir(parents=True, exist_ok=True)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for name, values in MATERIAL_SETTINGS.items():
        MATERIALS[name] = material(name, *values, emission=4 if name == "pico_pixels" else 0)
    build_pico_exhibit(cube, cylinder, bar, empty, MATERIALS)
    studio_floor()

    area("warm directional key", (-5.4, 2.5, 5.4), 100, (1, 0.79, 0.60), 3.0)
    area("cool edge", (-2, 5.6, 3.2), 65, (0.47, 0.72, 1), 2.4)
    area("soft fill", (-5.8, 5, 3.4), 25, (0.72, 0.9, 1), 2.8)

    scene = bpy.context.scene
    world = bpy.data.worlds.new("studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.09, 0.13, 0.14, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.08
    scene.world = world

    bpy.ops.object.camera_add(location=(-5.7, 1.3, 4.4))
    camera = bpy.context.object
    aim(camera, (-3.9, 4.37, 1.11))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 2.8
    scene.camera = camera

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1800
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(output.resolve())
    bpy.context.view_layer.update()
    screen = world_to_camera_view(scene, camera, Vector((-3.39, 4.01, 1.129)))
    print("OLED anchor", screen.x, 1 - screen.y, flush=True)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
