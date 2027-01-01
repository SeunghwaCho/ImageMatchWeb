"""새 타일(68번부터)을 gamemaker 의 그림 엔진으로 그린다.

    python tools/make_tiles.py <gamemaker 저장소> [--out assets/blocks] [--sheet 견본.png]

gamemaker/core/pixelart.py 의 Canvas 와 색상 램프를 쓴다(표준 라이브러리만 필요). gamemaker 저장소는 읽기만 한다.
좌표는 64칸 격자이고, 네 배로 그린 뒤 줄여 가장자리를 부드럽게 한다. 난수가 없어 언제나 같은 그림이 나온다.
번호는 저장된 판에 들어간다: 순서를 바꾸거나 중간에 끼워 넣지 말고 끝에만 더한다.
"""
import argparse
import contextlib
import math
import pathlib
import sys
from concurrent.futures import ProcessPoolExecutor

FIRST = 68          # 66 은 힌트, 67 은 난희
GRID, K, OUT = 64, 4, 128
PX = PNG = None


def load(root):
    global PX, PNG
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(root))
    from gamemaker.core import pixelart, png
    PX, PNG = pixelart, png


def oval(cx, cy, rx, ry, deg=0.0, a0=0, a1=360, n=40):
    """돌린 타원(또는 그 호)의 꼭짓점."""
    t = math.radians(deg)
    out = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((cx + x * math.cos(t) - y * math.sin(t), cy + x * math.sin(t) + y * math.cos(t)))
    return out


def col(c, a=255):
    return PX.hexc(c, a)


class Art:
    """64칸 좌표로 그리는 얇은 껍데기."""

    def __init__(self):
        self.c = PX.Canvas(GRID * K, GRID * K)

    def poly(self, pts, c, a=255):
        self.c.poly([(x * K, y * K) for x, y in pts], col(c, a))

    def oval(self, cx, cy, rx, ry, c, deg=0.0, a=255):
        self.poly(oval(cx, cy, rx, ry, deg), c, a)

    def ball(self, cx, cy, rx, ry, c, power=1.0, spread=0.75):
        self.c.ball(cx * K, cy * K, rx * K, ry * K, PX.ramp(col(c), 9, spread), power=power)

    def rect(self, x, y, w, h, c, r=0.0, a=255):
        if r:
            pts = (oval(x + w - r, y + r, r, r, 0, -90, 0, 8) + oval(x + w - r, y + h - r, r, r, 0, 0, 90, 8)
                   + oval(x + r, y + h - r, r, r, 0, 90, 180, 8) + oval(x + r, y + r, r, r, 0, 180, 270, 8))
        else:
            pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        self.poly(pts, c, a)

    def line(self, pts, c, t=2.0):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            d = math.hypot(x1 - x0, y1 - y0) or 1
            nx, ny = -(y1 - y0) / d * t / 2, (x1 - x0) / d * t / 2
            self.poly([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)], c)
        for x, y in pts:
            self.oval(x, y, t / 2, t / 2, c)

    def arc(self, cx, cy, rx, ry, a0, a1, c, t=2.0):
        self.line(oval(cx, cy, rx, ry, 0, a0, a1, 14), c, t)

    def eyes(self, x0, x1, y, r=2.6):
        for x in (x0, x1):
            self.oval(x, y, r, r * 1.15, "#2a1e33")
            self.oval(x - r * 0.3, y - r * 0.4, r * 0.38, r * 0.38, "#ffffff")

    @contextlib.contextmanager
    def part(self):
        """부품 하나: 따로 그려 색 외곽선을 두른 뒤 얹는다."""
        p = Art()
        yield p
        for _ in range(4):
            p.c.outline()
        self.c.blit(p.c)

    @contextlib.contextmanager
    def inside(self, pts):
        """그 모양 안에만 그린다."""
        with self.c.clipped(self.c.poly_mask([(x * K, y * K) for x, y in pts])):
            yield self


# ------------------------------------------------------------------ 과일과 채소

def watermelon(a):
    with a.part() as p:
        p.poly(oval(32, 20, 29, 32, 0, 0, 180), "#2f9e44")
        p.poly(oval(32, 20, 25.5, 28, 0, 0, 180), "#e9f7c8")
        p.poly(oval(32, 20, 23, 25, 0, 0, 180), "#f2454f")
        p.poly(oval(24, 20, 11, 15, 0, 0, 180), "#ff7078")
    for x, y in ((18, 26), (27, 25), (37, 25), (46, 26), (23, 34), (32, 35), (41, 34), (32, 42)):
        a.oval(x, y, 1.5, 2.4, "#3a1420")


