import sys
from PIL import Image, ImageDraw, ImageFont

D = sys.argv[1]
icon = Image.open(f"{D}/icon.png").convert("RGBA")
fg = Image.open(f"{D}/android-icon-foreground.png").convert("RGBA")
bgi = Image.open(f"{D}/android-icon-background.png").convert("RGBA")
mono = Image.open(f"{D}/android-icon-monochrome.png").convert("RGBA")
adaptive = Image.alpha_composite(bgi, fg)
font = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 22)

W, H = 1700, 1240
sheet = Image.new("RGB", (W, H), (40, 40, 46))
d = ImageDraw.Draw(sheet)


def mask(size, kind):
    m = Image.new("L", (size * 4, size * 4), 0)
    md = ImageDraw.Draw(m)
    if kind == "circle":
        md.ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
    elif kind == "squircle":
        md.rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=int(size * 4 * 0.225), fill=255)
    else:
        md.rectangle([0, 0, size * 4, size * 4], fill=255)
    return m.resize((size, size), Image.LANCZOS)


def paste(img, x, y, size, kind="square", crop_adaptive=False):
    src = img
    if crop_adaptive:
        c = int(1024 * 0.1667)
        src = img.crop((c, c, 1024 - c, 1024 - c))
    t = src.resize((size, size), Image.LANCZOS)
    sheet.paste(t, (x, y), mask(size, kind) if kind != "square" else t)


x = 30
for s in (512, 192, 96, 48):
    paste(icon, x, 40, s)
    d.text((x, 40 + s + 8), f"{s}px", fill=(200, 200, 210), font=font)
    x += s + 40

y0 = 640
for wi, (wall, label) in enumerate([((22, 22, 28), "dark wallpaper"), ((232, 228, 220), "light wallpaper")]):
    x0 = 30 + wi * 830
    d.rectangle([x0, y0, x0 + 800, y0 + 560], fill=wall)
    d.text((x0 + 16, y0 + 10), label, fill=(150, 150, 160) if wi == 0 else (90, 90, 100), font=font)
    xx = x0 + 30
    for s in (160, 96, 48):
        paste(icon, xx, y0 + 60, s, "squircle")
        paste(adaptive, xx, y0 + 60 + 190, s, "circle", crop_adaptive=True)
        xx += s + 40
    # monochrome themed
    tint = Image.new("RGBA", (1024, 1024), (60, 56, 80, 255) if wi == 0 else (214, 208, 236, 255))
    mcol = Image.new("RGBA", (1024, 1024), (205, 196, 255, 255) if wi == 0 else (60, 48, 140, 255))
    mono_t = Image.composite(mcol, tint, mono.split()[3])
    paste(mono_t, xx + 20, y0 + 60, 96, "circle", crop_adaptive=True)
    paste(mono_t, xx + 20, y0 + 60 + 190, 48, "circle", crop_adaptive=True)
    d.text((xx + 20, y0 + 165), "themed", fill=(150, 150, 160) if wi == 0 else (90, 90, 100), font=font)
    d.text((x0 + 30, y0 + 470), "rounded-square (icon.png)  /  circle (adaptive fg+bg)", fill=(150, 150, 160) if wi == 0 else (90, 90, 100), font=font)
sheet.save(f"{D}/preview.png")
print("preview ok")
