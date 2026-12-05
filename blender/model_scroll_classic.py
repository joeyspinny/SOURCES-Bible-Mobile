"""Blender 4.0.2 sculptor script for the Classical Medium Ancient Scroll (scroll_classic.glb).

Used for medium biblical books (Mark, Luke, John, Acts, Romans, Zechariah, Daniel, Proverbs).
Crafts:
  1. Real 5-turn Archimedean spiral parchment sheet with visible air-gapped layers,
     organic hand-torn deckled rims, weathered edge micro-imperfections, and a
     sculptural outward-curling outer tongue/flap cinched at the midsection.
  2. Sculpted multi-tiered olivewood & fluted antique brass `umbilici` finials
     with recessed decorative rings and rounded brass finial caps.
  3. Clean 3-wrap binding cord band around the waist fastened at the front with a
     sculpted raised circular wax/clay seal medallion with embossed double rim.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from scroll_common import (
    _link_mesh_object,
    build_archimedean_scroll_mesh,
    build_cord_wrap,
    build_lathe_mesh,
    build_pbr_materials,
    build_wooden_spindle,
    export_scroll_glb,
    render_preview_png,
    reset_scene,
)


def build_fluted_brass_collar(
    name: str,
    z_base: float,
    direction: int,
    shaft_radius: float,
    material: bpy.types.Material,
    flutes: int = 18,
) -> bpy.types.Object:
    """Build a fluted antique brass ferrule collar with crisp upper/lower bead rings."""
    segments = flutes * 3  # 54 radial segments for crisp fluting
    # (base_radius, z_offset, flute_amplitude)
    profile = [
        (shaft_radius * 0.94, 0.000, 0.0000),
        (shaft_radius * 1.46, 0.003, 0.0000),
        (shaft_radius * 1.56, 0.006, 0.0000),
        (shaft_radius * 1.40, 0.009, 0.0003),
        (shaft_radius * 1.30, 0.013, 0.0018),
        (shaft_radius * 1.26, 0.020, 0.0022),
        (shaft_radius * 1.30, 0.027, 0.0018),
        (shaft_radius * 1.44, 0.031, 0.0003),
        (shaft_radius * 1.54, 0.034, 0.0000),
        (shaft_radius * 1.38, 0.037, 0.0000),
        (shaft_radius * 0.95, 0.039, 0.0000),
    ]
    if direction < 0:
        pts = [(r, z_base + direction * z, amp) for r, z, amp in reversed(profile)]
    else:
        pts = [(r, z_base + direction * z, amp) for r, z, amp in profile]

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    rings: list[list[bmesh.types.BMVert]] = []
    for k, (r_base, z, amp) in enumerate(pts):
        ring: list[bmesh.types.BMVert] = []
        for s in range(segments):
            ang = (s / segments) * 2.0 * math.pi
            # Smooth scalloped fluting along the middle waist
            flute = math.cos(flutes * ang)
            r = r_base - amp * (0.5 - 0.5 * flute)
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    n_rings = len(rings)
    for k in range(n_rings - 1):
        v0 = k / (n_rings - 1)
        v1 = (k + 1) / (n_rings - 1)
        for s in range(segments):
            sn = (s + 1) % segments
            f = bm.faces.new((rings[k][s], rings[k][sn], rings[k + 1][sn], rings[k + 1][s]))
            f.smooth = True
            uvs = ((s / segments, v0), ((s + 1) / segments, v0), ((s + 1) / segments, v1), (s / segments, v1))
            for lp, uv in zip(f.loops, uvs):
                lp[uv_layer].uv = uv

    # Watertight end caps
    for idx, rev in ((0, True), (n_rings - 1, False)):
        ring = rings[idx]
        cz = pts[idx][1]
        cv = bm.verts.new((0.0, 0.0, cz))
        for s in range(segments):
            sn = (s + 1) % segments
            verts = (cv, ring[sn], ring[s]) if rev else (cv, ring[s], ring[sn])
            f = bm.faces.new(verts)
            f.smooth = False
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, float(idx > 0))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _link_mesh_object(name, bm, material)


def build_classic_umbilicus(
    prefix: str,
    z_base: float,
    direction: int,
    shaft_radius: float,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Build multi-tiered olivewood & fluted antique brass umbilicus finial."""
    # 1. Fluted antique brass collar seating into the scroll opening
    build_fluted_brass_collar(
        name=f"{prefix}_BrassCollar",
        z_base=z_base,
        direction=direction,
        shaft_radius=shaft_radius,
        material=mats["AntiqueBrassMaterial"],
        flutes=18,
    )

    # 2. Multi-tiered lathe-turned olivewood baluster handle with recessed decorative rings
    r = shaft_radius
    wood_z_start = z_base + direction * 0.036
    wood_profile = [
        (r * 0.94, 0.000),
        (r * 1.24, 0.005),
        (r * 1.28, 0.011),
        (r * 0.84, 0.017),  # recessed decorative groove 1
        (r * 1.46, 0.025),  # crisp turned bead ring
        (r * 1.42, 0.032),
        (r * 0.90, 0.039),  # recessed cove
        (r * 1.38, 0.049),  # baluster swell start
        (r * 1.78, 0.062),  # rich olivewood urn belly
        (r * 1.72, 0.075),
        (r * 1.28, 0.086),
        (r * 0.82, 0.093),  # upper recessed neck ring
        (r * 1.22, 0.100),  # crisp shoulder ring
        (r * 0.90, 0.106),
        (0.0, 0.108),
    ]
    build_lathe_mesh(
        name=f"{prefix}_OlivewoodHandle",
        profile_rz=wood_profile,
        z_base=wood_z_start,
        direction=direction,
        segments=34,
        material=mats["WoodMaterial"],
    )

    # 3. Rounded antique brass finial knob cap crowning the wooden handle
    cap_z_start = wood_z_start + direction * 0.103
    cap_profile = [
        (r * 0.88, 0.000),
        (r * 1.16, 0.004),  # brass bezel ring
        (r * 0.92, 0.009),
        (r * 1.14, 0.016),  # rounded finial dome
        (r * 1.06, 0.023),
        (r * 0.80, 0.029),
        (r * 0.44, 0.033),
        (0.0, 0.035),
    ]
    build_lathe_mesh(
        name=f"{prefix}_BrassTip",
        profile_rz=cap_profile,
        z_base=cap_z_start,
        direction=direction,
        segments=32,
        material=mats["AntiqueBrassMaterial"],
    )


