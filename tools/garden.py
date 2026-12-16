# Generates the decorative plant SVGs and injects them into index.html.
# Every leaf, bud, fruit and flower is attached to a point computed ON its stem curve.
import math, re, sys

def cub(p0, p1, p2, p3, t):
    u = 1 - t
    x = u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0]
    y = u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]
    dx = 3*u*u*(p1[0]-p0[0]) + 6*u*t*(p2[0]-p1[0]) + 3*t*t*(p3[0]-p2[0])
    dy = 3*u*u*(p1[1]-p0[1]) + 6*u*t*(p2[1]-p1[1]) + 3*t*t*(p3[1]-p2[1])
    return x, y, math.degrees(math.atan2(dy, dx))

class Stem:
    """A chain of cubic segments; at(s) takes s in [0,1] over the whole stem."""
    def __init__(self, *segs):
        self.segs = segs
    def d(self):
        p = self.segs[0][0]
        out = f"M{p[0]:.1f} {p[1]:.1f}"
        for _, a, b, c in self.segs:
            out += f"C{a[0]:.1f} {a[1]:.1f} {b[0]:.1f} {b[1]:.1f} {c[0]:.1f} {c[1]:.1f}"
        return out
    def at(self, s):
        n = len(self.segs)
        i = min(int(s*n), n-1)
        return cub(*self.segs[i], s*n - i)
    def path(self, extra=""):
        return f'<path class="stem{extra}" d="{self.d()}"/>'

def quad_as_cubic(p0, q, p3):
    return (p0, (p0[0]+2/3*(q[0]-p0[0]), p0[1]+2/3*(q[1]-p0[1])),
            (p3[0]+2/3*(q[0]-p3[0]), p3[1]+2/3*(q[1]-p3[1])), p3)

def leaf(x, y, ang, L, w=0.32, cls="leaf", d=0.0):
    a = math.radians(ang); tx = x+L*math.cos(a); ty = y+L*math.sin(a)
    nx, ny = -math.sin(a), math.cos(a); W = L*w
    c1 = (x+(tx-x)/2+nx*W, y+(ty-y)/2+ny*W); c2 = (x+(tx-x)/2-nx*W, y+(ty-y)/2-ny*W)
    return (f'<path class="{cls}" style="animation-delay:{d:.2f}s" d="M{x:.1f} {y:.1f}'
            f'Q{c1[0]:.1f} {c1[1]:.1f} {tx:.1f} {ty:.1f}Q{c2[0]:.1f} {c2[1]:.1f} {x:.1f} {y:.1f}Z"/>')

def on(stem, s, side, spread, L, d, w=0.32, cls="leaf"):
    """Leaf whose base sits exactly on the stem at s, angled `spread` deg off the stem direction."""
    x, y, tang = stem.at(s)
    return leaf(x, y, tang + side*spread, L, w=w, cls=cls, d=d)

def svg(cls, vb, body, origin="bottom"):
    return f'<svg class="plant {cls} sway-{origin}" viewBox="{vb}" aria-hidden="true" focusable="false">{body}</svg>'

# Stems are drawn from base (s=0) to tip (s=1). Upward stems have tangent ~ -90deg.

# 1. Hero vine (left)
st = Stem(((70,300),(66,240),(84,180),(64,110)), ((64,110),(44,40),(72,40),(80,12)))
b = [st.path()]
for i, (s, L) in enumerate([(.12,36),(.25,34),(.38,32),(.52,30),(.66,26),(.80,22),(.92,18)]):
    b.append(on(st, s, -1 if i % 2 == 0 else 1, 48, L, 0.6+i*0.18))
vine = svg("p-vine", "0 0 140 300", "".join(b))

# 2. Hero aloe (right): blades all grow from the same base point
b = [leaf(110, 300, ang, L, w=0.09, cls="blade", d=0.4+i*0.15)
     for i, (ang, L) in enumerate([(-62,150),(-78,190),(-92,215),(-106,185),(-120,145),(-140,95),(-40,95)])]
aloe = svg("p-aloe", "0 0 220 300", "".join(b))

