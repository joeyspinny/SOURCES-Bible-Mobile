"""Shared Blender 4.0.2 bpy/bmesh helpers for museum-grade 3D ancient Bible scrolls.

Coordinate conventions:
  - Sculpt in Blender Z-up space centered on the spindle axis (X=0, Y=0).
  - Front-facing details (outer parchment flap, cord knot, wax seal) should face
    -Y (and slightly +X for 3/4 appeal), because Blender's glTF 2.0 exporter with
    `export_yup=True` maps Blender (X, Y, Z) -> glTF (X, Z, -Y), so Blender -Y
    becomes Three.js +Z (directly facing the viewer).
"""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Iterable, Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector

TEXTURES_DIR = Path(__file__).resolve().parent / "textures"


def reset_scene() -> bpy.types.Scene:
    """Reset Blender to a completely empty scene with metric units."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def set_smooth_shading(obj: bpy.types.Object, auto_smooth_angle_deg: float = 38.0) -> None:
    """Enable smooth polygon shading with auto-smooth angle for crisp rim edges."""
    if obj.type != "MESH" or obj.data is None:
        return
    mesh = obj.data
    for poly in mesh.polygons:
        poly.use_smooth = True
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(auto_smooth_angle_deg)
    mesh.update()


def _load_image(path: Path, colorspace: str) -> bpy.types.Image:
    if not path.exists():
        raise FileNotFoundError(f"Required PBR texture not found: {path}")
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def _create_pbr_material(
    name: str,
    albedo_path: Path,
    roughness_path: Path,
    normal_path: Path | None = None,
    *,
    metallic: float = 0.0,
    specular: float = 0.4,
    normal_strength: float = 0.9,
    base_color_tint: tuple[float, float, float, float] | None = None,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = False

    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Albedo (sRGB)
    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.location = (-360, 220)
    tex_col.image = _load_image(albedo_path, "sRGB")

    if base_color_tint is not None:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.location = (-100, 220)
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[7].default_value = base_color_tint
        nt.links.new(tex_col.outputs["Color"], mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    # Roughness (Non-Color)
    tex_rough = nt.nodes.new("ShaderNodeTexImage")
    tex_rough.location = (-360, -40)
    tex_rough.image = _load_image(roughness_path, "Non-Color")
    nt.links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])

    # Normal (Non-Color -> NormalMap)
    if normal_path is not None and normal_path.exists():
        tex_norm = nt.nodes.new("ShaderNodeTexImage")
        tex_norm.location = (-440, -320)
        tex_norm.image = _load_image(normal_path, "Non-Color")

        norm_map = nt.nodes.new("ShaderNodeNormalMap")
        norm_map.location = (-140, -320)
        norm_map.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
        nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_pbr_materials(textures_dir: str | Path | None = None) -> dict[str, bpy.types.Material]:
    """Create and return the 5 shared PBR materials for ancient Bible scrolls."""
    tdir = Path(textures_dir) if textures_dir else TEXTURES_DIR
    return {
        "ParchmentMaterial": _create_pbr_material(
            "ParchmentMaterial",
            tdir / "parchment_albedo.png",
            tdir / "parchment_roughness.png",
            tdir / "parchment_normal.png",
            metallic=0.0,
            specular=0.32,
            normal_strength=0.85,
        ),
        "WoodMaterial": _create_pbr_material(
            "WoodMaterial",
            tdir / "wood_albedo.png",
            tdir / "wood_roughness.png",
            tdir / "wood_normal.png",
            metallic=0.0,
            specular=0.45,
            normal_strength=0.95,
        ),
        "AntiqueBrassMaterial": _create_pbr_material(
            "AntiqueBrassMaterial",
            tdir / "brass_albedo.png",
            tdir / "brass_roughness.png",
            tdir / "brass_normal.png",
            metallic=0.92,
            specular=0.60,
            normal_strength=0.75,
        ),
        "CordMaterial": _create_pbr_material(
            "CordMaterial",
            tdir / "cord_albedo.png",
            tdir / "cord_roughness.png",
            tdir / "cord_normal.png",
            metallic=0.0,
            specular=0.25,
            normal_strength=1.0,
        ),
        "SealMaterial": _create_pbr_material(
            "SealMaterial",
            tdir / "seal_albedo.png",
            tdir / "seal_roughness.png",
            tdir / "seal_normal.png",
            metallic=0.0,
            specular=0.46,
            normal_strength=1.0,
        ),
    }


def _link_mesh_object(name: str, bm: bmesh.types.BMesh, material: bpy.types.Material | None = None) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    set_smooth_shading(obj)
    return obj


def build_archimedean_scroll_mesh(
    name: str = "ScrollParchment",
    turns: float = 4.5,
    r_inner: float = 0.045,
    r_outer: float = 0.145,
    height: float = 0.68,
    sheet_thickness: float = 0.0045,
    deckle_amp: float = 0.0055,
    flap_angle: float = 0.48,
    radial_steps: int = 160,
    height_steps: int = 20,
    seed: int = 42,
    flap_target_angle: float = -math.pi * 0.36,
    waist_cinch: float = 0.50,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build a watertight, solidified 3D Archimedean spiral parchment sheet.

    - Real multi-turn coiled parchment strip with physical thickness and air gap
      between adjacent layers so top/bottom spiral layers catch light & shadow.
    - Hand-torn organic deckled top and bottom edges.
    - Graceful outward-curling outer parchment lip/flap oriented toward
      `flap_target_angle` (default front-right -Y/+X in Blender -> +Z/+X in glTF),
      with optional `waist_cinch` [0..1] so the tied midsection hugs closer while
      top & bottom ends flare open naturally.
    - Clean UV mapping: U along spiral length [0..1], V along height [0..1].
    """
    theta_total = 2.0 * math.pi * max(turns, 1.0)
    theta_start = flap_target_angle - theta_total
    pitch = (r_outer - r_inner) / max(turns, 0.5)
    # Keep physical thickness safely below coil pitch so adjacent layers preserve a crisp air gap
    eff_t = min(sheet_thickness, pitch * 0.56)
    half_t = eff_t * 0.5

    flap_u_len = min(0.28, max(0.0, flap_angle) / max(theta_total, 1e-4))
    flap_lift_max = pitch * 0.85 + 0.015

    # 1. Sample centerline (cx, cy) along spiral parameter u in [0..1]
    u_vals = [i / radial_steps for i in range(radial_steps + 1)]
    cx: list[float] = []
    cy: list[float] = []
    flap_lifts: list[float] = []
    deckle_top: list[float] = []
    deckle_bot: list[float] = []

    p1 = (seed * 0.73) % (2.0 * math.pi)
    p2 = (seed * 1.91) % (2.0 * math.pi)
    p3 = (seed * 3.17) % (2.0 * math.pi)

    for u in u_vals:
        theta = theta_start + u * theta_total
        r_base = r_inner + (r_outer - r_inner) * u

        # Subtle organic vellum ripple along spiral
        organic_r = (
            0.0012 * math.sin(theta * 3.0 + p1)
            + 0.0006 * math.cos(theta * 5.0 + p2)
        ) * (0.25 + 0.75 * u)

        # Graceful outward-curling outer parchment flap
        flap_lift = 0.0
        theta_curl = theta
        if flap_u_len > 1e-4 and u > (1.0 - flap_u_len):
            f = (u - (1.0 - flap_u_len)) / flap_u_len
            flap_lift = (f ** 2.1) * flap_lift_max
            theta_curl = theta - (f ** 2.3) * 0.07

        r = r_base + organic_r
        cx.append(r * math.cos(theta_curl))
        cy.append(r * math.sin(theta_curl))
        flap_lifts.append(flap_lift)

        # Organic deckled top & bottom edges (multi-harmonic hand-torn waviness)
        outer_wear = 1.0 + 0.35 * (u ** 3)
        dt = deckle_amp * outer_wear * (
            0.55 * math.sin(theta * 2.0 + p1)
            + 0.30 * math.sin(theta * 5.0 + p2)
            + 0.15 * math.cos(theta * 11.0 + p3)
        )
        db = deckle_amp * outer_wear * (
            0.52 * math.cos(theta * 2.0 + p2)
            + 0.32 * math.sin(theta * 6.0 + p3)
            + 0.16 * math.sin(theta * 13.0 + p1)
        )
        deckle_top.append(dt)
        deckle_bot.append(db)

    # 2. Compute outward XY normals via central differences along centerline
    nx: list[float] = []
    ny: list[float] = []
    for i in range(radial_steps + 1):
        i0 = max(0, i - 1)
        i1 = min(radial_steps, i + 1)
        tx = cx[i1] - cx[i0]
        ty = cy[i1] - cy[i0]
        tlen = math.hypot(tx, ty) or 1.0
        tx /= tlen
        ty /= tlen
        # Counter-clockwise tangent -> (ty, -tx) points radially outward
        nx.append(ty)
        ny.append(-tx)

    # 3. Build closed manifold BMesh (outer skin + inner skin + 4 boundary rims)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    outer_grid: list[list[bmesh.types.BMVert]] = []
    inner_grid: list[list[bmesh.types.BMVert]] = []

    for i, u in enumerate(u_vals):
        theta = theta_start + u * theta_total
        z0 = -height * 0.5 + deckle_bot[i]
        z1 = height * 0.5 + deckle_top[i]
        col_out: list[bmesh.types.BMVert] = []
        col_in: list[bmesh.types.BMVert] = []
        for j in range(height_steps + 1):
            v = j / height_steps
            z = z0 + v * (z1 - z0)
            # Gentle vertical belly breathing + waist cinch on outer flap
            belly = 0.0014 * math.sin(v * math.pi) * math.sin(theta * 2.0 + p2) * (0.3 + 0.7 * u)
            cinch_factor = 1.0 - waist_cinch * math.exp(-(((v - 0.5) / 0.24) ** 2))
            radial_offset = belly + flap_lifts[i] * cinch_factor
            bx = cx[i] + nx[i] * radial_offset
            by = cy[i] + ny[i] * radial_offset
            vo = bm.verts.new((bx + nx[i] * half_t, by + ny[i] * half_t, z))
            vi = bm.verts.new((bx - nx[i] * half_t, by - ny[i] * half_t, z))
            col_out.append(vo)
            col_in.append(vi)
        outer_grid.append(col_out)
        inner_grid.append(col_in)

    bm.verts.ensure_lookup_table()

    def add_quad_uv(
        v0: bmesh.types.BMVert,
        v1: bmesh.types.BMVert,
        v2: bmesh.types.BMVert,
        v3: bmesh.types.BMVert,
        uv0: tuple[float, float],
        uv1: tuple[float, float],
        uv2: tuple[float, float],
        uv3: tuple[float, float],
    ) -> None:
        face = bm.faces.new((v0, v1, v2, v3))
        face.smooth = True
        uvs = (uv0, uv1, uv2, uv3)
        for loop, uv in zip(face.loops, uvs):
            loop[uv_layer].uv = uv

    # Outer & inner parchment surfaces
    for i in range(radial_steps):
        u0 = u_vals[i]
        u1 = u_vals[i + 1]
        for j in range(height_steps):
            v0 = j / height_steps
            v1 = (j + 1) / height_steps
            # Outer face
            add_quad_uv(
                outer_grid[i][j],
                outer_grid[i + 1][j],
                outer_grid[i + 1][j + 1],
                outer_grid[i][j + 1],
                (u0, v0),
                (u1, v0),
                (u1, v1),
                (u0, v1),
            )
            # Inner face (reversed winding)
            add_quad_uv(
                inner_grid[i + 1][j],
                inner_grid[i][j],
                inner_grid[i][j + 1],
                inner_grid[i + 1][j + 1],
                (u1, v0),
                (u0, v0),
                (u0, v1),
                (u1, v1),
            )

    # Top & bottom cut rims (visible spiral layers!)
    for i in range(radial_steps):
        u0 = u_vals[i]
        u1 = u_vals[i + 1]
        # Top rim
        add_quad_uv(
            outer_grid[i][height_steps],
            outer_grid[i + 1][height_steps],
            inner_grid[i + 1][height_steps],
            inner_grid[i][height_steps],
            (u0, 0.99),
            (u1, 0.99),
            (u1, 0.97),
            (u0, 0.97),
        )
        # Bottom rim
        add_quad_uv(
            inner_grid[i][0],
            inner_grid[i + 1][0],
            outer_grid[i + 1][0],
            outer_grid[i][0],
            (u0, 0.03),
            (u1, 0.03),
            (u1, 0.01),
            (u0, 0.01),
        )

    # Inner start edge (i = 0) & outer torn flap edge (i = radial_steps)
    for j in range(height_steps):
        v0 = j / height_steps
        v1 = (j + 1) / height_steps
        add_quad_uv(
            inner_grid[0][j],
            outer_grid[0][j],
            outer_grid[0][j + 1],
            inner_grid[0][j + 1],
            (0.01, v0),
            (0.02, v0),
            (0.02, v1),
            (0.01, v1),
        )
        add_quad_uv(
            outer_grid[radial_steps][j],
            inner_grid[radial_steps][j],
            inner_grid[radial_steps][j + 1],
            outer_grid[radial_steps][j + 1],
            (0.98, v0),
            (0.99, v0),
            (0.99, v1),
            (0.98, v1),
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _link_mesh_object(name, bm, material)


def build_lathe_mesh(
    name: str,
    profile_rz: Sequence[tuple[float, float]],
    z_base: float = 0.0,
    direction: int = 1,
    segments: int = 36,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build a closed smooth lathe-turned mesh from (radius, z_offset) profile points.

    Endpoints with radius == 0 close cleanly to a pole vertex; nonzero endpoints
    close cleanly with a cap fan so every turned piece is watertight.
    """
    pts = [(max(0.0, float(r)), z_base + direction * float(z)) for r, z in profile_rz]
    if direction < 0:
        # Keep bottom-to-top winding clean before recalc_face_normals
        pts = list(reversed(pts))

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Total arc length for V UV coordinate
    arc_lens = [0.0]
    for k in range(1, len(pts)):
        dr = pts[k][0] - pts[k - 1][0]
        dz = pts[k][1] - pts[k - 1][1]
        arc_lens.append(arc_lens[-1] + math.hypot(dr, dz))
    total_len = max(arc_lens[-1], 1e-5)

    rings: list[list[bmesh.types.BMVert] | bmesh.types.BMVert] = []
    for k, (r, z) in enumerate(pts):
        if r <= 1e-6:
            rings.append(bm.verts.new((0.0, 0.0, z)))
        else:
            ring: list[bmesh.types.BMVert] = []
            for s in range(segments):
                ang = (s / segments) * 2.0 * math.pi
                ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
            rings.append(ring)

    bm.verts.ensure_lookup_table()

    for k in range(len(rings) - 1):
        v0 = arc_lens[k] / total_len
        v1 = arc_lens[k + 1] / total_len
        a = rings[k]
        b = rings[k + 1]
        if isinstance(a, bmesh.types.BMVert) and isinstance(b, list):
            for s in range(segments):
                sn = (s + 1) % segments
                f = bm.faces.new((a, b[s], b[sn]))
                f.smooth = True
                for lp, uv in zip(f.loops, ((s / segments, v0), (s / segments, v1), ((s + 1) / segments, v1))):
                    lp[uv_layer].uv = uv
        elif isinstance(a, list) and isinstance(b, bmesh.types.BMVert):
            for s in range(segments):
                sn = (s + 1) % segments
                f = bm.faces.new((a[s], b, a[sn]))
                f.smooth = True
                for lp, uv in zip(f.loops, ((s / segments, v0), (s / segments, v1), ((s + 1) / segments, v0))):
                    lp[uv_layer].uv = uv
        elif isinstance(a, list) and isinstance(b, list):
            for s in range(segments):
                sn = (s + 1) % segments
                f = bm.faces.new((a[s], a[sn], b[sn], b[s]))
                f.smooth = True
                uvs = (
                    (s / segments, v0),
                    ((s + 1) / segments, v0),
                    ((s + 1) / segments, v1),
                    (s / segments, v1),
                )
                for lp, uv in zip(f.loops, uvs):
                    lp[uv_layer].uv = uv

    # Cap nonzero ends if needed
    first = rings[0]
    if isinstance(first, list):
        c_bot = bm.verts.new((0.0, 0.0, pts[0][1]))
        for s in range(segments):
            sn = (s + 1) % segments
            f = bm.faces.new((c_bot, first[sn], first[s]))
            f.smooth = False
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, 0.0)
    last = rings[-1]
    if isinstance(last, list):
        c_top = bm.verts.new((0.0, 0.0, pts[-1][1]))
        for s in range(segments):
            sn = (s + 1) % segments
            f = bm.faces.new((c_top, last[s], last[sn]))
            f.smooth = False
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _link_mesh_object(name, bm, material)


def build_wooden_spindle(
    name: str = "ScrollSpindle",
    z_min: float = -0.40,
    z_max: float = 0.40,
    radius: float = 0.022,
    segments: int = 32,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build the smooth turned central wooden dowel shaft passing through the scroll."""
    if material is None:
        material = bpy.data.materials.get("WoodMaterial")
    h = z_max - z_min
    profile = [
        (0.0, 0.0),
        (radius * 0.94, 0.004),
        (radius, 0.015),
        (radius, h - 0.015),
        (radius * 0.94, h - 0.004),
        (0.0, h),
    ]
    return build_lathe_mesh(name, profile, z_base=z_min, direction=1, segments=segments, material=material)


def build_turned_finial(
    name: str,
    z_base: float,
    direction: int = 1,
    shaft_radius: float = 0.022,
    profile_points: Sequence[tuple[float, float]] | None = None,
    collar_height: float = 0.020,
    collar_radius: float | None = None,
    wood_material: bpy.types.Material | None = None,
    brass_material: bpy.types.Material | None = None,
    segments: int = 36,
) -> tuple[bpy.types.Object, bpy.types.Object | None]:
    """Build a smooth lathe-turned wooden finial + decorative antique brass collar.

    Args:
        name: Object base name (`<name>_wood` and `<name>_collar`).
        z_base: Starting Z coordinate where the collar/finial meets the dowel/scroll.
        direction: +1 for top finial, -1 for bottom finial.
        shaft_radius: Radius of the central wooden dowel.
        profile_points: Optional list of `(radius, z_offset)` pairs starting after the collar.
            If omitted, uses a refined classical museum bulbous/ringed `umbilicus` profile.
        collar_height: Height of the decorative antique brass collar (<=0 skips collar).
        collar_radius: Outer radius of the brass collar (defaults to `shaft_radius * 1.42`).
    """
    if wood_material is None:
        wood_material = bpy.data.materials.get("WoodMaterial")
    if brass_material is None:
        brass_material = bpy.data.materials.get("AntiqueBrassMaterial")

    collar_obj: bpy.types.Object | None = None
    finial_z_start = z_base
    if collar_height > 0.0:
        cr = collar_radius if collar_radius is not None else shaft_radius * 1.42
        collar_profile = [
            (shaft_radius * 0.96, 0.0),
            (cr * 0.95, collar_height * 0.14),
            (cr * 1.05, collar_height * 0.35),
            (cr * 0.90, collar_height * 0.55),
            (cr * 1.04, collar_height * 0.78),
            (cr * 0.92, collar_height * 0.94),
            (shaft_radius * 0.96, collar_height),
        ]
        collar_obj = build_lathe_mesh(
            f"{name}_collar",
            collar_profile,
            z_base=z_base,
            direction=direction,
            segments=segments,
            material=brass_material,
        )
        finial_z_start = z_base + direction * (collar_height * 0.92)

    if profile_points is None:
        r = shaft_radius
        profile_points = [
            (r * 0.98, 0.000),
            (r * 1.18, 0.008),
            (r * 0.88, 0.018),
            (r * 1.38, 0.030),
            (r * 1.62, 0.044),
            (r * 1.54, 0.058),
            (r * 1.18, 0.070),
            (r * 0.76, 0.079),
            (r * 0.94, 0.088),
            (r * 0.52, 0.098),
            (0.0, 0.104),
        ]

    finial_obj = build_lathe_mesh(
        f"{name}_wood",
        profile_points,
        z_base=finial_z_start,
        direction=direction,
        segments=segments,
        material=wood_material,
    )
    return finial_obj, collar_obj


def build_cord_wrap(
    name: str = "ScrollCord",
    radius_xy: float = 0.148,
    z_center: float = 0.0,
    wraps: float = 2.5,
    cord_radius: float = 0.0055,
    pitch: float = 0.014,
    radial_segments: int = 72,
    tube_segments: int = 12,
    r_inner: float | None = None,
    turns: float | None = None,
    flap_target_angle: float = -math.pi * 0.36,
    sheet_thickness: float = 0.0045,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build a helical braided cord/strap wrapped snugly around the scroll body.

    When `r_inner` and `turns` are provided, the cord tracks the outer turn of the
    Archimedean spiral seamlessly 360 degrees around (bridging smoothly across the
    outer flap seam) so it sits flush against the parchment with zero air gaps.
    """
    if material is None:
        material = bpy.data.materials.get("CordMaterial")

    total_ang = 2.0 * math.pi * wraps
    total_steps = max(24, int(radial_segments * wraps))
    z_span = pitch * wraps
    spiral_pitch = (radius_xy - r_inner) / max(turns, 0.5) if (r_inner is not None and turns is not None) else 0.0

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    rings: list[list[bmesh.types.BMVert]] = []
    for i in range(total_steps + 1):
        t = i / total_steps
        ang = -math.pi * 0.5 + (t - 0.5) * total_ang
        if spiral_pitch > 0.0:
            delta = (flap_target_angle - ang) % (2.0 * math.pi)
            r_surf = radius_xy - spiral_pitch * (delta / (2.0 * math.pi)) + sheet_thickness * 0.5
            # Smoothly bridge the outer flap step within ~24 degrees of the seam
            if delta < 0.42:
                blend = 1.0 - (delta / 0.42)
                r_surf = r_surf * (1.0 - blend) + (radius_xy + sheet_thickness * 0.5) * blend
            r_path = r_surf + cord_radius * 0.72
        else:
            r_path = radius_xy + cord_radius * 0.80 + 0.0006 * math.sin(ang * 3.0)
        cz = z_center + (t - 0.5) * z_span

        center = Vector((r_path * math.cos(ang), r_path * math.sin(ang), cz))
        tangent = Vector((-r_path * math.sin(ang) * total_ang, r_path * math.cos(ang) * total_ang, z_span)).normalized()
        normal = Vector((math.cos(ang), math.sin(ang), 0.0)).normalized()
        binormal = tangent.cross(normal).normalized()

        ring: list[bmesh.types.BMVert] = []
        for j in range(tube_segments):
            phi = (j / tube_segments) * 2.0 * math.pi
            pt = center + (normal * math.cos(phi) + binormal * math.sin(phi)) * cord_radius
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    for i in range(total_steps):
        u0 = (i / total_steps) * wraps * 3.0
        u1 = ((i + 1) / total_steps) * wraps * 3.0
        for j in range(tube_segments):
            jn = (j + 1) % tube_segments
            v0 = j / tube_segments
            v1 = (j + 1) / tube_segments
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.smooth = True
            for lp, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                lp[uv_layer].uv = uv

    # Cap both cord ends
    for end_idx, rev in ((0, True), (total_steps, False)):
        ring = rings[end_idx]
        c_pos = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(c_pos)
        for j in range(tube_segments):
            jn = (j + 1) % tube_segments
            verts = (cv, ring[jn], ring[j]) if rev else (cv, ring[j], ring[jn])
            f = bm.faces.new(verts)
            f.smooth = True
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, 0.5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _link_mesh_object(name, bm, material)


def build_wax_seal(
    name: str = "ScrollSeal",
    center: tuple[float, float, float] = (0.0, -0.155, 0.0),
    radius: float = 0.036,
    thickness: float = 0.012,
    segments: int = 36,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build an embossed circular wax/clay seal medallion facing -Y (glTF +Z front)."""
    if material is None:
        material = bpy.data.materials.get("SealMaterial")

    # Build lathe along Z then rotate +90° around X so front faces -Y
    profile = [
        (0.0, 0.0),
        (radius * 0.96, 0.001),
        (radius * 1.03, thickness * 0.35),
        (radius * 1.00, thickness * 0.72),
        (radius * 0.88, thickness * 1.00),
        (radius * 0.76, thickness * 0.74),
        (radius * 0.42, thickness * 0.82),
        (0.0, thickness * 0.88),
    ]
    obj = build_lathe_mesh(name, profile, z_base=0.0, direction=1, segments=segments, material=material)
    obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    obj.location = center
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)

    # Project clean planar front UVs in X-Z so seal_albedo.png emblem is centered!
    mesh = obj.data
    uv_layer = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
    cx, _, cz = center
    inv_span = 1.0 / max(radius * 2.1, 1e-5)
    for poly in mesh.polygons:
        for loop_idx in poly.loop_indices:
            v = mesh.vertices[mesh.loops[loop_idx].vertex_index]
            u = 0.5 + (v.co.x - cx) * inv_span
            w = 0.5 + (v.co.z - cz) * inv_span
            uv_layer.data[loop_idx].uv = (u, w)
    mesh.update()
    return obj


def _mesh_objects() -> list[bpy.types.Object]:
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def _world_z_bounds(objs: Iterable[bpy.types.Object]) -> tuple[float, float]:
    z_min = float("inf")
    z_max = float("-inf")
    for obj in objs:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wz = (mw @ v.co).z
            if wz < z_min:
                z_min = wz
            if wz > z_max:
                z_max = wz
    return z_min, z_max


def normalize_scene_scroll(target_height: float = 1.0) -> float:
    """Apply transforms, center Z at 0, and uniformly scale so Z spans [-0.5, +0.5]."""
    objs = _mesh_objects()
    if not objs:
        raise RuntimeError("No mesh objects in scene to normalize.")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    z_min, z_max = _world_z_bounds(objs)
    span = max(z_max - z_min, 1e-6)
    z_mid = 0.5 * (z_min + z_max)
    scale = target_height / span

    for obj in objs:
        mesh = obj.data
        for v in mesh.vertices:
            v.co.x *= scale
            v.co.y *= scale
            v.co.z = (v.co.z - z_mid) * scale
        mesh.update()

    bpy.ops.object.select_all(action="DESELECT")
    return scale


def export_scroll_glb(
    filepath: str | Path,
    normalize_height: float = 1.0,
    jpeg_quality: int = 76,
) -> Path:
    """Normalize scroll to y in [-0.5, +0.5] in glTF Y-up space and export compact .glb."""
    out_path = Path(filepath).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if normalize_height > 0.0:
        normalize_scene_scroll(target_height=normalize_height)

    # Keep hero parchment_albedo/normal at 1024x1024; temporarily downscale secondary/roughness
    # maps in-memory to 512x512 so every .glb stays compact (~650-900 KB) for mobile loading.
    rescaled_imgs: list[bpy.types.Image] = []
    for img in bpy.data.images:
        if img.source != "FILE" or img.size[0] <= 512:
            continue
        iname = img.name.lower()
        if "parchment_albedo" in iname or "parchment_normal" in iname:
            continue
        img.scale(512, 512)
        rescaled_imgs.append(img)

    objs = _mesh_objects()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]

    try:
        bpy.ops.export_scene.gltf(
            filepath=str(out_path),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_texcoords=True,
            export_normals=True,
            export_tangents=False,
            export_materials="EXPORT",
            export_image_format="JPEG",
            export_jpeg_quality=jpeg_quality,
            export_cameras=False,
            export_lights=False,
            export_animations=False,
        )
    finally:
        for img in rescaled_imgs:
            img.reload()
        bpy.ops.object.select_all(action="DESELECT")

    return out_path


def render_preview_png(
    filepath: str | Path,
    resolution: tuple[int, int] = (900, 900),
    samples: int = 28,
) -> Path:
    """Render a quick headless Cycles CPU studio preview from a 3/4 museum angle."""
    out_path = Path(filepath).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    objs = _mesh_objects()
    if not objs:
        raise RuntimeError("No mesh objects in scene to preview.")

    # Fit camera distance cleanly to current mesh bounds (works before or after normalization)
    z_min, z_max = _world_z_bounds(objs)
    z_mid = 0.5 * (z_min + z_max)
    height = max(z_max - z_min, 0.2)

    temp_objs: list[bpy.types.Object] = []

    # Studio dark museum backdrop
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs["Color"].default_value = (0.018, 0.022, 0.038, 1.0)
        bg.inputs["Strength"].default_value = 0.9

    # Camera from elevated 3/4 front-right (-Y, +X, +Z) so spiral layers & seal read clearly
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    temp_objs.append(cam_obj)

    cam_pos = Vector((0.88 * height, -1.42 * height, z_mid + 0.72 * height))
    target = Vector((0.0, 0.0, z_mid))
    cam_obj.location = cam_pos
    direction = (target - cam_pos).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    def add_area_light(lname: str, loc: tuple[float, float, float], energy: float, color: tuple[float, float, float], size: float) -> None:
        ldata = bpy.data.lights.new(name=lname, type="AREA")
        ldata.energy = energy * (height ** 2)
        ldata.color = color
        ldata.size = size * height
        lobj = bpy.data.objects.new(name=lname, object_data=ldata)
        scene.collection.objects.link(lobj)
        lobj.location = (loc[0] * height, loc[1] * height, z_mid + loc[2] * height)
        ldir = (target - lobj.location).normalized()
        lobj.rotation_euler = ldir.to_track_quat("-Z", "Y").to_euler()
        temp_objs.append(lobj)

    # Warm golden museum key light, cool cosmic rim light, gentle warm fill
    add_area_light("StudioKey", (1.6, -1.8, 1.4), energy=140.0, color=(1.0, 0.92, 0.78), size=1.4)
    add_area_light("StudioRim", (-1.8, 1.5, 1.1), energy=110.0, color=(0.68, 0.82, 1.0), size=1.6)
    add_area_light("StudioFill", (-1.4, -1.3, -0.6), energy=48.0, color=(1.0, 0.88, 0.72), size=1.8)

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.cycles.samples = samples
    scene.render.resolution_x = resolution[0]
    scene.render.resolution_y = resolution[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(out_path)

    bpy.ops.render.render(write_still=True)

    # Clean up temporary preview camera and lights
    for obj in temp_objs:
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if isinstance(data, bpy.types.Camera):
            bpy.data.cameras.remove(data, do_unlink=True)
        elif isinstance(data, bpy.types.Light):
            bpy.data.lights.remove(data, do_unlink=True)

    return out_path
