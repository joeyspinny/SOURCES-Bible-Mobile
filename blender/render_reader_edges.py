#!/usr/bin/env python3
"""Render photorealistic Blender 4.0.2 Cycles UI assets for FloatingScrollReader.

Outputs transparent RGBA PNGs + Cycles-lit calfskin vellum JPG into
`<project>/public/images/scroll-ui/` using the EXACT same PBR materials
(`ParchmentMaterial`, `WoodMaterial`, `AntiqueBrassMaterial`) and museum studio
lighting as Book Selection Mode's `.glb` scrolls:
  - roller_left.png       (5.5-turn 3D Archimedean spiral left roller cylinder)
  - roller_right.png      (5.5-turn 3D Archimedean spiral right roller cylinder)
  - finial_top.png        (2x retina olivewood & 18-fluted antique brass top finial)
  - finial_bottom.png     (2x retina olivewood & 18-fluted antique brass bottom finial)
  - spiral_cap.png        (top-down 3D coiled parchment spiral + olivewood dowel core)
  - parchment_vellum.jpg  (Cycles-lit calfskin vellum backing tuned for ink contrast)
  - deckle_top.png        (tileable 3D torn deckled top parchment border strip)
  - deckle_bottom.png     (tileable 3D torn deckled bottom parchment border strip)
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
OUT_DIR = PROJECT_ROOT / "public" / "images" / "scroll-ui"

if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from model_scroll_classic import build_classic_umbilicus
from scroll_common import (
    _link_mesh_object,
    build_archimedean_scroll_mesh,
    build_pbr_materials,
    build_wooden_spindle,
    reset_scene,
    set_smooth_shading,
)


# ---------------------------------------------------------------------------
# Shared Cycles & Museum Studio Lighting Helpers
# ---------------------------------------------------------------------------

def setup_cycles_render(
    scene: bpy.types.Scene,
    filepath: Path,
    resolution: tuple[int, int],
    samples: int = 48,
    *,
    transparent: bool = True,
    file_format: str = "PNG",
    jpeg_quality: int = 90,
) -> None:
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    # Enable OpenImageDenoise when compiled into this Blender 4.0.2 build
    try:
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        scene.cycles.use_denoising = False

    scene.render.film_transparent = transparent
    scene.render.resolution_x = resolution[0]
    scene.render.resolution_y = resolution[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = file_format
    if file_format == "PNG":
        scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
        scene.render.image_settings.color_depth = "8"
        scene.render.image_settings.compression = 15
    elif file_format == "JPEG":
        scene.render.image_settings.color_mode = "RGB"
        scene.render.image_settings.quality = jpeg_quality
    scene.render.filepath = str(filepath)

    # Dark cosmic ambient fill matching CosmicBibleScene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("MuseumCosmosWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs["Color"].default_value = (0.025, 0.032, 0.056, 1.0)
        bg.inputs["Strength"].default_value = 0.95


def add_area_light(
    scene: bpy.types.Scene,
    name: str,
    location: tuple[float, float, float],
    target: tuple[float, float, float],
    energy: float,
    color: tuple[float, float, float],
    size: float,
) -> bpy.types.Object:
    ldata = bpy.data.lights.new(name=name, type="AREA")
    ldata.energy = energy
    ldata.color = color
    ldata.size = size
    lobj = bpy.data.objects.new(name=name, object_data=ldata)
    scene.collection.objects.link(lobj)
    loc_v = Vector(location)
    tgt_v = Vector(target)
    lobj.location = loc_v
    lobj.rotation_euler = (tgt_v - loc_v).normalized().to_track_quat("-Z", "Y").to_euler()
    return lobj


def setup_museum_studio_lights(
    scene: bpy.types.Scene,
    target: tuple[float, float, float] = (0.0, 0.0, 0.0),
    scale: float = 1.0,
    key_mult: float = 1.0,
) -> None:
    """Warm golden museum key + cool celestial rim + gentle warm fill."""
    tx, ty, tz = target
    s = scale
    e_scale = s * s
    add_area_light(
        scene,
        "MuseumKey",
        (tx + 1.55 * s, ty - 1.75 * s, tz + 1.35 * s),
        target,
        energy=155.0 * e_scale * key_mult,
        color=(1.0, 0.92, 0.78),
        size=1.35 * s,
    )
    add_area_light(
        scene,
        "GoldenRimLeft",
        (tx - 1.65 * s, ty + 1.15 * s, tz + 1.10 * s),
        target,
        energy=105.0 * e_scale * key_mult,
        color=(1.0, 0.84, 0.56),
        size=1.50 * s,
    )
    add_area_light(
        scene,
        "CosmicRimCool",
        (tx - 1.45 * s, ty - 0.65 * s, tz + 1.45 * s),
        target,
        energy=64.0 * e_scale * key_mult,
        color=(0.72, 0.85, 1.0),
        size=1.60 * s,
    )
    add_area_light(
        scene,
        "WarmUnderFill",
        (tx + 0.15 * s, ty - 1.55 * s, tz - 0.85 * s),
        target,
        energy=42.0 * e_scale * key_mult,
        color=(1.0, 0.89, 0.72),
        size=1.75 * s,
    )


def add_camera(
    scene: bpy.types.Scene,
    name: str,
    location: tuple[float, float, float],
    target: tuple[float, float, float],
    *,
    lens: float = 65.0,
    ortho_scale: float | None = None,
) -> bpy.types.Object:
    cam_data = bpy.data.cameras.new(name)
    if ortho_scale is not None:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = ortho_scale
    else:
        cam_data.type = "PERSP"
        cam_data.lens = lens
    cam_obj = bpy.data.objects.new(name, cam_data)
    scene.collection.objects.link(cam_obj)
    loc_v = Vector(location)
    tgt_v = Vector(target)
    cam_obj.location = loc_v
    cam_obj.rotation_euler = (tgt_v - loc_v).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    return cam_obj


def autocrop_rgba_horizontal(path: Path, pad_x: int = 8, pad_y: int = 6) -> None:
    """Trim excess transparent padding while keeping silhouette crisp via bpy + numpy."""
    img = bpy.data.images.load(str(path), check_existing=False)
    try:
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            return
        buf = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        arr = buf.reshape((h, w, 4))
        alpha = arr[:, :, 3]
        ys, xs = np.where(alpha > 0.004)
        if xs.size == 0 or ys.size == 0:
            return
        x0 = max(0, int(xs.min()) - pad_x)
        x1 = min(w, int(xs.max()) + 1 + pad_x)
        y0 = max(0, int(ys.min()) - pad_y)
        y1 = min(h, int(ys.max()) + 1 + pad_y)
        cropped = arr[y0:y1, x0:x1, :]
        ch, cw, _ = cropped.shape
        out_img = bpy.data.images.new("CroppedTmp", width=cw, height=ch, alpha=True, float_buffer=False)
        try:
            out_img.pixels.foreach_set(cropped.ravel())
            out_img.filepath_raw = str(path)
            out_img.file_format = "PNG"
            out_img.save()
        finally:
            bpy.data.images.remove(out_img)
    finally:
        bpy.data.images.remove(img)


# ---------------------------------------------------------------------------
# 1. Finials (Top & Bottom Umbilici — Olivewood + 18-Fluted Antique Brass)
# ---------------------------------------------------------------------------

def render_finials() -> None:
    for direction, filename in ((1, "finial_top.png"), (-1, "finial_bottom.png")):
        scene = reset_scene()
        mats = build_pbr_materials()
        shaft_radius = 0.025

        build_classic_umbilicus(
            prefix="ReaderUmbilicus",
            z_base=0.0,
            direction=direction,
            shaft_radius=shaft_radius,
            mats=mats,
        )

        # Short wooden dowel stub entering the collar so underside/seam looks solid
        build_wooden_spindle(
            name="ReaderSpindleStub",
            z_min=-0.025 if direction > 0 else -0.005,
            z_max=0.005 if direction > 0 else 0.025,
            radius=shaft_radius * 0.96,
            segments=48,
            material=mats["WoodMaterial"],
        )

        for obj in scene.objects:
            if obj.type == "MESH":
                set_smooth_shading(obj, auto_smooth_angle_deg=72.0)

        # Classic umbilicus extends from z=0 to ~±0.174
        z_mid = direction * 0.088
        target = (0.0, 0.0, z_mid)
        # Camera slightly elevated from front so 18 flutes & turned beads read cleanly
        cam_z = z_mid + (0.065 if direction > 0 else 0.045)
        add_camera(
            scene,
            "FinialCam",
            location=(0.0, -0.56, cam_z),
            target=target,
            lens=78.0,
        )
        setup_museum_studio_lights(scene, target=target, scale=0.42, key_mult=1.18)

        out_path = OUT_DIR / filename
        setup_cycles_render(scene, out_path, (260, 400), samples=24, transparent=True)
        bpy.ops.render.render(write_still=True)
        autocrop_rgba_horizontal(out_path, pad_x=10, pad_y=6)
        print(f"[render_reader_edges] Saved {out_path}")


# ---------------------------------------------------------------------------
# 2. Top-Down Coiled Spiral End-Cap (spiral_cap.png)
# ---------------------------------------------------------------------------

def render_spiral_cap() -> None:
    scene = reset_scene()
    mats = build_pbr_materials()

    # 5.5-turn Archimedean spiral with crisp air gaps & compact asymmetric outer wrap lip
    build_archimedean_scroll_mesh(
        name="SpiralCapParchment",
        turns=5.5,
        r_inner=0.045,
        r_outer=0.165,
        height=0.095,
        sheet_thickness=0.0074,
        deckle_amp=0.0018,
        flap_angle=0.22,
        radial_steps=200,
        height_steps=6,
        seed=77,
        flap_target_angle=-math.pi * 0.16,
        waist_cinch=0.0,
        material=mats["ParchmentMaterial"],
    )

    # Dark recessed warm-sepia cavity floor so spiral air-gaps look deeply 3D on any backdrop
    cavity_mat = bpy.data.materials.new("SpiralCavityShadow")
    cavity_mat.use_nodes = True
    c_bsdf = cavity_mat.node_tree.nodes.get("Principled BSDF")
    if c_bsdf:
        c_bsdf.inputs["Base Color"].default_value = (0.075, 0.042, 0.018, 1.0)
        c_bsdf.inputs["Roughness"].default_value = 0.95
    cav_bm = bmesh.new()
    bmesh.ops.create_cone(
        cav_bm,
        cap_ends=True,
        cap_tris=False,
        segments=64,
        radius1=0.156,
        radius2=0.156,
        depth=0.010,
    )
    cav_obj = _link_mesh_object("SpiralCapCavityFloor", cav_bm, cavity_mat)
    cav_obj.location = (0.0, 0.0, -0.036)

    # Central olivewood dowel core
    build_wooden_spindle(
        name="SpiralCapWoodCore",
        z_min=-0.045,
        z_max=0.046,
        radius=0.028,
        segments=36,
        material=mats["WoodMaterial"],
    )

    # Tiny antique brass center spindle pin bezel
    pin_bm = bmesh.new()
    bmesh.ops.create_cone(
        pin_bm,
        cap_ends=True,
        cap_tris=False,
        segments=28,
        radius1=0.011,
        radius2=0.009,
        depth=0.008,
    )
    pin_obj = _link_mesh_object("SpiralCapBrassPin", pin_bm, mats["AntiqueBrassMaterial"])
    pin_obj.location = (0.0, 0.0, 0.046)

    target = (0.0, 0.0, 0.02)
    add_camera(
        scene,
        "SpiralTopCam",
        location=(0.0, -0.025, 0.88),
        target=target,
        lens=72.0,
    )
    # Raking studio light from upper-left-front so each spiral turn casts deep layer shadows
    add_area_light(
        scene,
        "SpiralRakeKey",
        (-0.55, -0.68, 0.58),
        target,
        energy=36.0,
        color=(1.0, 0.92, 0.78),
        size=0.45,
    )
    add_area_light(
        scene,
        "SpiralRim",
        (0.62, 0.45, 0.52),
        target,
        energy=22.0,
        color=(1.0, 0.84, 0.58),
        size=0.55,
    )
    add_area_light(
        scene,
        "SpiralTopFill",
        (0.0, -0.15, 0.85),
        target,
        energy=12.0,
        color=(0.82, 0.90, 1.0),
        size=0.65,
    )

    out_path = OUT_DIR / "spiral_cap.png"
    setup_cycles_render(scene, out_path, (300, 300), samples=24, transparent=True)
    bpy.ops.render.render(write_still=True)
    autocrop_rgba_horizontal(out_path, pad_x=6, pad_y=6)
    print(f"[render_reader_edges] Saved {out_path}")


# ---------------------------------------------------------------------------
# 3. Left & Right 3D Rolled Parchment Cylinders (roller_left.png, roller_right.png)
# ---------------------------------------------------------------------------

def _mirror_mesh_x(obj: bpy.types.Object) -> None:
    """Mirror mesh across YZ plane (x -> -x) and recalculate outward normals."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    set_smooth_shading(obj)