# 3. Lavender (collection, left)
b = []
for k, (bx, tx, ty) in enumerate([(60,40,40),(66,70,20),(72,104,48)]):
    st = Stem(quad_as_cubic((bx,300), ((bx+tx)/2-6,180), (tx,ty)))
    b.append(st.path())
    for j in range(9):                       # buds on the top 40% of the stem
        s = 1 - j*0.045
        x, y, tang = st.at(s)
        for side in (-1, 1):
            a = math.radians(tang + side*35)
            cx, cy = x + 5*math.cos(a), y + 5*math.sin(a)
            b.append(f'<ellipse class="bud" style="animation-delay:{1.0+k*0.2+j*0.08:.2f}s" cx="{cx:.1f}" cy="{cy:.1f}" '
                     f'rx="3" ry="5.5" transform="rotate({tang+side*35+90:.1f} {cx:.1f} {cy:.1f})"/>')
    b.append(on(st, .12, -1 if k != 2 else 1, 40, 38, 0.5+k*0.2, w=0.13))
lavender = svg("p-lavender", "0 0 140 300", "".join(b))

# 4. Rose stem (collection, right)
st = Stem(((60,300),(62,230),(52,170),(64,104)))
b = [st.path()]
for i, (s, side) in enumerate([(.2,-1),(.45,1),(.68,-1)]):
    b.append(on(st, s, side, 55, 34, 0.7+i*0.2, w=0.36))
b.append('<g class="bloom" style="animation-delay:1.4s">'
         '<path class="petal" d="M64 104c-20-4-28-22-18-38 8-12 28-14 38-2 10 12 4 34-20 40z"/>'
         '<path class="petal-line" d="M64 68c10 0 14 10 8 18-6 8-18 4-18-4 0-6 6-10 12-8"/>'
         '<path class="petal-line" d="M48 72c-2 12 6 24 18 26M82 74c2 10-4 22-14 26"/>'
         '</g>')
rosesvg = svg("p-rose", "0 0 130 300", "".join(b))

# 5. Lemon branch (story): hangs down the right edge, cream lines on dark green
st = Stem(((112,0),(92,50),(108,110),(86,160)), ((86,160),(64,210),(80,240),(70,270)))
twig = Stem(quad_as_cubic(st.at(.38)[:2], (60,140), (44,170)))
b = [st.path(), twig.path()]
for i, (s_, side, L) in enumerate([(.08,1,34),(.2,-1,32),(.34,1,30),(.5,-1,30),(.64,1,28),(.78,-1,24),(.92,1,20)]):
    b.append(on(st, s_, side, 50, L, 0.5+i*0.15))
b.append(on(twig, .45, -1, 50, 24, 1.3))
for i, (stem, s_) in enumerate([(twig, 1.0), (st, .58)]):
    x, y, _ = stem.at(s_)
    fy = y + 15
    b.append(f'<path class="stem" d="M{x:.1f} {y:.1f}L{x:.1f} {fy-11:.1f}"/>')
    b.append(f'<ellipse class="fruit" style="animation-delay:{1.6+i*0.3:.2f}s" cx="{x:.1f}" cy="{fy:.1f}" rx="9" ry="12"/>')
lemon = svg("p-lemon", "0 0 130 280", "".join(b), origin="top")

# 6. Calendula (order, left)
b = []
for k, (bx, hx, hy, r) in enumerate([(50,34,70,16),(62,82,40,19),(70,116,110,13)]):
    st = Stem(quad_as_cubic((bx,300), ((bx+hx)/2, (300+hy)/2), (hx, hy+r*0.3)))
    b.append(st.path())
    b.append(on(st, .25, -1 if k == 0 else 1, 45, 32, 0.6+k*0.2, w=0.25))
    petals = "".join(f'<ellipse cx="{hx}" cy="{hy-r*0.62:.1f}" rx="{r*0.22:.1f}" ry="{r*0.55:.1f}" transform="rotate({a} {hx} {hy})"/>'
                     for a in range(0, 360, 30))
    b.append(f'<g class="flower" style="animation-delay:{1.2+k*0.3:.2f}s">{petals}<circle class="center" cx="{hx}" cy="{hy}" r="{r*0.32:.1f}"/></g>')
