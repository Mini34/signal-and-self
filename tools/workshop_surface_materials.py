"""Original, packed surface maps for the walkable workshop's glTF export.

Apply these after geometry is built and before objects are joined. UVs are
projected in world units so adjacent parts share a consistent texture scale.
"""

import math

import bpy
import numpy as np


# Texture periods in meters; wood's first axis runs across the grain.
_SURFACES = {
    "wood": ("wood", 2.4),
    "woodlight": ("wood", 2.4),
    "floor": ("floor", 2.4),
    "floor_alt": ("floor", 2.4),
    "wall": ("paint", 3.0),
    "evergreen": ("paint", 3.0),
    "steel": ("metal", 2.0),
    "finish_rubber": ("rubber", 1.2),
}


def _make_map(name, color, kind):
    """Create a periodic low-contrast color map in linear color space."""
    # A 512px packed map keeps the long oak grain legible in a close three-
    # quarter bench view without materially inflating the self-contained GLB.
    size = 512
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    if kind in {"wood", "floor"}:
        # Continuous, slightly meandering grain: variation runs predominantly
        # across the board, with long fibers instead of monochrome speckles.
        drift = 0.006 * np.sin(math.tau * y) + 0.002 * np.sin(math.tau * (3 * y + x))
        fibers = x + drift
        phases = np.random.default_rng(49).uniform(0, math.tau, 9)
        value = np.ones_like(x)
        for frequency, weight, phase in zip(
            (5, 11, 19, 31, 47, 73, 121, 173, 239),
            (0.039, 0.028, 0.022, 0.016, 0.010, 0.008, 0.0048, 0.0034, 0.0024),
            phases
        ):
            value += weight * np.sin(math.tau * frequency * fibers + phase)
    elif kind == "rubber":
        value = 0.97 + 0.034 * np.sin(math.tau * 73 * x) * np.sin(math.tau * 61 * y)
        value += 0.021 * np.sin(math.tau * (17 * x + 31 * y))
    elif kind == "paint":
        value = (
            1.0 + 0.018 * np.sin(math.tau * (11 * x + 7 * y))
            + 0.012 * np.sin(math.tau * (19 * x - 13 * y + 0.2))
            + 0.009 * np.sin(math.tau * (37 * x + 29 * y + 0.6))
        )
    else:
        value = (
            1.0 + 0.018 * np.sin(math.tau * (31 * x + y))
            + 0.009 * np.sin(math.tau * (53 * x - 2 * y + 0.4))
        )
    return _pack_map("Workshop surface " + name, value[:, :, None] * np.array(color[:3]))


def _pack_map(name, color):
    """Pack a linear-light RGB array as an sRGB texture inside the GLB."""
    height, width, channels = color.shape
    rgba = np.ones((height, width, 4), dtype=np.float32)
    color = np.clip(color, 0, 1)
    rgba[:, :, :channels] = np.where(
        color <= 0.0031308, 12.92 * color, 1.055 * color ** (1 / 2.4) - 0.055
    )
    image = bpy.data.images.new(name, width=width, height=height, alpha=False)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.file_format = "PNG"
    image.pack()
    return image


def _window_map():
    y, x = np.mgrid[0:240, 0:960].astype(np.float32)
    x /= 959
    y /= 239
    sky = np.array([0.025, 0.065, 0.145])
    horizon = np.array([0.48, 0.24, 0.18])
    mix = np.exp(-((y - 0.26) / 0.26) ** 2)
    color = sky + mix[:, :, None] * (horizon - sky)
    glow = np.exp(-((x - 0.57) / 0.16) ** 2 - ((y - 0.31) / 0.23) ** 2)
    color += glow[:, :, None] * np.array([0.31, 0.13, 0.025])
    # Two soft cloud ribbons, shaped across the full window rather than per pane.
    for offset, thickness, power in [(0.48, 0.024, 0.25), (0.60, 0.038, 0.18)]:
        height = offset + 0.034 * np.sin(7 * x) + 0.009 * np.sin(21 * x)
        ribbon = np.exp(-((y - height) / thickness) ** 2)
        color *= 1 - ribbon[:, :, None] * power
    return _pack_map("Workshop sunset", color)


def _project_uv(obj, kind, period):
    mesh = obj.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
    uv.active_render = True
    matrix = obj.matrix_world
    normal_matrix = matrix.to_3x3().inverted().transposed()
    grain_phase = ((0.419 * obj.location.x + 0.237 * obj.location.y) % 1
                   if kind == "floor" else 0)
    for polygon in mesh.polygons:
        n = normal_matrix @ polygon.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        for loop_index in polygon.loop_indices:
            point = matrix @ mesh.vertices[mesh.loops[loop_index].vertex_index].co
            if kind == "sky":
                uv.data[loop_index].uv = (0.5 + (point.x - obj.location.x) / obj.dimensions.x,
                                          0.5 + (point.z - obj.location.z) / obj.dimensions.z)
                continue
            if axis == 2:
                # The rear worktop is long in X; the side desk and floors run in Y.
                runs_in_y = kind == "floor" or obj.dimensions.y > obj.dimensions.x
                u, v = (point.x, point.y) if runs_in_y else (point.y, point.x)
            elif axis == 1:
                u, v = (point.z, point.x) if kind == "wood" else (point.x, point.z)
            else:
                u, v = (point.z, point.y) if kind == "wood" else (point.y, point.z)
            uv.data[loop_index].uv = (u / period + grain_phase, v / period)


def apply_workshop_surface_materials(materials, objects, sky):
    """Apply maps to supported named materials and world-project their meshes."""
    for name, (kind, period) in _SURFACES.items():
        material = materials.get(name)
        if material is None or not material.use_nodes:
            continue
        nodes = material.node_tree.nodes
        principled = nodes.get("Principled BSDF")
        if principled is None:
            continue
        # Reusing original material colors preserves the authored palette.
        color = tuple(principled.inputs["Base Color"].default_value)
        image = _make_map(name, color, kind)
        tex = nodes.new("ShaderNodeTexImage")
        tex.name = "Workshop surface map"
        tex.image = image
        tex.extension = "REPEAT"
        material.node_tree.links.new(tex.outputs["Color"], principled.inputs["Base Color"])
        for obj in objects:
            if obj.type == "MESH" and material in obj.data.materials[:]:
                _project_uv(obj, kind, period)

    material = materials["sky"]
    nodes = material.node_tree.nodes
    principled = nodes.get("Principled BSDF")
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = _window_map()
    texture.extension = "EXTEND"
    for input_name in ("Base Color", "Emission Color"):
        material.node_tree.links.new(texture.outputs["Color"], principled.inputs[input_name])
    _project_uv(sky, "sky", 1)