def strawberry(a):
    body = [(32, 60), (20, 51), (11, 37), (10, 26), (17, 18), (32, 18), (47, 18), (54, 26), (53, 37), (44, 51)]
    with a.part() as p:
        p.poly(body, "#e5243b")
        with p.inside(body):
            p.oval(22, 28, 12, 13, "#ff6070")
            p.oval(50, 48, 11, 16, "#b8132e", 30)
    for x, y in ((20, 28), (32, 28), (44, 28), (26, 37), (38, 37), (20, 40), (44, 40), (32, 46), (32, 54)):
        a.oval(x, y, 1.3, 2.0, "#ffe27a")
    with a.part() as p:
        for d in (-64, -32, 0, 32, 64):
            p.poly([(32, 9), (32 + 22 * math.sin(math.radians(d)) - 4, 15 + 9 * math.cos(math.radians(d))),
                    (32 + 27 * math.sin(math.radians(d)), 17 + 11 * math.cos(math.radians(d))),
                    (32 + 22 * math.sin(math.radians(d)) + 4, 13 + 9 * math.cos(math.radians(d)))], "#3dae4b")
        p.line([(32, 12), (34, 4)], "#3dae4b", 3)


def banana(a):
    outer = oval(30, 14, 34, 42, -8, 12, 140)
    inner = oval(27, 8, 27, 33, -8, 140, 14)
    with a.part() as p:
        p.poly(outer + inner, "#ffd52e")
        with p.inside(outer + inner):
            p.line(oval(29, 12, 31, 38, -8, 12, 140), "#ffee8c", 3)
            p.line(oval(30, 15, 33, 42, -8, 12, 140), "#e2a313", 3.5)
    a.line([(59, 20), (60, 13)], "#7c5a22", 4.5)
    a.oval(4.5, 37.5, 2.6, 3.2, "#5d431c", 40)


def grapes(a):
    with a.part() as p:
        p.line([(32, 16), (34, 5)], "#8a5a2c", 3.5)
        p.poly([(34, 12), (42, 3), (56, 6), (55, 15), (44, 19)], "#4fb24a")
    for x, y in ((14, 24), (26, 22), (38, 22), (50, 24), (20, 34), (32, 33), (44, 34), (26, 44), (38, 44), (32, 54)):
        with a.part() as p:
            p.ball(x, y, 7.2, 7.2, "#8445c9")
        a.oval(x - 2.4, y - 2.8, 1.7, 1.4, "#e3c8ff")


def cherries(a):
    with a.part() as p:
        p.line([(18, 42), (24, 24), (40, 7)], "#5f9e3a", 3)
        p.line([(47, 42), (45, 24), (40, 7)], "#5f9e3a", 3)
        p.poly([(40, 8), (46, 1), (61, 6), (57, 15), (47, 15)], "#58bf4a")
    for x, y in ((17, 47), (47, 48)):
        with a.part() as p:
            p.ball(x, y, 13, 12.5, "#d81e3a")
        a.oval(x - 5, y - 5, 3, 2.2, "#ffd0d6", -30)


def carrot(a):
    with a.part() as p:
        for d in (-34, -12, 12, 34):
            r = math.radians(d + 45)
            p.oval(47 + 8 * math.sin(r), 17 - 8 * math.cos(r), 3.6, 10, "#46b04a", d + 45)
    body = [(52, 24), (47, 34), (30, 50), (8, 59), (5, 56), (14, 34), (30, 17), (40, 12), (48, 15)]
    with a.part() as p:
        p.poly(body, "#ff8a1f")
        with p.inside(body):
            p.line([(40, 14), (24, 28), (10, 50)], "#ffb45e", 6)
            for q in (((28, 20), (35, 27)), ((38, 32), (44, 37)), ((20, 34), (26, 40)), ((27, 43), (31, 48)), ((13, 47), (17, 51))):
                p.line(q, "#d4610c", 2)


def mushroom(a):
    with a.part() as p:
        p.rect(22, 32, 20, 27, "#fff1d6", 8)
        p.rect(35, 36, 5, 20, "#e6cfa6", 2.5)
    a.eyes(27.5, 36.5, 45, 2.0)
    cap = oval(32, 36, 28, 30, 0, 180, 360) + oval(32, 36, 28, 5, 0, 0, 180)
    with a.part() as p:
        p.poly(cap, "#e23b36")
        with p.inside(cap):
            p.oval(20, 17, 15, 11, "#f4645a", -30)
            for x, y, r in ((32, 16, 6), (14, 29, 5), (49, 28, 5.5), (31, 34, 3.5)):
                p.oval(x, y, r, r * 0.9, "#fff6ea")


# ------------------------------------------------------------------ 간식