calendula = svg("p-calendula", "0 0 150 300", "".join(b))

# 7. Spearmint (order, right): opposite leaf pairs on one stem
st = Stem(((70,300),(68,220),(74,140),(70,30)))
b = [st.path()]
for i, (s, L) in enumerate([(.14,40),(.3,36),(.45,32),(.58,27),(.7,22),(.81,17),(.9,12)]):
    for side in (-1, 1):
        b.append(on(st, s, side, 62, L, 0.6+i*0.15, w=0.42))
mint = svg("p-mint", "0 0 140 300", "".join(b))


# ---------- extra pieces: side sprays, hanging ivy, bottom tufts ----------
def daisy(hx, hy, r, d):
    petals = "".join(f'<ellipse cx="{hx}" cy="{hy-r*0.6:.1f}" rx="{r*0.2:.1f}" ry="{r*0.5:.1f}" transform="rotate({a} {hx} {hy})"/>'
                     for a in range(0, 360, 30))
    return f'<g class="flower daisy" style="animation-delay:{d:.2f}s">{petals}<circle class="center" cx="{hx}" cy="{hy}" r="{r*0.3:.1f}"/></g>'

def calflower(hx, hy, r, d):
    petals = "".join(f'<ellipse cx="{hx}" cy="{hy-r*0.62:.1f}" rx="{r*0.22:.1f}" ry="{r*0.55:.1f}" transform="rotate({a} {hx} {hy})"/>'
                     for a in range(0, 360, 30))
    return f'<g class="flower" style="animation-delay:{d:.2f}s">{petals}<circle class="center" cx="{hx}" cy="{hy}" r="{r*0.32:.1f}"/></g>'

def lav_buds(st, d0):
    out = []
    for j in range(8):
        x, y, tang = st.at(1 - j*0.05)
        for side in (-1, 1):
            a = math.radians(tang + side*35)
            cx, cy = x + 5*math.cos(a), y + 5*math.sin(a)
            out.append(f'<ellipse class="bud" style="animation-delay:{d0+j*0.08:.2f}s" cx="{cx:.1f}" cy="{cy:.1f}" rx="3" ry="5.5" '
                       f'transform="rotate({tang+side*35+90:.1f} {cx:.1f} {cy:.1f})"/>')
    return out

def wrap(cls, style, inner):
    return f'<span class="pl {cls}" style="{style}">{inner}</span>'

# Side spray A: daisies + calendula growing in from the left edge (base at x=0)
def spray_a():
    b = []
    for k, (q, tip, L) in enumerate([((40,180),(78,50),0), ((70,225),(112,128),1), ((20,150),(36,30),2)]):
        st = Stem(quad_as_cubic((0,215), q, tip))
        b.append(st.path())
        b.append(on(st, .35, -1, 50, 30, 0.6+k*0.2, w=0.3))
        b.append(on(st, .6, 1, 50, 24, 0.8+k*0.2, w=0.3))
        if L == 0: b.append(daisy(*tip, 16, 1.4))
        elif L == 1: b.append(calflower(*tip, 15, 1.6))
        else: b.append(daisy(*tip, 12, 1.8))
    return f'<svg class="plant sway-side" viewBox="-6 0 140 260" aria-hidden="true" focusable="false">{"".join(b)}</svg>'

