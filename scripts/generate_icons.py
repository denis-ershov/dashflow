import os
from PIL import Image, ImageDraw

# Палитра Swiss Light / Tactical Precision (DashFlow)
BG_COLOR = (248, 250, 252, 255)      # #F8FAFC
BORDER_COLOR = (203, 213, 225, 255)  # #CBD5E1
CHARCOAL = (20, 26, 35, 255)         # #141A23
AMBER = (240, 168, 48, 255)          # #F0A830


def render_bento_logo(size: int) -> Image.Image:
    """Рендерит основной логотип DashFlow (Swiss Bento Grid) с 4x-суперсэмплингом."""
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Внешний squircle-фон с тонкой границей
    pad = max(1, round(s * 0.03))
    outer_r = round(s * 0.22)
    border_w = max(2, round(s * 0.02))
    draw.rounded_rectangle(
        [pad, pad, s - pad - 1, s - pad - 1],
        radius=outer_r,
        fill=BG_COLOR,
        outline=BORDER_COLOR,
        width=border_w,
    )

    # Внутренняя bento-сетка (4 сбалансированных блока)
    inset = round(s * 0.19)
    inner_w = s - inset * 2
    inner_h = s - inset * 2
    gap = max(2, round(s * 0.045))
    tile_r = max(2, round(s * 0.04))

    left_w = round((inner_w - gap) * 0.44)
    right_x = inset + left_w + gap
    right_w = inner_w - left_w - gap

    top_h = round((inner_h - gap) * 0.50)
    bottom_y = inset + top_h + gap
    bottom_h = inner_h - top_h - gap

    sub_w = (right_w - gap) // 2
    sub2_x = right_x + sub_w + gap
    sub2_w = right_w - sub_w - gap

    # 1. Левый высокий графитовый блок
    draw.rounded_rectangle(
        [inset, inset, inset + left_w, inset + inner_h],
        radius=tile_r,
        fill=CHARCOAL,
    )
    # 2. Правый верхний янтарный фокус-блок
    draw.rounded_rectangle(
        [right_x, inset, right_x + right_w, inset + top_h],
        radius=tile_r,
        fill=AMBER,
    )
    # 3 и 4. Два нижних графитовых блока
    draw.rounded_rectangle(
        [right_x, bottom_y, right_x + sub_w, bottom_y + bottom_h],
        radius=tile_r,
        fill=CHARCOAL,
    )
    draw.rounded_rectangle(
        [sub2_x, bottom_y, sub2_x + sub2_w, bottom_y + bottom_h],
        radius=tile_r,
        fill=CHARCOAL,
    )

    return img.resize((size, size), Image.Resampling.LANCZOS)


BENTO_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="16" y="16" width="480" height="480" rx="112" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="10" />
  <rect x="98" y="98" width="130" height="316" rx="20" fill="#141A23" />
  <rect x="250" y="98" width="164" height="148" rx="20" fill="#F0A830" />
  <rect x="250" y="268" width="72" height="146" rx="18" fill="#141A23" />
  <rect x="342" y="268" width="72" height="146" rx="18" fill="#141A23" />
</svg>
"""

ALT_D_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="16" y="16" width="480" height="480" rx="112" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="10" />
  <rect x="132" y="106" width="84" height="300" rx="8" fill="#141A23" />
  <path d="M 234 106 H 260 A 144 144 0 0 1 404 246 H 322 A 64 64 0 0 0 260 186 H 234 Z" fill="#F0A830" />
  <path d="M 322 266 H 404 A 144 144 0 0 1 260 406 H 234 V 326 H 260 A 64 64 0 0 0 322 266 Z" fill="#141A23" />
</svg>
"""


def generate_icons():
    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    output_dir = os.path.join(root_dir, "src", "public", "icons")
    brand_dir = os.path.join(root_dir, "docs", "brand")
    os.makedirs(output_dir, exist_ok=True)
    os.makedirs(brand_dir, exist_ok=True)

    for size in [16, 32, 48, 128, 512]:
        icon = render_bento_logo(size)
        out_path = os.path.join(output_dir, f"icon-{size}.png")
        icon.save(out_path, "PNG", optimize=True)
        print(f"Generated: {out_path} ({size}x{size})")

    render_bento_logo(512).save(os.path.join(output_dir, "icon.png"), "PNG", optimize=True)

    with open(os.path.join(output_dir, "icon.svg"), "w", encoding="utf-8") as f:
        f.write(BENTO_SVG)

    with open(os.path.join(brand_dir, "logo-bento.svg"), "w", encoding="utf-8") as f:
        f.write(BENTO_SVG)

    with open(os.path.join(brand_dir, "logo-alt-d.svg"), "w", encoding="utf-8") as f:
        f.write(ALT_D_SVG)

    print("Generated SVG assets in src/public/icons and docs/brand")


if __name__ == "__main__":
    generate_icons()
