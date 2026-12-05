"""Blender 4.0.2 script to sculpt & export the Slender Single-Sheet Ancient Scroll.

Target asset (for short biblical books like Philemon, Jude, 2-3 John, Obadiah, Ruth):
  - /home/antigravity/bible-sources-mobile/public/models/scroll_slender.glb
  - /home/antigravity/bible-sources-mobile/blender/previews/scroll_slender_preview.png

Run headless:
  blender --background --python /home/antigravity/bible-sources-mobile/blender/model_scroll_slender.py
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BLENDER_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BLENDER_DIR.parent
if str(BLENDER_DIR) not in sys.path:
    sys.path.insert(0, str(BLENDER_DIR))

import scroll_common as sc


def _surface_point_at(
    bvh: BVHTree,
    ang: float,
    z: float,
    fallback_r: float,
) -> tuple[Vector, Vector]:
    """Raycast radially inward onto the outer parchment surface at (ang, z)."""
    ca = math.cos(ang)
    sa = math.sin(ang)
    origin = Vector((1.5 * ca, 1.5 * sa, z))
    direction = Vector((-ca, -sa, 0.0))
    loc, norm, _, _ = bvh.ray_cast(origin, direction, 2.0)
    if loc is not None:
        out_norm = Vector((norm.x, norm.y, 0.0))
        if out_norm.length < 1e-4:
            out_norm = Vector((ca, sa, 0.0))
        else:
            out_norm.normalize()
        return loc, out_norm
    return Vector((fallback_r * ca, fallback_r * sa, z)), Vector((ca, sa, 0.0))


def _sweep_twisted_cord(
    bm: bmesh.types.BMesh,
    uv_layer: bmesh.types.BMLayerItem,
    points: list[Vector],
    normals: list[Vector],
    radii: list[float],
    tube_segments: int = 14,
    twist_turns: float = 16.0,
    ply_depth: float = 0.16,
    uv_u_scale: float = 1.0,
) -> None:
    """Sweep a 2-ply twisted cord tube along a 3D centerline with end caps."""
    n_pts = len(points)
    if n_pts < 2:
        return

    arc = [0.0]
    for i in range(1, n_pts):
        arc.append(arc[-1] + (points[i] - points[i - 1]).length)
    total_len = max(arc[-1], 1e-5)

    rings: list[list[bmesh.types.BMVert]] = []
    prev_tangent: Vector | None = None
    for i in range(n_pts):
        if i == 0:
            tangent = points[1] - points[0]
        elif i == n_pts - 1:
            tangent = points[-1] - points[-2]
        else:
            tangent = points[i + 1] - points[i - 1]
        if tangent.length < 1e-6:
            tangent = prev_tangent if prev_tangent is not None else Vector((1.0, 0.0, 0.0))
        else:
            tangent.normalize()
        prev_tangent = tangent

        nrm = normals[i].copy()
        nrm = nrm - tangent * nrm.dot(tangent)
        if nrm.length < 1e-5:
            fallback = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            nrm = fallback - tangent * fallback.dot(tangent)
        nrm.normalize()
        binrm = tangent.cross(nrm).normalized()

        twist_phase = (arc[i] / total_len) * 2.0 * math.pi * twist_turns
        r_base = radii[i]
        ring: list[bmesh.types.BMVert] = []
        for j in range(tube_segments):
            phi = (j / tube_segments) * 2.0 * math.pi
            r_mod = r_base * (1.0 + ply_depth * math.cos(2.0 * (phi - twist_phase)))
            offset = (nrm * math.cos(phi) + binrm * math.sin(phi)) * r_mod
            ring.append(bm.verts.new(points[i] + offset))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    for i in range(n_pts - 1):
        u0 = (arc[i] / total_len) * uv_u_scale
        u1 = (arc[i + 1] / total_len) * uv_u_scale
        for j in range(tube_segments):
            jn = (j + 1) % tube_segments
            v0 = j / tube_segments
            v1 = (j + 1) / tube_segments
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.smooth = True
            for lp, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                lp[uv_layer].uv = uv

    for end_idx, rev in ((0, True), (n_pts - 1, False)):
        ring = rings[end_idx]
        center = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(center)
        for j in range(tube_segments):
            jn = (j + 1) % tube_segments
            verts = (cv, ring[jn], ring[j]) if rev else (cv, ring[j], ring[jn])
            f = bm.faces.new(verts)
            f.smooth = True
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, 0.5)


def build_slender_tie_cord(
    parchment_obj: bpy.types.Object,
    ang_knot: float,
    fallback_r: float = 0.115,
    cord_radius: float = 0.0052,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build two tidy wraps of twisted cord, a sculpted reef knot, and hanging tails."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(parchment_obj, depsgraph)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 1. Two tidy wraps around the waist (returning cleanly to ang_knot)
    wraps = 2.0
    wrap_steps = 160
    wrap_pts: list[Vector] = []
    wrap_nrms: list[Vector] = []
    wrap_rads: list[float] = []

    for i in range(wrap_steps + 1):
        t = i / wrap_steps
        ang = ang_knot + t * 2.0 * math.pi * wraps
        # Upper wrap sits around z=+0.0085, gently stepping down to z=-0.0085
        z = 0.0088 * (1.0 - 2.0 * t) + 0.0010 * math.sin(ang * 2.0 + 0.3)
        surf_pt, out_nrm = _surface_point_at(bvh, ang, z, fallback_r)
        # Smooth bridge over any sudden flap step near ang_knot
        pt = surf_pt + out_nrm * (cord_radius * 0.76)
        wrap_pts.append(pt)
        wrap_nrms.append(out_nrm)
        wrap_rads.append(cord_radius)

    _sweep_twisted_cord(
        bm,
        uv_layer,
        wrap_pts,
        wrap_nrms,
        wrap_rads,
        tube_segments=12,
        twist_turns=30.0,
        ply_depth=0.17,
        uv_u_scale=6.0,
    )

    # Local frame on the front parchment face at ang_knot
    knot_surf, knot_out = _surface_point_at(bvh, ang_knot, 0.0, fallback_r)
    up = Vector((0.0, 0.0, 1.0))
    knot_tang = up.cross(knot_out).normalized()

    # 2. Sculpted reef knot: two plump opposing bights + central binding cinch loop
    knot_base = knot_surf + knot_out * (cord_radius * 1.05)
    for loop_sign, z_bias in ((-1.0, 0.0038), (1.0, -0.0038)):
        k_pts: list[Vector] = []
        k_nrms: list[Vector] = []
        k_rads: list[float] = []
        k_steps = 18
        for i in range(k_steps + 1):
            s = i / k_steps
            u = (s - 0.5) * 2.0
            lateral = loop_sign * (0.0042 + 0.0082 * math.sin(s * math.pi)) + u * 0.0025
            vertical = z_bias * (1.0 - 0.45 * (u ** 2)) + u * 0.0095 * loop_sign
            outward = cord_radius * (0.30 + 1.85 * (math.cos(u * math.pi * 0.5) ** 1.15))
            pt = knot_base + knot_tang * lateral + up * vertical + knot_out * outward
            k_pts.append(pt)
            k_nrms.append(knot_out)
            k_rads.append(cord_radius * (0.95 + 0.34 * math.cos(u * math.pi * 0.5)))

        _sweep_twisted_cord(
            bm,
            uv_layer,
            k_pts,
            k_nrms,
            k_rads,
            tube_segments=12,
            twist_turns=3.0,
            ply_depth=0.14,
            uv_u_scale=1.0,
        )

    # Central horizontal cinch bridge tying the two bights together
    c_pts: list[Vector] = []
    c_nrms: list[Vector] = []
    c_rads: list[float] = []
    for i in range(13):
        s = i / 12
        u = (s - 0.5) * 2.0
        pt = (
            knot_base
            + knot_tang * (u * 0.0072)
            + up * (0.0012 * math.sin(u * math.pi))
            + knot_out * (cord_radius * (1.45 + 0.65 * math.cos(u * math.pi * 0.5)))
        )
        c_pts.append(pt)
        c_nrms.append(knot_out)
        c_rads.append(cord_radius * 1.12)
    _sweep_twisted_cord(
        bm,
        uv_layer,
        c_pts,
        c_nrms,
        c_rads,
        tube_segments=10,
        twist_turns=2.0,
        ply_depth=0.14,
        uv_u_scale=0.6,
    )

    # 3. Two clearly separated, organically draped hanging cord tails
    tail_specs = [
        # (ang_start_offset, ang_end_offset, drop_len, bow_amp, phase)
        (-0.045, -0.145, 0.155, 0.0040, 0.2),
        (0.045, 0.135, 0.195, 0.0062, 1.5),
    ]
    for ang_start, ang_end, drop_len, bow_amp, phase in tail_specs:
        t_steps = 26
        t_pts: list[Vector] = []
        t_nrms: list[Vector] = []
        t_rads: list[float] = []
        for i in range(t_steps + 1):
            s = i / t_steps
            ang = ang_knot + ang_start * (1.0 - s) + ang_end * (s ** 0.78) + 0.014 * math.sin(s * math.pi * 1.3 + phase)
            z = -0.008 - drop_len * s
            surf_pt, out_nrm = _surface_point_at(bvh, ang, z, fallback_r)
            drape_lift = cord_radius * (1.95 * math.exp(-s * 5.5) + 0.85) + bow_amp * math.sin(s * math.pi) * s
            pt = surf_pt + out_nrm * drape_lift
            t_pts.append(pt)
            t_nrms.append(out_nrm)
            taper = 1.0 if s < 0.85 else max(0.30, 1.0 - ((s - 0.85) / 0.15) * 0.70)
            t_rads.append(cord_radius * 0.94 * taper)

        _sweep_twisted_cord(
            bm,
            uv_layer,
            t_pts,
            t_nrms,
            t_rads,
            tube_segments=10,
            twist_turns=6.0,
            ply_depth=0.17,
            uv_u_scale=1.8,
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("SlenderTieCord")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("SlenderTieCord", mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    sc.set_smooth_shading(obj)
    return obj


def _soften_outer_flap_corners(parchment_obj: bpy.types.Object, height: float) -> None:
    """Slightly round the outermost flap corner tips so deckled ends look softly worn, not pointy."""
    mesh = parchment_obj.data
    half_h = height * 0.5
    for v in mesh.vertices:
        # Target only the outer parchment end near +X / -Y where z exceeds +-half_h
        if v.co.x > 0.03 and v.co.y < -0.06:
            if v.co.z < -half_h:
                v.co.z = -half_h + (v.co.z + half_h) * 0.35
            elif v.co.z > half_h:
                v.co.z = half_h + (v.co.z - half_h) * 0.35
    mesh.update()


def build_scroll_slender() -> None:
    sc.reset_scene()
    mats = sc.build_pbr_materials()

    # 1. Real 3.5-Turn Archimedean Spiral Parchment Sheet
    r_inner = 0.042
    r_outer = 0.115
    parchment_h = 0.72
    flap_target_angle = -math.pi * 0.35

    parchment_obj = sc.build_archimedean_scroll_mesh(
        name="SlenderParchment",
        turns=3.5,
        r_inner=r_inner,
        r_outer=r_outer,
        height=parchment_h,
        sheet_thickness=0.0052,
        deckle_amp=0.0062,
        flap_angle=0.58,
        radial_steps=160,
        height_steps=20,
        seed=211,
        flap_target_angle=flap_target_angle,
        waist_cinch=0.72,
        material=mats["ParchmentMaterial"],
    )
    _soften_outer_flap_corners(parchment_obj, parchment_h)

    # 2. Slender Turned Wooden Spindle & Brass End-Caps
    # Protrudes cleanly top & bottom so both brass collars and olivewood rods read clearly
    shaft_r = 0.0155
    sc.build_wooden_spindle(
        name="SlenderSpindle",
        z_min=-0.428,
        z_max=0.428,
        radius=shaft_r,
        segments=32,
        material=mats["WoodMaterial"],
    )

    finial_profile = [
        (shaft_r * 0.96, 0.000),
        (shaft_r * 1.12, 0.006),
        (shaft_r * 0.85, 0.014),
        (shaft_r * 1.25, 0.025),
        (shaft_r * 1.38, 0.037),
        (shaft_r * 1.20, 0.048),
        (shaft_r * 0.80, 0.057),
        (shaft_r * 0.94, 0.063),
        (shaft_r * 0.46, 0.070),
        (0.0, 0.075),
    ]

    for label, direction in (("Top", 1), ("Bottom", -1)):
        sc.build_turned_finial(
            name=f"SlenderFinial_{label}",
            z_base=direction * 0.408,
            direction=direction,
            shaft_radius=shaft_r,
            profile_points=finial_profile,
            collar_height=0.015,
            collar_radius=0.0210,
            wood_material=mats["WoodMaterial"],
            brass_material=mats["AntiqueBrassMaterial"],
            segments=32,
        )

    # 3. Simple Twisted Tie Cord, Sculpted Knot & Hanging Cord Tails
    build_slender_tie_cord(
        parchment_obj=parchment_obj,
        ang_knot=flap_target_angle - 0.16,
        fallback_r=r_outer,
        cord_radius=0.0052,
        material=mats["CordMaterial"],
    )


def main() -> None:
    build_scroll_slender()

    glb_path = PROJECT_ROOT / "public" / "models" / "scroll_slender.glb"
    preview_path = BLENDER_DIR / "previews" / "scroll_slender_preview.png"

    sc.export_scroll_glb(glb_path, normalize_height=1.0, jpeg_quality=66)
    sc.render_preview_png(preview_path, resolution=(960, 960), samples=32)

    total_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == "MESH")
    total_tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
        for o in bpy.context.scene.objects
        if o.type == "MESH"
    )
    size_kb = glb_path.stat().st_size / 1024.0
    print(f"EXPORTED: {glb_path} ({size_kb:.1f} KB, {total_verts} verts, {total_tris} tris)")
    print(f"PREVIEW:  {preview_path}")


if __name__ == "__main__":
    main()
