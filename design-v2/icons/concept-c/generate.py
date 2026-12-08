import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
SS = 4
N = 1024 * SS

INK = (0x12, 0x11, 0x18)
INK_HI = (0x26, 0x23, 0x3A)
ON_BRAND = (0x15, 0x12, 0x2B)
LAV_HI = (0xE2, 0xDB, 0xFF)
LAV = (0xB9, 0xAB, 0xFF)
LAV_LO = (0x93, 0x81, 0xEE)
RIM_HI = (0xCB, 0xC0, 0xFF)
RIM_LO = (0x84, 0x71, 0xE2)
EDGE = (0x5B, 0x4B, 0xB8)
EDGE_LO = (0x2A, 0x22, 0x5E)
FOIL_HI = (0xFF, 0xDE, 0x9C)
FOIL = (0xF0, 0xB2, 0x54)
FOIL_LO = (0xB0, 0x6E, 0x1C)

Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
WHITE = np.full((N, N, 3), 255, np.float32)


def solid(c):
    return np.broadcast_to(np.array(c, np.float32), (N, N, 3))


def lerp(c1, c2, t):
    t = np.clip(t, 0, 1)[..., None]
    return np.array(c1, np.float32) * (1 - t) + np.array(c2, np.float32) * t


def disc(cx, cy, r, feather=1.5):
    d = np.sqrt((X - cx) ** 2 + (Y - cy) ** 2)
    return np.clip((r - d) / feather + 0.5, 0, 1)


def comp(dst_rgb, dst_a, src_rgb, src_a):
    sa = src_a[..., None]
    out_a = sa + dst_a[..., None] * (1 - sa)
    out_rgb = (src_rgb * sa + dst_rgb * dst_a[..., None] * (1 - sa)) / np.maximum(out_a, 1e-6)
    return out_rgb, out_a[..., 0]


def blur(m, r):
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def t_mask(cx, cy, s):
    img = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(img)
    bar_w, bar_h, stem_w = s * 0.86, s * 0.23, s * 0.265
    top = cy - s * 0.5
    rr = s * 0.07
    d.rounded_rectangle([cx - bar_w / 2, top, cx + bar_w / 2, top + bar_h], radius=rr, fill=255)
    d.rounded_rectangle([cx - stem_w / 2, top + bar_h * 0.5, cx + stem_w / 2, top + s], radius=rr, fill=255)
    return np.asarray(img, np.float32) / 255


