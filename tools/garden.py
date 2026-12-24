# Generates the decorative garden (plant SVGs + bees + drifting leaves) and injects it into index.html.
# Run:  python3 tools/garden.py index.html
#
# Layout rules: every plant is anchored to an edge of its section (grows from the bottom,
# hangs from the top, or reaches in from the side), uses a shared edge inset, and each
# section has 2-4 different plants so nothing feels crowded.
import math, re, sys

# ---------- geometry ----------
def cub(p0, p1, p2, p3, t):
    u = 1 - t
    x = u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0]
    y = u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]
    dx = 3*u*u*(p1[0]-p0[0]) + 6*u*t*(p2[0]-p1[0]) + 3*t*t*(p3[0]-p2[0])
    dy = 3*u*u*(p1[1]-p0[1]) + 6*u*t*(p2[1]-p1[1]) + 3*t*t*(p3[1]-p2[1])
    return x, y, math.degrees(math.atan2(dy, dx))

class Stem:
    """Chain of cubic segments drawn from base (s=0) to tip (s=1)."""
    def __init__(self, *segs): self.segs = segs
    def d(self):
        p = self.segs[0][0]; out = f"M{p[0]:.1f} {p[1]:.1f}"
        for _, a, b, c in self.segs:
            out += f"C{a[0]:.1f} {a[1]:.1f} {b[0]:.1f} {b[1]:.1f} {c[0]:.1f} {c[1]:.1f}"
        return out
    def at(self, s):
        n = len(self.segs); i = min(int(s*n), n-1)
        return cub(*self.segs[i], s*n - i)
    def path(self): return f'<path class="stem" d="{self.d()}"/>'

def q2c(p0, q, p3):
    return (p0, (p0[0]+2/3*(q[0]-p0[0]), p0[1]+2/3*(q[1]-p0[1])),
            (p3[0]+2/3*(q[0]-p3[0]), p3[1]+2/3*(q[1]-p3[1])), p3)

# ---------- parts (every part is attached to a point ON its stem) ----------
def leaf(x, y, ang, L, w=0.32, cls="leaf", d=0.0):
    a = math.radians(ang); tx = x+L*math.cos(a); ty = y+L*math.sin(a)
    nx, ny = -math.sin(a), math.cos(a); W = L*w
    c1 = (x+(tx-x)/2+nx*W, y+(ty-y)/2+ny*W); c2 = (x+(tx-x)/2-nx*W, y+(ty-y)/2-ny*W)
    return (f'<path class="{cls}" style="animation-delay:{d:.2f}s" d="M{x:.1f} {y:.1f}'
            f'Q{c1[0]:.1f} {c1[1]:.1f} {tx:.1f} {ty:.1f}Q{c2[0]:.1f} {c2[1]:.1f} {x:.1f} {y:.1f}Z"/>')

def on(stem, s, side, spread, L, d, w=0.32, cls="leaf"):
    x, y, tang = stem.at(s)
    return leaf(x, y, tang + side*spread, L, w=w, cls=cls, d=d)

def heart(stem, s, side, size, d):
    """Heart-shaped leaf hanging off the stem (pothos / string-of-hearts)."""
    x, y, tang = stem.at(s)
    ang = tang + side*65
    shape = (f'M0 0C{-0.2*size:.1f} {-0.1*size:.1f} {-0.62*size:.1f} {0.1*size:.1f} {-0.5*size:.1f} {0.55*size:.1f}'
             f'C{-0.4*size:.1f} {0.85*size:.1f} {-0.1*size:.1f} {0.95*size:.1f} 0 {1.15*size:.1f}'
             f'C{0.1*size:.1f} {0.95*size:.1f} {0.4*size:.1f} {0.85*size:.1f} {0.5*size:.1f} {0.55*size:.1f}'
             f'C{0.62*size:.1f} {0.1*size:.1f} {0.2*size:.1f} {-0.1*size:.1f} 0 0Z')
    # heart drawn pointing down (+y); rotate so it points along `ang`
    return (f'<g class="leaf" style="animation-delay:{d:.2f}s"><path transform="translate({x:.1f} {y:.1f}) rotate({ang-90:.1f})" '
            f'd="{shape}"/></g>')

