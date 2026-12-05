#!/usr/bin/env python3
"""Generate museum-grade 1024x1024 PBR texture maps for ancient Bible scrolls.

Pure Python + Pillow (PIL) implementation — fast, deterministic, zero extra deps.
Outputs PNG maps into `<script_dir>/textures/`.
"""

from __future__ import annotations

import math
import os
import random
from pathlib import Path
from typing import Sequence

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

TEX_SIZE = 1024
OUT_DIR = Path(__file__).resolve().parent / "textures"


def make_tileable_octave(grid_size: int, out_size: int, rng: random.Random) -> Image.Image:
    """Create a smooth tileable noise octave via periodic grid interpolation."""
    # Generate a small tileable grid and tile 2x2 before bicubic upsampling so edges wrap seamlessly
    small = Image.new("L", (grid_size, grid_size))
    vals = [rng.randint(0, 255) for _ in range(grid_size * grid_size)]
    small.putdata(vals)
    # Tile 3x3 and crop center so bicubic filter wraps seamlessly
    tiled = Image.new("L", (grid_size * 3, grid_size * 3))
    for ty in range(3):
        for tx in range(3):
            tiled.paste(small, (tx * grid_size, ty * grid_size))
    up = tiled.resize((out_size * 3, out_size * 3), Image.Resampling.BICUBIC)
    return up.crop((out_size, out_size, out_size * 2, out_size * 2))


def make_fbm(
    size: int,
    octaves: Sequence[tuple[int, float]],
    seed: int,
    anisotropic_x: float = 1.0,
    anisotropic_y: float = 1.0,
) -> Image.Image:
    """Build a multi-octave seamless fBm grayscale image [0..255]."""
    rng = random.Random(seed)
    acc = [0.0] * (size * size)
    total_w = 0.0

    for grid_res, weight in octaves:
        gx = max(4, int(round(grid_res * anisotropic_x)))
        gy = max(4, int(round(grid_res * anisotropic_y)))
        small = Image.new("L", (gx, gy))
        small.putdata([rng.randint(0, 255) for _ in range(gx * gy)])
        tiled = Image.new("L", (gx * 3, gy * 3))
        for ty in range(3):
            for tx in range(3):
                tiled.paste(small, (tx * gx, ty * gy))
        up = tiled.resize((size * 3, size * 3), Image.Resampling.BICUBIC).crop(
            (size, size, size * 2, size * 2)
        )
        data = up.tobytes()
        for idx, b in enumerate(data):
            acc[idx] += b * weight
        total_w += weight

    inv = 1.0 / max(total_w, 1e-6)
    out = bytes(max(0, min(255, int(v * inv))) for v in acc)
    img = Image.new("L", (size, size))
    img.frombytes(out)
    return img


def fast_fbm(
    size: int,
    octaves: Sequence[tuple[int, float]],
    seed: int,
    anisotropic_x: float = 1.0,
    anisotropic_y: float = 1.0,
) -> Image.Image:
    """Fast C-accelerated multi-octave seamless fBm using PIL ImageChops.blend."""
    rng = random.Random(seed)
    base: Image.Image | None = None
    w_sum = 0.0
    for grid_res, weight in octaves:
        gx = max(4, min(size, int(round(grid_res * anisotropic_x))))
        gy = max(4, min(size, int(round(grid_res * anisotropic_y))))
        if gx >= 256 and gy >= 256:
            # High-frequency octave via C effect_noise for speed
            oct_img = Image.effect_noise((size, size), 32.0)
        else:
            small = Image.new("L", (gx, gy))
            small.putdata([rng.randint(0, 255) for _ in range(gx * gy)])
            tiled = Image.new("L", (gx * 3, gy * 3))
            for ty in range(3):
                for tx in range(3):
                    tiled.paste(small, (tx * gx, ty * gy))
            oct_img = tiled.resize((size * 3, size * 3), Image.Resampling.BICUBIC).crop(
                (size, size, size * 2, size * 2)
            )
        if base is None:
            base = oct_img
            w_sum = weight
        else:
            alpha = weight / (w_sum + weight)
            base = ImageChops.blend(base, oct_img, alpha)
            w_sum += weight
    assert base is not None
    return base