def coin(cx, cy, R, shadow=True):
    rgb = np.zeros((N, N, 3), np.float32)
    a = np.zeros((N, N), np.float32)
    depth = 0.085 * R
    if shadow:
        sh = Image.new("L", (N, N), 0)
        ImageDraw.Draw(sh).ellipse([cx - R * 0.96, cy + depth + R * 0.06 - R * 0.92, cx + R * 0.96, cy + depth + R * 0.06 + R * 0.92], fill=255)
        sa = np.asarray(sh.filter(ImageFilter.GaussianBlur(R * 0.09)), np.float32) / 255 * 0.55
        rgb, a = comp(rgb, a, solid((0, 0, 0)), sa)
    edge = np.zeros((N, N), np.float32)
    for i in range(21):
        edge = np.maximum(edge, disc(cx, cy + depth * i / 20, R))
    side = np.clip(np.abs(X - cx) / R, 0, 1)
    rgb, a = comp(rgb, a, lerp(EDGE, EDGE_LO, side ** 2.5), edge)

    face = disc(cx, cy, R)
    lx, ly = cx - 0.45 * R, cy - 0.6 * R
    dl = np.sqrt((X - lx) ** 2 + (Y - ly) ** 2) / (1.9 * R)
    rgb, a = comp(rgb, a, lerp(RIM_HI, RIM_LO, dl * 1.15), face)
    hl = np.clip(face - disc(cx, cy + R * 0.02, R), 0, 1)
    rgb, a = comp(rgb, a, WHITE, blur(hl, R * 0.006) * face * 0.75)

    Rf, fw = 0.79 * R, 0.058 * R
    foil = np.clip(disc(cx, cy, Rf + fw) - disc(cx, cy, Rf), 0, 1)
    ang = np.arctan2(Y - cy, X - cx)
    shine = 0.5 + 0.5 * np.cos(2 * (ang + 2.3))
    foil_rgb = lerp(FOIL_LO, FOIL, shine * 1.6)
    foil_rgb = np.where((shine > 0.62)[..., None], lerp(FOIL, FOIL_HI, (shine - 0.62) * 2.6), foil_rgb)
    rgb, a = comp(rgb, a, foil_rgb, foil)

    Ri = Rf
    cen = disc(cx, cy, Ri)
    dc = np.sqrt((X - (cx - 0.35 * Ri)) ** 2 + (Y - (cy - 0.45 * Ri)) ** 2) / (1.75 * Ri)
    cen_rgb = lerp(LAV_HI, LAV, dc * 1.7)
    cen_rgb = np.where((dc > 0.59)[..., None], lerp(LAV, LAV_LO, (dc - 0.59) * 2.3), cen_rgb)
    u = ((X - cx) - (Y - cy)) / Ri
    v = ((X - cx) + (Y - cy)) / Ri
    sheen = np.exp(-((v + 0.75) / 0.18) ** 2) * 0.22
    cen_rgb = cen_rgb + (255 - cen_rgb) * sheen[..., None]
    rgb, a = comp(rgb, a, cen_rgb, cen)
    ish = blur(np.clip(cen - disc(cx, cy + Ri * 0.045, Ri), 0, 1), Ri * 0.025) * cen
    rgb, a = comp(rgb, a, solid(ON_BRAND), ish * 0.35)

    gs = Ri * 0.92
    gy = cy + Ri * 0.01
    g = t_mask(cx, gy, gs)
    g_lo = t_mask(cx, gy + R * 0.018, gs)
    rgb, a = comp(rgb, a, WHITE, blur(np.clip(g_lo - g, 0, 1), R * 0.006) * 0.3 * cen)
    rgb, a = comp(rgb, a, solid(ON_BRAND), g * cen)
    return rgb, a


def silhouette(cx, cy, R):
    depth = 0.085 * R
    sil = np.zeros((N, N), np.float32)
    for i in range(21):
        sil = np.maximum(sil, disc(cx, cy + depth * i / 20, R))
    Rf, fw = 0.79 * R, 0.058 * R
    ring = np.clip(disc(cx, cy, Rf + fw) - disc(cx, cy, Rf), 0, 1)
    g = t_mask(cx, cy + Rf * 0.01, Rf * 0.92)
    return np.clip(sil - ring - g, 0, 1)


def background():
    d = np.sqrt((X - N * 0.5) ** 2 + (Y - N * 0.28) ** 2) / (N * 0.85)
    return lerp(INK_HI, INK, d * 1.2)


def save(path, rgb, a=None):
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    if a is None:
        im = Image.fromarray(rgb, "RGB")
    else:
        im = Image.fromarray(np.dstack([rgb, (np.clip(a, 0, 1) * 255).astype(np.uint8)]), "RGBA")
    im.resize((1024, 1024), Image.LANCZOS).save(path)


os.makedirs(OUT, exist_ok=True)
C = N / 2
bg = background()
save(f"{OUT}/android-icon-background.png", bg)

crgb, ca = coin(C, C - N * 0.022, N * 0.345)
irgb, _ = comp(bg, np.ones((N, N), np.float32), crgb, ca)
save(f"{OUT}/icon.png", irgb)

Rfg = N * 0.255
fy = C - N * 0.016
frgb, fa = coin(C, fy, Rfg)
save(f"{OUT}/android-icon-foreground.png", frgb, fa)
save(f"{OUT}/android-icon-monochrome.png", WHITE, silhouette(C, fy, Rfg))
print("ok")
