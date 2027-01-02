"""Ce qu'on pose sur le plateau : maisons, monuments, arbres, bêtes. Aucune ville réelle n'est nommée ni copiée."""
from formes import *
PI = math.pi
BLANC = peint('#f1ece0', .5); CADRE = peint('#efe9dc', .45); PORTE = peint('#3a2417', .5); PLOMB = peint('#4a5058', .55, .3)
ARD = tuiles('#3b4452', '#515d6e', .05, .04); TUI = tuiles('#9c4a30', '#b9603c'); CALC = pierre('#dccdac', '#b9a581', 7); CALC2 = pierre('#efe4c9', '#cdbb98', 9)
VERRE = verre(); VLUM = verre('#5b3d18', .55); alea = random.Random(11)
def fen(x, y, z, w=.08, h=.13, arc=False, cadre=None, croix=True):
    c = cadre or CADRE; v = VLUM if alea.random() < .22 else VERRE
    boite(c, w + .03, .02, h + .03, x, y - .004, z - .015, .003); boite(v, w, .012, h, x, y - .012, z, .002)
    if arc: tube(c, w / 2 + .015, w / 2 + .015, .02, x, y - .004, z + h - .01, 24, rx=PI / 2); tube(v, w / 2, w / 2, .012, x, y - .0125, z + h - .006, 24, rx=PI / 2)
    if croix: boite(c, .008, .01, h, x, y - .017, z, .001); boite(c, w, .01, .008, x, y - .017, z + h * .58, .001)
    boite(c, w + .05, .035, .014, x, y - .01, z - .028, .003)
def porte(x, y, w=.12, h=.2, m=None):
    boite(CADRE, w + .035, .02, h + .02, x, y - .004, 0, .004); boite(m or PORTE, w, .014, h, x, y - .012, 0, .003); boule(or_(), .008, x + w * .32, y - .024, h * .5, sub=1); boite(CALC, w + .08, .06, .022, x, y - .03, 0, .005)
def maison(x, y, m, h=.75, w=.46, d=.5, toit=None, rz=0.):
    with Dans(x, y, rz=rz):
        f = -d / 2; rh = .3; boite(m, w, d, h, r=.004); prisme(toit or TUI, [(-w / 2 - .03, -.015), (w / 2 + .03, -.015), (0, rh)], d - .05, 0, f + .05, h)
        n = 4; pts = [(-w / 2, 0)]
        for i in range(n): pts += [(-w / 2 + i * w * .125, .085 * (i + 1)), (-w / 2 + (i + 1) * w * .125, .085 * (i + 1))]
        pts = pts + [(-u, v) for u, v in reversed(pts)]; pts = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
        prisme(m, pts, .07, 0, f - .002, h - .004)
        for i in range(n):
            for s in (-1, 1): boite(CALC2, w * .125 + .02, .1, .016, s * (w / 2 - (i + .5) * w * .125), f + .033, h + .085 * (i + 1) - .004, .003)
        nb = 2 if w < .6 else 3; et = max(1, round((h - .28) / .2))
        for e in range(et):
            for i in range(nb): fen((i - (nb - 1) / 2) * w / nb * .95, f, .3 + e * (h - .28) / et, .075, .12)
        fen(0, f - .002, h + .06, .065, .1, True); porte(-w * .2, f, .1, .19, peint(alea.choice(['#23402f', '#1f3550', '#5a1f1c', '#3a2417']), .4)); fen(w * .2, f, .07, .1, .1)
        boite(CALC, w + .012, d + .012, .035, r=.004); boite(m, .07, .07, .22, w * .26, d * .2, h + .08, .004); boite(CALC2, .085, .085, .018, w * .26, d * .2, h + .3, .003)