def donut(a):
    with a.part() as p:
        p.ball(32, 32, 28, 27, "#d99a4e")
    ring = []
    for i in range(61):
        t = math.radians(i * 6)
        r = 24.5 + 1.6 * math.sin(7 * t)
        ring.append((32 + r * math.cos(t), 30.5 + r * 0.95 * math.sin(t)))
    a.poly(ring, "#ff7eb6")
    a.arc(32, 30.5, 19, 17.5, 190, 285, "#ffc2dd", 3)
    for i, (x, y, d) in enumerate(((16, 26, 30), (24, 14, 80), (38, 12, 10), (49, 22, 60), (50, 37, 110), (40, 48, 20),
                                   (25, 49, 150), (14, 39, 70), (30, 19, 140), (45, 30, 0))):
        t = math.radians(d)
        a.line([(x - 2 * math.cos(t), y - 2 * math.sin(t)), (x + 2 * math.cos(t), y + 2 * math.sin(t))],
               ("#fff27a", "#7ae0ff", "#ffffff", "#8cf08a")[i % 4], 2.2)
    a.oval(32, 31, 9.5, 9, "#a8692b")
    hole = PX.Canvas(GRID * K, GRID * K).ellipse_mask(32 * K, 32 * K, 8 * K, 7.6 * K)
    for i in hole:
        a.c.px[i] = 0


def icecream(a):
    cone = [(17, 33), (47, 33), (33, 62), (31, 62)]
    with a.part() as p:
        p.poly(cone, "#e0a050")
        with p.inside(cone):
            for i in range(-4, 9):
                p.line([(10 + i * 7, 30), (28 + i * 7, 64)], "#b87530", 1.5)
                p.line([(18 + i * 7, 30), (0 + i * 7, 64)], "#b87530", 1.5)
    with a.part() as p:
        p.ball(21, 27, 12, 11, "#ff9ec4", 0.8)
    with a.part() as p:
        p.ball(43, 27, 12, 11, "#8fe0c0", 0.8)
    with a.part() as p:
        p.ball(32, 15, 12.5, 11.5, "#fff0c0", 0.7)
    with a.part() as p:
        p.ball(36, 5, 3.6, 3.6, "#e0213d")


def cupcake(a):
    cup = [(12, 36), (52, 36), (46, 60), (18, 60)]
    with a.part() as p:
        p.poly(cup, "#4aa8e8")
        with p.inside(cup):
            for x in (17, 27, 37, 47):
                p.poly([(x - 2, 34), (x + 3, 34), (x + 2, 62), (x - 1, 62)], "#a6dcff")
    for y, w, h in ((34, 24, 8), (24, 18, 8), (14, 11, 7.5)):
        with a.part() as p:
            p.ball(32, y, w, h, "#fff3f7" if y != 24 else "#ffd3e4", 0.8, 0.5)
    for x, y, c in ((18, 33, "#ff5c8a"), (30, 36, "#ffc400"), (44, 32, "#38c172"), (24, 23, "#38a0ff"), (39, 24, "#ff5c8a"), (30, 14, "#ffc400")):
        a.oval(x, y, 1.7, 1.7, c)
    with a.part() as p:
        p.ball(33, 6, 4.2, 4.2, "#e0213d")


def onigiri(a):
    body = [(32, 5), (39, 8), (58, 44), (57, 53), (50, 58), (14, 58), (7, 53), (6, 44), (25, 8)]
    with a.part() as p:
        p.poly(body, "#ffffff")
        with p.inside(body):
            p.poly([(44, 14), (62, 44), (60, 62), (30, 62), (52, 50)], "#dfe3ee")
            p.rect(20, 38, 24, 24, "#24392f")
            p.rect(20, 38, 24, 3, "#3d5a4c")
    a.eyes(26, 38, 28, 2.3)
    a.arc(32, 30, 3, 3, 20, 160, "#2a1e33", 1.6)
    a.oval(20.5, 32, 2.8, 1.8, "#ffb3c0")
    a.oval(43.5, 32, 2.8, 1.8, "#ffb3c0")


def friedegg(a):
    white = []
    for i in range(61):
        t = math.radians(i * 6)
        r = 26.5 + 2.4 * math.sin(3 * t + 0.6) + 1.6 * math.sin(5 * t)
        white.append((32 + r * math.cos(t), 33 + r * 0.92 * math.sin(t)))
    with a.part() as p:
        p.poly(white, "#ffffff")
        with p.inside(white):
            p.line(white[3:24], "#d9dfec", 5)
    with a.part() as p:
        p.ball(31, 31, 12.5, 12, "#ffb31a")
    a.oval(26, 26, 3.6, 2.6, "#fff0b0", -35)


# ------------------------------------------------------------------ 동물

