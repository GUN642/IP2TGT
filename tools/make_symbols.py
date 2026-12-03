"""Erzeugt die Hubschraubersymbole für die Target Approach Plate (img/sym/*.png + js/symbols.js).
CH-53 / LUH (H145M): Vorlagen vom Nutzer (Chalk 1-3 bzw. 1,2,4), fehlende Varianten werden ergänzt.
CH-47: im gleichen Stil gezeichnet. Maßstab je Bild: Meter pro Pixel, Bezugspunkt = Rotormitte.
Aufruf: python3 tools/make_symbols.py <ordner-mit-vorlagen>"""
import sys, json, math
from PIL import Image, ImageDraw
import numpy as np

SRC = sys.argv[1]
OUT = "img/sym/"
Y = (255, 236, 0, 255)
meta = {}

def save(im, name, typ, chalk, cx, cy, mpp):
    im.save(OUT + name + ".png", optimize=True)
    meta.setdefault(typ, {})[str(chalk)] = {"src": f"img/sym/{name}.png", "cx": round(cx, 1), "cy": round(cy, 1), "mpp": round(mpp, 5), "w": im.width, "h": im.height}

def deyellow(im):
    """gelbe Markierung entfernen: gelbe Pixel durch Nachbarfarbe ersetzen"""
    a = np.array(im.convert("RGBA")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    yel = ((r + g) / 2 - b > 35) & (r > 110) & (g > 100) & (a[..., 3] > 20)
    # Kantenpixel mitnehmen (Antialiasing)
    m = yel.copy()
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            m |= np.roll(np.roll(yel, dy, 0), dx, 1)
    yel = m
    out = a.copy()
    H, W = yel.shape
    ys, xs = np.nonzero(yel)
    for y, x in zip(ys, xs):
        for d in range(1, 30):
            cand = [(y, x - d), (y, x + d), (y - d, x), (y + d, x)]
            vals = [a[cy, cx] for cy, cx in cand if 0 <= cy < H and 0 <= cx < W and not yel[cy, cx]]
            if vals:
                v = np.mean(vals, axis=0)
                out[y, x] = v
                break
    return Image.fromarray(out.astype(np.uint8), "RGBA")

def mark(im, chalk, cx, cy, size, nose, width):
    """Chalk-Markierung: 1 Linie längs, 2 Kreuz, 3 Dreieck, 4 Quadrat; size ~ Rotorradius in px"""
    S = 4
    big = Image.new("RGBA", (im.width * S, im.height * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    w = int(width * S)
    P = lambda x, y: (x * S, y * S)
    if chalk == 1 or chalk == 2:
        d.line([P(cx, nose), P(cx, cy + size * 0.95)], fill=Y, width=w)
    if chalk == 2:
        d.line([P(cx - size * 0.75, cy), P(cx + size * 0.75, cy)], fill=Y, width=w)
    if chalk == 3:
        r = size * 1.05
        pts = [P(cx + r * math.sin(a), cy - r * math.cos(a)) for a in (0, 2 * math.pi / 3, 4 * math.pi / 3)]
        d.line(pts + [pts[0]], fill=Y, width=w, joint="curve")
    if chalk == 4:
        h = size * 0.62
        d.rectangle([P(cx - h, cy - h), P(cx + h, cy + h)], outline=Y, width=w)
    big = big.resize(im.size, Image.LANCZOS)
    out = im.copy()
    out.alpha_composite(big)
    return out

RED = (230, 0, 0, 255)
# Rote Querstriche großer Hubschrauber (wie Vorlage CH-53 Chalk 1/2): Lage in Metern zur Rotormitte
BAR_W, BAR_T = 17.7, 0.8  # Breite, Strichstärke

def bars(im, cx, cy, mpp, top_m, bottom_m):
    """waagerechte rote Striche bei top_m (vor der Rotormitte) und bottom_m (dahinter)"""
    S = 4
    big = Image.new("RGBA", (im.width * S, im.height * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    for ym in (top_m, -bottom_m):
        y = (cy - ym / mpp) * S
        x0, x1 = (cx - BAR_W / 2 / mpp) * S, (cx + BAR_W / 2 / mpp) * S
        t = BAR_T / mpp * S / 2
        d.rectangle([x0, y - t, x1, y + t], fill=RED)
    big = big.resize(im.size, Image.LANCZOS)
    out = im.copy()
    out.alpha_composite(big)
    return out

# ---- CH-53 (Rotor 24,08 m) ----
ch = {1: ("ad6b6094", 318, 313, 606), 2: ("d6895db5", 333.5, 349, 583), 3: ("11dd128c", 353.5, 349, 583)}
for k, (f, cx, cy, span) in ch.items():
    im = Image.open(f"{SRC}/{f}-image.png").convert("RGBA")
    if k == 3:  # Vorlage ohne rote Striche: wie bei Chalk 1/2 ergänzen
        im = bars(im, cx, cy, 24.08 / span, 10.85, 13.8)
    save(im, f"ch53_{k}", "CH53", k, cx, cy, 24.08 / span)
# Grundsymbol (Chalk 4 und ab 5): Vorlage Chalk 1 ohne gelbe Linie, rote Striche bleiben
base = deyellow(Image.open(f"{SRC}/ad6b6094-image.png").convert("RGBA"))
save(base, "ch53_0", "CH53", 0, 318, 313, 24.08 / 606)
save(mark(base, 4, 318, 313, 303, 0, 14), "ch53_4", "CH53", 4, 318, 313, 24.08 / 606)

# ---- LUH H145M (Rotor 11,0 m) ----
luh = {1: ("28e4520f", 156, 153, 294), 2: ("0185b2b4", 152, 153, 286), 4: ("20918e1e", 156.5, 153, 295)}
for k, (f, cx, cy, span) in luh.items():
    save(Image.open(f"{SRC}/{f}-image.png").convert("RGBA"), f"luh_{k}", "H145", k, cx, cy, 11.0 / span)
lb = deyellow(Image.open(f"{SRC}/28e4520f-image.png").convert("RGBA"))
save(lb, "luh_0", "H145", 0, 156, 153, 11.0 / 294)
save(mark(lb, 3, 156, 153, 118, 0, 10), "luh_3", "H145", 3, 156, 153, 11.0 / 294)

# ---- CH-47F (2 x Rotor 18,29 m, Rotorabstand 11,94 m, Rumpf 15,5 x 3,8 m) ----
PPM = 25  # Pixel pro Meter
W, H = int(19.2 * PPM), int(33.0 * PPM)
S = 4
cx, cy = W / 2, H / 2
img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
def p(xm, ym):  # Meter (x rechts, y vorn) -> Pixel
    return ((cx + xm * PPM) * S, (cy - ym * PPM) * S)
body = (118, 124, 132, 255)
edge = (78, 82, 90, 255)
dark = (58, 60, 64, 255)
# Rumpf
L, B = 15.5, 3.8
d.rounded_rectangle([p(-B / 2, L / 2), p(B / 2, -L / 2)], radius=1.6 * PPM * S, fill=body, outline=edge, width=2 * S)
# Cockpitscheiben
d.rounded_rectangle([p(-1.25, 7.5), p(1.25, 6.4)], radius=0.5 * PPM * S, fill=(120, 210, 230, 255), outline=edge, width=S)
d.line([p(0, 7.55), p(0, 6.35)], fill=edge, width=2 * S)
# Seitentanks (Sponsons)
for sx in (-1, 1):
    d.rounded_rectangle([p(sx * B / 2 - (0.55 if sx > 0 else -0.55) * 0 - (0.6 if sx < 0 else 0), 3.2), p(sx * B / 2 + (0.6 if sx > 0 else 0), -3.8)], radius=0.4 * PPM * S, fill=(104, 110, 118, 255), outline=edge, width=S)
# Rückenlinie / Pylone
d.rounded_rectangle([p(-0.7, -3.0), p(0.7, -7.4)], radius=0.4 * PPM * S, fill=(96, 101, 108, 255), outline=edge, width=S)
d.rounded_rectangle([p(-0.55, 6.6), p(0.55, 4.4)], radius=0.3 * PPM * S, fill=(96, 101, 108, 255), outline=edge, width=S)
d.line([p(0, 4.4), p(0, -3.0)], fill=edge, width=2 * S)
# Rotoren (3 Blätter)
R, sep = 18.29 / 2, 11.94 / 2
for hy, ang0 in ((sep, 90), (-sep, 30)):
    for k in range(3):
        a = math.radians(ang0 + k * 120)
        d.line([p(0, hy), p(R * math.cos(a), hy + R * math.sin(a))], fill=dark, width=int(0.62 * PPM * S))
    hx, hyp = p(0, hy)
    r = 0.55 * PPM * S
    d.ellipse([hx - r, hyp - r, hx + r, hyp + r], fill=(70, 73, 78, 255))
ch47 = img.resize((W, H), Image.LANCZOS)
# rote Querstriche knapp vor dem vorderen und hinter dem hinteren Rotorkreis
ch47 = bars(ch47, cx, cy, 1 / PPM, sep + R + 0.6, sep + R + 0.6)
save(ch47, "ch47_0", "CH47", 0, cx, cy, 1 / PPM)
for k in (1, 2, 3, 4):
    if k == 1 or k == 2:
        s = mark(ch47, k, cx, cy, 6.9 * PPM, cy - 7.8 * PPM, 14)
    else:
        s = mark(ch47, k, cx, cy, (8.4 if k == 3 else 7.2) * PPM, 0, 14)
    save(s, f"ch47_{k}", "CH47", k, cx, cy, 1 / PPM)

with open("js/symbols.js", "w") as f:
    f.write("// Hubschraubersymbole für die Target Approach Plate (erzeugt mit tools/make_symbols.py).\n")
    f.write("// Je Muster und Chalk-Nummer (0 = ohne Markierung): Bild, Rotormitte (cx, cy in px), Meter pro Pixel.\n")
    f.write("export const SYMBOLS = " + json.dumps(meta, indent=1) + ";\n")
print(json.dumps({k: list(v) for k, v in meta.items()}))
