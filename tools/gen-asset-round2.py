"""Asset Round 2 Scacchi dei Discepoli: 20 sigilli traguardi, 2 dorsi Eco, 5 icone UI.
Riusa le primitive di tools/gen-asset-svg.py (stile C cute-dark, HD senza filtri).
Uso: python tools/gen-asset-round2.py src/client/public
"""
import math, os, re, sys

_here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(_here, 'gen-asset-svg.py'), encoding='utf-8') as _fh:
    _src = _fh.read()
exec(_src.split('\nEMOTES = {')[0])  # primitive, palette, dorsi base (nessun salvataggio)

GOLD_RIM = (BRASS, BRASS_L, BRASS_D)
BRONZE = ('#b8763a', '#dda06a', '#7d4a1f')
SILVER = (STEEL, STEEL_L, STEEL_D)


# ------------------------------------------------------------------ cifre a tratto
DIG = {
    '0': [[(0, 0), (1, 0), (1, 2), (0, 2), (0, 0)]],
    '1': [[(0.2, 0.4), (0.6, 0), (0.6, 2)], [(0.2, 2), (1, 2)]],
    '3': [[(0, 0), (1, 0), (0.45, 0.9), (1, 1.3), (0.9, 1.85), (0, 2)]],
    '5': [[(1, 0), (0.1, 0), (0, 0.9), (0.8, 0.85), (1, 1.4), (0.8, 1.95), (0, 2)]],
}


def digits(a, s, x, y, h, color=CREAM, w=4.2, outline=3.5):
    sc = h / 2
    for i, ch in enumerate(s):
        ox = x + i * sc * 1.55
        for stroke in DIG[ch]:
            a.line([(ox + px * sc, y + py * sc) for px, py in stroke], color, w, outline=outline, amp=0.2)


def times(a, x, y, s=5, color=CREAM):
    a.line([(x - s, y - s), (x + s, y + s)], color, 3.2, outline=3, amp=0.15)
    a.line([(x + s, y - s), (x - s, y + s)], color, 3.2, outline=3, amp=0.15)


# ------------------------------------------------------------------ medaglione base
def seal(seed, rim=GOLD_RIM, inner=WOOD, ribbon=RED, ribbon_d=RED_D, cgi=False):
    a = Art(128, 128, seed, amp=0.4, ow=6, iw=2.2)
    if ribbon:
        a.shape([(40, 88), (56, 96), (46, 124), (39, 115), (28, 120)], ribbon, corners=True, k=2)
        a.shape([(88, 88), (72, 96), (82, 124), (89, 115), (100, 120)], ribbon, corners=True, k=2)
        a.line([(44, 98), (40, 112)], ribbon_d, 1.8)
        a.line([(84, 98), (88, 112)], ribbon_d, 1.8)
    c, l, d = rim
    if cgi:
        a.shape(cog(64, 58, 56, 50, 16), c)
    else:
        a.shape(a.ell(64, 58, 54, 54, 24), c)
    a.shape(a.ell(64, 58, 44, 44, 22), inner)
    a.hi(a.ell(46, 34, 15, 6, 10), op=0.22)
    for i in range(12):
        ang = math.radians(-90 + i * 30)
        a.raw(f'<circle cx="{f(64 + 49 * math.cos(ang))}" cy="{f(58 + 49 * math.sin(ang))}" r="1.9" fill="{d}"/>')
    a.hi([(22, 52), (30, 26), (52, 12), (34, 30)], color=l, op=0.6)
    return a


def star(cx, cy, ro, ri, n=5, rot=-90):
    return [(cx + (ro if i % 2 == 0 else ri) * math.cos(math.radians(rot + i * 180 / n)),
             cy + (ro if i % 2 == 0 else ri) * math.sin(math.radians(rot + i * 180 / n))) for i in range(2 * n)]


def leaf(a, x, y, ang, L=9, W=4, col='#6f8f3a'):
    ca, sa = math.cos(ang), math.sin(ang)
    pts = [(x, y), (x + ca * L / 2 - sa * W, y + sa * L / 2 + ca * W), (x + ca * L, y + sa * L), (x + ca * L / 2 + sa * W, y + sa * L / 2 - ca * W)]
    a.shape(pts, col, sw=1.6, sil=False)