def cat(a):
    with a.part() as p:
        for s in (1, -1):
            q = [(32 - s * 25, 30), (32 - s * 24, 5), (32 - s * 7, 17)]
            p.poly(q, "#f59a3c")
            p.poly([(32 - s * 21, 24), (32 - s * 21, 11), (32 - s * 11, 18)], "#ffc9c0")
        p.ball(32, 36, 27, 23, "#f7a044", 0.7, 0.6)
    for pts in (((32, 15), (32, 23)), ((25, 16), (26, 22)), ((39, 16), (38, 22))):
        a.line(pts, "#c9661a", 2.6)
    a.oval(32, 46, 12, 8, "#fff3e2")
    a.eyes(21, 43, 35, 3.5)
    a.poly([(29, 41), (35, 41), (32, 44.5)], "#e5607a")
    a.arc(28.6, 45, 3.4, 3.2, 0, 170, "#6a3320", 1.5)
    a.arc(35.4, 45, 3.4, 3.2, 10, 180, "#6a3320", 1.5)
    for s in (1, -1):
        a.line([(32 - s * 15, 43), (32 - s * 27, 41)], "#fff3e2", 1.3)
        a.line([(32 - s * 15, 47), (32 - s * 27, 49)], "#fff3e2", 1.3)


def dog(a):
    with a.part() as p:
        p.ball(32, 33, 23, 24, "#f2e3cf", 0.6, 0.6)
    with a.inside(oval(32, 33, 23, 24)):
        a.oval(44, 26, 12, 13, "#b9794a", 15)
    for s in (1, -1):
        with a.part() as p:
            p.oval(32 - s * 22, 30, 6.8, 16.5, "#8a5230", s * 12)
    a.oval(32, 45, 12, 9.5, "#ffffff")
    a.eyes(22.5, 41.5, 30, 3.2)
    a.oval(32, 40, 5, 3.8, "#2a1e33")
    a.oval(30.6, 38.9, 1.5, 0.9, "#ffffff")
    with a.part() as p:
        p.oval(32, 53, 4, 5.5, "#f2617c")
    a.line([(32, 43), (32, 48)], "#2a1e33", 1.4)
    a.arc(27, 46, 5, 3.5, 0, 150, "#2a1e33", 1.5)
    a.arc(37, 46, 5, 3.5, 30, 180, "#2a1e33", 1.5)


def rabbit(a):
    for s in (1, -1):
        with a.part() as p:
            p.oval(32 - s * 10, 17, 7, 16, "#f4f1fa", -s * 8)
            p.oval(32 - s * 10, 18, 3.4, 11.5, "#ffa9c0", -s * 8)
    with a.part() as p:
        p.ball(32, 42, 22.5, 19.5, "#f6f3fb", 0.7, 0.45)
    a.eyes(22.5, 41.5, 40, 3.1)
    for x in (17, 47):
        a.oval(x, 48, 3.8, 2.4, "#ffc0d0")
    a.poly([(29.4, 45), (34.6, 45), (32, 48)], "#ec6a8a")
    a.rect(29.2, 51, 2.6, 5, "#ffffff")
    a.rect(32.2, 51, 2.6, 5, "#ffffff")
    a.arc(29, 48, 3, 3, 0, 170, "#6b4a63", 1.4)
    a.arc(35, 48, 3, 3, 10, 180, "#6b4a63", 1.4)


def chick(a):
    for s in (1, -1):
        with a.part() as p:
            p.line([(32 - s * 8, 54), (32 - s * 9, 60), (32 - s * 14, 60)], "#f08a1c", 3)
    with a.part() as p:
        p.ball(32, 33, 25, 25, "#ffdb3a", 0.8, 0.6)
        p.line([(32, 9), (29, 3)], "#ffdb3a", 3.2)
        p.line([(33, 9), (37, 3)], "#ffdb3a", 3.2)
    for s in (1, -1):
        with a.part() as p:
            p.oval(32 - s * 24, 38, 5.5, 10, "#f7bd1e", s * 24)
    a.eyes(22, 42, 29, 3.4)
    with a.part() as p:
        p.poly([(25, 35), (32, 31), (39, 35), (32, 41)], "#ff8a1f")
    a.line([(26, 35.4), (38, 35.4)], "#b85a0c", 1.3)
    a.oval(15.5, 37, 3.2, 2.1, "#ffac7a")
    a.oval(48.5, 37, 3.2, 2.1, "#ffac7a")


def penguin(a):
    for s in (1, -1):
        with a.part() as p:
            p.oval(32 - s * 9, 58.5, 7, 3.6, "#ff9a1f")
        with a.part() as p:
            p.oval(32 - s * 21, 38, 5, 14, "#26386b", s * 18)
    with a.part() as p:
        p.ball(32, 32, 21, 27, "#33498a", 0.7, 0.6)
    a.oval(32, 41, 14.5, 16.5, "#ffffff")
    a.oval(25, 24, 8, 8.5, "#ffffff")
    a.oval(39, 24, 8, 8.5, "#ffffff")
    a.eyes(26, 38, 24, 2.8)
    with a.part() as p:
        p.poly([(27, 29), (37, 29), (32, 35)], "#ffae22")