def bud(cx, cy, rot, d):
    return (f'<g class="bud" style="animation-delay:{d:.2f}s"><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="3" ry="5.5" '
            f'transform="rotate({rot:.1f} {cx:.1f} {cy:.1f})"/></g>')

def lav_buds(st, d0, n=8):
    out = []
    for j in range(n):
        x, y, tang = st.at(1 - j*0.05)
        for side in (-1, 1):
            a = math.radians(tang + side*35)
            out.append(bud(x + 5*math.cos(a), y + 5*math.sin(a), tang + side*35 + 90, d0 + j*0.08))
    return out

def daisy(hx, hy, r, d, cls="daisy"):
    petals = "".join(f'<ellipse cx="{hx:.1f}" cy="{hy-r*0.6:.1f}" rx="{r*0.2:.1f}" ry="{r*0.5:.1f}" transform="rotate({a} {hx:.1f} {hy:.1f})"/>'
                     for a in range(0, 360, 30))
    return f'<g class="flower {cls}" style="animation-delay:{d:.2f}s">{petals}<circle class="center" cx="{hx:.1f}" cy="{hy:.1f}" r="{r*0.3:.1f}"/></g>'

def calflower(hx, hy, r, d): return daisy(hx, hy, r*1.05, d, cls="calendula")

def svg(vb, body, sway="bottom", dur=9, delay=0, big=False):
    cls = f"plant sway-{sway}" + (" sway-big" if big else "")
    return (f'<svg class="{cls}" style="animation-duration:{dur}s;animation-delay:{delay}s" viewBox="{vb}" '
            f'aria-hidden="true" focusable="false">{body}</svg>')

def wrap(cls, style, inner, kind, snd=None):
    """kind = how the plant reacts (garden-interact.js); snd = which sound it makes (ambience.js)."""
    return f'<span class="pl {cls}" data-kind="{kind}" data-sound="{snd or kind}" style="{style}">{inner}</span>'

# ---------- plants ----------
def climbing_vine():
    st = Stem(((70,300),(66,240),(84,180),(64,110)), ((64,110),(44,40),(72,40),(80,12)))
    b = [st.path()]
    for i, (s, L) in enumerate([(.12,34),(.25,32),(.38,30),(.52,28),(.66,24),(.80,20),(.92,16)]):
        b.append(on(st, s, -1 if i % 2 == 0 else 1, 48, L, 0.6+i*0.18))
    return svg("20 0 110 300", "".join(b), dur=10, delay=-2, big=True)

def aloe():
    b = [leaf(110, 300, ang, L, w=0.09, cls="blade", d=0.4+i*0.15)
         for i, (ang, L) in enumerate([(-62,150),(-78,190),(-92,215),(-106,185),(-120,145),(-140,95),(-40,95)])]
    return svg("0 70 220 232", "".join(b), dur=12, delay=-5)

def heart_vine(n=9):
    st = Stem(((60,0),(42,60),(78,120),(56,180)), ((56,180),(34,240),(70,280),(52,330)))
    b = [st.path()]
    for i in range(n):
        s = 0.08 + i*(0.88/(n-1))
        b.append(heart(st, s, -1 if i % 2 else 1, 15 - i*0.6, 0.5+i*0.14))
    return svg("10 0 100 340", "".join(b), sway="top", dur=9, delay=-3)

def flowering_vine(n=7):
    st = Stem(((60,0),(40,50),(76,110),(56,160)), ((56,160),(38,210),(66,240),(54,280)))
    b = [st.path()]
    for i in range(n):
        s = 0.1 + i*(0.85/(n-1)); side = -1 if i % 2 else 1
        b.append(on(st, s, side, 70, 18 - i, 0.5+i*0.14, w=0.5))
        if i % 2 == 1:
            x, y, _ = st.at(s)
            b.append(daisy(x - side*11, y + 7, 8, 1.2+i*0.14))
    return svg("10 0 100 290", "".join(b), sway="top", dur=10.5, delay=-6)