def laurel(a, cx=64, cy=60, r=33, col=BRASS_L):
    for side in (-1, 1):
        arcp = Art.arc(cx, cy, r, 90 + side * 20, 90 + side * 150, 8)
        a.line(arcp, BRASS_D, 2.2)
        for (x, y) in arcp[1:]:
            ang = math.atan2(y - cy, x - cx) + side * math.pi / 2 + side * 0.5
            leaf(a, x, y, ang, 11, 4, col)


def flame(a, cx, by, h, outer, mid, core):
    s = h / 60
    a.shape([(cx, by - 60 * s), (cx + 10 * s, by - 40 * s), (cx + 20 * s, by - 44 * s), (cx + 24 * s, by - 20 * s),
             (cx + 18 * s, by - 4 * s), (cx, by), (cx - 18 * s, by - 4 * s), (cx - 24 * s, by - 22 * s),
             (cx - 16 * s, by - 36 * s), (cx - 10 * s, by - 30 * s)], outer)
    a.shape([(cx + 2 * s, by - 42 * s), (cx + 12 * s, by - 22 * s), (cx + 10 * s, by - 8 * s), (cx, by - 4 * s),
             (cx - 10 * s, by - 8 * s), (cx - 12 * s, by - 22 * s), (cx - 4 * s, by - 28 * s)], mid, sil=False, sw=1.8)
    a.shape([(cx, by - 24 * s), (cx + 6 * s, by - 12 * s), (cx, by - 7 * s), (cx - 6 * s, by - 12 * s)], core, sil=False, sw=1.6)


def card(a, w=26, h=36, fill=CREAM, mark=RED):
    a.shape(edges(rrect(-w / 2, -h, w / 2, 0, 4)), fill)
    a.shape(edges(rrect(-w / 2 + 3, -h + 3, w / 2 - 3, -3, 2)), 'none', sil=False, stroke=mark, sw=1.6)
    a.shape([(0, -h * 0.68), (5, -h / 2), (0, -h * 0.32), (-5, -h / 2)], mark, sil=False, corners=True, k=1, sw=1.6)


def rook(a, cx, by, h, fill=CREAM, dark=CREAM3):
    s = h / 40
    a.shape([(cx - 13 * s, by), (cx + 13 * s, by), (cx + 12 * s, by - 6 * s), (cx + 8 * s, by - 8 * s), (cx + 8 * s, by - 28 * s),
             (cx + 12 * s, by - 30 * s), (cx + 12 * s, by - 40 * s), (cx + 6 * s, by - 40 * s), (cx + 6 * s, by - 35 * s),
             (cx + 2 * s, by - 35 * s), (cx + 2 * s, by - 40 * s), (cx - 2 * s, by - 40 * s), (cx - 2 * s, by - 35 * s),
             (cx - 6 * s, by - 35 * s), (cx - 6 * s, by - 40 * s), (cx - 12 * s, by - 40 * s), (cx - 12 * s, by - 30 * s),
             (cx - 8 * s, by - 28 * s), (cx - 8 * s, by - 8 * s), (cx - 12 * s, by - 6 * s)], fill, corners=True, k=1)
    a.line([(cx - 8 * s, by - 26 * s), (cx + 8 * s, by - 26 * s)], dark, 1.8)


def disguise(a, tr, s=1.0):
    a.raw(f'<g transform="{tr} scale({s})"><circle cx="-3.2" cy="-27" r="3" fill="#fff" stroke="{INK}" stroke-width="1.6"/>'
          f'<circle cx="3.6" cy="-27" r="3" fill="#fff" stroke="{INK}" stroke-width="1.6"/>'
          f'<path d="M-6 -22 q3 -3 6 -1 q3 -2 6 1 q-3 2 -6 1 q-3 1.5 -6 -1z" fill="{INK}"/></g>')