# Side spray B: lavender + rosebud + small daisy from the left edge
def spray_b():
    b = []
    st1 = Stem(quad_as_cubic((0,220), (55,190), (66,36)))
    st2 = Stem(quad_as_cubic((0,225), (80,225), (110,122)))
    st3 = Stem(quad_as_cubic((0,230), (34,205), (32,110)))
    b += [st1.path(), st2.path(), st3.path()]
    b += lav_buds(st1, 1.0)
    for k, st in enumerate((st1, st2, st3)):
        b.append(on(st, .3, -1 if k % 2 else 1, 48, 28, 0.6+k*0.2, w=0.3))
    x, y, _ = st2.at(1)
    b.append(f'<g class="bloom" style="animation-delay:1.5s"><path class="petal" d="M{x:.1f} {y:.1f}c-12-2-16-14-10-22 5-7 17-8 22-1 6 7 2 20-12 23z"/>'
             f'<path class="petal-line" d="M{x:.1f} {y-20:.1f}c6 0 8 6 4 10-4 4-10 2-10-2"/></g>')
    b.append(daisy(*st3.at(1)[:2], 11, 1.7))
    return f'<svg class="plant sway-side" viewBox="-6 0 140 260" aria-hidden="true" focusable="false">{"".join(b)}</svg>'

# Hanging ivy from the top edge
def ivy(n=9, flowers=False):
    st = Stem(((60,0),(40,60),(80,120),(55,180)), ((55,180),(30,240),(70,280),(50,330)))
    b = [st.path()]
    for i in range(n):
        s_ = 0.08 + i*(0.88/(n-1)); side = -1 if i % 2 else 1
        b.append(on(st, s_, side, 70, 20 - i*0.8, 0.5+i*0.14, w=0.55))
        if flowers and i % 3 == 1:
            x, y, _ = st.at(s_)
            b.append(daisy(x + side*-10, y + 6, 8, 1.2+i*0.14))
    return f'<svg class="plant sway-top" viewBox="0 0 120 340" aria-hidden="true" focusable="false">{"".join(b)}</svg>'

# Small tufts for the bottom edge: grass, sprout, flowered grass
def tuft(kind, d=0.3):
    b = []
    if kind == "grass":
        for i, (ang, L) in enumerate([(-70,40),(-85,52),(-100,44),(-115,34),(-60,28)]):
            b.append(leaf(30, 60, ang, L, w=0.08, cls="blade", d=d+i*0.1))
    elif kind == "sprout":
        st = Stem(((30,60),(30,50),(32,40),(30,30)))
        b += [st.path(), on(st, 1, -1, 55, 18, d+0.4, w=0.45), on(st, 1, 1, 55, 18, d+0.5, w=0.45)]
    else:  # flowered grass
        for i, (ang, L) in enumerate([(-75,34),(-95,42),(-110,30)]):
            b.append(leaf(30, 60, ang, L, w=0.08, cls="blade", d=d+i*0.1))
        st = Stem(((30,60),(28,45),(36,25),(34,10)))
        b += [st.path(), daisy(34, 10, 9, d+0.8)]
    return f'<svg class="plant sway-bottom" viewBox="0 0 60 62" aria-hidden="true" focusable="false">{"".join(b)}</svg>'

def tufts(spec):
    return "".join(wrap(f"pl-tuft{' hide-sm' if i % 2 else ''}", f"left:{left}%", tuft(kind, 0.3+i*0.15))
                   for i, (left, kind) in enumerate(spec))

def bee(left, top, route, dur, delay, size=26):
    # Wings flap with SVG <animateTransform> (works on iPhone); flight path + turning are CSS on HTML wrappers.
    wing = lambda cx, cy, a0, a1, o: (f'<ellipse cx="{cx}" cy="{cy}" rx="4.2" ry="2.8" class="wing" opacity="{o}">'
        f'<animateTransform attributeName="transform" type="rotate" values="{a0} 11 9;{a1} 11 9;{a0} 11 9" dur="0.16s" repeatCount="indefinite"/></ellipse>')
    body = ('<svg viewBox="0 0 26 20" aria-hidden="true">'
            + wing(9, 6, -25, 10, .55) + wing(12, 5.5, 20, -15, .8) +
            '<ellipse cx="12" cy="12" rx="7" ry="5" fill="#e3b23c"/>'
            '<path d="M10 7.4v9.2M13.6 7.2v9.6" stroke="#3e4a35" stroke-width="1.7"/>'
            '<circle cx="19.6" cy="11.2" r="2.7" fill="#3e4a35"/>'
            '<path d="M5.2 12l-2 .6" stroke="#3e4a35" stroke-width="1.2" stroke-linecap="round"/>'
            '<path d="M20.5 8.8q1-2.6 2.8-3M19.6 8.6q.2-2.6 1.4-3.6" stroke="#3e4a35" stroke-width=".7" fill="none"/>'
            '</svg>')
    t = f'animation-duration:{dur}s;animation-delay:{delay}s'
    return (f'<span class="bee bee-{route}" style="left:{left}%;top:{top}%;width:{size}px;{t}">'
            f'<span class="bee-flip" style="{t}"><span class="bee-bob">{body}</span></span></span>')