def fleche(m, r, h, x, y, z, n=8): tube(m, r, .002, h, x, y, z, n); boule(or_(), r * .22 + .008, x, y, z + h, sub=2)
def drapeau(c, x, y, z, h=.4):
    tube(CADRE, .009, .007, h, x, y, z, 8); 
    with Dans(x, y, z + h - .1), Anime(lambda t, f=alea.random(): Matrix.Rotation(-.15 + .55 * math.sin(2 * PI * (t + f)), 4, 'Z') @ Matrix.Rotation(.12 * math.sin(4 * PI * (t + f)), 4, 'Y')): boite(peint(c, .7), .3, .008, .17, .155, 0, -.085, .002)

# ------------------------------------------------------------------ arbres
def _couronne(blobs, n, t):
    P, NO = [], []
    for (x, y, z, r) in blobs:
        v = RG.normal(0, 1, (int(n * r * r), 3)); v /= np.linalg.norm(v, axis=1)[:, None]; P.append(np.array([x, y, z]) + v * r * RG.uniform(.84, 1.06, (len(v), 1))); NO.append(v)
    return feuilles(np.concatenate(P), np.concatenate(NO), t)
QUAD = [(0, 1, 2), (0, 2, 3)]
VERT = [feuille('#5f9136', '#47782b', '#97b84a'), feuille('#4c823e', '#386a30', '#7ea64c'), feuille('#7d9c38', '#61842d', '#b8b84d')]; OMBRE = peint('#1d3315', 1.); ECORCE = bois('#5b4330', '#3a2a1e', 3, 1)
FEUILLUS, SAPINS = [], []
for g in range(5):
    R = random.Random(g); bl = [(0, 0, .52, .26)] + [(.2 * math.cos(a), .2 * math.sin(a), .42 + R.uniform(0, .2), R.uniform(.15, .21)) for a in (i * PI / 3 + R.random() for i in range(6))] + [(R.uniform(-.06, .06), R.uniform(-.06, .06), .72, .18)]
    FEUILLUS.append((nappe('f%d' % g, _couronne(bl, 15000, .034), QUAD, VERT[g % 3]), bl))