# ------------------------------------------------------------------ 20 SIGILLI 128
def b_prima():
    a = seal(601)
    laurel(a)
    a.shape(star(64, 58, 20, 9), BRASS_L, corners=True, k=1)
    a.hi(star(60, 54, 6, 3), op=0.5)
    return a.svg()


def b_discepoli():
    a = seal(602, inner=CREAM2)
    sh = [(38, 30), (90, 30), (90, 62), (64, 90), (38, 62)]
    a.shape(sh, RED, corners=True)
    a.shape([(64, 30), (90, 30), (90, 62), (64, 90)], RED_D, sil=False, corners=True, stroke='none')
    a.shape(sh, 'none', sil=False, corners=True, stroke=BRASS, sw=3)
    pawn(a, 64, 78, 40, CREAM, CREAM3)
    return a.svg()


def b_caos():
    a = seal(603, rim=SILVER, inner=BLACK)
    spir = [(64 + (4 + t * 1.25) * math.cos(t * 0.42), 58 + (4 + t * 1.25) * math.sin(t * 0.42)) for t in range(30)]
    a.line(spir, RED, 3.2, extra=' stroke-opacity="0.9"')

    def die():
        a.shape(edges(rrect(-15, -15, 15, 15, 5)), CREAM)
        for (x, y) in ((-7, -7), (7, -7), (0, 0), (-7, 7), (7, 7)):
            a.raw(f'<circle cx="{x}" cy="{y}" r="2.8" fill="{RED_D}"/>')
    a.group(die, 'translate(66 60) rotate(18)')
    for (x, y) in ((34, 34), (96, 82), (94, 36)):
        a.shape(star(x, y, 5, 2, 4, -45), BRASS_L, corners=True, k=1, sw=1.4, sil=False)
    return a.svg()


def b_purga_matto():
    a = seal(604)
    broom(a, 104, 20, 70, 62, bw=18, bl=26)
    crown(a, 56, 62, 46, 34)
    a.line([(28, 86), (44, 74)], RED, 4.4, outline=3)
    a.line([(28, 74), (44, 86)], RED, 4.4, outline=3)
    return a.svg()


def b_rivolta():
    a = seal(605, inner=HOOD)
    pawn(a, 64, 90, 46, CREAM, CREAM3)
    crown(a, 64, 38, 30, 20)
    for x, d in ((34, -1), (94, 1)):
        a.line([(x, 52), (x + d * 6, 44)], BRASS_L, 2.6)
        a.line([(x - d * 2, 62), (x + d * 6, 62)], BRASS_L, 2.6)
    return a.svg()


def b_ban_tris():
    a = seal(606, rim=SILVER, inner=STEEL_DD)
    pts = [(24, 80), (36, 58), (46, 80), (58, 58), (68, 80), (80, 58)]
    for i in range(3):
        p0, p1 = pts[i * 2], pts[i * 2 + 1]
        a.line([p0, (p0[0] + 2, p1[1]), p1], BRASS_L, 2.4, extra=' stroke-dasharray="4 3"')
        a.raw(f'<circle cx="{f(p0[0])}" cy="{f(p0[1])}" r="3" fill="{RED}" stroke="{INK}" stroke-width="1.6"/>')
    a.group(lambda: pawn(a, 0, 0, 34, CREAM), 'translate(92 92) rotate(8)')
    disguise(a, 'translate(92 92) rotate(8)', 34 / 40 / 0.85)
    times(a, 52, 36, 3.5, BRASS_L)
    digits(a, '3', 60, 28, 16, BRASS_L, 3.4, 3)
    return a.svg()


def b_ronin():
    a = seal(607, rim=SILVER, inner=BLACK)
    ring = Art.arc(64, 58, 32, -60, 230, 14)
    a.line(ring, RED, 4, outline=3)
    end = ring[0]
    a.shape([(end[0] + 9, end[1] - 1), (end[0] - 3, end[1] - 9), (end[0] - 1, end[1] + 6)], RED, corners=True, k=1)

    def katana():
        a.shape([(-3, -40), (2, -45), (4, 12), (-2, 12)], STEEL_L, corners=True, k=3)
        a.shape(a.ell(1, 15, 8, 3, 12), BRASS)
        a.shape([(-3, 18), (5, 18), (5, 38), (-3, 38)], BLACK, corners=True)
        for y in (22, 28, 34):
            a.line([(-3, y), (5, y + 4)], RED, 1.8)
    a.group(katana, 'translate(64 60) rotate(40)')
    return a.svg()