def height_to_normal(height: Image.Image, strength: float = 2.4) -> Image.Image:
    """Convert grayscale heightmap to tangent-space RGB normal map in C."""
    hx_m = ImageChops.offset(height, 1, 0)
    hx_p = ImageChops.offset(height, -1, 0)
    hy_m = ImageChops.offset(height, 0, 1)
    hy_p = ImageChops.offset(height, 0, -1)

    scale = 2.0 / max(strength, 0.01)
    # DirectX/OpenGL tangent normal: +X right, +Y up (flipped relative to image +Y down)
    nx = ImageChops.subtract(hx_m, hx_p, scale=scale, offset=128)
    ny = ImageChops.subtract(hy_p, hy_m, scale=scale, offset=128)
    nz = Image.new("L", height.size, 246)
    return Image.merge("RGB", (nx, ny, nz))


def remap_grayscale(img: Image.Image, out_min: int, out_max: int) -> Image.Image:
    """Linearly remap [0..255] grayscale into [out_min..out_max] after auto-contrast."""
    norm = ImageOps.autocontrast(img, cutoff=1)
    span = out_max - out_min
    lut = [max(0, min(255, int(out_min + (i / 255.0) * span))) for i in range(256)]
    return norm.point(lut)


def colorize_ramp(gray: Image.Image, stops: Sequence[tuple[float, tuple[int, int, int]]]) -> Image.Image:
    """Map grayscale [0..255] through a multi-stop RGB color ramp using a 256-entry LUT."""
    norm = ImageOps.autocontrast(gray, cutoff=0.5)
    r_lut: list[int] = []
    g_lut: list[int] = []
    b_lut: list[int] = []

    for i in range(256):
        t = i / 255.0
        if t <= stops[0][0]:
            c = stops[0][1]
        elif t >= stops[-1][0]:
            c = stops[-1][1]
        else:
            c = stops[-1][1]
            for j in range(len(stops) - 1):
                t0, c0 = stops[j]
                t1, c1 = stops[j + 1]
                if t0 <= t <= t1:
                    f = (t - t0) / max(t1 - t0, 1e-6)
                    c = (
                        int(c0[0] + (c1[0] - c0[0]) * f),
                        int(c0[1] + (c1[1] - c0[1]) * f),
                        int(c0[2] + (c1[2] - c0[2]) * f),
                    )
                    break
        r_lut.append(c[0])
        g_lut.append(c[1])
        b_lut.append(c[2])

    r_ch = norm.point(r_lut)
    g_ch = norm.point(g_lut)
    b_ch = norm.point(b_lut)
    return Image.merge("RGB", (r_ch, g_ch, b_ch))


# ============================================================================
# 1. Parchment / Aged Calfskin Vellum Maps
# ============================================================================