for g in range(3):
    n = 9000; u = RG.uniform(0, 1, n) ** .6; et = 8; f = (u * et) % 1; r = (.06 + .24 * u) * (.5 + .5 * f) * RG.uniform(.75, 1.03, n); a = RG.uniform(0, 6.283, n); z = 1.02 - .86 * (np.floor(u * et) + f) / et - .02 * f
    c = np.stack([r * np.cos(a), r * np.sin(a), z], 1); d = np.stack([np.cos(a), np.sin(a), 0 * a - .35], 1) + RG.normal(0, .3, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; w = np.cross(d, [0, 0, 1.]) * .006; L = RG.uniform(.045, .08, (n, 1))
    SAPINS.append(nappe('s%d' % g, np.stack([c - w, c + w, c + d * L], 1), [(0, 1, 2)], feuille('#2f5a35', '#1f4429', '#4f7a42')))
def arbre(x, y, z=0, k=1., sapin=False):
    with Dans(x, y, z, k, alea.uniform(0, 6.28)):
        if sapin:
            objet(alea.choice(SAPINS), cadre=True); tube(ECORCE, .035, .02, .3, n=10); tube(OMBRE, .17, .01, .78, z=.16, n=10)
        else:
            me, bl = alea.choice(FEUILLUS); objet(me, cadre=True); tube(ECORCE, .05, .03, .42, n=10)
            for (a, b, c, r) in bl: boule(OMBRE, r * .84, a, b, c, sub=2)
BUIS = nappe('buis', _couronne([(0, 0, .07, .1), (.07, .02, .05, .07), (-.06, .03, .06, .07)], 26000, .02), QUAD, feuille('#3f6a2b', '#2f5522', '#7c9a45'))
def buisson(x, y, z=0, k=1.):
    with Dans(x, y, z, k, alea.uniform(0, 6)): objet(BUIS); boule(OMBRE, .08, 0, 0, .05, sub=2)
def haie(x0, y0, x1, y1, z=0):
    n = max(2, int(math.hypot(x1 - x0, y1 - y0) / .1))
    for i in range(n + 1): buisson(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z, .8)
def cloture(x0, y0, x1, y1, z=0):
    b = bois('#8c6b4a', '#6a4d33', 2); n = max(1, round(math.hypot(x1 - x0, y1 - y0) / .22))
    for i in range(n + 1): boite(b, .024, .024, .13, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z, .003)
    for h in (.055, .1): tige(b, (x0, y0, z + h), (x1, y1, z + h), .007)
def lampadaire(x, y, z=0):
    f = peint('#1d2a26', .35, .6); tube(f, .022, .014, .05, x, y, z, 10); tube(f, .009, .007, .36, x, y, z, 8); tube(verre('#ffe2a0', 1.5), .022, .03, .055, x, y, z + .36, 8); tube(f, .038, .004, .035, x, y, z + .415, 8)
def passant(x, y, z=0, c='#a33', k=1.):
    with Dans(x, y, z, k, alea.uniform(0, 6)): tube(peint('#2c3345', .8), .022, .026, .07, n=10); tube(peint(c, .8), .032, .02, .085, z=.065, n=12); boule(peint('#d9a47c', .6), .022, 0, 0, .172, sub=2); boule(peint(alea.choice(['#3a2417', '#1c1a1a', '#b98a45']), .8), .0225, 0, .004, .178, sub=2)
def flane(x, y, z=0, c='#a33', k=1.):
    """Une figurine qui va et vient en sautillant, comme un pion qu'une main déplacerait."""
    a, f = alea.uniform(0, 6.28), alea.random()
    with Anime(lambda t: Matrix.Translation((.15 * math.cos(a) * math.sin(2 * PI * (t + f)), .15 * math.sin(a) * math.sin(2 * PI * (t + f)), .05 * abs(math.sin(4 * PI * (t + f)))))): passant(x, y, z, c, k)
TON = ['#a8322d', '#2d5c9b', '#d9a32b', '#38775a', '#7a4a8c', '#e7e1d3']
def vache(x, y, z=0, rz=0.):
    b = peint('#efe9df', .7); n = peint('#2b2523', .7)
    with Dans(x, y, z, 1., rz):
        boule(b, .1, 0, 0, .17, (1.65, .8, .82)); boule(n, .07, -.05, -.035, .195, (1.2, .8, .9)); boule(n, .05, .08, .035, .2, (1, .8, .9)); boule(b, .05, .19, 0, .22, (1.25, .8, .85)); boule(peint('#d9a49a', .6), .028, .245, 0, .2); boule(n, .03, .175, 0, .245)
        for s in (-1, 1):
            boule(n, .02, .165, s * .048, .25, (.6, 1.4, .6), sub=2)
            for a in (-.1, .1): tube(b, .014, .018, .13, a, s * .045, n=8)

# ------------------------------------------------------------------ monuments (façade vers -y)
def beffroi():
    b = brique('#b06a42', '#98532f'); p = CALC
    boite(b, 1.3, .64, .62, r=.006); boite(p, 1.36, .7, .05, z=.6); boite(p, 1.33, .67, .06)
    for s in (-1, 1): prisme(TUI, [(-.35, 0), (.35, 0), (.0, .26)], .37, .65 if s > 0 else -.28, 0, .65, rz=PI / 2)
    for x in (-.53, -.36, .36, .53): fen(x, -.32, .3, .09, .18, True); fen(x, -.32, .08, .09, .12)
    boite(b, .58, .58, 1.5, r=.006); boite(p, .66, .66, .06, z=1.5); boite(b, .46, .46, .5, z=1.55, r=.006); boite(p, .54, .54, .05, z=2.03)
    for z in (.72, 1.12):
        for x in (-.13, .13): fen(x, -.29, z, .1, .24, True)
    for a in (-1, 1):
        for c in (-1, 1): boite(p, .09, .09, .26, a * .28, c * .28, 1.54); fleche(p, .06, .26, a * .28, c * .28, 1.8)
    for i in range(7): boite(p, .045, .05, .06, -.27 + i * .09, -.3, 1.555, .004)
    tube(peint('#f6f0dc', .3), .15, .15, .03, 0, -.235, 1.8, 40, rx=PI / 2); tore(or_(), .15, .014, 0, -.25, 1.8, rx=PI / 2)
    tige(peint('#14161c', .3), (0, -.262, 1.8), (.034, -.262, 1.86), .007)
    with Dans(0, -.262, 1.8), Anime(lambda t: Matrix.Rotation(t * 2 * PI, 4, 'Y')): tige(peint('#14161c', .3), (0, 0, 0), (0, 0, .12), .007)
    for i in range(12): boite(peint('#14161c', .3), .008, .006, .02, .12 * math.sin(i * PI / 6), -.252, 1.79 + .12 * math.cos(i * PI / 6), .001)
    tube(p, .21, .19, .46, z=2.07, n=8)
    for i in range(8):
        a = i * PI / 4 + PI / 8
        with Dans(0, 0, 2.07, rz=a): fen(0, -.19, .1, .07, .2, True, croix=False)
    tube(p, .235, .235, .04, z=2.52, n=8)
    for i in range(8): boite(p, .05, .04, .07, .2 * math.cos(i * PI / 4), .2 * math.sin(i * PI / 4), 2.55, .004)
    tube(ARD, .18, .02, .2, z=2.56, n=8); drapeau('#c93a2e', 0, 0, 2.7, .36); porte(0, -.33, .22, .34)
def hotel():
    p = CALC2
    for s in (-1, 1):
        boite(p, .74, .6, .66, s * .54, 0, 0, .006); boite(CALC, .78, .64, .045, s * .54, 0, .65); prisme(ARD, [(-.32, 0), (.32, 0), (.07, .42), (-.07, .42)], .76, s * .54 + .38, 0, .69, rz=PI / 2)
        for i in range(4): u = s * .54 + (i - 1.5) * .165; fen(u, -.3, .4, .075, .15, True); fen(u, -.3, .1, .085, .14, True)
        for i in range(5): boite(p, .028, .05, .74, s * .54 + (i - 2) * .165, -.3, 0, .004); fleche(p, .022, .1, s * .54 + (i - 2) * .165, -.3, .74, 6)
        for i in (-1, 1):
            u = s * .54 + i * .17; boite(p, .1, .12, .13, u, -.22, .74, .004); fen(u, -.282, .77, .05, .07, croix=False); prisme(ARD, [(-.065, 0), (.065, 0), (0, .09)], .2, u, -.29, .87)
        for y in (-.3, .3): tube(p, .065, .065, .85, s * .91, y, 0, 8); fleche(ARD, .085, .34, s * .91, y, .85)
    boite(p, .5, .5, 1.42, 0, -.06, 0, .006)
    for z in (.5, .82, 1.1): fen(-.1, -.31, z, .09, .19, True); fen(.1, -.31, z, .09, .19, True)
    for z in (.44, .77, 1.06, 1.38): boite(CALC, .55, .55, .035, 0, -.06, z)
    for a in (-1, 1):
        for c in (-1, 1): boite(p, .08, .08, 1.5, a * .24, -.06 + c * .24, 0); fleche(p, .055, .36, a * .24, -.06 + c * .24, 1.5)
    tube(p, .19, .175, .46, 0, -.06, 1.41, 8)
    for i in range(8):
        with Dans(0, -.06, 1.41, rz=i * PI / 4 + PI / 8): fen(0, -.175, .1, .07, .2, True, croix=False); fleche(p, .025, .2, 0, -.2, .44, 6)
    tube(CALC, .2, .2, .035, 0, -.06, 1.86, 8); tube(p, .165, .012, .86, 0, -.06, 1.89, 8)
    for z, r in ((2.02, .15), (2.2, .115), (2.38, .085)): tore(CALC, r, .012, 0, -.06, z)
    boule(or_(), .05, 0, -.06, 2.76); fleche(or_(), .022, .16, 0, -.06, 2.79); porte(0, -.31, .18, .3)
    for s, c in ((-1, '#2d5c9b'), (1, '#d9a32b')): drapeau(c, s * .91, -.3, 1.15, .4)
def citadelle():
    roc = pierre('#8b8a84', '#5f6163', 3.2, .8, .9)
    for i, (x, y, r, h) in enumerate([(-.55, .42, .44, 1.3), (-.1, .55, .48, 1.55), (.34, .5, .48, 1.5), (.72, .38, .4, 1.15), (-.28, .2, .34, .95), (.45, .2, .3, .8)]): boule(roc, 1, x, y, h * .46, (r, r * .8, h * .56), .5, i, 3, plat=True)
    m = pierre('#c9c3b4', '#a29b8c', 8); boite(m, 1.3, .36, .3, .08, .48, 1.36)
    for i in range(12): boite(m, .06, .05, .06, -.52 + i * .11, .31, 1.66, .004)
    for i in range(6): fen(-.34 + i * .17, .3, 1.47, .045, .08, croix=False)
    for x in (-.55, .72): tube(m, .16, .145, .48, x, .4, 1.3, 20); tube(m, .17, .17, .05, x, .4, 1.76, 20); tube(ARD, .175, .005, .26, x, .4, 1.8, 20)
    drapeau('#c93a2e', .08, .46, 1.66, .42)
    for i in range(16): buisson(-.8 + i * .11, .18 + .3 * alea.random(), .35 + .9 * alea.random(), .8) if i % 2 else None
    p = pierre('#d8d5cc', '#b5b1a6', 8); boite(p, .56, .66, .6, 0, -.2, 0, .006); prisme(ARD, [(-.32, 0), (.32, 0), (0, .34)], .7, 0, -.52, .6); boite(p, .36, .34, 1.02, 0, -.52, 0, .006); boite(CALC, .42, .4, .045, 0, -.52, 1.)
    for s in (-1, 1):
        for y in (-.35, -.1): boite(p, .05, .08, .5, s * .29, y, 0)
    b = tuiles('#39404f', '#4a5366', .03, .03); boule(b, .225, 0, -.52, 1.17, (1, 1, .9)); tube(p, .1, .09, .13, 0, -.52, 1.33, 10); boule(b, .11, 0, -.52, 1.5, (1, 1, .9)); fleche(b, .05, .34, 0, -.52, 1.57, 10)
    fen(0, -.69, .68, .11, .2, True); fen(0, -.69, .36, .1, .14, True); porte(0, -.69, .16, .25)
def escalier():
    h = [brique('#a8452f', '#8c3623'), brique('#c99a5e', '#b38348'), peint('#a9bccb', .8)]; pi = pierre('#c9ccce', '#a5a9ad', 8)
    for i in range(18): boite(pi, .5, .09, .09 + i * .078, 0, -.66 + i * .072, 0, .004)
    for s in (-1, 1):
        for i in range(18): (tige(peint('#1d2a26', .4, .5), (s * .21, -.66 + i * .072, .09 + i * .078), (s * .21, -.66 + i * .072, .2 + i * .078), .006) if i % 3 == 0 else None)
        tige(peint('#1d2a26', .4, .5), (s * .21, -.66, .2), (s * .21, .56, 1.53), .008)
    for i in range(6):  # deux couleurs, deux rangs par boucle : chacun prend la place d'un semblable
        def monte(t, i=i): u = ((i + 2 * t) % 6) / 6; return Matrix.Translation((0, -.62 + 1.2 * u, .17 + 1.3 * u + .03 * abs(math.sin(12 * PI * u * 1.5)))) @ Matrix.Scale(max(.01, min(1, 9 * u, 9 * (1 - u))), 4)
        with Anime(monte): passant(0, 0, 0, ('#a8322d', '#2d5c9b')[i % 2], 1.25)
    for s in (-1, 1):
        for i, c in enumerate(h):
            H = .55 + i * .4; y = -.42 + i * .4
            boite(c, .4, .39, H, s * .47, y, 0, .005); prisme(TUI if i != 1 else ARD, [(-.215, 0), (.215, 0), (0, .2)], .44, s * .47 + .22, y, H, rz=PI / 2)
            for u in (-.1, .1): fen(s * .47 + u, y - .195, H - .2, .08, .12)
            boite(c, .06, .06, .2, s * .47 + .1, y + .06, H + .08, .003)
            if i == 0: porte(s * .47, -.615, .11, .2); 
    boule(terre('#4f7030', '#3a5724'), 1, 0, .8, .15, (.98, .46, 1.35), .12, 3, 4); P = []
    for x, y, k in ((-.62, .74, .75), (.62, .74, .8), (-.3, .95, .6), (.34, .95, .62)): arbre(x, y, .95, k)
    for i in range(10): buisson(-.85 + i * .19, .62 + .1 * alea.random(), .85 - abs(i - 4.5) * .06, 1.)
    with Dans(0, .74, 1.47): tube(CALC, .17, .17, .05, n=8); tube(CALC2, .06, .05, .55, z=.05, n=20); boule(or_(), .075, 0, 0, .68); boite(or_(), .022, .022, .2, z=.74); boite(or_(), .11, .022, .022, z=.84)
def port(W, D):
    """Le bassin se dessine dans le sol de la ville : l'eau va d'un bord à l'autre du quai."""
    pl = bois('#9a7650', '#6f5236', 2); q = pierre('#b7b3a8', '#8d8a82', 6)
    boite(q, W + .1, D + .1, .05, -.4, 0, -.015, .012); boite(eau('#0f5a72', '#1d7f92'), W, D, .03, -.4, 0, .012, .002)
    for i in range(9): boite(pl, .07, .44, .025, -.4 + W * .5 - .1 - i * .078, -D * .5 + .2, .07, .004)
    for i in (0, 4, 8):
        for s in (-.18, .18): tube(pl, .018, .018, .16, -.4 + W * .5 - .1 - i * .078, -D * .5 + .2 + s, .0, 8)
    def voilier(x, y, c, rz, k=1.):
        with Dans(x, y, .04, k, rz), Anime(lambda t: Matrix.Translation((.05 * math.sin(2 * PI * (t + k)), 0, .018 * math.sin(4 * PI * (t + k)))) @ Matrix.Rotation(.11 * math.sin(2 * PI * (t + k)), 4, 'X')):
            cq = [(-.24, .09), (-.2, .0), (.17, .0), (.3, .105)]; prisme(peint(c, .25), cq, .13, 0, -.065, 0, .018); boite(bois('#a9784a', '#855a34', 2), .36, .1, .012, .0, 0, .088); boite(BLANC, .12, .08, .05, -.08, 0, .095, .012)
            tube(bois('#8a623c', '#6b4a2c', 2), .009, .006, .68, .05, 0, .09, 8); vo = peint('#f7f3e8', .8); prisme(vo, [(0, 0), (-.27, .015), (0, .5)], .006, .04, .01, .17, rz=.2); prisme(vo, [(0, 0), (.2, 0), (0, .42)], .006, .07, -.01, .14, rz=-.18)
    voilier(-.72, .16, '#1f4e79', .3); voilier(-.16, -.08, '#a8322d', -.25, .85)
    with Dans(-.5, -D * .5 + .22, .04, .6, 1.5): boule(peint('#c98a3c', .4), .16, 0, 0, .05, (1.4, .6, .5))
    with Dans(.56, -.02):
        for i in range(13): a = i * 2 * PI / 13; boule(pierre('#8f8c85', '#68675f', 4, .6, .9), .13, .33 * math.cos(a), .33 * math.sin(a), .04, (1, 1, .7), .35, i % 4, 2)
        tube(q, .3, .28, .16, n=40); r0 = .2
        for i in range(5): tube(peint('#c2352c', .4) if i % 2 == 0 else peint('#f2ede1', .4), r0 - i * .016, r0 - (i + 1) * .016, .26, z=.16 + i * .26, n=40)
        boite(PORTE, .09, .03, .17, 0, -.195, .17, .004)
        for z in (.62, 1.1): boite(VERRE, .045, .03, .08, 0, -.17 + (z - .6) * .055, z, .004)
        f = peint('#22303a', .35, .6); tube(f, .19, .19, .03, z=1.46, n=40)
        for i in range(14): a = i * 2 * PI / 14; tube(f, .005, .005, .09, .175 * math.cos(a), .175 * math.sin(a), 1.49, 6)
        tore(f, .175, .007, 0, 0, 1.58); tube(verre('#ffe9b0', 2.2), .085, .085, .19, z=1.49, n=16)
        for i in range(8): a = i * PI / 4; tube(f, .006, .006, .19, .088 * math.cos(a), .088 * math.sin(a), 1.49, 6)
        tube(peint('#a82c25', .35), .13, .02, .13, z=1.68, n=24); fleche(or_(), .016, .12, 0, 0, 1.8)
def fete():
    a_ = peint('#f3efe6', .3, .3); ro = peint('#c8365c', .3, .2); bl = peint('#2f4d84', .3, .3)
    with Dans(.14, .1, 1.12, rz=.16):
        # Quatre crans de cabine par boucle : les couleurs reviennent à leur place.
        with Anime(lambda t: Matrix.Rotation(t * 2 * PI / 3, 4, 'Y')):
            for y in (-.13, .13):
                tore(ro, .82, .024, 0, y, 0, rx=PI / 2); tore(a_, .6, .012, 0, y, 0, rx=PI / 2)
                for i in range(12): a = i * PI / 6; tige(a_, (.08 * math.cos(a), y, .08 * math.sin(a)), (.82 * math.cos(a), y, .82 * math.sin(a)), .008)
                for i in range(24): a = i * PI / 12; boule(verre('#ffe0a0', 2.5), .016, .82 * math.cos(a), y * 1.24, .82 * math.sin(a), sub=2)
        for i in range(12):
            a = i * PI / 6 + .13; x, z = .82 * math.cos(a), .82 * math.sin(a); c = peint(['#d9a32b', '#2d6ca8', '#3a8a5a', '#c8502d'][i % 4], .35)
            with Anime(lambda t, a=a, x=x, z=z: Matrix.Translation((.82 * math.cos(a - t * 2 * PI / 3) - x, 0, .82 * math.sin(a - t * 2 * PI / 3) - z))):
                tige(a_, (x, -.15, z), (x, .15, z), .01); tube(c, .06, .085, .09, x, 0, z - .2, 14); tube(c, .095, .01, .06, x, 0, z - .04, 14)
                for s in (-1, 1): tige(a_, (x + s * .06, 0, z - .11), (x + s * .06, 0, z - .03), .005)
        tige(or_(), (0, -.2, 0), (0, .2, 0), .085)
        for s in (-1, 1):
            for y in (-.23, .23): tige(bl, (0, y, 0), (s * .5, y * 1.25, -1.1), .03)
            tige(bl, (s * .28, -.26, -.6), (s * .28, .26, -.6), .015)
    boite(bois('#8f6b48', '#6c4e34', 2), 1.25, .75, .05, .14, .1, 0)
    with Dans(-.62, .55): chapiteau('#c8365c', 1.)
def chapiteau(c, k=1.):
    with Dans(0, 0, 0, k):
        A, B = peint(c, .7), peint('#f3ecdc', .7); n = 16
        for i in range(n):
            a = i * 2 * PI / n; b = a + 2 * PI / n; m = A if i % 2 else B
            def f(bm, a=a, b=b):
                R, r2 = .36, .3; p = lambda R, t, z: bm.verts.new((R * math.cos(t), R * math.sin(t), z)); q = [p(R, a, .32), p(R, b, .32), p(.14, b, .5), p(.14, a, .5)]; h = p(0, a, .68); bm.faces.new(q); bm.faces.new((q[3], q[2], h)); bm.faces.new((p(R, a, .32), p(R, a, .26), p(R, (a + b) / 2, .235), p(R, b, .26), p(R, b, .32))); bm.faces.new((p(r2, a, 0), p(r2, b, 0), p(r2, b, .32), p(r2, a, .32)))
            pose(maille(('ch', i), f), m)
        boule(or_(), .03, 0, 0, .7); drapeau('#d9a32b', 0, 0, .68, .2)
def echoppe(x, y, c, rz=0.):
    with Dans(x, y, 0, 1., rz):
        boite(bois('#9a7650', '#7a5a3c', 2), .34, .2, .15, r=.006)
        for s in (-.15, .15): tube(CADRE, .008, .008, .3, s, -.09, n=8); tube(CADRE, .008, .008, .36, s, .09, n=8)
        for i in range(6): boite(peint(c if i % 2 else '#f3ecdc', .7), .062, .28, .008, -.155 + i * .062, 0, .33, .002, rx=.28)
        for i in range(5): boule(peint(TON[i], .5), .025, -.12 + i * .06, -.05, .165, sub=2)
def moulin():
    boite(pierre('#a29a8a', '#7d766a', 6), .78, .78, .05, r=.02); tube(brique('#d9cfb9', '#c5b99f', l=.07, h=.03), .34, .23, .86, z=.04, n=24); tube(tuiles('#6b4632', '#53351f', .04, .035), .265, .03, .3, z=.9, n=24); tore(CADRE, .245, .014, 0, 0, .9); b = bois('#7a5636', '#5b3d25', 3)
    for s in (-.0,): boite(PORTE, .12, .03, .2, 0, -.325, .05, .004)
    for z in (.42, .68): boite(VERRE, .07, .05, .09, 0, -.27 + (z - .4) * .12, z, .004)
    tige(b, (0, -.1, .98), (0, -.4, .95), .028)
    with Dans(0, -.4, .95, rx=-.05, ry=.42):
        boule(or_(), .035, 0, -.02, 0)
        with Anime(lambda t: Matrix.Rotation(t * PI / 2, 4, 'Y')):
            for i in range(4):
                with Dans(ry=i * PI / 2):
                    boite(b, .026, .02, .74, 0, 0, 0, .003); boite(peint('#efe6d2', .85), .13, .006, .54, .075, 0, .17, .001)
                    for j in range(8): boite(b, .15, .012, .01, .07, -.004, .17 + j * .077, .001)
                    for u in (.07, .14): boite(b, .009, .012, .55, u, -.004, .17, .001)
def ballon(z=1.5):
    def f(c):
        def g(bm):
            for i in range(16):
                if i % 4 != c: continue
                n = 20; L = []
                for j in range(n + 1):
                    t = j / n; r = .5 * math.sin(PI * min(1, t ** .82 * 1.0)) ** .8 if t < 1 else 0; r = max(r, .1 if t < .03 else r); zz = -.62 + 1.2 * t
                    L.append([bm.verts.new((r * (1 + .03 * math.sin(k * PI / 4)) * math.cos((i + k / 4) * PI / 8), r * (1 + .03 * math.sin(k * PI / 4)) * math.sin((i + k / 4) * PI / 8), zz)) for k in range(5)])
                for a, b in zip(L, L[1:]):
                    for k in range(4): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
        return g
    for c, t in enumerate(['#b8322b', '#ece3cf', '#d99a28', '#2b5b8c']): pose(maille(('bal', c), f(c)), peint(t, .55), 0, 0, z, lisse=True)
    for s in (-1, 1):
        for u in (-1, 1): tige(PORTE, (s * .07, u * .07, z - .82), (s * .1, u * .1, z - .58), .005)
    boite(bois('#a67843', '#80582c', 6), .19, .19, .15, 0, 0, z - .97, .02); tore(PORTE, .1, .012, 0, 0, z - .82)