def b_patibolo():
    a = seal(608, inner=CREAM2)
    crown(a, 64, 76, 50, 34)

    def axe():
        a.shape([(-3, -36), (3, -36), (3, 36), (-3, 36)], WOOD, corners=True, k=3)
        a.shape([(2, -34), (24, -42), (28, -26), (24, -10), (2, -18)], STEEL_L)
        a.line([(22, -40), (26, -12)], STEEL, 1.6)
    a.group(axe, 'translate(62 48) rotate(-35)')
    return a.svg()


def b_mappa():
    a = seal(609, inner=WOOD_D)
    top = [(28, 44), (50, 50), (72, 44), (94, 50)]
    bot = [(x, y + 40) for x, y in top]
    for i in range(3):
        a.shape([top[i], top[i + 1], bot[i + 1], bot[i]], CREAM if i % 2 == 0 else CREAM2, corners=True)
    a.line([(34, 78), (46, 68), (58, 74), (70, 62)], RED, 2.2, extra=' stroke-dasharray="4 3"')
    rook(a, 82, 80, 34, STEEL_L, STEEL)
    a.shape(star(46, 30, 7, 3, 4, -90), BRASS_L, corners=True, k=1, sw=1.6)
    return a.svg()


def b_comunicato():
    a = seal(610, inner=CREAM2)
    bub = [(32, 30), (96, 30), (96, 68), (60, 68), (46, 82), (48, 68), (32, 68)]
    a.shape(bub, '#fff', corners=True)
    for x in (50, 64, 78):
        a.line([(x, 38), (x, 54)], RED, 5)
        a.raw(f'<circle cx="{x}" cy="61" r="3.2" fill="{RED}"/>')
    a.shape([(70, 88), (96, 76), (96, 100)], BRASS, corners=True)
    a.shape([(62, 86), (72, 86), (72, 96), (62, 96)], STEEL_D, corners=True, k=1)
    return a.svg()


def b_fantoccio():
    a = seal(611, inner=CREAM2)
    a.shape([(34, 28), (94, 28), (94, 36), (34, 36)], WOOD, corners=True)
    a.shape([(60, 20), (68, 20), (68, 44), (60, 44)], WOOD_L, corners=True)
    for (x0, x1, y1) in ((38, 44, 66), (90, 84, 66), (64, 64, 52)):
        a.raw(f'<path d="M{x0} 35 L{x1} {y1}" stroke="{INK}" stroke-width="1.6"/>')
    a.shape([(52, 74), (76, 74), (82, 98), (46, 98)], RED, corners=True)
    a.shape([(60, 74), (68, 74), (67, 98), (61, 98)], BRASS, corners=True, sw=1.6)
    a.shape(a.ell(64, 64, 10, 10, 12), SKIN)
    crown(a, 64, 52, 18, 11)
    eye_dot(a, 60, 64, 2); eye_dot(a, 68, 64, 2)
    a.raw(f'<circle cx="44" cy="68" r="3.2" fill="{SKIN}" stroke="{INK}" stroke-width="1.6"/><circle cx="84" cy="68" r="3.2" fill="{SKIN}" stroke="{INK}" stroke-width="1.6"/>')
    a.line([(47, 70), (53, 76)], SKIN_D, 3); a.line([(81, 70), (75, 76)], SKIN_D, 3)
    return a.svg()


