"""Generatore asset Scacchi dei Discepoli (emote, carte, ritratti, icona bot).
Stile C cute-dark disegnato a mano, HD senza filtri: niente <filter>, fe*, <image>.
Tremolio a mano cotto nella geometria con seme fisso.
Uso: python gen_assets.py <cartella public>
"""
import math, os, random, re, sys

PUB = sys.argv[1]

INK = '#24160d'
CREAM, CREAM2, CREAM3 = '#f3e6cc', '#e4cfa6', '#cdb184'
WOOD, WOOD_D, WOOD_L = '#8a5a32', '#5e3a1f', '#b07a45'
BRASS, BRASS_L, BRASS_D = '#d4a63a', '#f0cf6b', '#9a7322'
STEEL, STEEL_L, STEEL_D, STEEL_DD = '#8e98a3', '#c9d1d8', '#4f5862', '#2c3138'
RED, RED_L, RED_D = '#c0392b', '#e0604f', '#8e2219'
BLACK = '#1c1c20'
SKIN, SKIN_D, BLUSH = '#f1d2ac', '#d9ad80', '#e88b7a'
HOOD, HOOD_D = '#7a4e2c', '#5a3820'
STRAW, STRAW_D = '#e2b955', '#b98b2e'
WATER = '#9fc3de'


def f(v):
    s = f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s


class Art:
    def __init__(self, w, h, seed, amp=0.45, ow=6.0, iw=2.2):
        self.w, self.h = w, h
        self.rng = random.Random(seed)
        self.amp, self.ow, self.iw = amp, ow, iw
        self.sil = []      # sagome per il contorno spesso
        self.body = []     # elementi in ordine
        self.defs = []

    # ---- geometria
    def jit(self, pts, amp=None):
        a = self.amp if amp is None else amp
        r = self.rng
        return [(x + r.uniform(-a, a), y + r.uniform(-a, a)) for x, y in pts]

    @staticmethod
    def smooth(pts, closed=True, t=0.5):
        n = len(pts)
        if n < 3:
            return 'M' + ' L'.join(f'{f(x)} {f(y)}' for x, y in pts)
        d = f'M{f(pts[0][0])} {f(pts[0][1])}'
        rng = range(n) if closed else range(n - 1)
        for i in rng:
            p0 = pts[(i - 1) % n] if (closed or i > 0) else pts[i]
            p1 = pts[i]
            p2 = pts[(i + 1) % n]
            p3 = pts[(i + 2) % n] if (closed or i + 2 < n) else p2
            c1 = (p1[0] + (p2[0] - p0[0]) * t / 3, p1[1] + (p2[1] - p0[1]) * t / 3)
            c2 = (p2[0] - (p3[0] - p1[0]) * t / 3, p2[1] - (p3[1] - p1[1]) * t / 3)
            d += f' C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}'
        return d + ('Z' if closed else '')

    @staticmethod
    def poly(pts, k=3):
        """Suddivide i lati per un poligono a mano (angoli appena morbidi)."""
        out = []
        n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            out.append(a)
            for j in range(1, k):
                out.append((a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k))
        return out

    @staticmethod
    def ell(cx, cy, rx, ry=None, n=16, a0=0.0):
        ry = rx if ry is None else ry
        return [(cx + rx * math.cos(a0 + 2 * math.pi * i / n), cy + ry * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]

    @staticmethod
    def arc(cx, cy, r, a0, a1, n=10, ry=None):
        ry = r if ry is None else ry
        return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

    # ---- primitive
    def d_of(self, pts, closed=True, amp=None, corners=False, k=3):
        p = self.poly(pts, k) if corners else pts
        p = self.jit(p, amp)
        return self.smooth(p, closed, t=0.35 if corners else 0.5)

    def shape(self, pts, fill, corners=False, sil=True, stroke=None, sw=None, amp=None, extra='', k=3):
        d = self.d_of(pts, True, amp, corners, k)
        if sil:
            self.sil.append(d)
        st = INK if stroke is None else stroke
        w = self.iw if sw is None else sw
        stroke_attr = '' if st == 'none' else f' stroke="{st}" stroke-width="{f(w)}"'
        self.body.append(f'<path d="{d}" fill="{fill}"{stroke_attr}{extra}/>')
        return d

    def raw(self, s):
        self.body.append(s)

    def line(self, pts, color=INK, w=None, outline=0.0, amp=None, extra='', cap='round'):
        d = self.d_of(pts, False, amp)
        w = self.iw if w is None else w
        if outline:
            self.sil.append(('line', d, w + outline))
            self.body.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{f(w + outline * 0.45)}" stroke-linecap="{cap}"/>')
        self.body.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{f(w)}" stroke-linecap="{cap}"{extra}/>')
        return d

    def hi(self, pts, color='#ffffff', op=0.35):
        d = self.d_of(pts, True, self.amp * 0.5)
        self.body.append(f'<path d="{d}" fill="{color}" fill-opacity="{op}"/>')

    def group(self, inner_fn, transform):
        b0, s0 = len(self.body), len(self.sil)
        inner_fn()
        self.body[b0:] = [f'<g transform="{transform}">'] + self.body[b0:] + ['</g>']
        self.sil[s0:] = [('g', transform, self.sil[s0:])]

    def _sil_svg(self, items):
        out = []
        for it in items:
            if isinstance(it, str):
                out.append(f'<path d="{it}"/>')
            elif it[0] == 'raw':
                out.append(it[1])
            elif it[0] == 'line':
                out.append(f'<path d="{it[1]}" fill="none" stroke-width="{f(it[2] + self.ow)}"/>')
            else:
                out.append(f'<g transform="{it[1]}">' + ''.join(self._sil_svg(it[2])) + '</g>')
        return out

    def svg(self):
        sil = ''.join(self._sil_svg(self.sil))
        defs = f'<defs>{"".join(self.defs)}</defs>' if self.defs else ''
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}">'
                f'{defs}<g fill="{INK}" stroke="{INK}" stroke-width="{f(self.ow)}" stroke-linejoin="round" stroke-linecap="round">{sil}</g>'
                f'<g stroke-linejoin="round" stroke-linecap="round">{"".join(self.body)}</g></svg>\n')