def frog(a):
    for s in (1, -1):
        with a.part() as p:
            p.ball(32 - s * 14, 17, 10, 10, "#63c44a", 0.6)
    with a.part() as p:
        p.ball(32, 38, 28, 21, "#63c44a", 0.7, 0.6)
    for x in (18, 46):
        a.oval(x, 16, 7, 7, "#ffffff")
        a.oval(x, 17, 3.6, 4.2, "#2a1e33")
        a.oval(x - 1.2, 15.2, 1.3, 1.3, "#ffffff")
    a.arc(32, 36, 17, 11, 15, 165, "#22601c", 2.4)
    a.oval(29, 31, 1.1, 1.3, "#22601c")
    a.oval(35, 31, 1.1, 1.3, "#22601c")
    a.oval(12, 41, 4, 2.7, "#ff9a9a")
    a.oval(52, 41, 4, 2.7, "#ff9a9a")


def fish(a):
    with a.part() as p:
        p.poly([(44, 33), (62, 16), (58, 33), (62, 50)], "#ff9d2e")
        p.poly([(20, 17), (34, 6), (44, 20)], "#ff9d2e")
        p.poly([(24, 48), (34, 58), (40, 46)], "#ff9d2e")
    body = oval(27, 33, 24, 17)
    with a.part() as p:
        p.ball(27, 33, 24, 17, "#2f9df0", 0.8)
        with p.inside(body):
            for x in (25, 38):
                p.poly([(x, 10), (x + 6, 10), (x + 9, 33), (x + 6, 56), (x, 56), (x + 3, 33)], "#ffffff")
    a.oval(14, 29, 5, 5, "#ffffff")
    a.oval(13, 29.5, 2.8, 3.2, "#2a1e33")
    a.arc(7, 38, 5, 3.4, 330, 440, "#174f86", 1.8)


def butterfly(a):
    for s in (1, -1):
        m = (lambda pts, s=s: [(32 - s * (32 - x), y) for x, y in pts])
        with a.part() as p:
            p.poly(m(oval(18, 43, 11, 13, 30)), "#ff8ac0")
            p.poly(m(oval(18, 43, 5, 6.5, 30)), "#ffe0ef")
        with a.part() as p:
            p.poly(m(oval(16, 22, 14, 16, -35)), "#a04fe0")
            p.poly(m(oval(16, 22, 9, 10.5, -35)), "#d79bff")
            p.poly(m(oval(13, 18, 3, 3.6, -35)), "#ffffff")
        a.line([(32, 16), (32 - s * 5, 7), (32 - s * 10, 5)], "#4a2a3a", 1.9)
        a.oval(32 - s * 10, 5, 2, 2, "#4a2a3a")
    with a.part() as p:
        p.oval(32, 35, 3.6, 20, "#6a3a4a")
        p.oval(32, 17, 4.4, 4.6, "#6a3a4a")


def ladybug(a):
    with a.part() as p:
        for y in (28, 38, 48):
            p.line([(6, y - 3), (58, y - 3)], "#33263c", 2.6)
    with a.part() as p:
        p.ball(32, 17, 14, 11, "#3b2c46", 0.8)
    for s in (1, -1):
        a.line([(32 - s * 5, 9), (32 - s * 11, 3)], "#6b5578", 2)
        a.oval(32 - s * 6, 14, 3, 3.2, "#ffffff")
        a.oval(32 - s * 6, 14.5, 1.5, 1.8, "#2a1e33")
    with a.part() as p:
        p.ball(32, 38, 23, 22, "#e8303a", 0.9)
    a.line([(32, 17), (32, 59)], "#3b2c46", 2.4)
    for x, y, r in ((20, 29, 4.6), (44, 29, 4.6), (17, 43, 4.2), (47, 43, 4.2), (25, 52, 3.4), (39, 52, 3.4)):
        a.oval(x, y, r, r, "#3b2c46")


def turtle(a):
    with a.part() as p:
        for x in (13, 37):
            p.rect(x - 5, 44, 11, 14, "#8fce5a", 4.5)
    shell = oval(25, 46, 21.5, 31, 0, 180, 360) + [(46.5, 49), (3.5, 49)]
    with a.part() as p:
        p.poly(shell, "#2f8f63")
        with p.inside(shell):
            p.poly([(18, 23), (32, 23), (37, 33), (25, 41), (13, 33)], "#63c48c")
            for pts in (((18, 23), (14, 13)), ((32, 23), (36, 13)), ((37, 33), (52, 34)), ((13, 33), (0, 34)), ((25, 41), (25, 52))):
                p.line(pts, "#1c6044", 2)
            p.rect(0, 45, 54, 5, "#e6d27c")
    with a.part() as p:
        p.line([(46, 46), (52, 40)], "#9ada62", 8)
        p.ball(51.5, 31, 10.5, 10.5, "#9ada62", 0.6)
    a.eyes(48.5, 57, 29, 2.3)
    a.arc(53, 34, 3.8, 2.8, 20, 160, "#2c5a1c", 1.5)