def fern():
    # one long frond whose bare tip curls into a fiddlehead; leaves stop where the curl begins
    st = Stem(((40,300),(40,220),(60,120),(108,66)), ((108,66),(128,44),(154,50),(152,72)), ((152,72),(150,88),(130,86),(133,72)))
    b = [st.path()]
    n = 11
    for i in range(n):
        s = (0.1 + i*(0.88/(n-1)))/3; L = 28 - i*1.9
        for side in (-1, 1):
            b.append(on(st, s, side, 72, L, 0.5+i*0.09, w=0.38))
    return svg("10 0 160 302", "".join(b), dur=8.5, delay=-1, big=True)

def lavender():
    b = []
    for k, (bx, tx, ty) in enumerate([(60,40,40),(66,70,20),(72,104,48)]):
        st = Stem(q2c((bx,300), ((bx+tx)/2-6,180), (tx,ty)))
        b.append(st.path()); b += lav_buds(st, 1.0+k*0.2, n=9)
        b.append(on(st, .12, -1 if k != 2 else 1, 40, 38, 0.5+k*0.2, w=0.13))
    return svg("20 0 100 302", "".join(b), dur=7.5, delay=-4, big=True)

def calendula():
    b = []
    for k, (bx, hx, hy, r) in enumerate([(50,34,70,16),(62,82,40,19),(70,116,110,13)]):
        st = Stem(q2c((bx,300), ((bx+hx)/2, (300+hy)/2), (hx, hy+r*0.3)))
        b.append(st.path())
        b.append(on(st, .25, -1 if k == 0 else 1, 45, 32, 0.6+k*0.2, w=0.25))
        b.append(calflower(hx, hy, r, 1.2+k*0.3))
    return svg("10 15 125 287", "".join(b), dur=8, delay=-2)

def mint():
    st = Stem(((70,300),(68,220),(74,140),(70,30)))
    b = [st.path()]
    for i, (s, L) in enumerate([(.14,38),(.3,34),(.45,30),(.58,26),(.7,21),(.81,16),(.9,11)]):
        for side in (-1, 1):
            b.append(on(st, s, side, 62, L, 0.6+i*0.15, w=0.42))
    return svg("20 20 100 282", "".join(b), dur=11, delay=-3)

def lemon_branch():
    st = Stem(((112,0),(92,50),(108,110),(86,160)), ((86,160),(64,210),(80,240),(70,270)))
    twig = Stem(q2c(st.at(.38)[:2], (60,140), (44,170)))
    b = [st.path(), twig.path()]
    for i, (s, side, L) in enumerate([(.08,1,34),(.2,-1,32),(.34,1,30),(.5,-1,30),(.64,1,28),(.78,-1,24),(.92,1,20)]):
        b.append(on(st, s, side, 50, L, 0.5+i*0.15))
    b.append(on(twig, .45, -1, 50, 24, 1.3))
    for i, (stem, s) in enumerate([(twig, 1.0), (st, .58)]):
        x, y, _ = stem.at(s); fy = y + 15
        b.append(f'<path class="stem" d="M{x:.1f} {y:.1f}L{x:.1f} {fy-11:.1f}"/>')
        b.append(f'<ellipse class="fruit" style="animation-delay:{1.6+i*0.3:.2f}s" cx="{x:.1f}" cy="{fy:.1f}" rx="9" ry="12"/>')
    return svg("20 0 120 280", "".join(b), sway="top", dur=8, delay=-1)

def spray_daisies():
    """Daisies + calendula reaching in from the left edge (base at x=0)."""
    b = []
    for k, (q, tip, kind) in enumerate([((40,180),(78,50),"daisy"), ((70,225),(112,128),"cal"), ((20,150),(36,30),"small")]):
        st = Stem(q2c((0,215), q, tip)); b.append(st.path())
        b.append(on(st, .35, -1, 50, 28, 0.6+k*0.2, w=0.3))
        b.append(on(st, .62, 1, 50, 22, 0.8+k*0.2, w=0.3))
        b.append(daisy(*tip, 16, 1.4) if kind == "daisy" else calflower(*tip, 15, 1.6) if kind == "cal" else daisy(*tip, 12, 1.8))
    return svg("-4 10 136 230", "".join(b), sway="side", dur=8, delay=-2)