def build_embossed_wax_seal(
    name: str,
    center: tuple[float, float, float],
    radius: float,
    thickness: float,
    material: bpy.types.Material,
    segments: int = 36,
) -> bpy.types.Object:
    """Build an organic hand-stamped circular wax seal medallion with embossed double rim."""
    # Profile along local Z (later rotated so +Z faces -Y / glTF +Z front)
    profile = [
        (0.0, 0.000),
        (radius * 0.98, 0.001),
        (radius * 1.07, thickness * 0.30),  # organic molten wax spill lip
        (radius * 1.04, thickness * 0.60),
        (radius * 0.94, thickness * 0.88),
        (radius * 0.86, thickness * 1.02),  # proud outer embossed rim crest
        (radius * 0.77, thickness * 0.96),
        (radius * 0.71, thickness * 0.56),  # deep recessed stamp channel
        (radius * 0.63, thickness * 0.64),
        (radius * 0.55, thickness * 0.54),
        (radius * 0.34, thickness * 0.68),  # raised central rosette boss
        (radius * 0.16, thickness * 0.80),
        (0.0, thickness * 0.86),
    ]

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    rings: list[list[bmesh.types.BMVert] | bmesh.types.BMVert] = []
    for k, (r, z) in enumerate(profile):
        if r <= 1e-6:
            rings.append(bm.verts.new((0.0, 0.0, z)))
        else:
            # Subtle organic hand-pressed wax irregularity only on the outer molten edge
            edge_w = max(0.0, (r / radius - 0.88) / 0.19)
            ring: list[bmesh.types.BMVert] = []
            for s in range(segments):
                ang = (s / segments) * 2.0 * math.pi
                wobble = 1.0 + edge_w * (
                    0.052 * math.sin(ang * 5.0 + 0.4)
                    + 0.030 * math.cos(ang * 8.0 + 1.3)
                    + 0.018 * math.sin(ang * 13.0 + 2.1)
                )
                rr = r * wobble
                ring.append(bm.verts.new((rr * math.cos(ang), rr * math.sin(ang), z)))
            rings.append(ring)

    bm.verts.ensure_lookup_table()
    for k in range(len(rings) - 1):
        a = rings[k]
        b = rings[k + 1]
        if isinstance(a, bmesh.types.BMVert) and isinstance(b, list):
            for s in range(segments):
                sn = (s + 1) % segments
                f = bm.faces.new((a, b[s], b[sn]))
                f.smooth = True
        elif isinstance(a, list) and isinstance(b, bmesh.types.BMVert):
            for s in range(segments):
                sn = (s + 1) % segments
                f = bm.faces.new((a[s], b, a[sn]))
                f.smooth = True
        elif isinstance(a, list) and isinstance(b, list):
            for s in range(segments):
                sn = (s + 1) % segments
                f = bm.faces.new((a[s], a[sn], b[sn], b[s]))
                f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = _link_mesh_object(name, bm, material)

    # Rotate +90° around X so local +Z points along -Y (glTF +Z front)
    obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    obj.location = center
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)

    # Clean planar front UVs aligning seal_albedo.png sunburst emblem inside embossed rim
    mesh = obj.data
    uv_layer = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
    cx, _, cz = center
    inv_span = 1.0 / max(radius * 2.22, 1e-5)
    for poly in mesh.polygons:
        for loop_idx in poly.loop_indices:
            v = mesh.vertices[mesh.loops[loop_idx].vertex_index]
            u = 0.5 + (v.co.x - cx) * inv_span
            w = 0.5 + (v.co.z - cz) * inv_span
            uv_layer.data[loop_idx].uv = (u, w)
    mesh.update()
    return obj