def octopus(a):
    with a.part() as p:
        for x0, x1, x2 in ((18, 10, 5), (24, 20, 17), (40, 44, 47), (46, 54, 59)):
            p.line([(x0, 40), (x1, 52), (x2, 56)], "#e85a7c", 8)
        p.line([(32, 40), (32, 58)], "#e85a7c", 8)
        p.ball(32, 27, 22, 22, "#f2688a", 0.7, 0.6)
    a.eyes(24, 40, 28, 3.6)
    a.oval(32, 37, 3.2, 3.6, "#8f2444")
    a.oval(17, 35, 3.6, 2.3, "#ffb5c4")
    a.oval(47, 35, 3.6, 2.3, "#ffb5c4")
    for x, y in ((10, 53), (20, 54), (32, 56), (44, 54), (54, 53)):
        a.oval(x, y, 1.5, 1.5, "#ffc9d6")
    a.oval(23, 13, 5, 3, "#ffc1cf", -30)


# ------------------------------------------------------------------ 자연

def sunflower(a):
    for ring, c, off in ((27, "#f0a010", 11.25), (26, "#ffcf1f", 0)):
        with a.part() as p:
            for i in range(16):
                t = i * 22.5 + off
                r = math.radians(t)
                p.oval(32 + (ring - 9) * math.cos(r), 32 + (ring - 9) * math.sin(r), 11, 4.6, c, t)
    with a.part() as p:
        p.ball(32, 32, 13.5, 13.5, "#7a4420", 0.8)
    for i in range(34):
        r, t = 2.05 * math.sqrt(i), i * 2.39996
        a.oval(32 + r * math.cos(t), 32 + r * math.sin(t), 0.9, 0.9, "#c98442")


def cactus(a):
    with a.part() as p:
        p.line([(13, 24), (13, 35), (26, 38)], "#3fa65a", 9)
        p.line([(51, 18), (51, 30), (38, 33)], "#3fa65a", 9)
    with a.part() as p:
        p.rect(22, 6, 20, 44, "#47b866", 10)
        for x in (28, 36):
            p.line([(x, 13), (x, 46)], "#2e8748", 1.6)
    for x, y in ((25, 18), (32, 14), (39, 20), (32, 26), (25, 32), (39, 34), (13, 29), (51, 24)):
        a.line([(x - 1.3, y), (x + 1.3, y)], "#f2ffd8", 1.2)
    with a.part() as p:
        p.oval(32, 6, 5.5, 3.8, "#ff6fa5")
    with a.part() as p:
        p.poly([(15, 47), (49, 47), (45, 62), (19, 62)], "#d2713c")
        p.rect(13, 44, 38, 6, "#e88a50", 2)


def tree(a):
    with a.part() as p:
        p.rect(27, 50, 10, 11, "#8a5a34")
    for y, w, c in ((53, 25, "#2c8c4a"), (39, 20, "#349f56"), (26, 14.5, "#3fb365")):
        with a.part() as p:
            p.poly([(32, y - 21), (32 + w, y), (32 - w, y)], c)
    for x, y, c in ((20, 48, "#ff4d5e"), (32, 50, "#ffd23c"), (45, 48, "#4fb8ff"), (25, 35, "#ffd23c"), (39, 35, "#ff4d5e"), (32, 23, "#4fb8ff")):
        a.oval(x, y, 2.5, 2.5, c)
    with a.part() as p:
        pts = []
        for i in range(10):
            r, t = (6 if i % 2 == 0 else 2.6), math.radians(-90 + 36 * i)
            pts.append((32 + r * math.cos(t), 7 + r * math.sin(t)))
        p.poly(pts, "#ffd83a")


def snowman(a):
    with a.part() as p:
        p.ball(32, 45, 19, 17, "#eef4ff", 0.7, 0.5)
    for s in (1, -1):
        a.line([(32 - s * 17, 40), (32 - s * 28, 30)], "#9a6a3c", 2.6)
        a.line([(32 - s * 24, 34), (32 - s * 29, 36)], "#9a6a3c", 2)
    with a.part() as p:
        p.ball(32, 22, 13, 12.5, "#f4f8ff", 0.7, 0.5)
    a.eyes(27, 37, 20, 2.0)
    with a.part() as p:
        p.poly([(31, 23), (44, 26), (31, 27)], "#ff8a1f")
    with a.part() as p:
        p.rect(20, 31, 24, 6, "#e0323f", 3)
        p.rect(36, 33, 6, 14, "#e0323f", 2)
    for y in (43, 50):
        a.oval(30, y, 1.9, 1.9, "#39405a")
    with a.part() as p:
        p.rect(23, 2, 18, 11, "#3d4468")
        p.rect(17, 11, 30, 4, "#3d4468", 1.5)
    a.rect(23, 8, 18, 3, "#e0323f")


# ------------------------------------------------------------------ 물건

