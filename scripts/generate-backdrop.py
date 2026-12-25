#!/usr/bin/env python3
"""
Generate a seamless 4K (4096x2048) 360-degree equirectangular winter night alpine
panorama (public/bg/winter-sky.jpg) for the 3D Christmas Tree sky dome.

Note: Crisp pinpoint stars are rendered in real-time 3D GLSL (zero texture pixelation!).
This panorama focuses on silky-smooth atmospheric sky gradients, flowing aurora
curtains, realistic fractal jagged alpine snow peaks, mist layers, distant pine
forest silhouettes, and warm glowing village valley bokeh.
"""

import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT_PATH = Path(__file__).resolve().parent.parent / "public" / "bg" / "winter-sky.jpg"
W, H = 4096, 2048


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def clamp(v: float, lo: float = 0.0, hi: float = 255.0) -> int:
    return int(max(lo, min(hi, v)))


def periodic_fbm(u: float, octaves: list[tuple[int, float, float]], ridged: bool = False) -> float:
    val = 0.0
    for freq, amp, phase in octaves:
        s = math.sin(2.0 * math.pi * freq * u + phase)
        if ridged:
            s = 1.0 - abs(s)
            s = s * s
        val += amp * s
    return val


def build_sky_base(rng: random.Random) -> Image.Image:
    # Build smooth atmospheric twilight sky & aurora at 1024x512 then bicubic upscale to 4096x2048
    # (gives ultra-silky noise-free gradients and runs in < 1 second!)
    sw, sh = 1024, 512
    img = Image.new("RGB", (sw, sh))
    px = img.load()

    stops = [
        (0.00, (4, 8, 20)),
        (0.20, (8, 17, 38)),
        (0.40, (15, 31, 62)),
        (0.52, (26, 49, 86)),
        (0.58, (44, 68, 102)),  # luminous alpine dusk horizon
        (0.63, (18, 31, 52)),
        (0.76, (9, 17, 31)),
        (1.00, (5, 10, 20)),
    ]

    row_colors = []
    for y in range(sh):
        v = y / (sh - 1)
        col = stops[-1][1]
        for i in range(len(stops) - 1):
            v0, c0 = stops[i]
            v1, c1 = stops[i + 1]
            if v0 <= v <= v1:
                t = (v - v0) / max(v1 - v0, 1e-6)
                t = t * t * (3 - 2 * t)
                col = (
                    lerp(c0[0], c1[0], t),
                    lerp(c0[1], c1[1], t),
                    lerp(c0[2], c1[2], t),
                )
                break
        row_colors.append(col)

    for x in range(sw):
        u = x / sw
        a_wave = 0.55 + 0.45 * math.sin(2 * math.pi * 2 * u + 0.6)
        a_center = 0.30 + 0.055 * math.sin(2 * math.pi * 2 * u + 1.1) + 0.02 * math.sin(2 * math.pi * 5 * u)
        mw_center = 0.23 + 0.13 * math.sin(2 * math.pi * u - 0.8)
        warm_band = 0.4 + 0.6 * (0.5 + 0.5 * math.sin(2 * math.pi * 3 * u + 0.4))
        streak_mod = 0.72 + 0.28 * math.sin(2 * math.pi * 16 * u + 0.5)

        for y in range(sh):
            v = y / (sh - 1)
            r, g, b = row_colors[y]

            # Smooth Gaussian-enveloped aurora (zero hard vertical cutoffs!)
            sky_mask = math.exp(-((v - 0.33) / 0.22) ** 2)
            dy = (v - a_center) / 0.10
            curtain = math.exp(-dy * dy * 2.0) * a_wave * sky_mask * streak_mod * 0.45
            r += curtain * 28
            g += curtain * 116
            b += curtain * 136

            # Soft Milky Way nebula band
            mdy = (v - mw_center) / 0.12
            mw = math.exp(-mdy * mdy * 2.2) * sky_mask * 0.2
            r += mw * 88
            g += mw * 82
            b += mw * 126

            # Warm golden winter twilight horizon mist
            hz = math.exp(-((v - 0.58) / 0.045) ** 2)
            r += hz * warm_band * 46
            g += hz * warm_band * 30
            b += hz * warm_band * 14

            px[x, y] = (clamp(r), clamp(g), clamp(b))

    return img.resize((W, H), Image.Resampling.BICUBIC).convert("RGBA")


def draw_mountain_layer(
    base_v: float,
    octaves: list[tuple[int, float, float]],
    top_col: tuple[int, int, int],
    bot_col: tuple[int, int, int],
    mist_alpha: int,
    blur_radius: float,
) -> Image.Image:
    # Build silhouette mask at full 4K resolution for crisp jagged rocky ridges
    mask = Image.new("L", (W, H), 0)
    mdraw = ImageDraw.Draw(mask)
    pts = []
    for x in range(0, W + 1, 2):
        u = x / W
        h = periodic_fbm(u, octaves, ridged=True)
        y = int((base_v - h) * H)
        pts.append((x, y))
    mdraw.polygon([(0, H)] + pts + [(W, H)], fill=255)

    # Vertical atmospheric depth gradient inside mountain silhouette (lighter snowy peak -> darker valley base)
    grad = Image.new("RGBA", (1, H))
    gpx = grad.load()
    y_start = int((base_v - 0.14) * H)
    y_end = int((base_v + 0.14) * H)
    for y in range(H):
        t = max(0.0, min(1.0, (y - y_start) / max(1, y_end - y_start)))
        r = clamp(lerp(top_col[0], bot_col[0], t))
        g = clamp(lerp(top_col[1], bot_col[1], t))
        b = clamp(lerp(top_col[2], bot_col[2], t))
        gpx[0, y] = (r, g, b, mist_alpha)

    grad_full = grad.resize((W, H), Image.Resampling.BILINEAR)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    layer.paste(grad_full, (0, 0), mask)

    if blur_radius > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(radius=blur_radius))
    return layer