def generate_parchment_maps() -> None:
    s = TEX_SIZE
    rng = random.Random(1042)

    # Organic vellum mottling + subtle horizontal papyrus/laid-line grain
    mottle = fast_fbm(
        s,
        [(6, 0.40), (14, 0.30), (32, 0.18), (72, 0.12), (160, 0.08)],
        seed=101,
    )
    laid_grain = fast_fbm(
        s,
        [(18, 0.30), (48, 0.35), (128, 0.25), (320, 0.10)],
        seed=202,
        anisotropic_x=0.35,
        anisotropic_y=2.2,
    )
    micro_fiber = fast_fbm(
        s,
        [(96, 0.4), (256, 0.6)],
        seed=303,
    )

    # Fine horizontal laid lines pattern
    laid_strip = Image.new("L", (1, s))
    laid_vals = [
        int(128 + 26 * math.sin(y * 0.42) + 12 * math.sin(y * 1.15 + 0.7))
        for y in range(s)
    ]
    laid_strip.putdata(laid_vals)
    laid_lines = laid_strip.resize((s, s), Image.Resampling.NEAREST)

    combined_tone = ImageChops.blend(mottle, laid_grain, 0.34)
    combined_tone = ImageChops.blend(combined_tone, laid_lines, 0.12)
    combined_tone = ImageChops.blend(combined_tone, micro_fiber, 0.10)

    # Warm aged calfskin vellum ramp centered around #E5D3B3 (229, 211, 179)
    albedo = colorize_ramp(
        combined_tone,
        [
            (0.00, (194, 165, 122)),  # deep warm vellum shadow
            (0.28, (216, 192, 152)),  # aged amber-cream
            (0.55, (229, 211, 179)),  # #E5D3B3 target vellum
            (0.82, (238, 224, 196)),  # sunlit calfskin highlight
            (1.00, (245, 234, 210)),
        ],
    )

    # Warm edge browning / foxing near top (v~1) and bottom (v~0) and slight margin foxing
    edge_mask = Image.new("L", (1, s))
    edge_vals: list[int] = []
    for y in range(s):
        v = y / (s - 1)
        # Stronger darkening within top/bottom 9% of sheet height
        d_edge = min(v, 1.0 - v)
        if d_edge < 0.11:
            t = 1.0 - d_edge / 0.11
            val = int(255 * (t ** 1.7) * 0.55)
        else:
            val = 0
        edge_vals.append(val)
    edge_mask.putdata(edge_vals)
    edge_mask = edge_mask.resize((s, s), Image.Resampling.NEAREST)
    # Break edge mask organically with mottle
    edge_mask = ImageChops.multiply(edge_mask, ImageOps.invert(mottle).point(lambda p: min(255, int(p * 1.25))))
    browning = Image.new("RGB", (s, s), (146, 106, 62))
    albedo = Image.composite(browning, albedo, edge_mask)

    # Subtle foxing spots (organic aged freckles near margins and sparse across sheet)
    fox_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(fox_layer)
    for _ in range(190):
        fx = rng.randint(0, s - 1)
        # Bias toward top/bottom margins while still leaving some across center
        if rng.random() < 0.65:
            fy = rng.choice([rng.randint(10, 150), rng.randint(s - 150, s - 10)])
        else:
            fy = rng.randint(120, s - 120)
        rx = rng.randint(2, 9)
        ry = rng.randint(2, 7)
        alpha = rng.randint(14, 38)
        fdraw.ellipse((fx - rx, fy - ry, fx + rx, fy + ry), fill=(138, 96, 52, alpha))
    fox_layer = fox_layer.filter(ImageFilter.GaussianBlur(radius=2.2))
    albedo = Image.alpha_composite(albedo.convert("RGBA"), fox_layer).convert("RGB")

    # Ultra-faint archaic script columns + dry-point ruled lines
    script_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(script_layer)
    col_count = 4
    col_margin_x = 46
    col_gap = 42
    col_w = (s - 2 * col_margin_x - (col_count - 1) * col_gap) // col_count
    top_margin = 104
    bot_margin = s - 104
    line_step = 22

    for col in range(col_count):
        cx0 = col_margin_x + col * (col_w + col_gap)
        cx1 = cx0 + col_w
        # Vertical column bounding dry-point line (very faint)
        sdraw.line([(cx0 - 6, top_margin - 8), (cx0 - 6, bot_margin + 6)], fill=(150, 118, 82, 16), width=1)
        for y in range(top_margin, bot_margin, line_step):
            # Subtle dry-point ruled horizontal line
            sdraw.line([(cx0, y + 7), (cx1, y + 7)], fill=(152, 122, 86, 15), width=1)
            # Calligraphic archaic script strokes (right-to-left square/uncial feel)
            x = cx0 + rng.randint(0, 6)
            line_end = cx1 - rng.randint(0, 26)
            while x < line_end - 8:
                glyph_w = rng.randint(5, 10)
                glyph_h = rng.randint(6, 10)
                gy = y + rng.randint(-1, 1)
                ink_a = rng.randint(24, 46)
                ink_col = (108, 78, 48, ink_a)
                # Top serif bar + vertical/diagonal strokes mimicking ancient Aramaic/Hebrew/uncial script
                sdraw.line([(x, gy), (x + glyph_w, gy + rng.randint(-1, 1))], fill=ink_col, width=2)
                sdraw.line([(x + glyph_w - 1, gy), (x + glyph_w - 2, gy + glyph_h)], fill=ink_col, width=1)
                if rng.random() < 0.7:
                    sdraw.line([(x + 1, gy + 1), (x + 1, gy + glyph_h - 1)], fill=ink_col, width=1)
                if rng.random() < 0.45:
                    sdraw.line([(x, gy + glyph_h), (x + glyph_w, gy + glyph_h)], fill=ink_col, width=1)
                x += glyph_w + rng.randint(2, 5)
                if rng.random() < 0.16:
                    x += rng.randint(4, 8)  # word space

    script_layer = script_layer.filter(ImageFilter.GaussianBlur(radius=0.55))
    albedo = Image.alpha_composite(albedo.convert("RGBA"), script_layer).convert("RGB")
    albedo.save(OUT_DIR / "parchment_albedo.png", optimize=True)

    # Parchment Normal Map: fibrous micro-grain + subtle horizontal creases + laid lines
    crease_strip = Image.new("L", (1, s))
    crease_vals = [
        int(128 + 20 * math.sin(y * 0.095 + 0.4 * math.sin(y * 0.02)) + 14 * math.sin(y * 0.42))
        for y in range(s)
    ]
    crease_strip.putdata(crease_vals)
    creases = crease_strip.resize((s, s), Image.Resampling.NEAREST)

    height_p = ImageChops.blend(micro_fiber, laid_grain, 0.42)
    height_p = ImageChops.blend(height_p, creases, 0.28)
    height_p = height_p.filter(ImageFilter.GaussianBlur(radius=0.4))
    normal_p = height_to_normal(height_p, strength=2.1)
    normal_p.save(OUT_DIR / "parchment_normal.png", optimize=True)

    # Parchment Roughness Map: realistic matte-satin 0.65 - 0.88 (166..224)
    rough_raw = ImageChops.blend(mottle, micro_fiber, 0.45)
    # Slightly smoother on raised burnished crests, rougher in edge/creases
    rough_p = remap_grayscale(rough_raw, 166, 224)
    rough_p.save(OUT_DIR / "parchment_roughness.png", optimize=True)