def b_fuori():
    a = seal(612, inner=WOOD_D)
    for i, r in enumerate((14, 24, 34)):
        a.line(Art.arc(46, 64, r, -50, 50, 8), BRASS_L if i % 2 == 0 else CREAM, 3.2)

    def scettro():
        a.shape([(-3, -10), (3, -10), (3, 40), (-3, 40)], BRASS, corners=True, k=3)
        a.shape(a.ell(0, -18, 9, 9, 12), RED)
        a.hi(a.ell(-3, -21, 3, 2, 6), op=0.6)
        a.shape([(-8, -8), (8, -8), (6, -3), (-6, -3)], BRASS_D, corners=True, k=1)
    a.group(scettro, 'translate(42 66) rotate(-40)')
    a.group(lambda: pawn(a, 0, 0, 22, BLACK), 'translate(92 52) rotate(35)')
    return a.svg()


def b_mano():
    a = seal(613, inner=STEEL_DD, ribbon=BRASS_D, ribbon_d=WOOD_D)
    for i in range(5):
        ang = -40 + i * 20
        a.group(lambda i=i: card(a, 24, 38, CREAM if i != 2 else '#fff8e6', RED if i % 2 == 0 else BRASS_D),
                f'translate(64 92) rotate({ang}) translate(0 -8)')
    for (x, y) in ((30, 30), (98, 30), (64, 22)):
        a.shape(star(x, y, 6, 2.4, 4, -90), BRASS_L, corners=True, k=1, sw=1.4, sil=False)
    return a.svg()


def b_serie3():
    a = seal(614, rim=BRONZE, inner=WOOD_D, ribbon=BRONZE[0], ribbon_d=BRONZE[2])
    flame(a, 54, 90, 54, RED, BRASS, BRASS_L)
    times(a, 78, 72, 4)
    digits(a, '3', 86, 62, 20)
    return a.svg()


def b_serie5():
    a = seal(615, rim=GOLD_RIM, inner=RED_D)
    for ang in range(0, 360, 30):
        a.line([(64 + 39 * math.cos(math.radians(ang)), 58 + 39 * math.sin(math.radians(ang))),
                (64 + 43 * math.cos(math.radians(ang)), 58 + 43 * math.sin(math.radians(ang)))], BRASS_L, 2)
    flame(a, 52, 92, 62, BRASS, BRASS_L, '#fff6d8')
    times(a, 78, 72, 4)
    digits(a, '5', 86, 62, 20)
    return a.svg()


def b_bot_battuto():
    a = seal(616, rim=SILVER, inner=STEEL_DD, cgi=True)
    a.shape(edges(rrect(36, 36, 92, 84, 10)), STEEL)
    a.shape(edges(rrect(42, 46, 86, 66, 6)), BLACK, sil=False)
    for x in (54, 74):
        a.line([(x - 5, 51), (x + 5, 61)], RED, 3); a.line([(x + 5, 51), (x - 5, 61)], RED, 3)
    a.line([(52, 76), (58, 72), (64, 76), (70, 72), (76, 76)], STEEL_D, 2.4)
    a.line([(64, 36), (64, 26)], STEEL_D, 3, outline=2.5)
    a.shape(a.ell(64, 24, 4), RED)
    a.line([(84, 38), (78, 46), (84, 52)], INK, 1.8)
    return a.svg()


def b_bot_maestro():
    a = seal(617, rim=GOLD_RIM, inner=BLACK, cgi=True)
    for (x0, y0, x1, y1) in ((30, 72, 44, 72), (84, 72, 98, 72), (64, 86, 64, 98), (40, 86, 50, 80), (88, 86, 78, 80)):
        a.line([(x0, y0), (x1, y1)], BRASS, 2)
        a.raw(f'<circle cx="{x0}" cy="{y0}" r="2.4" fill="{BRASS_L}"/>')
    a.shape(edges(rrect(44, 60, 84, 86, 4)), STEEL_D)
    a.shape(edges(rrect(50, 66, 78, 80, 2)), RED, sil=False, sw=1.6)
    for x in (48, 56, 64, 72, 80):
        a.line([(x, 56), (x, 60)], STEEL_L, 1.8); a.line([(x, 86), (x, 90)], STEEL_L, 1.8)
    crown(a, 64, 40, 44, 30)
    return a.svg()