def main():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    rng = random.Random(20261225)

    img = build_sky_base(rng)

    # 1. Soft Luminous Winter Moon high on one side of the sky
    moon_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    mdraw = ImageDraw.Draw(moon_layer)
    mx, my = int(W * 0.22), int(H * 0.26)
    mdraw.ellipse((mx - 62, my - 62, mx + 62, my + 62), fill=(255, 246, 224, 90))
    moon_glow = moon_layer.filter(ImageFilter.GaussianBlur(radius=42))
    img = Image.alpha_composite(img, moon_glow)

    moon_disc = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ddraw = ImageDraw.Draw(moon_disc)
    ddraw.ellipse((mx - 22, my - 22, mx + 22, my + 22), fill=(255, 250, 238, 225))
    moon_disc = moon_disc.filter(ImageFilter.GaussianBlur(radius=1.2))
    img = Image.alpha_composite(img, moon_disc)

    # 2. Realistic Jagged Multi-Octave Alpine Mountain Ranges (NO cartoon outline!)
    far_octaves = [
        (3, 0.048, 0.4),
        (7, 0.028, 1.9),
        (13, 0.015, 0.8),
        (25, 0.008, 2.4),
        (47, 0.004, 1.1),
        (89, 0.002, 3.3),
    ]
    mid_octaves = [
        (2, 0.036, 2.1),
        (5, 0.024, 0.3),
        (11, 0.013, 3.8),
        (23, 0.007, 1.2),
        (43, 0.0035, 2.9),
        (83, 0.0018, 0.7),
    ]
    near_octaves = [
        (4, 0.020, 1.3),
        (9, 0.012, 4.2),
        (19, 0.006, 2.7),
        (37, 0.003, 0.5),
        (71, 0.0015, 1.8),
    ]

    far_m = draw_mountain_layer(0.585, far_octaves, (56, 82, 118), (18, 32, 56), 235, 3.0)
    mid_m = draw_mountain_layer(0.625, mid_octaves, (34, 54, 84), (11, 21, 38), 248, 1.6)
    near_m = draw_mountain_layer(0.655, near_octaves, (16, 28, 46), (6, 12, 24), 255, 0.8)

    img = Image.alpha_composite(img, far_m)
    img = Image.alpha_composite(img, mid_m)

    # Soft valley mist band between mid & near mountains for dreamy aerial depth
    mist = Image.new("RGBA", (1, H), (0, 0, 0, 0))
    mpx = mist.load()
    for y in range(H):
        v = y / (H - 1)
        a = int(math.exp(-((v - 0.625) / 0.032) ** 2) * 58)
        mpx[0, y] = (140, 175, 215, a)
    img = Image.alpha_composite(img, mist.resize((W, H), Image.Resampling.BILINEAR))

    img = Image.alpha_composite(img, near_m)

    # 3. Crisp Distant Pine Forest Silhouette along the Horizon
    forest = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(forest)
    horizon_base = int(H * 0.658)
    for i in range(760):
        tx = int((i / 760) * W + rng.uniform(-4, 4)) % W
        th = rng.randint(24, 62)
        tw = int(th * rng.uniform(0.28, 0.4))
        ty = horizon_base + rng.randint(-12, 14)
        fdraw.polygon(
            [(tx, ty - th), (tx - tw, ty + 14), (tx + tw, ty + 14)],
            fill=(6, 12, 22, 250),
        )
    fdraw.rectangle((0, horizon_base + 10, W, H), fill=(6, 12, 22, 245))
    forest = forest.filter(ImageFilter.GaussianBlur(radius=1.0))
    img = Image.alpha_composite(img, forest)

    # 4. Distant Warm Golden Alpine Village Bokeh Lights
    lights = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ldraw = ImageDraw.Draw(lights)
    for c in [0.10, 0.29, 0.48, 0.67, 0.85]:
        for _ in range(22):
            lx = int(((c + rng.gauss(0, 0.028)) % 1.0) * W)
            ly = int((0.654 + rng.uniform(-0.006, 0.012)) * H)
            r = rng.uniform(2.2, 4.8)
            col = rng.choice([
                (255, 214, 134, 210),
                (255, 192, 108, 195),
                (255, 236, 180, 200),
            ])
            ldraw.ellipse((lx - r, ly - r, lx + r, ly + r), fill=col)

    lights_halo = lights.filter(ImageFilter.GaussianBlur(radius=9.0))
    img = Image.alpha_composite(img, lights_halo)
    img = Image.alpha_composite(img, lights)

    final_rgb = img.convert("RGB")
    final_rgb.save(OUT_PATH, format="JPEG", quality=88, optimize=True, progressive=True)
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"[OK] Generated 4K seamless alpine panorama: {OUT_PATH} ({W}x{H}, {size_kb:.0f} KB)")


if __name__ == "__main__":
    main()