def spray_rose():
    """Lavender + rose + small daisy reaching in from the left edge."""
    s1 = Stem(q2c((0,220), (55,190), (66,36))); s2 = Stem(q2c((0,225), (80,225), (110,122))); s3 = Stem(q2c((0,230), (34,205), (32,110)))
    b = [s1.path(), s2.path(), s3.path()] + lav_buds(s1, 1.0)
    for k, st in enumerate((s1, s2, s3)):
        b.append(on(st, .3, -1 if k % 2 else 1, 48, 26, 0.6+k*0.2, w=0.3))
    x, y, _ = s2.at(1)
    b.append(f'<g class="bloom" style="animation-delay:1.5s"><path class="petal" d="M{x:.1f} {y+4:.1f}c-12-2-16-14-10-22 5-7 17-8 22-1 6 7 2 20-12 23z"/>'
             f'<path class="petal-line" d="M{x:.1f} {y-16:.1f}c6 0 8 6 4 10-4 4-10 2-10-2"/></g>')
    b.append(daisy(*s3.at(1)[:2], 11, 1.7))
    return svg("-4 10 136 230", "".join(b), sway="side", dur=10, delay=-5)

def tuft(kind, d=0.3, dur=7):
    b = []
    if kind == "grass":
        for i, (ang, L) in enumerate([(-70,40),(-85,52),(-100,44),(-115,34),(-60,28)]):
            b.append(leaf(30, 60, ang, L, w=0.08, cls="blade", d=d+i*0.1))
    elif kind == "sprout":
        st = Stem(((30,60),(30,50),(32,40),(30,30)))
        b += [st.path(), on(st, 1, -1, 55, 18, d+0.4, w=0.45), on(st, 1, 1, 55, 18, d+0.5, w=0.45)]
    else:  # grass with one daisy
        for i, (ang, L) in enumerate([(-75,34),(-95,42),(-110,30)]):
            b.append(leaf(30, 60, ang, L, w=0.08, cls="blade", d=d+i*0.1))
        st = Stem(((30,60),(28,45),(36,25),(34,10)))
        b += [st.path(), daisy(34, 10, 9, d+0.8)]
    return svg("0 0 60 62", "".join(b), dur=dur, delay=-d*3, big=True)

def wind_chime():
    """Hanging wind chime: cord, wooden top, five metal tubes on strings, clapper and a leaf-shaped sail.
    Each tube is its own group so the interaction script can swing them separately."""
    b = ['<path class="cord" d="M60 0L60 34"/>', '<path class="cord" d="M60 34L30 46M60 34L90 46"/>',
         '<ellipse class="chime-top" cx="60" cy="48" rx="34" ry="6"/>']
    tubes = [(32, 96), (46, 120), (60, 140), (74, 112), (88, 88)]
    for i, (x, L) in enumerate(tubes):
        top = 70 + (i % 2) * 6
        b.append(f'<g class="tube" style="transform-origin:{x}px 50px;animation-delay:{0.4+i*0.12:.2f}s">'
                 f'<path class="cord" d="M{x} 50L{x} {top}"/>'
                 f'<rect class="tube-body" x="{x-4}" y="{top}" width="8" height="{L}" rx="3"/>'
                 f'<path class="tube-shine" d="M{x-1.5} {top+4}L{x-1.5} {top+L-6}"/></g>')
    b.append('<g class="tube clapper" style="transform-origin:60px 50px">'
             '<path class="cord" d="M60 50L60 250"/><ellipse class="chime-top" cx="60" cy="168" rx="9" ry="3.5"/>'
             '<path class="leaf sail" d="M60 250Q76 268 60 296Q44 268 60 250Z"/></g>')
    return svg("0 0 120 300", "".join(b), sway="top", dur=7, delay=-2)