# ============================================================================
# 2. Mediterranean Olivewood / Walnut Maps
# ============================================================================

def generate_wood_maps() -> None:
    s = TEX_SIZE
    # Axial grain stretched vertically along V (y axis)
    base_grain = fast_fbm(
        s,
        [(16, 0.45), (36, 0.30), (84, 0.15), (180, 0.10)],
        seed=404,
        anisotropic_x=2.4,
        anisotropic_y=0.22,
    )
    pores = fast_fbm(
        s,
        [(96, 0.45), (256, 0.55)],
        seed=505,
        anisotropic_x=3.0,
        anisotropic_y=0.35,
    )

    # Sinusoidal growth-ring modulation warped by fbm
    warp_bytes = base_grain.tobytes()
    ring_bytes = bytearray(s * s)
    for y in range(s):
        row_off = y * s
        v_term = math.sin(y * 0.018) * 0.6
        for x in range(s):
            w = warp_bytes[row_off + x] / 255.0
            phase = (x / s) * 14.0 * math.pi + w * 7.5 + v_term
            ring = 0.5 + 0.5 * math.sin(phase)
            ring_bytes[row_off + x] = max(0, min(255, int((ring * 0.72 + w * 0.28) * 255)))
    rings = Image.new("L", (s, s))
    rings.frombytes(bytes(ring_bytes))

    grain_mix = ImageChops.blend(rings, pores, 0.22)

    # Rich dark Mediterranean olivewood / walnut #3A2314 - #5A3822
    albedo = colorize_ramp(
        grain_mix,
        [
            (0.00, (36, 20, 11)),   # deep walnut figure vein
            (0.25, (58, 35, 20)),   # #3A2314
            (0.58, (78, 48, 28)),   # warm mid olivewood
            (0.85, (90, 56, 34)),   # #5A3822
            (1.00, (112, 72, 43)),  # warm golden-brown highlight streak
        ],
    )
    albedo.save(OUT_DIR / "wood_albedo.png", optimize=True)

    # Wood Normal Map
    height_w = ImageChops.blend(rings, pores, 0.45)
    normal_w = height_to_normal(height_w, strength=2.6)
    normal_w.save(OUT_DIR / "wood_normal.png", optimize=True)

    # Wood Roughness Map: hand-rubbed satin wood 0.35 - 0.58 (89..148)
    rough_w = remap_grayscale(ImageOps.invert(grain_mix), 89, 148)
    rough_w.save(OUT_DIR / "wood_roughness.png", optimize=True)