def b_enigma():
    a = seal(618, inner=WOOD_D)
    bulb = Art.arc(64, 50, 20, 130, 410, 14) + [(72, 70), (56, 70)]
    a.shape(bulb, BRASS_L)
    a.hi(a.ell(57, 43, 6, 4, 8), op=0.6)
    a.shape(edges(rrect(55, 70, 73, 84, 3)), STEEL)
    a.line([(56, 75), (72, 75)], STEEL_D, 1.6); a.line([(56, 79), (72, 79)], STEEL_D, 1.6)
    a.line([(58, 56), (64, 48), (70, 56)], RED, 2.4)
    for ang in (-150, -120, -90, -60, -30):
        r0, r1 = 26, 34
        a.line([(64 + r0 * math.cos(math.radians(ang)), 50 + r0 * math.sin(math.radians(ang))),
                (64 + r1 * math.cos(math.radians(ang)), 50 + r1 * math.sin(math.radians(ang)))], BRASS_L, 2.6)
    a.line([(90, 90), (78, 78)], BRASS, 3, outline=2.5)
    a.line([(82, 82), (86, 78)], BRASS, 3, outline=2.5)
    a.raw(f'<circle cx="92" cy="92" r="6" fill="none" stroke="{INK}" stroke-width="5.6"/><circle cx="92" cy="92" r="6" fill="none" stroke="{BRASS}" stroke-width="3"/>')
    return a.svg()


def b_tempesta():
    a = seal(619, rim=SILVER, inner=STEEL_DD)
    a.shape(a.ell(52, 64, 22, 22, 18), CREAM)
    a.shape([(48, 38), (56, 38), (56, 44), (48, 44)], STEEL, corners=True, k=1)
    a.line([(52, 64), (52, 50)], INK, 2.6); a.line([(52, 64), (62, 68)], RED, 2.6)
    for i in range(12):
        ang = math.radians(i * 30)
        a.raw(f'<circle cx="{f(52 + 18 * math.cos(ang))}" cy="{f(64 + 18 * math.sin(ang))}" r="1.2" fill="{INK}"/>')
    a.shape([(86, 22), (70, 50), (80, 50), (70, 74), (94, 42), (84, 42), (94, 22)], BRASS_L, corners=True, k=1)
    times(a, 74, 92, 3, BRASS_L)
    digits(a, '10', 80, 85, 13, BRASS_L, 3.2, 3)
    return a.svg()


def b_collezionista():
    a = seal(620, inner=CREAM2)
    a.shape([(36, 32), (88, 30), (92, 88), (40, 90)], RED_D, corners=True)
    a.shape([(42, 34), (92, 32), (94, 86), (44, 88)], RED, corners=True)
    a.shape([(42, 86), (92, 84), (92, 92), (42, 94)], CREAM, corners=True, sw=1.8)
    a.shape([(66, 44), (80, 58), (66, 74), (52, 58)], BRASS, corners=True, k=2)
    a.shape(a.ell(66, 58, 5, 5, 8), BRASS_L, sil=False)
    for (x, y) in ((47, 39), (88, 37), (89, 81), (49, 83)):
        a.raw(f'<circle cx="{x}" cy="{y}" r="2.4" fill="{BRASS}" stroke="{INK}" stroke-width="1.2"/>')
    a.shape([(90, 52), (100, 52), (100, 64), (90, 64)], BRASS, corners=True, k=1)
    return a.svg()


BADGES = {
    'prima-vittoria': b_prima, 'vittoria-discepoli': b_discepoli, 'vittoria-caos': b_caos,
    'purga-matto': b_purga_matto, 'rivolta-promozione': b_rivolta, 'ban-evasion-tris': b_ban_tris,
    'ronin-ritorno': b_ronin, 'patibolo-reale': b_patibolo, 'mappa-sorpresa': b_mappa,
    'comunicato-urlato': b_comunicato, 'fantoccio-tattico': b_fantoccio, 'fuori-dai-piedi': b_fuori,
    'mano-piena': b_mano, 'serie-3': b_serie3, 'serie-5': b_serie5, 'bot-battuto': b_bot_battuto,
    'bot-maestro': b_bot_maestro, 'enigma-risolto': b_enigma, 'tempesta-10': b_tempesta,
    'collezionista-carte': b_collezionista,
}