# ---------- moving extras ----------
def bee(left, top, route, dur, delay, size=32):
    wing = lambda cx, cy, a0, a1, o: (f'<ellipse cx="{cx}" cy="{cy}" rx="4.2" ry="2.8" class="wing" opacity="{o}">'
        f'<animateTransform attributeName="transform" type="rotate" values="{a0} 11 9;{a1} 11 9;{a0} 11 9" dur="0.16s" repeatCount="indefinite"/></ellipse>')
    body = ('<svg viewBox="0 0 26 20" aria-hidden="true">' + wing(9, 6, -25, 10, .55) + wing(12, 5.5, 20, -15, .8) +
            '<ellipse cx="12" cy="12" rx="7" ry="5" fill="#e3b23c"/><path d="M10 7.4v9.2M13.6 7.2v9.6" stroke="#3e4a35" stroke-width="1.7"/>'
            '<circle cx="19.6" cy="11.2" r="2.7" fill="#3e4a35"/><path d="M5.2 12l-2 .6" stroke="#3e4a35" stroke-width="1.2" stroke-linecap="round"/>'
            '<path d="M20.5 8.8q1-2.6 2.8-3M19.6 8.6q.2-2.6 1.4-3.6" stroke="#3e4a35" stroke-width=".7" fill="none"/></svg>')
    t = f'animation-duration:{dur}s;animation-delay:{delay}s'
    return (f'<span class="bee bee-{route}" style="left:{left}%;top:{top}%;width:{size}px;{t}">'
            f'<span class="bee-flip" style="{t}"><span class="bee-bob">{body}</span></span></span>')

PETAL = {"clay": "#b5764f", "pink": "#d98c9a", "white": "#ffffff", "gold": "#e8a032", "lav": "#a493c4", "blossom": "#fbf3e4"}
def drift(spec):
    """spec: (left %, seconds, delay, size px, 'leaf' or a PETAL color name)"""
    out = []
    for left, dur, delay, size, kind in spec:
        shape = ('<path d="M10 1Q19 9 10 19Q1 9 10 1Z" fill="#7d8f6a"/><path d="M10 3L10 17" stroke="#3e4a35" stroke-width=".8" fill="none" opacity=".6"/>'
                 if kind == 'leaf' else f'<ellipse cx="10" cy="10" rx="5" ry="8" fill="{PETAL[kind]}" stroke="#3e4a35" stroke-opacity=".2" stroke-width=".6"/>')
        out.append(f'<span class="drift" style="left:{left}%;width:{size}px;height:{size}px;'
                   f'animation-duration:{dur}s;animation-delay:{delay}s"><svg viewBox="0 0 20 20">{shape}</svg></span>')
    return "".join(out)

# ---------- layout ----------

def at(pos, height, tilt=0):
    """Inline placement: position, a size of its own, and an optional small tilt (degrees)."""
    t = f";rotate:{tilt}deg;transform-origin:50% 100%" if tilt else ""
    return f"{pos};height:{height}{t}"