# ============================================================================
# 3. Antique Bronze / Brass Maps
# ============================================================================

def generate_brass_maps() -> None:
    s = TEX_SIZE
    patina = fast_fbm(
        s,
        [(10, 0.38), (28, 0.32), (72, 0.20), (192, 0.10)],
        seed=606,
    )
    # Fine horizontal lathe/brushed tool marks
    lathe = fast_fbm(
        s,
        [(32, 0.25), (120, 0.45), (300, 0.30)],
        seed=707,
        anisotropic_x=0.2,
        anisotropic_y=3.5,
    )
    brass_mix = ImageChops.blend(patina, lathe, 0.38)

    # Aged antique bronze/brass #B8924A with subtle patina darkening in crevices
    albedo = colorize_ramp(
        brass_mix,
        [
            (0.00, (98, 74, 34)),    # aged bronze patina crevice
            (0.30, (148, 114, 54)),  # antique warm bronze
            (0.60, (184, 146, 74)),  # #B8924A primary antique brass
            (0.88, (206, 170, 96)),  # burnished brass rim
            (1.00, (220, 188, 116)),
        ],
    )
    albedo.save(OUT_DIR / "brass_albedo.png", optimize=True)

    # Brass Roughness: 0.25 - 0.45 (64..115) — crevices slightly rougher than burnished peaks
    rough_b = remap_grayscale(ImageOps.invert(brass_mix), 64, 115)
    rough_b.save(OUT_DIR / "brass_roughness.png", optimize=True)

    # Brass Normal Map: subtle lathe brushing + aged micro-pitting
    normal_b = height_to_normal(brass_mix, strength=1.5)
    normal_b.save(OUT_DIR / "brass_normal.png", optimize=True)


# ============================================================================
# 4. Woven Linen / Leather Braid Cord Maps (Neutral Light Base for Tinting)
# ============================================================================

