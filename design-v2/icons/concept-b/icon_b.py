import sys, os
from PIL import Image, ImageDraw, ImageFilter

INK_BG = (0x12, 0x11, 0x18)
INK = (0xEE, 0xED, 0xF7)
BRAND = (0xB9, 0xAB, 0xFF)
FOIL = (0xF0, 0xB2, 0x54)
OUT = (0xFF, 0x93, 0x9A)
SS = 4


def variants():
    v = {}
    # shapes: (kind, color, x0, y0, x1, y1) centered coords in 1024 space
    v['A'] = [
        ('rect', INK, -290, -250, 290, -130),
        ('rect', BRAND, -290, -100, 290, -78),
        ('rect', INK, -125, -48, -22, 270),
        ('rect', INK, 22, -48, 125, 270),
    ]
    v['B'] = [
        ('rect', BRAND, -290, -250, 290, -130),
        ('rect', INK, -125, -100, -22, 270),
        ('rect', INK, 22, -100, 125, 270),
    ]
    v['C'] = [
        ('rect', INK, -290, -250, 290, -130),
        ('rect', INK, -135, -130, -30, 270),
        ('rect', INK, 30, -130, 135, 270),
        ('rect', OUT, -9, -100, 9, 270),
    ]
    return v


def draw_symbol(shapes, size, scale=1.0, mono=None, dy=0):
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    k = S / 1024 * scale
    cx, cy = S / 2, S / 2 + dy * S / 1024
    for kind, col, x0, y0, x1, y1 in shapes:
        c = mono if mono else col
        box = [cx + x0 * k, cy + y0 * k, cx + x1 * k - 1, cy + y1 * k - 1]
        if kind == 'rect':
            d.rectangle(box, fill=c + (255,))
        elif kind == 'round':
            d.rounded_rectangle(box, radius=min(x1 - x0, y1 - y0) * k / 2, fill=c + (255,))
    return img.resize((size, size), Image.LANCZOS)


def full_icon(shapes, size=1024, scale=1.0, dy=0):
    bg = Image.new('RGBA', (size, size), INK_BG + (255,))
    bg.alpha_composite(draw_symbol(shapes, size, scale, dy=dy))
    return bg


def mask(img, shape, size):
    im = img.resize((size, size), Image.LANCZOS)
    S = size * SS
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    if shape == 'circle':
        d.ellipse([0, 0, S - 1, S - 1], fill=255)
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
    m = m.resize((size, size), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), m)
    return out


def adaptive_visible(bg, fg):
    comp = bg.copy().convert('RGBA')
    comp.alpha_composite(fg)
    a = 1024 // 6
    return comp.crop((a, a, 1024 - a, 1024 - a))
