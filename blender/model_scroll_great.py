"""Blender 4.0.2 script to sculpt the Monumental Great Scroll (`scroll_great.glb`).

Inspired by the Great Isaiah Scroll (1QIsa^a) and ceremonial Torah scrolls:
  - Thick 6.5-turn Archimedean spiral parchment body with organic deckled edges,
    1:1 aspect UV scaling for crisp archaic script columns, and a gentle curling
    front-right vellum flap.
  - Traditional carved pierced olivewood & brass-rimmed `atzei chaim` parchment-guard
    discs at top and bottom with open arched windows and reveal clearance so all
    6.5 spiral turns gleam clearly.
  - Ornate multi-ringed antique brass & olivewood ceremonial finials.
  - Visible vertical stitched `kollema` parchment sheet seam ridge with sinew stitches.
  - Wide braided ceremonial waist belt (`CordMaterial`) topped by twin braided cords,
    bordered by dual contoured antique brass trim rings, and fastened with an ornate
    double-rimmed stamped royal seal medallion (`SealMaterial` + brass bezel).
    Uses BVH radial raycasting + smooth flap-step envelope bridging so every strap,
    cord, brass ring, seam, and seal hugs the actual parchment mesh with zero clipping.

Run via:
  blender --background --python /home/antigravity/bible-sources-mobile/blender/model_scroll_great.py
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

BLENDER_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BLENDER_DIR.parent
if str(BLENDER_DIR) not in sys.path:
    sys.path.insert(0, str(BLENDER_DIR))

import scroll_common  # noqa: E402

# ---------------------------------------------------------------------------
# Proportions (Blender Z-up before final Y-up normalization to height = 1.0)
# ---------------------------------------------------------------------------
TURNS = 6.5
R_INNER = 0.052
R_OUTER = 0.214
PARCHMENT_HEIGHT = 0.670
SHEET_THICKNESS = 0.0056
DECKLE_AMP = 0.0062
FLAP_ANGLE = 0.40
FLAP_TARGET_ANGLE = -math.pi * 0.24  # Front-right (-Y/+X -> glTF +Z/+X)
WAIST_CINCH = 0.20
SEED = 108

SPINDLE_RADIUS = 0.028
GUARD_Z_OFFSET = PARCHMENT_HEIGHT * 0.5 + 0.042  # Generous museum reveal gap
GUARD_OUTER_R = 0.198
GUARD_RIM_INNER_R = 0.166
GUARD_HUB_R = 0.068
GUARD_HALF_THICK = 0.0095

BELT_HALF_HEIGHT = 0.040
KOLLEMA_ANGLE = -math.pi * 0.60  # Front-left (-Y/-X), clearly visible in 3/4 view
SEAL_ANGLE = -math.pi * 0.44     # Front-center (-Y/+X), facing viewer cleanly


def _smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


class ParchmentSurfaceSampler:
    """Exact BVH radial surface sampler with smooth flap-step bridging for straps/rings."""

    def __init__(self, parchment_obj: bpy.types.Object) -> None:
        depsgraph = bpy.context.evaluated_depsgraph_get()
        self.bvh = BVHTree.FromObject(parchment_obj, depsgraph)

    def raw_radius(self, ang: float, z: float) -> float:
        ca, sa = math.cos(ang), math.sin(ang)
        origin = Vector((0.45 * ca, 0.45 * sa, z))
        direction = Vector((-ca, -sa, 0.0))
        hit_loc, _, _, _ = self.bvh.ray_cast(origin, direction, 0.45)
        if hit_loc is not None:
            return math.hypot(hit_loc.x, hit_loc.y)
        return R_OUTER

    def sample_bridged_ring(self, z: float, steps: int = 96, bridge_rad: float = 0.44) -> list[float]:
        """Sample exact outer radii around 360 deg and bridge smoothly down off the flap lip."""
        raw = [self.raw_radius((i / steps) * 2.0 * math.pi, z) for i in range(steps)]
        # Propagate a smooth descending envelope across any steep radial drop (the outer flap cliff)
        # so tensioned straps & brass rings never dip inside the flap or snap abruptly.
        d_ang = (2.0 * math.pi) / steps
        max_drop_per_step = 0.028 * (d_ang / bridge_rad)
        bridged = list(raw)
        # Forward (CCW) and backward (CW) relaxation passes around the circle
        for _ in range(2):
            for i in range(steps):
                prev_r = bridged[(i - 1) % steps]
                bridged[i] = max(bridged[i], prev_r - max_drop_per_step)
            for i in range(steps - 1, -1, -1):
                next_r = bridged[(i + 1) % steps]
                bridged[i] = max(bridged[i], next_r - max_drop_per_step * 2.2)
        return bridged


def _link_bm(name: str, bm: bmesh.types.BMesh, material: bpy.types.Material | None) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    scroll_common.set_smooth_shading(obj)
    return obj


def build_contoured_band(
    name: str,
    sampler: ParchmentSurfaceSampler,
    z_center: float,
    profile_tz: list[tuple[float, float]],
    radial_steps: int = 96,
    uv_u_repeat: float = 4.0,
    material: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build a closed 360-degree contoured strap/ring hugging the actual parchment surface."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    n_prof = len(profile_tz)
    arc_lens = [0.0]
    for k in range(1, n_prof + 1):
        p0 = profile_tz[k - 1]
        p1 = profile_tz[k % n_prof]
        arc_lens.append(arc_lens[-1] + math.hypot(p1[0] - p0[0], p1[1] - p0[1]))
    total_prof = max(arc_lens[-1], 1e-5)

    ring_radii = sampler.sample_bridged_ring(z_center, steps=radial_steps)

    rings: list[list[bmesh.types.BMVert]] = []
    for i in range(radial_steps):
        ang = (i / radial_steps) * 2.0 * math.pi
        ca, sa = math.cos(ang), math.sin(ang)
        r_surf = ring_radii[i]
        ring: list[bmesh.types.BMVert] = []
        for dr, dz in profile_tz:
            r = r_surf + dr
            ring.append(bm.verts.new((r * ca, r * sa, z_center + dz)))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    for i in range(radial_steps):
        inext = (i + 1) % radial_steps
        u0 = (i / radial_steps) * uv_u_repeat
        u1 = ((i + 1) / radial_steps) * uv_u_repeat
        for k in range(n_prof):
            knext = (k + 1) % n_prof
            v0 = arc_lens[k] / total_prof
            v1 = arc_lens[k + 1] / total_prof
            f = bm.faces.new((rings[i][k], rings[inext][k], rings[inext][knext], rings[i][knext]))
            f.smooth = True
            for lp, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                lp[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _link_bm(name, bm, material)


def build_atzei_chaim_guard(
    name: str,
    z_center: float,
    wood_mat: bpy.types.Material,
    brass_mat: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Build a traditional pierced carved wooden `atzei chaim` parchment-guard disc
    with an outer antique brass bezel ring and 6 tapered radial spokes.
    """
    created: list[bpy.types.Object] = []
    ht = GUARD_HALF_THICK

    hub_profile = [
        (SPINDLE_RADIUS * 0.92, -ht * 1.15),
        (GUARD_HUB_R * 0.85, -ht * 1.10),
        (GUARD_HUB_R, -ht * 0.65),
        (GUARD_HUB_R, ht * 0.65),
        (GUARD_HUB_R * 0.85, ht * 1.10),
        (SPINDLE_RADIUS * 0.92, ht * 1.15),
    ]
    created.append(
        scroll_common.build_lathe_mesh(
            f"{name}_hub",
            hub_profile,
            z_base=z_center,
            direction=1,
            segments=28,
            material=wood_mat,
        )
    )

    inner_brass_profile = [
        (GUARD_HUB_R * 0.96, -ht * 0.82),
        (GUARD_HUB_R + 0.005, -ht * 0.55),
        (GUARD_HUB_R + 0.006, 0.0),
        (GUARD_HUB_R + 0.005, ht * 0.55),
        (GUARD_HUB_R * 0.96, ht * 0.82),
    ]
    created.append(
        scroll_common.build_lathe_mesh(
            f"{name}_hub_brass",
            inner_brass_profile,
            z_base=z_center,
            direction=1,
            segments=28,
            material=brass_mat,
        )
    )

    rim_in = GUARD_RIM_INNER_R
    rim_mid = 0.5 * (GUARD_RIM_INNER_R + GUARD_OUTER_R)
    rim_out = GUARD_OUTER_R
    rim_profile = [
        (rim_in, -ht * 0.62),
        (rim_in + 0.006, -ht),
        (rim_mid, -ht * 1.15),
        (rim_out - 0.005, -ht * 0.95),
        (rim_out, -ht * 0.45),
        (rim_out, ht * 0.45),
        (rim_out - 0.005, ht * 0.95),
        (rim_mid, ht * 1.15),
        (rim_in + 0.006, ht),
        (rim_in, ht * 0.62),
        (rim_in - 0.002, 0.0),
        (rim_in, -ht * 0.62),
    ]
    created.append(
        scroll_common.build_lathe_mesh(
            f"{name}_rim",
            rim_profile,
            z_base=z_center,
            direction=1,
            segments=40,
            material=wood_mat,
        )
    )

    brass_rim_profile = [
        (rim_out - 0.002, -ht * 0.58),
        (rim_out + 0.006, -ht * 0.42),
        (rim_out + 0.008, 0.0),
        (rim_out + 0.006, ht * 0.42),
        (rim_out - 0.002, ht * 0.58),
        (rim_out - 0.005, 0.0),
        (rim_out - 0.002, -ht * 0.58),
    ]
    created.append(
        scroll_common.build_lathe_mesh(
            f"{name}_brass_rim",
            brass_rim_profile,
            z_base=z_center,
            direction=1,
            segments=40,
            material=brass_mat,
        )
    )

    n_spokes = 6
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    spoke_r_vals = [
        GUARD_HUB_R * 0.92,
        GUARD_HUB_R + 0.018,
        0.5 * (GUARD_HUB_R + GUARD_RIM_INNER_R),
        GUARD_RIM_INNER_R - 0.015,
        GUARD_RIM_INNER_R + 0.006,
    ]
    spoke_half_w = [0.014, 0.0095, 0.0085, 0.0095, 0.013]
    spoke_half_h = [ht * 0.78, ht * 0.68, ht * 0.64, ht * 0.68, ht * 0.78]

    for s_idx in range(n_spokes):
        ang = (s_idx / n_spokes) * 2.0 * math.pi + math.pi / 6.0
        dir_v = Vector((math.cos(ang), math.sin(ang), 0.0))
        side_v = Vector((-math.sin(ang), math.cos(ang), 0.0))
        z_v = Vector((0.0, 0.0, 1.0))

        rings: list[list[bmesh.types.BMVert]] = []
        for r, hw, hh in zip(spoke_r_vals, spoke_half_w, spoke_half_h):
            c = dir_v * r + Vector((0.0, 0.0, z_center))
            pts = [
                (-hw, -hh * 0.55),
                (-hw * 0.55, -hh),
                (hw * 0.55, -hh),
                (hw, -hh * 0.55),
                (hw, hh * 0.55),
                (hw * 0.55, hh),
                (-hw * 0.55, hh),
                (-hw, hh * 0.55),
            ]
            rings.append([bm.verts.new(c + side_v * sw + z_v * sh) for sw, sh in pts])

        for ri in range(len(rings) - 1):
            u0 = ri / (len(rings) - 1)
            u1 = (ri + 1) / (len(rings) - 1)
            for k in range(8):
                kn = (k + 1) % 8
                f = bm.faces.new((rings[ri][k], rings[ri + 1][k], rings[ri + 1][kn], rings[ri][kn]))
                f.smooth = True
                for lp, uv in zip(f.loops, ((u0, k / 8), (u1, k / 8), (u1, (k + 1) / 8), (u0, (k + 1) / 8))):
                    lp[uv_layer].uv = uv

        for end_ring, rev in ((rings[0], True), (rings[-1], False)):
            c_pos = sum((v.co for v in end_ring), Vector()) / len(end_ring)
            cv = bm.verts.new(c_pos)
            for k in range(8):
                kn = (k + 1) % 8
                verts = (cv, end_ring[kn], end_ring[k]) if rev else (cv, end_ring[k], end_ring[kn])
                f = bm.faces.new(verts)
                f.smooth = False
                for lp in f.loops:
                    lp[uv_layer].uv = (0.5, 0.5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    created.append(_link_bm(f"{name}_spokes", bm, wood_mat))
    return created


def build_ceremonial_finial(
    name: str,
    z_base: float,
    direction: int,
    wood_mat: bpy.types.Material,
    brass_mat: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Build an ornate multi-ringed olivewood & antique brass ceremonial finial (`rimmon`)."""
    r = SPINDLE_RADIUS
    wood_profile = [
        (r * 0.98, 0.000),
        (r * 1.48, 0.010),
        (r * 1.05, 0.022),
        (r * 1.25, 0.032),
        (r * 1.88, 0.048),
        (r * 2.02, 0.064),
        (r * 1.72, 0.078),
        (r * 1.02, 0.090),
        (r * 1.32, 0.100),
        (r * 0.85, 0.112),
        (0.0, 0.118),
    ]
    finial_obj, collar_obj = scroll_common.build_turned_finial(
        name=name,
        z_base=z_base,
        direction=direction,
        shaft_radius=r,
        profile_points=wood_profile,
        collar_height=0.028,
        collar_radius=r * 1.78,
        wood_material=wood_mat,
        brass_material=brass_mat,
        segments=32,
    )
    created = [finial_obj]
    if collar_obj is not None:
        created.append(collar_obj)

    finial_z_start = z_base + direction * (0.028 * 0.92)

    mid_ring_profile = [
        (r * 0.96, 0.084),
        (r * 1.42, 0.092),
        (r * 1.46, 0.098),
        (r * 1.28, 0.104),
        (r * 0.92, 0.108),
    ]
    created.append(
        scroll_common.build_lathe_mesh(
            f"{name}_brass_midring",
            mid_ring_profile,
            z_base=finial_z_start,
            direction=direction,
            segments=32,
            material=brass_mat,
        )
    )

    tip_profile = [
        (r * 0.82, 0.106),
        (r * 1.12, 0.115),
        (r * 0.98, 0.125),
        (r * 0.42, 0.136),
        (0.0, 0.144),
    ]
    created.append(
        scroll_common.build_lathe_mesh(
            f"{name}_brass_tip",
            tip_profile,
            z_base=finial_z_start,
            direction=direction,
            segments=32,
            material=brass_mat,
        )
    )
    return created


def build_kollema_seam(
    sampler: ParchmentSurfaceSampler,
    parchment_mat: bpy.types.Material,
    stitch_mat: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Build a visible vertical stitched `kollema` parchment sheet seam ridge."""
    created: list[bpy.types.Object] = []
    ang = KOLLEMA_ANGLE
    ca, sa = math.cos(ang), math.sin(ang)
    tan_v = Vector((-sa, ca, 0.0))
    rad_v = Vector((ca, sa, 0.0))

    z_segments = [
        (-PARCHMENT_HEIGHT * 0.47, -BELT_HALF_HEIGHT - 0.008),
        (BELT_HALF_HEIGHT + 0.008, PARCHMENT_HEIGHT * 0.47),
    ]

    bm_ridge = bmesh.new()
    uv_layer = bm_ridge.loops.layers.uv.new("UVMap")

    strip_prof = [
        (-0.013, -0.001),
        (-0.005, 0.0042),
        (0.001, 0.0054),
        (0.004, 0.0046),
        (0.007, 0.0008),
        (0.013, -0.001),
    ]
    z_steps = 10
    for z0, z1 in z_segments:
        rings: list[list[bmesh.types.BMVert]] = []
        for i in range(z_steps + 1):
            t = i / z_steps
            z = z0 + t * (z1 - z0)
            r_surf = sampler.raw_radius(ang, z)
            center = rad_v * r_surf + Vector((0.0, 0.0, z))
            ring = [bm_ridge.verts.new(center + tan_v * dt + rad_v * dr) for dt, dr in strip_prof]
            rings.append(ring)

        for i in range(z_steps):
            v0 = i / z_steps
            v1 = (i + 1) / z_steps
            for k in range(len(strip_prof) - 1):
                u0 = k / (len(strip_prof) - 1)
                u1 = (k + 1) / (len(strip_prof) - 1)
                f = bm_ridge.faces.new(
                    (rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k])
                )
                f.smooth = True
                for lp, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                    lp[uv_layer].uv = uv

        for end_ring, rev in ((rings[0], True), (rings[-1], False)):
            verts = list(reversed(end_ring)) if rev else end_ring
            f = bm_ridge.faces.new(verts)
            f.smooth = False
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, 0.5)

    bmesh.ops.recalc_face_normals(bm_ridge, faces=bm_ridge.faces)
    created.append(_link_bm("KollemaSeamRidge", bm_ridge, parchment_mat))

    bm_st = bmesh.new()
    uv_st = bm_st.loops.layers.uv.new("UVMap")
    stitch_r = 0.0028
    for z0, z1 in z_segments:
        n_stitches = 7
        for idx in range(n_stitches):
            t = (idx + 0.5) / n_stitches
            zs = z0 + t * (z1 - z0)
            r_surf = sampler.raw_radius(ang, zs) + 0.0040
            p_start = rad_v * r_surf - tan_v * 0.0085 + Vector((0.0, 0.0, zs - 0.0075))
            p_end = rad_v * r_surf + tan_v * 0.0085 + Vector((0.0, 0.0, zs + 0.0075))
            s_dir = (p_end - p_start).normalized()
            n_dir = rad_v
            b_dir = s_dir.cross(n_dir).normalized()
            n_dir = b_dir.cross(s_dir).normalized()

            s_rings: list[list[bmesh.types.BMVert]] = []
            for st_i in range(4):
                sf = st_i / 3.0
                arch = math.sin(sf * math.pi) * 0.0026
                c = p_start.lerp(p_end, sf) + rad_v * arch
                ring = []
                for j in range(6):
                    phi = (j / 6.0) * 2.0 * math.pi
                    ring.append(bm_st.verts.new(c + (n_dir * math.cos(phi) + b_dir * math.sin(phi)) * stitch_r))
                s_rings.append(ring)

            for st_i in range(3):
                for j in range(6):
                    jn = (j + 1) % 6
                    f = bm_st.faces.new(
                        (s_rings[st_i][j], s_rings[st_i + 1][j], s_rings[st_i + 1][jn], s_rings[st_i][jn])
                    )
                    f.smooth = True
                    for lp in f.loops:
                        lp[uv_st].uv = (st_i / 3.0, j / 6.0)
            for end_ring, rev in ((s_rings[0], True), (s_rings[-1], False)):
                c_pos = sum((v.co for v in end_ring), Vector()) / len(end_ring)
                cv = bm_st.verts.new(c_pos)
                for j in range(6):
                    jn = (j + 1) % 6
                    verts = (cv, end_ring[jn], end_ring[j]) if rev else (cv, end_ring[j], end_ring[jn])
                    f = bm_st.faces.new(verts)
                    f.smooth = True
                    for lp in f.loops:
                        lp[uv_st].uv = (0.5, 0.5)

    bmesh.ops.recalc_face_normals(bm_st, faces=bm_st.faces)
    created.append(_link_bm("KollemaStitches", bm_st, stitch_mat))
    return created


