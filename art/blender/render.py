"""Render the procedural St. Bartholomäi model in Blender, headless.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        -P art/blender/render.py -- --mode check --out art/blender/out/check.png

Modes
  check    quick geometry check, 3/4 view
  poster   dusk hero still with glowing windows (no-WebGL fallback + social card)
  explode  exploded axonometric as a frame sequence: --frames 40 --out DIR
  model    white "Arbeitsmodell" still

Reads art/blender/church.json (scripts/export-model.mjs), which is built from
src/church/model.js, the same source the three.js scene uses.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {"mode": "check", "out": os.path.join(HERE, "out", "check.png"), "frames": 40,
            "samples": 64, "res": "1600x1000"}
    for i in range(0, len(a), 2):
        opts[a[i].lstrip("-")] = a[i + 1]
    opts["frames"] = int(opts["frames"])
    opts["samples"] = int(opts["samples"])
    w, h = opts["res"].split("x")
    opts["w"], opts["h"] = int(w), int(h)
    return opts


O = args()
DATA = json.load(open(os.path.join(HERE, "church.json")))

# three.js is Y-up, Blender Z-up: (x, y, z) -> (x, -z, y)
C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], dtype=np.float64)

CUBE_V = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)], dtype=np.float64)
CUBE_F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def cylinder(seg=18):
    v, f = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        v += [[.5 * math.cos(a), -.5, .5 * math.sin(a)], [.5 * math.cos(a), .5, .5 * math.sin(a)]]
    for i in range(seg):
        j = (i + 1) % seg
        f.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    f.append(tuple(2 * i for i in range(seg))[::-1])
    f.append(tuple(2 * i + 1 for i in range(seg)))
    return np.array(v), f


CYL_V, CYL_F = cylinder()


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_mesh(name, items, base_v, base_f, offset=None):
    """One mesh from many transformed unit pieces; per-piece shade in a color attribute."""
    n = len(items)
    if n == 0:
        return None
    mats = np.array([np.array(it["m"]).reshape(4, 4).T for it in items])  # three.js is column-major
    mats = C @ mats
    hv = np.c_[base_v, np.ones(len(base_v))]
    verts = np.einsum("nij,vj->nvi", mats, hv)[:, :, :3]
    if offset is not None:
        verts = verts + offset[:, None, :]
    verts = verts.reshape(-1, 3)
    nv = len(base_v)
    faces = [tuple(i * nv + k for k in f) for i in range(n) for f in base_f]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], faces)
    me.update()
    # per-face-corner shade + ruin flags
    attr = me.color_attributes.new("shade", "FLOAT_COLOR", "CORNER")
    loops_per_piece = sum(len(f) for f in base_f)
    shade = np.repeat([[it["c"], it.get("ruin", 0), 0, 1] for it in items], loops_per_piece, axis=0)
    attr.data.foreach_set("color", shade.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def principled(name, color, rough=0.8, ruin_color=None, vary=0.12, emission=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "shade"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
    # brightness variation per piece
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["To Min"].default_value = 1 - vary
    ramp.inputs["To Max"].default_value = 1 + vary
    nt.links.new(sep.outputs[0], ramp.inputs["Value"])
    base = nt.nodes.new("ShaderNodeRGB")
    base.outputs[0].default_value = (*color, 1)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(base.outputs[0], mix.inputs["A"])
    val2rgb = nt.nodes.new("ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(ramp.outputs[0], val2rgb.inputs[i])
    nt.links.new(val2rgb.outputs[0], mix.inputs["B"])
    col_out = mix.outputs["Result"]
    if ruin_color is not None:
        ruinmix = nt.nodes.new("ShaderNodeMix")
        ruinmix.data_type = "RGBA"
        nt.links.new(sep.outputs[1], ruinmix.inputs["Factor"])
        nt.links.new(col_out, ruinmix.inputs["A"])
        ruinmix.inputs["B"].default_value = (*ruin_color, 1)
        col_out = ruinmix.outputs["Result"]
    nt.links.new(col_out, bsdf.inputs["Base Color"])
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return m


def glass_material():
    m = bpy.data.materials.new("glass")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "shade"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].color = (0.05, 0.12, 0.55, 1)
    els[1].position = 1.0
    els[1].color = (0.75, 0.42, 0.06, 1)
    e = els.new(0.35); e.color = (0.55, 0.04, 0.05, 1)
    e = els.new(0.6); e.color = (0.08, 0.32, 0.6, 1)
    e = els.new(0.8); e.color = (0.12, 0.38, 0.12, 1)
    ramp.color_ramp.interpolation = "CONSTANT"
    nt.links.new(sep.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 2.4 if O["mode"] == "poster" else 0.35
    bsdf.inputs["Roughness"].default_value = 0.3
    return m


LOOK = {
    # sandstone, ruin blackened by fire and weather; terracotta roof; oak
    "real": dict(stone=(0.74, 0.68, 0.58), ruin=(0.33, 0.30, 0.27), tile=(0.42, 0.16, 0.08),
                 timber=(0.55, 0.36, 0.2)),
    # white card architectural model with basswood and a single terracotta accent
    "model": dict(stone=(0.86, 0.85, 0.82), ruin=(0.62, 0.6, 0.57), tile=(0.62, 0.27, 0.15),
                  timber=(0.78, 0.62, 0.42)),
}

# exploded layer offsets (metres, Blender Z) at full explosion
EXPLODE = {"fundament": 0, "mauer": 0, "turm": 0, "pfeiler": 0, "gewoelbe": 10, "dachstuhl": 22, "dach": 36, "turmhelm": 0, "glas": 0}


def build_scene(look, explode=0.0):
    L = LOOK[look]
    mats = {
        "stone": principled("stone", L["stone"], 0.85, ruin_color=L["ruin"] if look == "real" else None),
        "drum": principled("drum", L["stone"], 0.85, ruin_color=L["ruin"] if look == "real" else None),
        "tile": principled("tile", L["tile"], 0.7, vary=0.18),
        "timber": principled("timber", L["timber"], 0.75, vary=0.1),
        "glass": glass_material(),
    }
    obs = []
    for kind, items in DATA["kinds"].items():
        by_layer = {}
        for it in items:
            by_layer.setdefault(it["l"], []).append(it)
        for layer, group in by_layer.items():
            bv, bf = (CYL_V, CYL_F) if kind == "drum" else (CUBE_V, CUBE_F)
            off = None
            dz = EXPLODE.get(layer, 0) * explode
            if dz:
                off = np.tile([0, 0, dz], (len(group), 1))
            ob = build_mesh(f"{kind}_{layer}", group, bv, bf, off)
            ob.data.materials.append(mats[kind])
            obs.append(ob)
    return obs


def ground(color=(0.08, 0.09, 0.1), size=400):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    g = bpy.context.object
    m = bpy.data.materials.new("ground")
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = 0.95
    g.data.materials.append(m)
    return g


def camera(loc, target, lens=40, ortho=None):
    cam = bpy.data.cameras.new("cam")
    if ortho:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho
    cam.lens = lens
    ob = bpy.data.objects.new("cam", cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = ob
    return ob


def sun(rot, energy, color=(1, 0.93, 0.82), angle=0.03):
    s = bpy.data.lights.new("sun", "SUN")
    s.energy = energy
    s.color = color
    s.angle = angle
    ob = bpy.data.objects.new("sun", s)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = [math.radians(a) for a in rot]
    return ob


def world(color, strength):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength


def engine(samples):
    sc = bpy.context.scene
    try:
        sc.render.engine = "CYCLES"
    except TypeError as e:
        print("engine:", e)
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # CPU fallback
        print("gpu:", e)
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = O["w"], O["h"]
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast" if "AgX - Medium High Contrast" in [
        i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["look"].enum_items] else "None"


def save(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sc = bpy.context.scene
    sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    print("wrote", path)


def main():
    reset()
    mode = O["mode"]
    engine(O["samples"])
    if mode == "check":
        build_scene("real")
        ground()
        world((0.55, 0.62, 0.72), 0.6)
        sun((52, 0, 35), 4.0)
        camera((62, -70, 34), (0, 0, 9), lens=38)
        save(O["out"])
    elif mode == "poster":
        build_scene("real")
        ground((0.035, 0.04, 0.05))
        world((0.09, 0.11, 0.16), 0.55)
        sun((74, 0, -55), 1.6, color=(1.0, 0.72, 0.45))
        sun((30, 0, 140), 0.25, color=(0.55, 0.65, 1.0))
        # warm light inside so the stained glass reads from outside
        for x in (-12, 0, 12, 24):
            p = bpy.data.lights.new("in", "POINT")
            p.energy = 9000
            p.color = (1.0, 0.75, 0.45)
            p.shadow_soft_size = 3
            ob = bpy.data.objects.new("in", p)
            bpy.context.scene.collection.objects.link(ob)
            ob.location = (x, 0, 7)
        camera((74, -82, 14), (0, 0, 17), lens=35)
        save(O["out"])
    elif mode == "model":
        build_scene("model")
        ground((0.9, 0.9, 0.88))
        world((0.95, 0.95, 0.95), 0.9)
        sun((50, 0, 30), 3.2)
        camera((70, -70, 60), (2, 0, 10), ortho=88)
        save(O["out"])
    elif mode == "explode":
        out = O["out"]
        n = O["frames"]
        for f in range(n):
            t = f / (n - 1)
            ease = t * t * (3 - 2 * t)
            reset()
            engine(O["samples"])
            build_scene("model", explode=ease)
            g = ground((0.91, 0.91, 0.9))
            g.is_shadow_catcher = True
            bpy.context.scene.render.film_transparent = True
            world((0.96, 0.96, 0.96), 0.95)
            sun((48, 0, 32), 3.0, angle=0.08)
            camera((80, -80, 78), (1, 0, 29), ortho=float(O.get("ortho", 126)))
            if "only" in O and str(f) not in O["only"].split(","):
                continue
            save(os.path.join(out, f"{f:03d}.png"))


main()