def generate_cord_maps() -> None:
    s = TEX_SIZE
    # Woven diagonal cord braid heightfield
    fiber = fast_fbm(s, [(64, 0.4), (192, 0.6)], seed=808)
    braid_bytes = bytearray(s * s)
    for y in range(s):
        row_off = y * s
        for x in range(s):
            u = (x / s) * 18.0 * math.pi
            v = (y / s) * 18.0 * math.pi
            strand1 = math.sin(u + v)
            strand2 = math.sin(u - v)
            weave = 0.5 + 0.28 * strand1 + 0.22 * strand2
            # Add fine sub-thread twist
            twist = 0.08 * math.sin((u + v) * 4.0)
            val = max(0.0, min(1.0, weave + twist))
            braid_bytes[row_off + x] = int(val * 255)
    braid = Image.new("L", (s, s))
    braid.frombytes(bytes(braid_bytes))

    cord_mix = ImageChops.blend(braid, fiber, 0.24)

    # Light neutral warm white #E0D8CC so Three.js tints cleanly by tradition!
    albedo = colorize_ramp(
        cord_mix,
        [
            (0.00, (176, 168, 155)),  # braid groove shadow
            (0.45, (214, 206, 194)),
            (0.70, (224, 216, 204)),  # #E0D8CC target neutral warm white
            (1.00, (242, 236, 226)),  # linen fiber crest
        ],
    )
    albedo.save(OUT_DIR / "cord_albedo.png", optimize=True)

    normal_c = height_to_normal(cord_mix, strength=3.0)
    normal_c.save(OUT_DIR / "cord_normal.png", optimize=True)

    rough_c = remap_grayscale(ImageOps.invert(cord_mix), 178, 226)
    rough_c.save(OUT_DIR / "cord_roughness.png", optimize=True)


# ============================================================================
# 5. Stamped Wax / Clay Seal Maps (Neutral Light Base for Tinting)
# ============================================================================

def generate_seal_maps() -> None:
    s = TEX_SIZE
    wax_grain = fast_fbm(s, [(12, 0.35), (36, 0.35), (128, 0.30)], seed=909)
    # Concentric stamped impression rings centered at (0.5, 0.5)
    stamp = Image.new("L", (s, s), 128)
    sdraw = ImageDraw.Draw(stamp)
    cx = cy = s // 2
    # Outer raised wax rim + inner beaded signet ring
    sdraw.ellipse((cx - 420, cy - 420, cx + 420, cy + 420), outline=235, width=44)
    sdraw.ellipse((cx - 350, cy - 350, cx + 350, cy + 350), outline=72, width=18)
    sdraw.ellipse((cx - 300, cy - 300, cx + 300, cy + 300), outline=210, width=12)
    # Subtle rosette/starburst signet emblem inside seal
    for k in range(12):
        ang = (k / 12.0) * 2.0 * math.pi
        x1 = cx + int(math.cos(ang) * 70)
        y1 = cy + int(math.sin(ang) * 70)
        x2 = cx + int(math.cos(ang) * 230)
        y2 = cy + int(math.sin(ang) * 230)
        sdraw.line([(x1, y1), (x2, y2)], fill=205, width=14)
    sdraw.ellipse((cx - 88, cy - 88, cx + 88, cy + 88), fill=215, outline=85, width=10)
    stamp = stamp.filter(ImageFilter.GaussianBlur(radius=4.5))

    seal_mix = ImageChops.blend(stamp, wax_grain, 0.32)

    # Neutral warm off-white #E2DAD0 so Three.js tints cleanly by tradition
    albedo = colorize_ramp(
        seal_mix,
        [
            (0.00, (182, 174, 162)),
            (0.50, (226, 218, 206)),
            (1.00, (245, 240, 232)),
        ],
    )
    albedo.save(OUT_DIR / "seal_albedo.png", optimize=True)

    normal_s = height_to_normal(seal_mix, strength=2.8)
    normal_s.save(OUT_DIR / "seal_normal.png", optimize=True)

    rough_s = remap_grayscale(ImageOps.invert(seal_mix), 108, 168)
    rough_s.save(OUT_DIR / "seal_roughness.png", optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generate_parchment_maps()
    generate_wood_maps()
    generate_brass_maps()
    generate_cord_maps()
    generate_seal_maps()
    files = sorted(OUT_DIR.glob("*.png"))
    print(f"Generated {len(files)} PBR textures in {OUT_DIR}:")
    for p in files:
        print(f"  {p.name:28s} {p.stat().st_size // 1024:4d} KB")


if __name__ == "__main__":
    main()