def build_smooth_bridged_cord(
    name: str,
    r_inner: float,
    r_outer: float,
    turns: float,
    flap_target_angle: float,
    sheet_thickness: float,
    material: bpy.types.Material,
    wraps: float = 3.0,
    cord_radius: float = 0.0062,
    pitch: float = 0.0155,
    radial_segments: int = 72,
    tube_segments: int = 10,
) -> bpy.types.Object:
    """Build a 3-wrap cord band hugging the spiral with a smooth ramp across the flap step."""
    total_ang = 2.0 * math.pi * wraps
    total_steps = max(36, int(radial_segments * wraps))
    z_span = pitch * wraps
    spiral_pitch = (r_outer - r_inner) / max(turns, 0.5)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    rings: list[list[bmesh.types.BMVert]] = []
    for i in range(total_steps + 1):
        t = i / total_steps
        ang = -math.pi * 0.5 + (t - 0.5) * total_ang
        delta = (flap_target_angle - ang) % (2.0 * math.pi)
        r_surf = r_outer - spiral_pitch * (delta / (2.0 * math.pi)) + sheet_thickness * 0.5
        # Smoothly bridge both sides of the outer flap edge (delta near 0 and 2*pi)
        # so the strap stretches tautly over the parchment lip instead of kinking
        bridge_arc = 0.55
        if delta < bridge_arc:
            # Approaching flap tip: blend smoothly up to outer lip
            w = 0.5 * (1.0 - math.cos(math.pi * (1.0 - delta / bridge_arc)))
            r_surf = r_surf * (1.0 - 0.35 * w) + (r_outer + sheet_thickness * 0.5 + 0.002) * (0.35 * w)
        elif delta > (2.0 * math.pi - bridge_arc):
            # Just past flap tip: ramp gradually down from flap lip onto underlying turn
            d_past = 2.0 * math.pi - delta
            w = 0.5 * (1.0 + math.cos(math.pi * (d_past / bridge_arc)))
            r_lip = r_outer + sheet_thickness * 0.5 + 0.002
            r_surf = r_surf * (1.0 - w) + r_lip * w

        r_path = r_surf + cord_radius * 0.78
        cz = (t - 0.5) * z_span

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


