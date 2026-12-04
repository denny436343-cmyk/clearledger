#!/usr/bin/env python3
"""Generate crisp multi-resolution ClearLedger app icons (icon.png & icon.ico)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parent


def draw_clearledger_icon(size: int = 512) -> Image.Image:
    # Render at 4x supersampling for clean anti-aliased edges
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Outer rounded square background with subtle gradient bands
    margin = int(s * 0.05)
    radius = int(s * 0.22)
    bg_box = [margin, margin, s - margin, s - margin]

    # Create vertical gradient mask inside rounded rectangle
    grad = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grad)
    top_rgb = (15, 118, 110)     # #0f766e deep emerald-teal
    bot_rgb = (12, 34, 42)       # #0c222a deep slate-teal
    for y in range(margin, s - margin):
        t = (y - margin) / max(1, (s - 2 * margin))
        r = int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * t)
        g = int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * t)
        b = int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * t)
        gdraw.line([(margin, y), (s - margin, y)], fill=(r, g, b, 255))

    mask = Image.new("L", (s, s), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle(bg_box, radius=radius, fill=255)
    img.paste(grad, (0, 0), mask)

    # Subtle inner border highlight
    stroke_w = max(2, int(s * 0.014))
    draw.rounded_rectangle(
        [margin + stroke_w, margin + stroke_w, s - margin - stroke_w, s - margin - stroke_w],
        radius=max(4, radius - stroke_w),
        outline=(45, 212, 191, 90),
        width=stroke_w,
    )

    # Ledger sheet card inside icon
    card_l = int(s * 0.22)
    card_t = int(s * 0.19)
    card_r = int(s * 0.78)
    card_b = int(s * 0.81)
    card_rad = int(s * 0.07)
    draw.rounded_rectangle(
        [card_l, card_t, card_r, card_b],
        radius=card_rad,
        fill=(248, 250, 249, 255),
    )

    # Top header bar inside ledger sheet
    hdr_h = int(s * 0.11)
    draw.rounded_rectangle(
        [card_l, card_t, card_r, card_t + hdr_h],
        radius=card_rad,
        fill=(20, 184, 166, 255),
    )
    # Square off bottom corners of header bar
    draw.rectangle(
        [card_l, card_t + hdr_h // 2, card_r, card_t + hdr_h],
        fill=(20, 184, 166, 255),
    )

    # Three ledger row lines + aligned right-hand balance pills
    row_x1 = int(s * 0.285)
    row_r = int(s * 0.715)
    row_h = int(s * 0.036)
    row_specs = [
        (0.375, 0.22, (15, 118, 110, 235)),
        (0.495, 0.27, (15, 118, 110, 180)),
        (0.615, 0.19, (15, 118, 110, 130)),
    ]
    for y_frac, label_w, accent_col in row_specs:
        ry = int(s * y_frac)
        # Left ledger entry label bar
        draw.rounded_rectangle(
            [row_x1, ry, row_x1 + int(s * label_w), ry + row_h],
            radius=row_h // 2,
            fill=(30, 41, 59, 210),
        )
        # Right aligned numeric bar
        num_w = int(s * 0.12)
        draw.rounded_rectangle(
            [row_r - num_w, ry, row_r, ry + row_h],
            radius=row_h // 2,
            fill=accent_col,
        )

    # Bottom crisp emerald reconciliation badge (circle + checkmark)
    badge_r = int(s * 0.135)
    badge_cx = int(s * 0.73)
    badge_cy = int(s * 0.73)
    # Outer ring shadow/cutout
    ring_pad = int(s * 0.022)
    draw.ellipse(
        [
            badge_cx - badge_r - ring_pad,
            badge_cy - badge_r - ring_pad,
            badge_cx + badge_r + ring_pad,
            badge_cy + badge_r + ring_pad,
        ],
        fill=(12, 34, 42, 255),
    )
    draw.ellipse(
        [
            badge_cx - badge_r,
            badge_cy - badge_r,
            badge_cx + badge_r,
            badge_cy + badge_r,
        ],
        fill=(16, 185, 129, 255),
    )

    # Checkmark stroke
    ck_w = max(4, int(s * 0.036))
    p1 = (badge_cx - int(badge_r * 0.44), badge_cy + int(badge_r * 0.02))
    p2 = (badge_cx - int(badge_r * 0.10), badge_cy + int(badge_r * 0.36))
    p3 = (badge_cx + int(badge_r * 0.46), badge_cy - int(badge_r * 0.30))
    draw.line([p1, p2, p3], fill=(255, 255, 255, 255), width=ck_w, joint="curve")
    # Rounded line caps
    for pt in (p1, p2, p3):
        r_cap = ck_w // 2
        draw.ellipse([pt[0] - r_cap, pt[1] - r_cap, pt[0] + r_cap, pt[1] + r_cap], fill=(255, 255, 255, 255))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def generate_android_icons(master: Image.Image) -> None:
    res_dir = OUT_DIR.parent / "android" / "app" / "src" / "main" / "res"
    if not res_dir.exists():
        return

    launcher_sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    fg_sizes = {
        "mipmap-mdpi": 108,
        "mipmap-hdpi": 162,
        "mipmap-xhdpi": 216,
        "mipmap-xxhdpi": 324,
        "mipmap-xxxhdpi": 432,
    }

    for folder, px in launcher_sizes.items():
        target = res_dir / folder
        target.mkdir(parents=True, exist_ok=True)
        resized = master.resize((px, px), Image.Resampling.LANCZOS)
        resized.save(target / "ic_launcher.png", format="PNG")

        # Circular mask for ic_launcher_round.png
        circle_mask = Image.new("L", (px, px), 0)
        ImageDraw.Draw(circle_mask).ellipse([0, 0, px - 1, px - 1], fill=255)
        round_img = Image.new("RGBA", (px, px), (0, 0, 0, 0))
        round_img.paste(resized, (0, 0), circle_mask)
        round_img.save(target / "ic_launcher_round.png", format="PNG")

        # Adaptive icon foreground with Android 66% safe zone padding
        fg_px = fg_sizes[folder]
        inner_px = int(fg_px * 0.68)
        fg_img = Image.new("RGBA", (fg_px, fg_px), (0, 0, 0, 0))
        inner = master.resize((inner_px, inner_px), Image.Resampling.LANCZOS)
        offset = (fg_px - inner_px) // 2
        fg_img.paste(inner, (offset, offset), inner)
        fg_img.save(target / "ic_launcher_foreground.png", format="PNG")


def main() -> None:
    master = draw_clearledger_icon(512)
    png_path = OUT_DIR / "icon.png"
    ico_path = OUT_DIR / "icon.ico"

    master.save(png_path, format="PNG")
    master.save(
        ico_path,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    generate_android_icons(master)
    print(f"Generated {png_path}, {ico_path}, and Android mipmap icons")


if __name__ == "__main__":
    main()