def drift():
    out = []
    for left, dur, delay, size, kind in [(8,19,0,16,'leaf'),(22,24,-9,12,'petal'),(38,21,-4,14,'leaf'),
                                         (61,26,-14,11,'petal'),(74,20,-6,15,'leaf'),(88,23,-17,12,'petal')]:
        shape = ('<path d="M10 1Q19 9 10 19Q1 9 10 1Z" fill="#7d8f6a"/><path d="M10 3L10 17" stroke="#3e4a35" stroke-width=".8" fill="none" opacity=".6"/>'
                 if kind == 'leaf' else '<ellipse cx="10" cy="10" rx="5" ry="8" fill="#b5764f"/>')
        out.append(f'<span class="drift" style="left:{left}%;width:{size}px;height:{size}px;'
                   f'animation-duration:{dur}s;animation-delay:{delay}s"><svg viewBox="0 0 20 20">{shape}</svg></span>')
    return "".join(out)

blocks = {
  "hero": vine + aloe + drift()
          + wrap("pl-ivy", "left:clamp(0px,4vw,70px);top:0", ivy(9))
          + wrap("pl-ivy mirror", "right:clamp(60px,18vw,260px);top:0", ivy(7, flowers=True))
          + tufts([(24,"grass"),(33,"flower"),(42,"sprout"),(58,"grass"),(67,"flower"),(76,"sprout")])
          + bee(14,58,"a",17,0,36) + bee(70,30,"b",21,-7,32),
  "products": lavender + rosesvg
          + wrap("pl-side", "left:0;top:22%", spray_a())
          + wrap("pl-side", "left:0;top:58%", spray_b())
          + wrap("pl-side mirror", "right:0;top:36%", spray_b())
          + wrap("pl-side mirror", "right:0;top:72%", spray_a())
          + tufts([(4,"grass"),(12,"flower"),(30,"sprout"),(50,"grass"),(70,"flower"),(86,"sprout"),(95,"grass")])
          + bee(6,4,"b",19,-3,32) + bee(80,48,"a",23,-11,30),
  "about": lemon
          + wrap("pl-ivy", "left:clamp(0px,3vw,50px);top:0", ivy(8))
          + tufts([(6,"sprout"),(16,"grass"),(46,"flower"),(62,"grass"),(80,"sprout"),(92,"grass")]),
  "contact": calendula + mint
          + wrap("pl-ivy mirror", "right:clamp(30px,14vw,220px);top:0", ivy(8, flowers=True))
          + wrap("pl-ivy", "left:clamp(30px,14vw,220px);top:0", ivy(6))
          + tufts([(18,"flower"),(27,"grass"),(38,"sprout"),(62,"grass"),(72,"flower"),(82,"sprout")])
          + bee(8,55,"a",18,-5,34),
}
h = open(sys.argv[1]).read()
h = re.sub(r'\n\s*<div class="garden[^"]*" aria-hidden="true">.*?</div>(?=\n)', '', h, flags=re.S)
for key, opener in [("hero", '<section class="hero">'), ("products", '<section id="products" class="products">'),
                    ("about", '<section id="about" class="about">'), ("contact", '<section id="contact" class="contact">')]:
    i = h.index(opener) + len(opener)
    h = h[:i] + f'\n      <div class="garden garden-{key}" aria-hidden="true">{blocks[key]}</div>' + h[i:]
open(sys.argv[1], 'w').write(h)
print("gardens:", h.count('<div class="garden '))