# ------------------------------------------------------------------ DORSI ECO 200x280
def recolor(svg, mapping):
    for k, v in mapping.items():
        svg = re.sub(re.escape(k), v, svg, flags=re.I)
    return svg


def wisps(seed, cols, glow):
    a = Art(200, 280, seed, amp=0.6)
    out = []
    r = a.rng
    for i in range(5):
        y = 40 + i * 50
        pts = [(18 + j * 23, y + 10 * math.sin(j * 0.8 + i * 1.7) + r.uniform(-2, 2)) for j in range(8)]
        out.append(f'<path d="{a.d_of(pts, False)}" fill="none" stroke="{cols[i % len(cols)]}" stroke-width="2.4" stroke-opacity="0.45" stroke-linecap="round"/>')
    for (x, y, s) in ((40, 70, 6), (162, 92, 5), (52, 210, 5), (150, 200, 7), (100, 40, 4), (100, 246, 4)):
        p = star(x, y, s, s * 0.35, 4, -90)
        out.append(f'<path d="{a.d_of(p, True, 0.2, True, 1)}" fill="{glow}" fill-opacity="0.85"/>')
    return ''.join(out)


def dorso_impero_eco():
    svg = dorso_impero()
    svg = recolor(svg, {'id="imw"': 'id="ime"', 'url(#imw)': 'url(#ime)',
                        WOOD_L: '#7fd3c8', WOOD_D: '#164a52', WOOD: '#2a7a7c', BRASS_L: '#fff1b8',
                        BRASS_D: '#b8963a', BRASS: '#ecd27a', RED: '#5fd0d6', INK: '#0f2a30'})
    svg = svg.replace('<g stroke-linejoin', '<g opacity="0.92" stroke-linejoin', 1)
    halo = ('<path d="M24 10h152q14 0 14 14v232q0 14-14 14H24q-14 0-14-14V24q0-14 14-14z" fill="none" stroke="#bff3ee" '
            'stroke-width="3" stroke-opacity="0.55" stroke-dasharray="2 7" stroke-linecap="round"/>')
    return svg.replace('</svg>', wisps(701, ['#bff3ee', '#ecd27a'], '#fff7d6') + halo + '</svg>')


def dorso_cgi_eco():
    svg = dorso_cgi()
    svg = recolor(svg, {'id="cgs"': 'id="cge"', 'url(#cgs)': 'url(#cge)',
                        '#4a525c': '#173a4f', STEEL_DD: '#0b1622', STEEL_L: '#c8fbff', STEEL_D: '#1f5c74', STEEL: '#3fa9c4',
                        RED_L: '#ff8fb0', RED_D: '#8a1838', RED: '#e3315f', BLACK: '#071018', CREAM: '#c8fbff', INK: '#04121a'})
    svg = svg.replace('<g stroke-linejoin', '<g opacity="0.93" stroke-linejoin', 1)
    scan = '<path d="' + ''.join(f'M14 {y}h172' for y in range(20, 264, 8)) + '" stroke="#7ff3ff" stroke-width="1" stroke-opacity="0.16"/>'
    halo = ('<path d="M30 12h140l18 18v220l-18 18H30l-18-18V30z" fill="none" stroke="#7ff3ff" stroke-width="2.4" '
            'stroke-opacity="0.6" stroke-dasharray="10 5 2 5" stroke-linejoin="round"/>')
    return svg.replace('</svg>', scan + wisps(702, ['#7ff3ff', '#ff6f96'], '#dffcff') + halo + '</svg>')


# ------------------------------------------------------------------ ICONE UI 24 (disegno 128 scalato)
def as24(svg):
    inner = re.sub(r'^<svg\b[^>]*>', '', svg.strip())[:-len('</svg>')]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><g transform="scale(.1875)">{inner}</g></svg>\n'


