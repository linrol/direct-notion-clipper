#!/usr/bin/env python3
"""Generate crisp, supersampled PNG icons (16, 48, 128) for DirectClip."""

import os
from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def draw_icon(size: int) -> Image.Image:
    # Render at 4x resolution for ultra-clean antialiasing
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Rounded dark obsidian/slate badge background with subtle border
    pad = int(s * 0.04)
    radius = int(s * 0.24)

    # Subtle gradient fill via horizontal bands clipped to rounded rect
    mask = Image.new("L", (s, s), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle([pad, pad, s - pad - 1, s - pad - 1], radius=radius, fill=255)

    bg = Image.new("RGBA", (s, s), (17, 24, 39, 255))
    bg_draw = ImageDraw.Draw(bg)
    top_col = (24, 24, 36)       # deep obsidian indigo-black
    bot_col = (46, 36, 78)       # subtle obsidian purple undertone
    for y in range(s):
        t = y / max(s - 1, 1)
        r = int(top_col[0] + (bot_col[0] - top_col[0]) * t)
        g = int(top_col[1] + (bot_col[1] - top_col[1]) * t)
        b = int(top_col[2] + (bot_col[2] - top_col[2]) * t)
        bg_draw.line([(0, y), (s, y)], fill=(r, g, b, 255))

    img.paste(bg, (0, 0), mask)

    # Crisp subtle border highlight
    border_w = max(2, int(s * 0.025))
    draw.rounded_rectangle(
        [pad + border_w // 2, pad + border_w // 2, s - pad - border_w // 2 - 1, s - pad - border_w // 2 - 1],
        radius=radius,
        outline=(139, 92, 246, 150),
        width=border_w,
    )

    # Stylized Notion-page card + Direct lightning/clip glyph
    # Document card silhouette (clean crisp white)
    cx, cy = s * 0.48, s * 0.50
    card_w = s * 0.44
    card_h = s * 0.56
    x0 = int(cx - card_w / 2)
    y0 = int(cy - card_h / 2)
    x1 = int(cx + card_w / 2)
    y1 = int(cy + card_h / 2)
    card_r = max(2, int(s * 0.07))

    draw.rounded_rectangle([x0, y0, x1, y1], radius=card_r, fill=(250, 250, 252, 255))

    # Three clean content lines inside card (only if size >= 32 or scaled cleanly)
    line_h = max(3, int(s * 0.042))
    line_x0 = int(x0 + card_w * 0.18)
    line_r = line_h // 2
    # Line 1 (header bar - obsidian violet)
    draw.rounded_rectangle(
        [line_x0, int(y0 + card_h * 0.22), int(x0 + card_w * 0.72), int(y0 + card_h * 0.22) + line_h],
        radius=line_r,
        fill=(124, 58, 237, 255),
    )
    # Line 2
    draw.rounded_rectangle(
        [line_x0, int(y0 + card_h * 0.44), int(x0 + card_w * 0.82), int(y0 + card_h * 0.44) + line_h],
        radius=line_r,
        fill=(71, 85, 105, 220),
    )
    # Line 3 (highlighted amber bar representing web highlighter!)
    draw.rounded_rectangle(
        [line_x0, int(y0 + card_h * 0.66), int(x0 + card_w * 0.65), int(y0 + card_h * 0.66) + line_h],
        radius=line_r,
        fill=(245, 158, 11, 255),
    )

    # Direct bolt badge in bottom-right corner (vibrant emerald/violet accent)
    bx, by = int(s * 0.72), int(s * 0.71)
    br = int(s * 0.19)
    draw.ellipse([bx - br, by - br, bx + br, by + br], fill=(124, 58, 237, 255), outline=(24, 24, 36, 255), width=max(2, int(s * 0.028)))

    # Lightning bolt polygon inside badge (symbolizing direct-token speed)
    bolt = [
        (bx + int(br * 0.12), by - int(br * 0.58)),
        (bx - int(br * 0.42), by + int(br * 0.06)),
        (bx - int(br * 0.02), by + int(br * 0.06)),
        (bx - int(br * 0.14), by + int(br * 0.58)),
        (bx + int(br * 0.44), by - int(br * 0.08)),
        (bx + int(br * 0.04), by - int(br * 0.08)),
    ]
    draw.polygon(bolt, fill=(255, 255, 255, 255))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main():
    for size in (16, 48, 128):
        icon = draw_icon(size)
        out_path = os.path.join(OUT_DIR, f"icon{size}.png")
        icon.save(out_path, format="PNG")
        print(f"Generated {out_path} ({size}x{size})")


if __name__ == "__main__":
    main()