def build_royal_seal_assembly(
    sampler: ParchmentSurfaceSampler,
    seal_mat: bpy.types.Material,
    brass_mat: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Build an ornate double-rimmed stamped royal seal medallion cradled in a brass bezel."""
    created: list[bpy.types.Object] = []
    ang = SEAL_ANGLE
    r_belt_front = sampler.raw_radius(ang, 0.0) + 0.0082
    cx = r_belt_front * math.cos(ang)
    cy = r_belt_front * math.sin(ang)

    radial_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
    rot_quat = radial_dir.to_track_quat("Z", "Y")
    xform = Matrix.Translation((cx, cy, 0.0)) @ rot_quat.to_matrix().to_4x4()

    # 1. Outer antique brass seal bezel collar
    bezel_r = 0.056
    bezel_profile = [
        (bezel_r * 0.72, -0.002),
        (bezel_r * 1.04, 0.000),
        (bezel_r * 1.08, 0.006),
        (bezel_r * 0.96, 0.011),
        (bezel_r * 0.85, 0.005),
        (bezel_r * 0.72, 0.002),
    ]
    bezel_obj = scroll_common.build_lathe_mesh(
        "RoyalSealBrassBezel",
        bezel_profile,
        z_base=0.0,
        direction=1,
        segments=36,
        material=brass_mat,
    )
    bezel_obj.matrix_world = xform
    bpy.context.view_layer.objects.active = bezel_obj
    bezel_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bezel_obj.select_set(False)
    created.append(bezel_obj)

    # 2. Double-rimmed stamped medallion seal (`SealMaterial`)
    seal_r = 0.050
    seal_t = 0.020
    seal_profile = [
        (0.0, 0.001),
        (seal_r * 0.96, 0.002),
        (seal_r * 1.00, seal_t * 0.48),
        (seal_r * 0.91, seal_t * 0.96),
        (seal_r * 0.80, seal_t * 0.56),
        (seal_r * 0.70, seal_t * 1.00),
        (seal_r * 0.59, seal_t * 0.58),
        (seal_r * 0.38, seal_t * 0.88),
        (0.0, seal_t * 0.92),
    ]
    seal_obj = scroll_common.build_lathe_mesh(
        "RoyalSealMedallion",
        seal_profile,
        z_base=0.0,
        direction=1,
        segments=36,
        material=seal_mat,
    )
    seal_obj.matrix_world = xform
    bpy.context.view_layer.objects.active = seal_obj
    seal_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    seal_obj.select_set(False)

    mesh = seal_obj.data
    uv_layer = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
    inv_xform = xform.inverted()
    inv_span = 1.0 / (seal_r * 2.10)
    for poly in mesh.polygons:
        for loop_idx in poly.loop_indices:
            v_world = mesh.vertices[mesh.loops[loop_idx].vertex_index].co
            v_local = inv_xform @ v_world
            u = 0.5 + v_local.x * inv_span
            w = 0.5 + v_local.y * inv_span
            uv_layer.data[loop_idx].uv = (u, w)
    mesh.update()
    created.append(seal_obj)
    return created


def build_great_scroll() -> None:
    scroll_common.reset_scene()
    mats = scroll_common.build_pbr_materials()

    parchment_mat = mats["ParchmentMaterial"]
    wood_mat = mats["WoodMaterial"]
    brass_mat = mats["AntiqueBrassMaterial"]
    cord_mat = mats["CordMaterial"]
    seal_mat = mats["SealMaterial"]

    # 1. Thick 6.5-turn Archimedean spiral parchment core
    parchment_obj = scroll_common.build_archimedean_scroll_mesh(
        name="GreatScrollParchment",
        turns=TURNS,
        r_inner=R_INNER,
        r_outer=R_OUTER,
        height=PARCHMENT_HEIGHT,
        sheet_thickness=SHEET_THICKNESS,
        deckle_amp=DECKLE_AMP,
        flap_angle=FLAP_ANGLE,
        radial_steps=165,
        height_steps=16,
        seed=SEED,
        flap_target_angle=FLAP_TARGET_ANGLE,
        waist_cinch=WAIST_CINCH,
        material=parchment_mat,
    )

    p_mesh = parchment_obj.data
    p_uv = p_mesh.uv_layers.active
    if p_uv is not None:
        for loop_uv in p_uv.data:
            loop_uv.uv.x *= TURNS
        p_mesh.update()

    # Build BVH surface sampler against the actual parchment mesh
    sampler = ParchmentSurfaceSampler(parchment_obj)

    # 2. Central olivewood dowel shaft
    spindle_extent = GUARD_Z_OFFSET + GUARD_HALF_THICK + 0.020
    scroll_common.build_wooden_spindle(
        name="GreatScrollSpindle",
        z_min=-spindle_extent,
        z_max=spindle_extent,
        radius=SPINDLE_RADIUS,
        segments=28,
        material=wood_mat,
    )

    # 3. Pierced carved olivewood & brass `atzei chaim` parchment-guard discs (top & bottom)
    build_atzei_chaim_guard("AtzeiChaimTop", GUARD_Z_OFFSET, wood_mat, brass_mat)
    build_atzei_chaim_guard("AtzeiChaimBottom", -GUARD_Z_OFFSET, wood_mat, brass_mat)

    # 4. Ornate multi-ringed olivewood & antique brass ceremonial finials
    finial_z_base = GUARD_Z_OFFSET + GUARD_HALF_THICK * 0.90
    build_ceremonial_finial("GreatFinialTop", finial_z_base, direction=1, wood_mat=wood_mat, brass_mat=brass_mat)
    build_ceremonial_finial("GreatFinialBottom", -finial_z_base, direction=-1, wood_mat=wood_mat, brass_mat=brass_mat)

    # 5. Visible stitched `kollema` parchment seam ridge & sinew cross-stitches
    build_kollema_seam(sampler=sampler, parchment_mat=parchment_mat, stitch_mat=wood_mat)

    # 6. Wide braided ceremonial waist belt (`CordMaterial`)
    bh = BELT_HALF_HEIGHT
    belt_prof = [
        (-0.001, -bh),
        (0.0055, -bh * 0.90),
        (0.0080, -bh * 0.52),
        (0.0092, 0.0),
        (0.0080, bh * 0.52),
        (0.0055, bh * 0.90),
        (-0.001, bh),
    ]
    build_contoured_band(
        name="CeremonialWaistBelt",
        sampler=sampler,
        z_center=0.0,
        profile_tz=belt_prof,
        radial_steps=96,
        uv_u_repeat=6.0,
        material=cord_mat,
    )

    # Twin raised braided binding cords riding cleanly atop the ceremonial belt
    cord_prof = [
        (0.0068, -0.0052),
        (0.0108, -0.0058),
        (0.0142, -0.0032),
        (0.0150, 0.0),
        (0.0142, 0.0032),
        (0.0108, 0.0058),
        (0.0068, 0.0052),
    ]
    build_contoured_band(
        name="CeremonialTieCordTop",
        sampler=sampler,
        z_center=0.014,
        profile_tz=cord_prof,
        radial_steps=96,
        uv_u_repeat=8.0,
        material=cord_mat,
    )
    build_contoured_band(
        name="CeremonialTieCordBottom",
        sampler=sampler,
        z_center=-0.014,
        profile_tz=cord_prof,
        radial_steps=96,
        uv_u_repeat=8.0,
        material=cord_mat,
    )

    # 7. Dual antique brass trim rings bordering top & bottom of the wide belt
    ring_prof = [
        (-0.0005, -0.0046),
        (0.0072, -0.0038),
        (0.0102, 0.0),
        (0.0072, 0.0038),
        (-0.0005, 0.0046),
    ]
    build_contoured_band(
        name="BeltBrassTrimTop",
        sampler=sampler,
        z_center=bh + 0.0035,
        profile_tz=ring_prof,
        radial_steps=96,
        uv_u_repeat=4.0,
        material=brass_mat,
    )
    build_contoured_band(
        name="BeltBrassTrimBottom",
        sampler=sampler,
        z_center=-(bh + 0.0035),
        profile_tz=ring_prof,
        radial_steps=96,
        uv_u_repeat=4.0,
        material=brass_mat,
    )

    # 8. Ornate double-rimmed royal seal medallion + brass bezel
    build_royal_seal_assembly(sampler=sampler, seal_mat=seal_mat, brass_mat=brass_mat)

    # Normalize & export GLB, then render preview
    glb_path = PROJECT_DIR / "public" / "models" / "scroll_great.glb"
    preview_path = BLENDER_DIR / "previews" / "scroll_great_preview.png"

    scroll_common.export_scroll_glb(glb_path, normalize_height=1.0, jpeg_quality=76)
    scroll_common.render_preview_png(preview_path, resolution=(960, 960), samples=32)

    total_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == "MESH")
    total_tris = sum(
        sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
        for o in bpy.context.scene.objects
        if o.type == "MESH"
    )
    size_kb = glb_path.stat().st_size / 1024.0
    print(f"GREAT_SCROLL_STATS size_kb={size_kb:.1f} verts={total_verts} tris={total_tris}")


if __name__ == "__main__":
    build_great_scroll()