def i_enigma():
    a = Art(128, 128, 801, ow=8, iw=2.6)
    pc = [(22, 34), (50, 34)] + Art.arc(64, 26, 14, 150, 390, 8) + [(78, 34), (106, 34), (106, 62)] \
        + Art.arc(98, 76, 14, -60, 60, 6) + [(106, 90), (106, 118), (22, 118)]
    a.shape(pc, BRASS, corners=True, k=1)
    a.hi([(28, 40), (46, 40), (30, 70)], op=0.4)
    a.line([(50, 62)] + Art.arc(62, 60, 12, 180, 400, 8)[1:] + [(62, 82), (62, 88)], RED, 7, outline=4)
    a.raw(f'<circle cx="62" cy="104" r="5.5" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>')
    return as24(a.svg())


def i_tempesta():
    a = Art(128, 128, 802, ow=8, iw=2.6)
    a.shape([(78, 6), (30, 70), (60, 70), (42, 122), (100, 50), (70, 50), (90, 6)], BRASS_L, corners=True, k=2)
    a.shape([(78, 14), (42, 64), (52, 64)], '#fff', sil=False, stroke='none', extra=' fill-opacity="0.5"')
    a.line([(16, 40), (34, 40)], RED, 5, outline=3); a.line([(10, 58), (26, 58)], RED, 5, outline=3)
    a.line([(98, 84), (116, 84)], RED, 5, outline=3)
    return as24(a.svg())


def i_profilo():
    a = Art(128, 128, 803, ow=8, iw=2.6)
    a.shape([(16, 124), (22, 96), (42, 84), (86, 84), (106, 96), (112, 124)], HOOD)
    a.line([(64, 88), (64, 122)], HOOD_D, 2.6)
    a.group(lambda: hood_face(a, 64, 68, SKIN, HOOD, HOOD_D), 'translate(16 6) scale(.75)')
    eye_dot(a, 55, 58, 4); eye_dot(a, 73, 58, 4)
    blush(a, 47, 68); blush(a, 81, 68)
    a.line([(59, 70), (64, 73), (69, 70)], INK, 2.6)
    return as24(a.svg())


def i_condividi():
    a = Art(128, 128, 804, ow=8, iw=2.6)
    a.line([(34, 64), (94, 28)], WOOD_D, 7, outline=4)
    a.line([(34, 64), (94, 100)], WOOD_D, 7, outline=4)
    for (x, y, c) in ((34, 64, RED), (94, 28, BRASS), (94, 100, BRASS)):
        a.shape(a.ell(x, y, 18, 18, 14), c)
        a.hi(a.ell(x - 6, y - 6, 5, 3.5, 8), op=0.5)
    return as24(a.svg())


def i_trofeo():
    a = Art(128, 128, 805, ow=8, iw=2.6)
    for sx in (-1, 1):
        a.line([(64 + sx * 30, 26), (64 + sx * 50, 28), (64 + sx * 48, 48), (64 + sx * 28, 62)], BRASS_D, 7, outline=4)
    a.shape([(30, 16), (98, 16), (94, 50), (78, 72), (50, 72), (34, 50)], BRASS)
    a.hi([(40, 22), (52, 22), (48, 56), (42, 48)], op=0.45)
    a.shape([(56, 72), (72, 72), (74, 92), (54, 92)], BRASS_D, corners=True)
    a.shape(edges(rrect(36, 92, 92, 120, 4)), WOOD)
    a.shape(edges(rrect(50, 100, 78, 112, 2)), BRASS_L, sil=False, sw=1.8)
    a.shape(star(64, 38, 12, 5), CREAM, corners=True, k=1, sw=1.8, sil=False)
    return as24(a.svg())


ICONS = {'enigma': i_enigma, 'tempesta': i_tempesta, 'profilo': i_profilo, 'condividi': i_condividi, 'trofeo': i_trofeo}

for k, fn in BADGES.items():
    save(f'badges/{k}.svg', fn())
save('cards/dorso-impero-eco.svg', dorso_impero_eco())
save('cards/dorso-cgi-eco.svg', dorso_cgi_eco())
for k, fn in ICONS.items():
    save(f'icons/{k}.svg', fn())
print('ok round2')