def build_classic_scroll() -> dict[str, object]:
    """Assemble the complete Classical Medium Ancient Scroll in the active scene."""
    reset_scene()
    mats = build_pbr_materials()

    turns = 5.0
    r_inner = 0.048
    r_outer = 0.165
    height = 0.65
    sheet_thickness = 0.0072
    # Place outer curling tongue on the front-right silhouette (+X, -Y) so the front (-Y)
    # remains uninterrupted under the wax seal while the 3/4 view showcases the curling flap!
    flap_target_angle = -math.pi * 0.14
    shaft_radius = 0.025

    # 1. 5-Turn Archimedean Spiral Parchment Sheet
    parchment = build_archimedean_scroll_mesh(
        name="ScrollClassicParchment",
        turns=turns,
        r_inner=r_inner,
        r_outer=r_outer,
        height=height,
        sheet_thickness=sheet_thickness,
        deckle_amp=0.0060,
        flap_angle=1.65,
        radial_steps=180,
        height_steps=16,
        seed=108,
        flap_target_angle=flap_target_angle,
        waist_cinch=0.84,
        material=mats["ParchmentMaterial"],
    )

    # 2. Central Olivewood Spindle Core
    build_wooden_spindle(
        name="ScrollClassicSpindle",
        z_min=-0.340,
        z_max=0.340,
        radius=shaft_radius,
        segments=30,
        material=mats["WoodMaterial"],
    )

    # 3. Sculpted Multi-Tiered Olivewood & Fluted Brass Umbilici Finials
    build_classic_umbilicus("TopUmbilicus", z_base=0.312, direction=1, shaft_radius=shaft_radius, mats=mats)
    build_classic_umbilicus("BottomUmbilicus", z_base=-0.312, direction=-1, shaft_radius=shaft_radius, mats=mats)

    # 4. Clean 3-Wrap Binding Strap around the Midsection
    build_smooth_bridged_cord(
        name="ScrollClassicCord",
        r_inner=r_inner,
        r_outer=r_outer,
        turns=turns,
        flap_target_angle=flap_target_angle,
        sheet_thickness=sheet_thickness,
        material=mats["CordMaterial"],
        wraps=3.0,
        cord_radius=0.0062,
        pitch=0.0155,
        radial_segments=72,
        tube_segments=10,
    )

    # 5. Sculpted Raised Circular Wax/Clay Seal Medallion at Front (-Y)
    delta_from_flap = (flap_target_angle - (-math.pi * 0.5)) % (2.0 * math.pi)
    spiral_pitch = (r_outer - r_inner) / turns
    r_at_front = r_outer - spiral_pitch * (delta_from_flap / (2.0 * math.pi)) + sheet_thickness * 0.5
    seal_y = -(r_at_front + 0.0018)

    build_embossed_wax_seal(
        name="ScrollClassicSeal",
        center=(0.0, seal_y, 0.0),
        radius=0.045,
        thickness=0.020,
        material=mats["SealMaterial"],
        segments=36,
    )

    # Gather mesh stats before export
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total_verts = sum(len(o.data.vertices) for o in mesh_objs)
    total_polys = sum(len(o.data.polygons) for o in mesh_objs)

    glb_path = PROJECT_ROOT / "public" / "models" / "scroll_classic.glb"
    preview_path = SCRIPT_DIR / "previews" / "scroll_classic_preview.png"

    export_scroll_glb(glb_path, normalize_height=1.0, jpeg_quality=72)
    render_preview_png(preview_path, resolution=(960, 960), samples=32)

    size_kb = glb_path.stat().st_size / 1024.0
    print(f"[scroll_classic] Exported {glb_path} ({size_kb:.1f} KB, {total_verts} verts, {total_polys} polys)")
    print(f"[scroll_classic] Rendered preview {preview_path}")
    return {
        "glb_path": str(glb_path),
        "preview_path": str(preview_path),
        "size_kb": size_kb,
        "verts": total_verts,
        "polys": total_polys,
        "parchment_obj": parchment.name,
    }


if __name__ == "__main__":
    build_classic_scroll()