def umbrella(a):
    with a.part() as p:
        p.line([(32, 8), (32, 53)], "#a8743c", 3)
        p.line(oval(37, 53, 5, 5.5, 0, 180, 0, 12), "#a8743c", 3)
    dome = oval(32, 34, 29, 28, 0, 180, 360)
    for cx in (51.3, 32, 12.7):
        dome += oval(cx, 34, 9.67, 5, 0, 0, -180, 12)
    with a.part() as p:
        p.poly(dome, "#3d7be0")
        with p.inside(dome):
            p.poly(oval(32, 36, 10.5, 32, 0, 180, 360), "#ffd23c")
            p.oval(12, 20, 6, 10, "#7fb0ff", 40)
    a.line([(32, 7), (32, 3)], "#a8743c", 2.6)


def house(a):
    with a.part() as p:
        p.rect(44, 9, 8, 16, "#b65a48")
    with a.part() as p:
        p.rect(11, 29, 42, 31, "#ffe9c2")
        p.rect(45, 29, 8, 31, "#ecd0a0")
    with a.part() as p:
        p.poly([(32, 5), (61, 32), (3, 32)], "#e0523e")
        p.poly([(32, 5), (36, 9), (12, 32), (3, 32)], "#f57a62")
    with a.part() as p:
        p.rect(18, 39, 12, 21, "#9a5f34", 2)
    a.oval(27, 50, 1.2, 1.2, "#ffd23c")
    with a.part() as p:
        p.rect(36, 39, 12, 11, "#7fd0f5")
    a.line([(42, 39), (42, 50)], "#ffffff", 1.6)
    a.line([(36, 44.5), (48, 44.5)], "#ffffff", 1.6)


def key(a):
    with a.part() as p:
        p.line([(28, 36), (55, 9)], "#f5bd2e", 7)
        p.line([(46, 18), (54, 26)], "#f5bd2e", 6)
        p.line([(53, 11), (60, 18)], "#f5bd2e", 6)
        p.ball(20, 44, 16, 16, "#f5bd2e", 0.9)
    hole = PX.Canvas(GRID * K, GRID * K).ellipse_mask(17 * K, 47 * K, 6 * K, 6 * K)
    for i in hole:
        a.c.px[i] = 0
    a.arc(17, 47, 6.4, 6.4, 0, 360, "#9a6a10", 1.4)
    a.line([(30, 31), (52, 9)], "#ffe79a", 1.8)


def gift(a):
    with a.part() as p:
        p.rect(9, 30, 46, 30, "#8d5be8")
        p.rect(44, 30, 11, 30, "#6f3fcb")
        p.rect(27, 30, 10, 30, "#ffd23c")
    with a.part() as p:
        p.rect(5, 21, 54, 11, "#a77af5", 2)
        p.rect(26, 21, 12, 11, "#ffdf66")
    for s in (1, -1):
        with a.part() as p:
            p.oval(32 - s * 11, 13, 10.5, 6.5, "#ffc81f", s * 22)
        a.oval(32 - s * 12, 12.5, 5, 2.6, "#c98a08", s * 22)
    with a.part() as p:
        p.ball(32, 17.5, 5, 4.6, "#ffd23c")


def crown(a):
    body = [(8, 50), (3, 17), (18, 32), (32, 9), (46, 32), (61, 17), (56, 50)]
    with a.part() as p:
        p.poly(body, "#ffc928")
        with p.inside(body):
            p.poly([(8, 50), (3, 17), (12, 26), (16, 50)], "#ffe585")
            p.poly([(32, 9), (36, 16), (30, 50), (22, 50)], "#ffe585")
        p.rect(8, 48, 48, 9, "#f0a818", 2)
    for x, y, c in ((3.8, 16, "#ff5d73"), (32, 8, "#4fc3ff"), (60.2, 16, "#ff5d73")):
        with a.part() as p:
            p.ball(x if 4.5 < x < 59.5 else (5 if x < 30 else 59), y, 4.2, 4.2, c)
    for x, c in ((18, "#4fc3ff"), (32, "#ff5d73"), (46, "#4fc3ff")):
        a.oval(x, 52.5, 2.8, 2.6, c)


def rocket(a):
    with a.part() as p:
        p.poly([(25, 48), (39, 48), (36, 58), (32, 63), (28, 58)], "#ffb01f")
        p.poly([(28.5, 48), (35.5, 48), (32, 58)], "#fff2a0")
    for s in (1, -1):
        with a.part() as p:
            p.poly([(32 - s * 10, 32), (32 - s * 23, 47), (32 - s * 21, 54), (32 - s * 9, 47)], "#e23e4c")
    body = [(32, 2), (40, 11), (45, 25), (44, 40), (40, 49), (24, 49), (20, 40), (19, 25), (24, 11)]
    with a.part() as p:
        p.poly(body, "#f2f5fb")
        with p.inside(body):
            p.poly([(38, 4), (50, 20), (48, 52), (37, 52), (41, 30)], "#c3cce0")
            p.rect(15, 0, 34, 14, "#e23e4c")
            p.rect(15, 44, 34, 6, "#e23e4c")
    with a.part() as p:
        p.ball(32, 26, 7, 7, "#49b6f2")
    a.oval(29.5, 23.5, 2.2, 1.7, "#e6f8ff", -30)