def render_rollers() -> None:
    for side in ("left", "right"):
        scene = reset_scene()
        mats = build_pbr_materials()

        # Left roller uncurls from front-right (-Y, +X) into reading sheet;
        # right roller mirrors geometry to (-Y, -X) while preserving studio light direction.
        parchment = build_archimedean_scroll_mesh(
            name=f"ReaderRollerParchment_{side}",
            turns=5.2,
            r_inner=0.044,
            r_outer=0.162,
            height=0.92,
            sheet_thickness=0.0074,
            deckle_amp=0.0058,
            flap_angle=0.72,
            radial_steps=180,
            height_steps=20,
            seed=204 if side == "left" else 311,
            flap_target_angle=-math.pi * 0.16,
            waist_cinch=0.0,
            material=mats["ParchmentMaterial"],
        )
        if side == "right":
            _mirror_mesh_x(parchment)

        # Inner dark olivewood spindle slightly recessed inside top/bottom spiral mouths
        build_wooden_spindle(
            name=f"ReaderRollerSpindle_{side}",
            z_min=-0.435,
            z_max=0.435,
            radius=0.025,
            segments=32,
            material=mats["WoodMaterial"],
        )

        # Elevated front camera: showcases the top 3D coiled spiral layers, organic
        # deckled top & bottom rims, and warm cylindrical calfskin curvature.
        target = (0.0, 0.0, 0.01)
        add_camera(
            scene,
            "RollerCam",
            location=(0.0, -2.05, 0.68),
            target=target,
            lens=76.0,
        )
        setup_museum_studio_lights(scene, target=target, scale=1.05, key_mult=1.08)

        out_path = OUT_DIR / f"roller_{side}.png"
        setup_cycles_render(scene, out_path, (220, 860), samples=20, transparent=True)
        bpy.ops.render.render(write_still=True)
        autocrop_rgba_horizontal(out_path, pad_x=6, pad_y=6)
        print(f"[render_reader_edges] Saved {out_path}")