def save(rel, content):
    p = os.path.join(PUB, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(content)
    assert '<filter' not in content and '<fe' not in content and '<image' not in content, rel


# ------------------------------------------------------------------ pezzi comuni
def pawn(a, cx, by, h, fill, dark=None):
    """Pedoncino stilizzato: base in by, alto h."""
    s = h / 40
    a.shape([(cx - 13 * s, by), (cx + 13 * s, by), (cx + 12 * s, by - 6 * s), (cx + 6 * s, by - 9 * s),
             (cx + 4 * s, by - 22 * s), (cx + 8 * s, by - 25 * s), (cx - 8 * s, by - 25 * s),
             (cx - 4 * s, by - 22 * s), (cx - 6 * s, by - 9 * s), (cx - 12 * s, by - 6 * s)], fill, corners=True)
    a.shape(a.ell(cx, by - 31 * s, 8.5 * s), fill)
    a.hi(a.ell(cx - 3 * s, by - 33.5 * s, 2.6 * s, 2 * s, 8), op=0.45)
    if dark:
        a.line([(cx - 10 * s, by - 5 * s), (cx + 10 * s, by - 5 * s)], dark, 1.8)


def hood_face(a, cx=64, cy=68, face=SKIN, hood=HOOD, hood_d=HOOD_D):
    # cappuccio del saio
    a.shape([(cx, cy - 58), (cx + 26, cy - 46), (cx + 50, cy - 14), (cx + 54, cy + 20), (cx + 44, cy + 46),
             (cx, cy + 56), (cx - 44, cy + 46), (cx - 54, cy + 20), (cx - 50, cy - 14), (cx - 26, cy - 46)], hood)
    a.line([(cx - 4, cy - 52), (cx + 2, cy - 40), (cx + 8, cy - 34)], hood_d, 2.2)
    a.shape(a.ell(cx, cy + 4, 39, 37, 18), face)
    a.hi(a.ell(cx - 16, cy - 16, 10, 6, 10), op=0.35)


def eye_dot(a, x, y, r=5.2):
    a.shape(a.ell(x, y, r * 0.85, r * 1.1, 10), INK, sil=False, stroke='none')
    a.raw(f'<circle cx="{f(x - r * 0.3)}" cy="{f(y - r * 0.4)}" r="{f(r * 0.33)}" fill="#fff"/>')


def blush(a, x, y):
    a.raw(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="7" ry="4" fill="{BLUSH}" fill-opacity="0.6"/>')


def letter_G(cx, cy, r):
    return Art.arc(cx, cy, r, -40, -320, 14) + [(cx + r * 0.95, cy + r * 0.15), (cx + r * 0.2, cy + r * 0.15)]


def cog(cx, cy, r_out, r_in, teeth):
    pts = []
    for i in range(teeth):
        a0 = 2 * math.pi * i / teeth
        for da, r in ((-0.30, r_in), (-0.16, r_out), (0.16, r_out), (0.30, r_in)):
            a = a0 + da * 2 * math.pi / teeth
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def crown(a, cx, cy, w, h, fill=BRASS, gem=RED):
    hw = w / 2
    a.shape([(cx - hw, cy + h / 2), (cx + hw, cy + h / 2), (cx + hw * 1.05, cy - h * 0.45), (cx + hw * 0.5, cy),
             (cx, cy - h * 0.62), (cx - hw * 0.5, cy), (cx - hw * 1.05, cy - h * 0.45)], fill, corners=True)
    for x, y in ((cx - hw * 1.05, cy - h * 0.45), (cx, cy - h * 0.62), (cx + hw * 1.05, cy - h * 0.45)):
        a.shape(a.ell(x, y - h * 0.08, h * 0.12), BRASS_L)
    a.line([(cx - hw * 0.95, cy + h * 0.28), (cx + hw * 0.95, cy + h * 0.28)], BRASS_D, 2.2)
    a.shape(a.ell(cx, cy + h * 0.12, h * 0.13, h * 0.16, 8), gem, sw=1.8)
    a.hi([(cx - hw * 0.8, cy + h * 0.15), (cx - hw * 0.2, cy - h * 0.1), (cx - hw * 0.75, cy - h * 0.25)], op=0.4)


# ------------------------------------------------------------------ EMOTE 128
def emote_scacco():
    a = Art(128, 128, 101)
    star = []
    for i in range(24):
        r = 60 if i % 2 == 0 else 47
        ang = math.pi * i / 12 - math.pi / 2
        star.append((64 + r * math.cos(ang), 66 + r * math.sin(ang)))
    a.shape(star, RED, corners=True, k=1)
    a.shape(a.ell(64, 66, 40, 40, 16), RED_D, sil=False, stroke='none', extra=' fill-opacity="0.55"')
    crown(a, 62, 70, 62, 46)
    # badge "!"
    a.shape(a.ell(102, 26, 18), CREAM)
    a.line([(102, 16), (102, 30)], RED, 6.5)
    a.raw(f'<circle cx="102" cy="37" r="3.6" fill="{RED}"/>')
    return a.svg()


def emote_furbata():
    a = Art(128, 128, 102)
    hood_face(a)
    # occhiolino
    a.line([(36, 66), (44, 61), (52, 66)], INK, 4)
    # occhio furbo semichiuso + sopracciglio alzato
    a.shape([(74, 66), (90, 66), (88, 72), (76, 72)], INK, sil=False, stroke=INK, sw=1.6)
    a.line([(72, 62), (91, 62)], INK, 3.2)
    a.line([(73, 50), (82, 46), (92, 49)], INK, 3.2)
    a.line([(34, 54), (44, 55), (52, 57)], INK, 3.2)
    # ghigno storto
    a.shape([(46, 86), (66, 90), (84, 80), (80, 92), (64, 98), (50, 94)], RED_D, corners=True)
    a.line([(53, 89), (78, 85)], '#fff', 2.4)
    blush(a, 34, 80); blush(a, 94, 80)
    # scintilla
    a.shape([(18, 20), (21, 28), (29, 31), (21, 34), (18, 42), (15, 34), (7, 31), (15, 28)], BRASS_L, corners=True, k=1)
    return a.svg()


def emote_gg():
    a = Art(128, 128, 103)
    # nastri
    a.shape([(30, 92), (46, 98), (40, 124), (32, 114), (22, 120)], RED, corners=True, k=2)
    a.shape([(98, 92), (82, 98), (88, 124), (96, 114), (106, 120)], RED, corners=True, k=2)
    a.shape(a.ell(64, 60, 56, 56, 20), BRASS)
    a.shape(a.ell(64, 60, 45, 45, 18), WOOD)
    a.hi(a.ell(48, 34, 16, 7, 10), op=0.25)
    for i in range(10):
        ang = math.radians(-90 + i * 36)
        x, y = 64 + 50.5 * math.cos(ang), 60 + 50.5 * math.sin(ang)
        a.raw(f'<circle cx="{f(x)}" cy="{f(y)}" r="2" fill="{BRASS_D}"/>')
    a.line(letter_G(44, 60, 15), CREAM, 7, outline=5)
    a.line(letter_G(84, 60, 15), CREAM, 7, outline=5)
    return a.svg()


def broom(a, x0, y0, x1, y1, bw=24, bl=34):
    ang = math.atan2(y1 - y0, x1 - x0)
    ux, uy = math.cos(ang), math.sin(ang)
    px, py = -uy, ux
    a.shape([(x0 + px * 3.5, y0 + py * 3.5), (x1 + px * 3.5, y1 + py * 3.5), (x1 - px * 3.5, y1 - py * 3.5), (x0 - px * 3.5, y0 - py * 3.5)], WOOD_L, corners=True)
    # setole
    bx, by = x1 + ux * bl, y1 + uy * bl
    pts = [(x1 + px * 7, y1 + py * 7), (bx + px * bw, by + py * bw), (bx + ux * 4, by + uy * 4), (bx - px * bw, by - py * bw), (x1 - px * 7, y1 - py * 7)]
    a.shape(pts, STRAW, corners=True)
    for t in (-0.6, -0.2, 0.2, 0.6):
        a.line([(x1 + ux * 8 + px * 6 * t, y1 + uy * 8 + py * 6 * t), (bx + px * bw * t * 0.95, by + py * bw * t * 0.95)], STRAW_D, 1.8)
    a.shape([(x1 + px * 8, y1 + py * 8), (x1 + px * 8 + ux * 7, y1 + py * 8 + uy * 7), (x1 - px * 8 + ux * 7, y1 - py * 8 + uy * 7), (x1 - px * 8, y1 - py * 8)], RED, corners=True, k=1)


def emote_purga():
    a = Art(128, 128, 104)
    # nuvola di polvere
    for (x, y, r) in ((30, 100, 16), (52, 108, 14), (16, 84, 11), (40, 82, 12)):
        a.shape(a.ell(x, y, r, r * 0.9, 12), CREAM2)
    broom(a, 116, 10, 76, 62)
    a.group(lambda: pawn(a, 0, 0, 30, BLACK), 'translate(28 46) rotate(-35)')
    for p in ([(58, 24), (48, 30)], [(66, 34), (56, 42)], [(14, 26), (22, 34)]):
        a.line(p, INK, 3)
    return a.svg()


def emote_ops():
    a = Art(128, 128, 105)
    hood_face(a)
    for x in (46, 82):
        a.shape(a.ell(x, 66, 10.5, 11.5, 12), '#fff', sil=False)
        a.raw(f'<circle cx="{x}" cy="67" r="4.6" fill="{INK}"/>')
    a.line([(36, 48), (46, 43), (55, 47)], INK, 3.2)
    a.line([(73, 47), (82, 43), (92, 48)], INK, 3.2)
    a.shape(a.ell(64, 92, 7, 8.5, 10), RED_D)
    # goccia di sudore
    a.shape([(104, 40), (110, 54), (108, 62), (101, 63), (98, 56)], WATER, corners=False)
    a.hi(a.ell(103, 55, 2, 3, 6), op=0.7)
    return a.svg()


def emote_pensa():
    a = Art(128, 128, 106)
    hood_face(a, cx=56, cy=72)
    for x in (40, 70):
        a.shape(a.ell(x, 70, 7, 8, 10), '#fff', sil=False, sw=1.8)
        a.raw(f'<circle cx="{x + 2.5}" cy="66.5" r="3.6" fill="{INK}"/>')
    a.line([(31, 56), (40, 53), (48, 56)], INK, 3)
    a.line([(63, 52), (72, 50), (80, 55)], INK, 3)
    a.line([(48, 96), (56, 93), (62, 96), (68, 94)], INK, 3.2)
    # nuvoletta
    a.shape(a.ell(96, 52, 4), CREAM)
    a.shape(a.ell(104, 40, 5.5), CREAM)
    cloud = []
    for (x, y, r) in ((96, 22, 12), (112, 20, 11), (104, 10, 10)):
        pass
    a.shape([(86, 26), (88, 12), (100, 6), (114, 8), (122, 18), (120, 30), (106, 34), (92, 34)], CREAM)
    a.line([(99, 14), (103, 11), (108, 13), (108, 18), (104, 21), (104, 24)], BRASS_D, 3.4)
    a.raw(f'<circle cx="104" cy="29" r="2.2" fill="{BRASS_D}"/>')
    return a.svg()


def emote_ridere():
    a = Art(128, 128, 107)
    hood_face(a)
    a.line([(36, 66), (45, 58), (54, 66)], INK, 4)
    a.line([(74, 66), (83, 58), (92, 66)], INK, 4)
    a.shape([(40, 78), (88, 78), (84, 92), (74, 102), (54, 102), (44, 92)], RED_D, corners=True)
    a.shape([(54, 96), (64, 91), (74, 96), (72, 101), (56, 101)], RED_L, sil=False, sw=1.6)
    a.line([(44, 81), (84, 81)], '#fff', 3)
    for sx in (1, -1):
        x = 64 + sx * 44
        a.shape([(x, 60), (x + sx * 6, 72), (x + sx * 4, 78), (x - sx * 2, 78), (x - sx * 3, 72)], WATER)
    blush(a, 32, 82); blush(a, 96, 82)
    return a.svg()


def emote_rabbia():
    a = Art(128, 128, 108)
    # sbuffi di vapore
    for (x, y) in ((18, 18), (110, 18)):
        a.shape(a.ell(x, y, 9, 8, 10), STEEL_L)
        a.shape(a.ell(x + (8 if x < 64 else -8), y + 10, 6, 5, 8), STEEL_L)
    hood_face(a, face='#ef9a7e', hood=RED_D, hood_d='#5e140f')
    a.line([(34, 52), (54, 62)], INK, 4.6)
    a.line([(94, 52), (74, 62)], INK, 4.6)
    eye_dot(a, 46, 69, 4.6)
    eye_dot(a, 82, 69, 4.6)
    a.shape([(44, 86), (84, 86), (82, 100), (46, 100)], '#fff', corners=True)
    a.line([(45, 93), (83, 93)], INK, 1.8)
    for x in (54, 64, 74):
        a.line([(x, 87), (x, 99)], INK, 1.8)
    # vena arrabbiata
    a.line([(92, 34), (98, 40)], RED, 3); a.line([(98, 30), (100, 38)], RED, 3); a.line([(104, 36), (98, 40)], RED, 3)
    return a.svg()


# ------------------------------------------------------------------ ICONE ABILITA 128
def ab_purga():
    a = Art(128, 128, 201)
    for i, by in enumerate((40, 74, 108)):
        a.group(lambda by=by: pawn(a, 0, 0, 30, BLACK if i != 1 else CREAM), f'translate({24 + i * 4} {by}) rotate({-20 - i * 12})')
    broom(a, 120, 12, 82, 60, bw=22, bl=32)
    for y in (30, 64, 98):
        a.line([(46, y - 6), (58, y - 2)], INK, 3)
    return a.svg()


def ab_fuori():
    a = Art(128, 128, 202)
    for p in ([(6, 60), (24, 56)], [(4, 76), (22, 74)], [(10, 92), (26, 92)]):
        a.line(p, INK, 3.2)

    def boot():
        a.shape([(-18, -44), (12, -44), (14, 4), (40, 12), (54, 24), (54, 36), (-20, 36)], WOOD, corners=True)
        a.shape([(-22, 36), (58, 36), (58, 46), (-22, 46)], WOOD_D, corners=True)
        a.shape([(-20, -18), (14, -18), (14, -8), (-20, -8)], BRASS_D, corners=True)
        a.shape([(-6, -20), (4, -20), (4, -6), (-6, -6)], BRASS_L, corners=True, k=1)
        a.line([(-12, -36), (4, -36)], WOOD_D, 2)
        a.hi([(-14, -40), (-6, -40), (-8, 30), (-15, 30)], op=0.2)
    a.group(boot, 'translate(46 74) rotate(-22)')
    a.group(lambda: pawn(a, 0, 0, 36, BLACK), 'translate(106 48) rotate(38)')
    a.line([(80, 22), (88, 14)], INK, 3); a.line([(94, 8), (96, 18)], INK, 3)
    return a.svg()


def ab_mappa():
    a = Art(128, 128, 203)
    top = [(10, 44), (42, 52), (74, 44), (106, 52)]
    bot = [(x, y + 64) for x, y in top]
    for i in range(3):
        a.shape([top[i], top[i + 1], bot[i + 1], bot[i]], CREAM if i % 2 == 0 else CREAM2, corners=True)
    a.line([(18, 98), (30, 84), (44, 90), (56, 74), (70, 78), (84, 66)], RED, 2.6, extra=' stroke-dasharray="5 4"')
    a.line([(84, 62), (96, 74)], RED, 4.4); a.line([(96, 62), (84, 74)], RED, 4.4)
    a.line([(22, 62), (34, 60)], CREAM3, 2); a.line([(52, 98), (66, 100)], CREAM3, 2)
    # aeroplanino di carta
    a.shape([(78, 24), (124, 6), (104, 38), (96, 28)], '#fff')
    a.shape([(96, 28), (124, 6), (98, 36)], CREAM2, sw=1.8)
    a.line([(72, 30), (60, 34), (50, 32)], INK, 2, extra=' stroke-dasharray="3 4"')
    return a.svg()


def ab_patibolo():
    a = Art(128, 128, 204)
    a.shape([(10, 104), (118, 104), (118, 116), (10, 116)], WOOD_D, corners=True)
    a.shape([(28, 14), (40, 14), (40, 104), (28, 104)], WOOD, corners=True)
    a.shape([(22, 12), (100, 12), (100, 24), (22, 24)], WOOD, corners=True)
    a.shape([(38, 50), (66, 22), (74, 24), (42, 58)], WOOD_L, corners=True, k=2)
    for y in (40, 70):
        a.line([(31, y), (37, y + 4)], WOOD_D, 1.8)
    a.shape([(26, 15), (36, 15), (36, 22), (26, 22)], BRASS, corners=True, k=1)
    a.line([(86, 24), (86, 54)], STRAW, 4, outline=3)
    rope = a.ell(86, 66, 9, 12, 14)
    a.line(rope + [rope[0]], STRAW, 4, outline=3)
    a.shape([(82, 50), (90, 50), (90, 56), (82, 56)], STRAW_D, corners=True, k=1)
    # botola
    a.line([(62, 104), (104, 104)], INK, 2.4)
    a.line([(62, 98), (62, 104)], INK, 2)
    return a.svg()


def ab_comunicato():
    a = Art(128, 128, 205)
    a.shape([(38, 74), (50, 74), (54, 98), (42, 98)], WOOD_D, corners=True)
    a.shape([(8, 52), (26, 52), (26, 76), (8, 76)], STEEL_D, corners=True)
    a.shape([(24, 54), (80, 28), (80, 100), (24, 74)], BRASS, corners=True)
    a.shape(a.ell(80, 64, 8, 36, 14), BRASS_D)
    a.shape(a.ell(80, 64, 4, 28, 12), INK, sil=False, stroke='none')
    a.hi([(30, 58), (74, 36), (74, 42), (30, 62)], op=0.4)
    # A maiuscola
    a.line([(40, 78), (50, 50), (60, 78)], RED, 4.4)
    a.line([(44, 68), (56, 68)], RED, 4)
    for i, r in enumerate((16, 26, 36)):
        a.line(a.arc(84, 64, r, -38, 38, 8), RED if i != 1 else RED_D, 4.4, outline=2.5)
    return a.svg()


def ab_fantoccio():
    a = Art(128, 128, 206)
    a.shape([(24, 14), (104, 14), (104, 24), (24, 24)], WOOD, corners=True)
    a.shape([(58, 4), (70, 4), (70, 40), (58, 40)], WOOD_L, corners=True)
    for (x0, y0, x1, y1) in ((28, 22, 34, 84), (100, 22, 94, 84), (64, 40, 64, 52)):
        a.raw(f'<path d="M{x0} {y0} L{x1} {y1}" stroke="{INK}" stroke-width="1.6" stroke-dasharray="1 0"/>')
    # marionetta-re
    a.line([(40, 84), (52, 78)], SKIN_D, 5, outline=3)
    a.line([(88, 84), (76, 78)], SKIN_D, 5, outline=3)
    a.shape([(50, 76), (78, 76), (86, 112), (42, 112)], RED, corners=True)
    a.shape([(58, 76), (70, 76), (68, 112), (60, 112)], BRASS, corners=True, sw=1.8)
    a.shape(a.ell(64, 64, 12, 12, 14), SKIN)
    crown(a, 64, 50, 22, 14)
    eye_dot(a, 59, 64, 2.4); eye_dot(a, 69, 64, 2.4)
    a.line([(60, 70), (68, 70)], INK, 1.8)
    a.raw(f'<circle cx="34" cy="85" r="4" fill="{SKIN}" stroke="{INK}" stroke-width="2"/>')
    a.raw(f'<circle cx="94" cy="85" r="4" fill="{SKIN}" stroke="{INK}" stroke-width="2"/>')
    a.line([(56, 112), (54, 122)], WOOD_D, 4.5, outline=3)
    a.line([(72, 112), (74, 122)], WOOD_D, 4.5, outline=3)
    return a.svg()


def ab_ban():
    a = Art(128, 128, 207)
    ring = a.ell(48, 58, 38, 38, 22)
    inner = a.ell(48, 58, 27, 27, 20)
    d1 = a.d_of(ring); d2 = a.d_of(inner[::-1])
    a.sil.append(('raw', f'<path d="{d1} {d2}" fill-rule="evenodd"/>'))
    a.raw(f'<path d="{d1} {d2}" fill="{RED}" fill-rule="evenodd" stroke="{INK}" stroke-width="2.2"/>')
    a.shape([(26, 30), (31, 25), (70, 86), (65, 91)], RED, corners=True, k=2)
    # pedone travestito in fuga
    for p in ([(70, 70), (80, 70)], [(68, 84), (78, 84)], [(72, 98), (82, 98)]):
        a.line(p, INK, 3)
    a.group(lambda: pawn(a, 0, 0, 52, CREAM), 'translate(104 118) rotate(10)')
    a.raw(f'<g transform="translate(104 118) rotate(10)">'
          f'<circle cx="-4.5" cy="-41" r="4" fill="#fff" stroke="{INK}" stroke-width="2"/>'
          f'<circle cx="5" cy="-41" r="4" fill="#fff" stroke="{INK}" stroke-width="2"/>'
          f'<path d="M-0.5 -41 h1" stroke="{INK}" stroke-width="2"/>'
          f'<path d="M-8 -34 q4 -4 8 -1 q4 -3 8 1 q-4 3 -8 1 q-4 2 -8 -1z" fill="{INK}"/></g>')
    return a.svg()


def ab_ronin():
    a = Art(128, 128, 208)

    def katana():
        a.shape([(-4, -60), (2, -66), (5, 20), (-3, 20)], STEEL_L, corners=True, k=4)
        a.line([(1, -56), (2, 16)], STEEL, 1.6)
        a.shape(a.ell(1, 23, 11, 4, 12), BRASS)
        a.shape([(-4, 26), (6, 26), (6, 58), (-4, 58)], BLACK, corners=True)
        for y in (32, 40, 48):
            a.line([(-4, y), (6, y + 5)], RED, 2)
        a.shape([(-5, 58), (7, 58), (7, 63), (-5, 63)], BRASS, corners=True, k=1)
    a.shape([(8, 82), (64, 36), (120, 82), (98, 90), (64, 94), (30, 90)], STRAW, corners=False)
    for t in (0.2, 0.4, 0.6, 0.8):
        a.line([(64, 40), (8 + 112 * t, 86 + 6 * math.sin(math.pi * t))], STRAW_D, 1.8)
    a.shape(a.ell(64, 40, 6, 4, 10), STRAW_D)
    a.shape([(40, 92), (88, 92), (82, 100), (46, 100)], INK, sil=True, stroke='none')
    a.group(katana, 'translate(66 66) rotate(42)')
    return a.svg()


def ab_rivolta():
    a = Art(128, 128, 209)

    def forcone():
        a.shape([(-3, -18), (3, -18), (4, 62), (-4, 62)], WOOD_L, corners=True, k=4)
        a.shape([(-18, -22), (18, -22), (16, -14), (-16, -14)], STEEL, corners=True)
        for x in (-16, 0, 16):
            a.shape([(x - 2.4, -22), (x + 2.4, -22), (x + 1.2, -52), (x, -56), (x - 1.2, -52)], STEEL_L, corners=True, k=2)

    def torcia():
        a.shape([(-5, -14), (5, -14), (3, 60), (-3, 60)], WOOD, corners=True, k=4)
        a.shape([(-8, -20), (8, -20), (6, -10), (-6, -10)], BRASS_D, corners=True)
        a.shape([(0, -62), (12, -40), (11, -24), (0, -18), (-11, -24), (-13, -40), (-4, -46)], RED)
        a.shape([(1, -44), (6, -32), (4, -24), (-3, -24), (-6, -32)], BRASS_L, sw=1.8)
    a.group(forcone, 'translate(58 66) rotate(-30)')
    a.group(torcia, 'translate(72 66) rotate(30)')
    return a.svg()


# ------------------------------------------------------------------ DORSI 200x280
def rrect(x0, y0, x1, y1, r, n=4):
    pts = []
    for (cx, cy, a0) in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        pts += Art.arc(cx, cy, r, a0, a0 + 90, n)[:-1] if r else [(cx, cy)]
    return pts


def edges(pts, k=4):
    return Art.poly(pts, k)


def dorso_impero():
    a = Art(200, 280, 301, amp=0.7, ow=7, iw=2.4)
    a.defs.append(f'<linearGradient id="imw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{WOOD_L}"/><stop offset="1" stop-color="{WOOD_D}"/></linearGradient>')
    a.shape(edges(rrect(6, 6, 194, 274, 16)), 'url(#imw)')
    a.shape(edges(rrect(16, 16, 184, 264, 10)), 'none', sil=False, stroke=BRASS, sw=5)
    a.shape(edges(rrect(16, 16, 184, 264, 10)), 'none', sil=False, stroke=INK, sw=1.6)
    a.shape(edges(rrect(26, 26, 174, 254, 6)), WOOD_D, sil=False, extra=' fill-opacity="0.35"', sw=1.8)
    # venature
    r = a.rng
    for i in range(9):
        y = 36 + i * 25
        pts = [(30 + j * 18, y + 4 * math.sin(j * 0.9 + i) + r.uniform(-1, 1)) for j in range(9)]
        a.line(pts, WOOD_D, 1.6, extra=' stroke-opacity="0.5"')
    # angoli in ottone
    for (cx, cy, sx, sy) in ((26, 26, 1, 1), (174, 26, -1, 1), (26, 254, 1, -1), (174, 254, -1, -1)):
        a.shape([(cx, cy), (cx + 22 * sx, cy), (cx + 6 * sx, cy + 6 * sy), (cx, cy + 22 * sy)], BRASS, corners=True, k=2)
        a.raw(f'<circle cx="{f(cx + 7 * sx)}" cy="{f(cy + 7 * sy)}" r="2.4" fill="{BRASS_D}"/>')
    # emblema ottagonale (Castel del Monte) con corona
    oct_o = [(100 + 62 * math.cos(math.pi / 8 + i * math.pi / 4), 140 + 62 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    oct_i = [(100 + 50 * math.cos(math.pi / 8 + i * math.pi / 4), 140 + 50 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    a.shape(oct_o, BRASS, corners=True)
    for (x, y) in oct_o:
        a.raw(f'<circle cx="{f(100 + (x - 100) * 0.9)}" cy="{f(140 + (y - 140) * 0.9)}" r="3.4" fill="{BRASS_L}" stroke="{INK}" stroke-width="1.6"/>')
    a.shape(oct_i, WOOD, corners=True)
    a.hi([(58, 120), (80, 96), (100, 92), (70, 118)], op=0.18)
    crown(a, 100, 146, 58, 42)
    # rosette alto/basso
    for y in (46, 234):
        a.shape([(100, y - 10), (110, y), (100, y + 10), (90, y)], BRASS, corners=True, k=2)
        a.line([(62, y), (84, y)], BRASS, 2.4); a.line([(116, y), (138, y)], BRASS, 2.4)
    return a.svg()


def dorso_cgi():
    a = Art(200, 280, 302, amp=0.7, ow=7, iw=2.4)
    a.defs.append(f'<linearGradient id="cgs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a525c"/><stop offset="1" stop-color="{STEEL_DD}"/></linearGradient>')
    a.shape(edges(rrect(6, 6, 194, 274, 16)), 'url(#cgs)')
    ch = [(30, 16), (170, 16), (184, 30), (184, 250), (170, 264), (30, 264), (16, 250), (16, 30)]
    a.shape(edges(ch, 4), 'none', sil=False, stroke=RED, sw=5)
    a.shape(edges(ch, 4), 'none', sil=False, stroke=INK, sw=1.6)
    # strisce di pericolo diagonali in alto e in basso
    for y0 in (28, 236):
        for i in range(8):
            x = 34 + i * 17
            a.shape([(x, y0), (x + 9, y0), (x + 3, y0 + 16), (x - 6, y0 + 16)], RED_D if i % 2 else BLACK, sil=False, corners=True, k=1, sw=1.6)
    # rivetti
    for (x, y) in ((28, 56), (172, 56), (28, 224), (172, 224), (28, 140), (172, 140)):
        a.shape(a.ell(x, y, 5, 5, 10), STEEL, sil=False)
        a.raw(f'<circle cx="{f(x - 1.5)}" cy="{f(y - 1.5)}" r="1.6" fill="#fff" fill-opacity="0.6"/>')
    # ingranaggio
    a.shape(cog(100, 128, 60, 48, 12), STEEL, corners=False)
    a.shape(a.ell(100, 128, 40, 40, 18), STEEL_D)
    a.shape([(100 + 30 * math.cos(math.pi / 6 + i * math.pi / 3), 128 + 30 * math.sin(math.pi / 6 + i * math.pi / 3)) for i in range(6)], RED, corners=True)
    a.shape(a.ell(100, 128, 13, 13, 12), BLACK)
    a.raw(f'<circle cx="100" cy="128" r="5" fill="{RED_L}"/>')
    a.hi([(62, 108), (82, 82), (96, 78), (70, 106)], op=0.25)
    # targa CGI
    a.shape([(54, 196), (146, 196), (152, 206), (146, 216), (54, 216), (48, 206)], RED_D, corners=True)
    # lettere C G I a tratti
    a.line(Art.arc(78, 206, 6.5, -50, -310, 10), CREAM, 3.2)
    a.line(letter_G(100, 206, 6.5), CREAM, 3.2)
    a.line([(120, 199), (120, 213)], CREAM, 3.2)
    return a.svg()


# ------------------------------------------------------------------ RITRATTI 240x320
RITRATTI = [('fresh', 'wK', BRASS), ('pippo', 'wQ', BRASS), ('deso', 'wR', BRASS), ('jodus', 'wR2', BRASS),
            ('crista', 'wB', BRASS), ('living', 'wB2', BRASS), ('vnder', 'wN', BRASS), ('looping', 'wN2', BRASS),
            ('discepolo', 'wP', BRASS)]


def ritratto(nome, piece, seed):
    a = Art(240, 320, seed, amp=0.8, ow=7, iw=2.4)
    a.defs.append(f'<radialGradient id="rg" cx="0.5" cy="0.4" r="0.7"><stop offset="0" stop-color="{CREAM}"/><stop offset="1" stop-color="{CREAM3}"/></radialGradient>')
    a.shape(edges(rrect(6, 6, 234, 314, 18)), WOOD)
    # arco a tutto sesto stile barocco
    arch = [(26, 290)] + Art.arc(120, 112, 94, 180, 360, 16) + [(214, 290)]
    a.shape(edges([arch[0]] + arch[1:-1] + [arch[-1]], 1), 'url(#rg)', sil=False, stroke=BRASS, sw=6)
    a.shape(edges([arch[0]] + arch[1:-1] + [arch[-1]], 1), 'none', sil=False, stroke=INK, sw=1.6)
    # chiave di volta
    a.shape([(110, 10), (130, 10), (126, 28), (114, 28)], BRASS, corners=True, k=2)
    # pavimento a scacchi
    for i in range(8):
        x0 = 26 + i * 23.5
        a.raw(f'<path d="M{f(x0)} 268 h23.5 v22 h-23.5z" fill="{"#ece0c8" if i % 2 == 0 else "#4a3423"}"/>')
    a.line([(26, 268), (214, 268)], INK, 2)
    a.raw('<ellipse cx="120" cy="268" rx="70" ry="9" fill="#24160d" fill-opacity="0.28"/>')
    with open(os.path.join(PUB, 'pieces', 'discepoli', piece + '.svg'), encoding='utf-8') as fh:
        src = fh.read()
    src = re.sub(r'<\?xml[^>]*>\s*', '', src)
    src = re.sub(r'<svg\b[^>]*>', '<svg x="18" y="58" width="204" height="216" viewBox="0 0 512 512" preserveAspectRatio="xMidYMax meet">', src, count=1)
    a.raw(src.strip())
    # cornice interna
    a.shape(edges(rrect(16, 16, 224, 304, 12)), 'none', sil=False, stroke=BRASS, sw=3)
    for (x, y) in ((22, 22), (218, 22), (22, 298), (218, 298)):
        a.raw(f'<circle cx="{x}" cy="{y}" r="3.6" fill="{BRASS_L}" stroke="{INK}" stroke-width="1.6"/>')
    return a.svg()


# ------------------------------------------------------------------ ICONA BOT 128
def icon_bot():
    a = Art(128, 128, 401, ow=7)
    a.line([(64, 30), (64, 14)], STEEL_D, 4, outline=3)
    a.shape(a.ell(64, 11, 7), BRASS)
    a.hi(a.ell(62, 9, 2.4, 2, 6), op=0.6)
    for sx in (-1, 1):
        a.shape([(64 + sx * 44, 52), (64 + sx * 54, 56), (64 + sx * 54, 82), (64 + sx * 44, 86)], STEEL_D, corners=True)
    a.shape(edges(rrect(20, 30, 108, 112, 18)), STEEL)
    a.hi([(28, 44), (40, 36), (60, 35), (32, 52)], op=0.4)
    a.shape(edges(rrect(30, 48, 98, 80, 12)), BLACK)
    for x in (48, 80):
        a.shape(a.ell(x, 64, 9, 9, 12), RED, sil=False, sw=1.8)
        a.raw(f'<circle cx="{x - 3}" cy="61" r="3" fill="#ffd7cf"/>')
    a.shape(edges(rrect(42, 88, 86, 102, 4)), STEEL_D, sil=False)
    for x in (52, 64, 76):
        a.line([(x, 89), (x, 101)], STEEL_L, 2)
    for (x, y) in ((28, 38), (100, 38), (28, 104), (100, 104)):
        a.raw(f'<circle cx="{x}" cy="{y}" r="2.6" fill="{STEEL_D}"/>')
    return a.svg()


EMOTES = {'scacco': emote_scacco, 'furbata': emote_furbata, 'gg': emote_gg, 'purga': emote_purga,
          'ops': emote_ops, 'pensa': emote_pensa, 'ridere': emote_ridere, 'rabbia': emote_rabbia}
ABILITA = {'purga-purga': ab_purga, 'fuori-dai-piedi': ab_fuori, 'manda-la-mappa': ab_mappa,
           'al-patibolo': ab_patibolo, 'comunicato-in-maiuscolo': ab_comunicato, 'governo-fantoccio': ab_fantoccio,
           'ban-evasion': ab_ban, 'ronin': ab_ronin, 'rivolta': ab_rivolta}

for k, fn in EMOTES.items():
    save(f'emotes/{k}.svg', fn())
for k, fn in ABILITA.items():
    save(f'cards/abilita/{k}.svg', fn())
save('cards/dorso-impero.svg', dorso_impero())
save('cards/dorso-cgi.svg', dorso_cgi())
for i, (nome, piece, _) in enumerate(RITRATTI):
    save(f'cards/ritratti/{nome}.svg', ritratto(nome, piece, 500 + i))
save('icons/bot.svg', icon_bot())
print('ok')