def car(a):
    with a.part() as p:
        p.poly([(15, 30), (22, 15), (43, 15), (52, 30)], "#22b8a8")
        p.poly([(20, 29), (25, 19), (32, 19), (32, 29)], "#d5f3ff")
        p.poly([(35, 29), (35, 19), (41, 19), (47, 29)], "#d5f3ff")
    with a.part() as p:
        p.rect(3, 28, 58, 20, "#26c9b6", 6)
        p.rect(3, 40, 58, 8, "#179a8c", 4)
    a.oval(57, 35, 2.8, 3.2, "#fff2a0")
    a.oval(6, 35, 2, 3, "#ff5d5d")
    a.rect(29, 33, 6, 2, "#0f6e64", 1)
    for x in (17, 47):
        with a.part() as p:
            p.ball(x, 48, 8.5, 8.5, "#3c3f55")
        a.oval(x, 48, 4, 4, "#d6dbe8")


def sailboat(a):
    with a.part() as p:
        p.rect(30.5, 4, 3, 44, "#9a6a3c")
    with a.part() as p:
        p.poly([(36, 6), (58, 42), (36, 42)], "#ffffff")
        p.poly([(36, 30), (50.6, 30), (58, 42), (36, 42)], "#ff6b6b")
    with a.part() as p:
        p.poly([(28, 12), (28, 42), (8, 42)], "#ffe08a")
    hull = [(4, 46), (60, 46), (51, 59), (14, 59)]
    with a.part() as p:
        p.poly(hull, "#b5703a")
        with p.inside(hull):
            p.rect(0, 46, 64, 4, "#dd9a5c")
    for x in range(4, 60, 11):
        a.arc(x + 5, 60, 5.5, 3, 180, 360, "#6fc8ff", 2.4)


TILES = (
    ("수박", watermelon), ("딸기", strawberry), ("바나나", banana), ("포도", grapes), ("체리", cherries),
    ("당근", carrot), ("버섯", mushroom), ("도넛", donut), ("아이스크림", icecream), ("컵케이크", cupcake),
    ("주먹밥", onigiri), ("달걀프라이", friedegg), ("고양이", cat), ("강아지", dog), ("토끼", rabbit),
    ("병아리", chick), ("펭귄", penguin), ("개구리", frog), ("물고기", fish), ("나비", butterfly),
    ("무당벌레", ladybug), ("거북이", turtle), ("문어", octopus), ("해바라기", sunflower), ("선인장", cactus),
    ("트리", tree), ("눈사람", snowman), ("우산", umbrella), ("집", house), ("열쇠", key),
    ("선물", gift), ("왕관", crown), ("로켓", rocket), ("자동차", car), ("돛단배", sailboat),
)


def draw(job):
    root, index = job
    load(root)
    art = Art()
    TILES[index][1](art)
    return PX.resize_rows(PX.rows_of(art.c), GRID * K, OUT)


def main():
    ap = argparse.ArgumentParser(description="새 타일 그리기")
    ap.add_argument("gamemaker", type=pathlib.Path, help="gamemaker 저장소 폴더")
    ap.add_argument("--out", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parent.parent / "assets/blocks")
    ap.add_argument("--sheet", type=pathlib.Path, help="모두 늘어놓은 견본 PNG")
    args = ap.parse_args()
    load(args.gamemaker)
    with ProcessPoolExecutor(max_workers=4) as pool:
        tiles = list(pool.map(draw, [(args.gamemaker, i) for i in range(len(TILES))]))
    args.out.mkdir(parents=True, exist_ok=True)
    for i, rows in enumerate(tiles):
        (args.out / f"block{FIRST + i}.png").write_bytes(PNG.encode(PX.image_from_rows(rows)))
    if args.sheet:
        cols = 9
        bg = col("#404040")
        sheet = [[bg] * (cols * OUT) for _ in range((len(tiles) + cols - 1) // cols * OUT)]
        for i, rows in enumerate(tiles):
            for y, row in enumerate(rows):
                line = sheet[i // cols * OUT + y]
                for x, c in enumerate(row):
                    if c & 255:
                        line[i % cols * OUT + x] = PX.mix(bg, c | 255, (c & 255) / 255)
        args.sheet.write_bytes(PNG.encode(PX.image_from_rows(sheet)))
    print(f"타일 {len(tiles)}개: {FIRST}~{FIRST + len(tiles) - 1}")


if __name__ == "__main__":
    main()