# ---------------------------------------------------------------------------
# 4. Cycles-Lit Aged Calfskin Sheet Backing (parchment_vellum.jpg)
# ---------------------------------------------------------------------------

def render_parchment_vellum() -> None:
    scene = reset_scene()
    mats = build_pbr_materials()
    mat = mats["ParchmentMaterial"]

    # Lift brightness slightly via Base Color mix so dark #1e1710 scripture ink
    # retains >9:1 contrast while keeping the exact warm calfskin fibrous mottling.
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex_col = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image and "albedo" in n.image.name)
    bright_mix = nt.nodes.new("ShaderNodeHueSaturation")
    bright_mix.location = (-80, 220)
    bright_mix.inputs["Saturation"].default_value = 0.82
    bright_mix.inputs["Value"].default_value = 1.12
    nt.links.new(tex_col.outputs["Color"], bright_mix.inputs["Color"])
    nt.links.new(bright_mix.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Specular IOR Level"].default_value = 0.20

    # Gentle subtly undulated calfskin parchment plane (X-Z vertical facing -Y)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nx, nz = 48, 64
    w, h = 1.0, 1.3333
    grid: list[list[bmesh.types.BMVert]] = []
    for ix in range(nx + 1):
        u = ix / nx
        x = (u - 0.5) * w
        col: list[bmesh.types.BMVert] = []
        for iz in range(nz + 1):
            v = iz / nz
            z = (v - 0.5) * h
            # Micro vellum surface ripple so Cycles grazing light catches calfskin grain
            y = (
                0.0018 * math.sin(u * math.pi * 4.0 + 0.5) * math.cos(v * math.pi * 3.0)
                + 0.0010 * math.cos(u * math.pi * 7.0 - v * math.pi * 5.0)
            )
            col.append(bm.verts.new((x, y, z)))
        grid.append(col)

    bm.verts.ensure_lookup_table()
    for ix in range(nx):
        u0, u1 = ix / nx, (ix + 1) / nx
        for iz in range(nz):
            v0, v1 = iz / nz, (iz + 1) / nz
            f = bm.faces.new((
                grid[ix][iz],
                grid[ix + 1][iz],
                grid[ix + 1][iz + 1],
                grid[ix][iz + 1],
            ))
            f.smooth = True
            # Sample inner 82% horizontally so horizontal tiling/edges stay soft & bright
            su0 = 0.09 + u0 * 0.82
            su1 = 0.09 + u1 * 0.82
            sv0 = 0.04 + v0 * 0.92
            sv1 = 0.04 + v1 * 0.92
            for lp, uv in zip(f.loops, ((su0, sv0), (su1, sv0), (su1, sv1), (su0, sv1))):
                lp[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _link_mesh_object("VellumBackingSheet", bm, mat)

    add_camera(
        scene,
        "VellumCam",
        location=(0.0, -1.5, 0.0),
        target=(0.0, 0.0, 0.0),
        ortho_scale=0.96,
    )

    # Balanced museum overhead softbox so parchment stays luminous and legible
    add_area_light(
        scene,
        "VellumSoftbox",
        (0.18, -1.45, 0.55),
        (0.0, 0.0, 0.0),
        energy=115.0,
        color=(1.0, 0.95, 0.86),
        size=2.2,
    )
    add_area_light(
        scene,
        "VellumFill",
        (-0.35, -1.45, -0.35),
        (0.0, 0.0, 0.0),
        energy=55.0,
        color=(1.0, 0.92, 0.80),
        size=2.4,
    )

    out_path = OUT_DIR / "parchment_vellum.jpg"
    setup_cycles_render(
        scene,
        out_path,
        (720, 960),
        samples=18,
        transparent=False,
        file_format="JPEG",
        jpeg_quality=88,
    )
    bpy.ops.render.render(write_still=True)
    print(f"[render_reader_edges] Saved {out_path}")


# ---------------------------------------------------------------------------
# 5. Seamless 3D Hand-Torn Deckled Borders (deckle_top.png, deckle_bottom.png)
# ---------------------------------------------------------------------------

def deckle_tear_offset(u: float, is_top: bool) -> float:
    """Periodic multi-harmonic torn vellum contour matching CSS mask-image curve."""
    t = 2.0 * math.pi * u
    if is_top:
        return (
            0.014 * math.sin(t * 2.0 + 0.35)
            + 0.009 * math.sin(t * 5.0 + 1.65)
            + 0.005 * math.cos(t * 9.0 + 2.40)
            + 0.003 * math.sin(t * 15.0 + 0.80)
            + 0.002 * math.cos(t * 23.0 + 3.10)
        )
    return (
        0.014 * math.cos(t * 2.0 + 0.95)
        + 0.009 * math.sin(t * 6.0 + 2.10)
        + 0.005 * math.sin(t * 10.0 + 0.45)
        + 0.003 * math.cos(t * 16.0 + 1.90)
        + 0.002 * math.sin(t * 25.0 + 2.75)
    )


def build_deckle_strip_mesh(
    name: str,
    is_top: bool,
    material: bpy.types.Material,
    nx: int = 240,
    nz: int = 12,
    width: float = 2.0,
    strip_height: float = 0.14,
    thickness: float = 0.011,
) -> bpy.types.Object:
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    front_grid: list[list[bmesh.types.BMVert]] = []
    back_grid: list[list[bmesh.types.BMVert]] = []

    for ix in range(nx + 1):
        u = ix / nx
        x = (u - 0.5) * width
        tear = deckle_tear_offset(u, is_top=is_top)
        # Organic wave in Y along the torn border
        y_wave = 0.004 * math.sin(2.0 * math.pi * u * 3.0 + (0.4 if is_top else 1.9))
        if is_top:
            z_bot = -strip_height * 0.5
            z_top = strip_height * 0.18 + tear
        else:
            z_bot = -strip_height * 0.18 + tear
            z_top = strip_height * 0.5

        col_f: list[bmesh.types.BMVert] = []
        col_b: list[bmesh.types.BMVert] = []
        for iz in range(nz + 1):
            w = iz / nz
            z = z_bot + w * (z_top - z_bot)
            edge_w = w if is_top else (1.0 - w)
            y_curl = y_wave * (edge_w ** 1.4)
            col_f.append(bm.verts.new((x, -thickness * 0.5 + y_curl, z)))
            col_b.append(bm.verts.new((x, thickness * 0.5 + y_curl, z)))
        front_grid.append(col_f)
        back_grid.append(col_b)

    bm.verts.ensure_lookup_table()

    def add_quad(v0, v1, v2, v3, uvs):
        f = bm.faces.new((v0, v1, v2, v3))
        f.smooth = True
        for lp, uv in zip(f.loops, uvs):
            lp[uv_layer].uv = uv

    # Front & back surfaces (sample aged top/bottom margin of parchment_albedo)
    for ix in range(nx):
        u0, u1 = ix / nx, (ix + 1) / nx
        for iz in range(nz):
            w0, w1 = iz / nz, (iz + 1) / nz
            if is_top:
                v0 = 0.86 + w0 * 0.135
                v1 = 0.86 + w1 * 0.135
            else:
                v0 = 0.005 + w0 * 0.135
                v1 = 0.005 + w1 * 0.135
            add_quad(
                front_grid[ix][iz],
                front_grid[ix + 1][iz],
                front_grid[ix + 1][iz + 1],
                front_grid[ix][iz + 1],
                ((u0, v0), (u1, v0), (u1, v1), (u0, v1)),
            )
            add_quad(
                back_grid[ix + 1][iz],
                back_grid[ix][iz],
                back_grid[ix][iz + 1],
                back_grid[ix + 1][iz + 1],
                ((u1, v0), (u0, v0), (u0, v1), (u1, v1)),
            )

    # Exposed torn parchment thickness edge (catches warm museum key light!)
    for ix in range(nx):
        u0, u1 = ix / nx, (ix + 1) / nx
        if is_top:
            add_quad(
                front_grid[ix][nz],
                front_grid[ix + 1][nz],
                back_grid[ix + 1][nz],
                back_grid[ix][nz],
                ((u0, 0.99), (u1, 0.99), (u1, 0.97), (u0, 0.97)),
            )
        else:
            add_quad(
                back_grid[ix][0],
                back_grid[ix + 1][0],
                front_grid[ix + 1][0],
                front_grid[ix][0],
                ((u0, 0.03), (u1, 0.03), (u1, 0.01), (u0, 0.01)),
            )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _link_mesh_object(name, bm, material)


def _feather_deckle_skirt(path: Path, is_top: bool) -> None:
    """Smoothly fade inner sheet skirt to alpha=0 so border blends seamlessly over vellum."""
    img = bpy.data.images.load(str(path), check_existing=False)
    try:
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            return
        buf = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        arr = buf.reshape((h, w, 4))
        # In Blender image pixels, y=0 is bottom and y=h-1 is top.
        # For top deckle, fade the lower 42% (y near 0); for bottom deckle, fade upper 42% (y near h-1).
        fade_rows = max(1, int(h * 0.42))
        y_indices = np.arange(h, dtype=np.float32)
        if is_top:
            # y=0 -> 0.0, y=fade_rows -> 1.0
            t = np.clip(y_indices / fade_rows, 0.0, 1.0)
        else:
            # y=h-1 -> 0.0, y=h-1-fade_rows -> 1.0
            t = np.clip((h - 1 - y_indices) / fade_rows, 0.0, 1.0)
        mult = (t ** 1.35)[:, None]
        arr[:, :, 3] = arr[:, :, 3] * mult
        img.pixels.foreach_set(arr.ravel())
        img.filepath_raw = str(path)
        img.file_format = "PNG"
        img.save()
    finally:
        bpy.data.images.remove(img)


def render_deckle_borders() -> None:
    for is_top, filename in ((True, "deckle_top.png"), (False, "deckle_bottom.png")):
        scene = reset_scene()
        mats = build_pbr_materials()
        build_deckle_strip_mesh(
            name=f"DeckleStrip_{'top' if is_top else 'bottom'}",
            is_top=is_top,
            material=mats["ParchmentMaterial"],
        )

        # Orthographic front camera with slight elevation so 3D torn thickness edge shines
        cam_z = 0.22 if is_top else -0.18
        add_camera(
            scene,
            "DeckleCam",
            location=(0.0, -1.45, cam_z),
            target=(0.0, 0.0, 0.0),
            ortho_scale=2.0,
        )
        add_area_light(
            scene,
            "DeckleTopKey",
            (0.25, -1.10, 0.95 if is_top else -0.75),
            (0.0, 0.0, 0.0),
            energy=145.0,
            color=(1.0, 0.92, 0.78),
            size=2.4,
        )
        add_area_light(
            scene,
            "DeckleFrontFill",
            (-0.35, -1.60, 0.15),
            (0.0, 0.0, 0.0),
            energy=55.0,
            color=(1.0, 0.89, 0.74),
            size=2.6,
        )

        out_path = OUT_DIR / filename
        setup_cycles_render(scene, out_path, (1024, 64), samples=20, transparent=True)
        bpy.ops.render.render(write_still=True)
        _feather_deckle_skirt(out_path, is_top=is_top)
        print(f"[render_reader_edges] Saved {out_path}")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    render_finials()
    render_spiral_cap()
    render_rollers()
    render_parchment_vellum()
    render_deckle_borders()
    print(f"[render_reader_edges] All 8 Cycles reader assets rendered into {OUT_DIR}")


if __name__ == "__main__":
    main()