blocks = {
  "hero":
      wrap("pl-bottom p-hero-aloe", at("left:clamp(0px, 1.5vw, 30px)", "clamp(220px, 33vw, 380px)", -2), aloe(), "aloe", "aloe")
    + wrap("pl-bottom p-hero-daisy", at("left:19%", "clamp(42px, 4.4vw, 64px)", -6), tuft("flower", 0.3, 6.5), "grass", "grass")
    + wrap("pl-bottom", at("left:61%", "clamp(34px, 3.4vw, 50px)", 5), tuft("grass", 0.5, 7), "grass", "grass")
    + wrap("pl-bottom", at("right:27%", "clamp(30px, 3vw, 44px)"), tuft("sprout", 0.7, 8), "grass", "grass")
    + wrap("pl-bottom p-hero-vine", at("right:clamp(20px, 7vw, 130px)", "clamp(190px, 25vw, 300px)", 3), climbing_vine(), "leafy", "vine")
    + wrap("pl-top p-hero-heart", "left:clamp(140px, 28vw, 480px);height:clamp(130px, 16vw, 220px)", heart_vine(), "leafy", "heart")
    + wrap("pl-top p-chime", "right:clamp(90px, 15vw, 280px);height:clamp(170px, 21vw, 290px)", wind_chime(), "chime", "chime")
    + drift([(8,21,0,15,'leaf'),(24,25,-9,11,'pink'),(41,23,-4,11,'white'),(58,27,-14,12,'clay'),(73,22,-7,14,'leaf'),(90,26,-18,11,'gold')])
    + bee(22, 50, "a", 18, 0, 34) + bee(68, 24, "b", 22, -8, 30),
  "products":
      wrap("pl-side", "left:0;top:11%;height:clamp(170px, 19vw, 260px)", spray_daisies(), "flowers", "daisies")
    + wrap("pl-side mirror", "right:0;top:38%;height:clamp(140px, 15vw, 210px)", spray_rose(), "flowers", "rose")
    + wrap("pl-side", "left:0;top:63%;height:clamp(120px, 13vw, 180px)", spray_rose(), "flowers", "rose")
    + wrap("pl-bottom p-fern", at("left:clamp(0px, 0.5vw, 10px)", "clamp(170px, 20vw, 260px)", -3), fern(), "leafy", "fern")
    + wrap("pl-bottom p-lavender", at("right:clamp(50px, 7.5vw, 125px)", "clamp(130px, 15vw, 200px)", 4), lavender(), "lavender", "lavender")
    + drift([(6,30,-3,12,'white'),(30,34,-17,11,'lav'),(70,32,-8,12,'pink'),(94,29,-22,13,'leaf')])
    + bee(4, 7, "b", 21, -4, 30) + bee(84, 74, "a", 24, -13, 28),
  "about":
      wrap("pl-top p-lemon", "right:clamp(0px, 2vw, 40px);height:clamp(170px, 22vw, 290px)", lemon_branch(), "lemon", "lemon")
    + wrap("pl-bottom", at("left:3%", "clamp(36px, 3.6vw, 54px)", -4), tuft("grass", 0.3, 6), "grass", "grass")
    + wrap("pl-bottom", at("left:43%", "clamp(40px, 4vw, 58px)", 3), tuft("flower", 0.5, 8), "grass", "grass")
    + wrap("pl-bottom p-about-aloe", at("right:clamp(6px, 2.5vw, 50px)", "clamp(100px, 11vw, 160px)", -3), aloe(), "aloe", "aloe")
    + drift([(12,20,-2,10,'blossom'),(48,24,-12,11,'blossom'),(84,22,-7,10,'blossom')]),
  "contact":
      wrap("pl-bottom p-calendula", at("left:clamp(6px, 3vw, 60px)", "clamp(180px, 22vw, 290px)", -2), calendula(), "flowers", "calendula")
    + wrap("pl-bottom", at("left:31%", "clamp(34px, 3.4vw, 50px)", 6), tuft("grass", 0.4, 7), "grass", "grass")
    + wrap("pl-bottom", at("right:30%", "clamp(38px, 3.8vw, 56px)", -5), tuft("flower", 0.6, 6.5), "grass", "grass")
    + wrap("pl-bottom p-mint", at("right:clamp(30px, 10vw, 190px)", "clamp(150px, 17vw, 230px)", 3), mint(), "leafy", "mint")
    + wrap("pl-top p-blossom", "right:clamp(60px, 15vw, 300px);height:clamp(140px, 16vw, 220px)", flowering_vine(), "flowers", "blossomvine")
    + drift([(16,24,-5,12,'gold'),(40,28,-15,11,'white'),(64,25,-9,12,'clay'),(86,27,-20,11,'leaf')])
    + bee(10, 58, "a", 19, -6, 32),
}

h = open(sys.argv[1]).read()
h = re.sub(r'\n\s*<div class="garden[^"]*" aria-hidden="true">.*?</div>(?=\n)', '', h, flags=re.S)
for key, opener in [("hero", '<section class="hero">'), ("products", '<section id="products" class="products">'),
                    ("about", '<section id="about" class="about">'), ("contact", '<section id="contact" class="contact">')]:
    i = h.index(opener) + len(opener)
    h = h[:i] + f'\n      <div class="garden garden-{key}" aria-hidden="true">{blocks[key]}</div>' + h[i:]
open(sys.argv[1], 'w').write(h)
print("gardens:", h.count('<div class="garden '))
