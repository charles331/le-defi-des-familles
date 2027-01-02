"""Le plateau des six villes en maquette réaliste.

python plateau.py <portrait|paysage> <largeur px> <échantillons> <sortie.png> [images de la boucle]
Sans boucle : un seul rendu, tout compris. Avec : le fond sans rien de mobile, puis chaque élément mobile à chaque instant.
"""
import sys, os, json, time
t0 = time.time(); import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from decor import *; from PIL import Image
VUE, LARG, ECH, SORTIE = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), os.path.abspath(sys.argv[4]); PAY = VUE == 'paysage'; BOUCLE = int(sys.argv[5]) if len(sys.argv) > 5 else 0
P = (lambda a, b: (a, b)) if PAY else (lambda a, b: (b, -a))
COTE = 1.08; NU = []; CASES = []
def rect(a, b, la, lb, marge=0.): x, y = P(a, b); w, d = (la, lb) if PAY else (lb, la); return x, y, w + 2 * marge, d + 2 * marge
def plaque(m, a, b, la, lb, h, z, r=.02, nu=True): x, y, w, d = rect(a, b, la, lb); nu and NU.append((x, y, w, d)); return boite(m, w, d, h, x, y, z, r)
# --- socle de bois et campagne
x, y, w, d = rect(0, 0, 17.5, 9.9); pave_rond(bois('#6b4023', '#3f2413', 1.1, 0 if PAY else 1), w, d, .5, x, y, -.56, .3, .07); pave_rond(or_(), w - .32, d - .32, .05, x, y, -.085, .2, .012)
x, y, w, d = rect(0, 0, 17.05, 9.45); pave_rond(terre(), w, d, .2, x, y, -.14, .15, .04); SOLW, SOLD = w, d
# --- les villes, réduites, aux bords ; leur étoile, vers l'intérieur, en repère de la tablette (a, b)
V = .8; PL = lambda sa, sb: (sa * (6.97 + (1 - V) * 1.475), sb * ((2.95 if sa == 0 else 3.12) + (1 - V) * (1.75 if sa == 0 else 1.6)))
def astre(sa, sb):
    a, b = PL(sa, sb); return (a - sa * V * (.815 if PAY else .675), b - sb * V * ((.95 if PAY else .91) if sa == 0 else (.8 if PAY else .94)))
# --- les routes : toutes de la même longueur, donc quatre cases chacune, au même pas
LONG, BOUT = 6.9, 1.5; PAS = (LONG - 2 * BOUT) / 3; route = paves('#b9ab90', '#9a8c72', 17); BORDURE = pierre('#d3c7ae', '#b3a68c', 6)
def courbe(p, q, cote, forme):
    """Un arc, ou un S, entre deux étoiles ; la flèche se règle pour que la route fasse LONG."""
    p, q = np.array(p), np.array(q); d = q - p; n = np.array([-d[1], d[0]]) / np.linalg.norm(d); s = np.linspace(0, 1, 400); f = np.sin(PI * s) if forme == 'arc' else np.sin(2 * PI * s); lo, hi = 0, 4
    for _ in range(40):
        m = (lo + hi) / 2; c = p + s[:, None] * d + cote * m * f[:, None] * n; l = np.linalg.norm(np.diff(c, axis=0), axis=1).sum(); lo, hi = (m, hi) if l < LONG else (lo, m)
    ac = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; return lambda u: np.stack([np.interp(u, ac, c[:, 0]), np.interp(u, ac, c[:, 1])], -1)
A_, M_, B_, C_, N_, D_ = astre(-1, 1), astre(0, 1), astre(1, 1), astre(-1, -1), astre(0, -1), astre(1, -1)
ROUTES = [('h', 0, A_, M_, 1, 'arc'), ('h', 4, M_, B_, 1, 'arc'), ('b', 0, C_, N_, -1, 'arc'), ('b', 4, N_, D_, -1, 'arc'), ('g', 0, A_, C_, 1, 'arc'), ('d', 0, B_, D_, -1, 'arc'), ('m', 0, M_, N_, 1, 's')]
RS = []
def ruban(m, c, larg, h, z):
    """Une route : un ruban épais le long de la courbe c."""
    g = np.gradient(c, axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; n = np.stack([-g[:, 1], g[:, 0]], 1) * larg / 2
    def f(bm):
        L = [[bm.verts.new((*(u), v)) for u, v in ((a, z), (a, z + h), (b, z + h), (b, z))] for a, b in zip(c + n, c - n)]
        for x, y in zip(L, L[1:]):
            for k in range(3): bm.faces.new((x[k], x[k + 1], y[k + 1], y[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    pose(maille(('r', m.name, len(RS), larg), f), m)
ENMAIL = dalle(); BORD = pierre('#d8cdb6', '#bfb298', 8)
for k, (nom, rang, p, q, cote, forme) in enumerate(ROUTES):
    u = courbe(p, q, cote, forme); c = np.array([P(a, b) for a, b in u(np.linspace(0, LONG, 120))]); ruban(BORDURE, c, 1.46, .09, -.04 + k * .0015); ruban(route, c, 1.28, .1, -.03 + k * .0015); RS.append(c)
    for i in range(4):
        x, y = P(*u(BOUT + i * PAS)); CASES.append((f'{nom}{rang + i}', float(x), float(y))); pave_rond(BORD, COTE, COTE, .2, x, y, .08, COTE * .495, .035); pave_rond(ENMAIL, COTE * .88, COTE * .88, .035, x, y, .272, COTE * .435, .014)
RS = np.concatenate(RS); TC = np.array([(x, y) for _, x, y in CASES]); REPOS = P(7.35, 0) if PAY else P(7.25, 0)
def loin(x, y, r): return np.hypot(RS[:, 0] - x, RS[:, 1] - y).min() > .73 + r and math.hypot(x - REPOS[0], y - REPOS[1]) > .8 + r
def hors_case(x, y, r): return np.hypot(TC[:, 0] - x, TC[:, 1] - y).min() > .54 + r
# --- les villes
QUAI = pierre('#cfc5b0', '#aba08a', 7); B = [brique('#a8452f', '#8c3623'), brique('#c8955a', '#b07e45'), brique('#8f3a2c', '#743024'), brique('#d8c7a2', '#c2ae86'), brique('#b9603c', '#a04f2f')]
PLACE = {'beffroi': paves('#c3a07c', '#a98461', 15), 'hotel': paves('#d3c4a0', '#b9a880', 15), 'citadelle': paves('#a9afb5', '#8b9199', 15), 'escalier': paves('#c09a8c', '#a57d70', 15), 'port': paves('#b3b9b8', '#949c9d', 13), 'fete': paves('#cfae9f', '#b8938a', 15)}
NOMS = {(-1, 1): 'beffroi', (0, 1): 'fete', (1, 1): 'hotel', (-1, -1): 'citadelle', (0, -1): 'port', (1, -1): 'escalier'} if PAY else {(-1, -1): 'beffroi', (-1, 1): 'hotel', (0, -1): 'port', (0, 1): 'fete', (1, -1): 'citadelle', (1, 1): 'escalier'}
VILLES = {}
def etoile(m, R, r, h, x, y, z):
    pts = [((R if i % 2 == 0 else r) * math.cos(i * PI / 5 + PI / 2), (R if i % 2 == 0 else r) * math.sin(i * PI / 5 + PI / 2)) for i in range(10)]; prisme(m, pts, h, x, y, z, .016, rx=PI / 2)
for (sa, sb), nom in NOMS.items():
    mil = sa == 0; x, y = P(*PL(sa, sb)); X0, Y0 = x, y; GROUPE[0] = nom; w = (3.1 if PAY else 3.5) if mil else 2.95 if PAY else 3.2; d = (3.5 if PAY else 3.1) if mil else 3.2 if PAY else 2.95; sx, sy = -round(math.copysign(1, x) if abs(x) > .1 else 0), -round(math.copysign(1, y) if abs(y) > .1 else 0); haut = y > 0
    NU.append((x, y, w * V, d * V)); ok = lambda u, v, r=.1: hors_case(X0 + V * u, Y0 + V * v, r * V)
    with Dans(x, y, .0, V):
        pave_rond(QUAI, w, d, .28, 0, 0, -.05, .14, .03); pave_rond(PLACE[nom], w - .2, d - .2, .05, 0, 0, .2, .1, .008); px, py = sx * (w / 2 - (.84 if mil else .66)), sy * (d / 2 - .8); VILLES[sa, sb] = (x + V * px, y + V * py)
        with Dans(px, py, .25, 1.12): tube(CALC2, .84, .82, .05, n=64); tube(or_(), .76, .74, .13, z=.0, n=64); tube(email('#0b1838'), .655, .655, .04, z=.1, n=64); tore(or_(), .66, .02, 0, 0, .14); etoile(or_(), .52, .225, .07, 0, 0, .14)
        bord = d / 2
        def flaneur(u, v):
            if math.hypot(u - px, v - py) > 1.1 and ok(u, v, .3): flane(u, v, 0, alea.choice(TON), 1.7)
        with Dans(0, 0, .25):
            mx, my = -sx * (w / 2 - .82), (bord - .6 if haut else -(bord - .82))
            if nom == 'port': mx, my = (.1, -(bord - .85)) if PAY else (-sx * (w / 2 - 1.08), -.28)
            if nom == 'fete': mx, my = (0, bord - .75) if PAY else (-sx * (w / 2 - 1.02), .0)
            if nom == 'citadelle': my = -(bord - .95)
            if nom == 'escalier': my = -(bord - .84)
            with Dans(mx, my, 0, {'beffroi': 1.1, 'hotel': 1.08, 'citadelle': 1.05, 'escalier': 1.15, 'port': 1.18 if PAY else .96, 'fete': 1.02}[nom]): {'beffroi': beffroi, 'hotel': hotel, 'citadelle': citadelle, 'escalier': escalier, 'fete': fete, 'port': lambda: port(1.2, 1.0 if PAY else 1.3)}[nom]()
            if not mil:
                hy = bord - .4 if haut else -(bord - .44); k0 = alea.randrange(5)
                for i, u in enumerate((sx * .36, sx * .85, sx * 1.3)):
                    if abs(u) < w / 2 - .22 and ok(u, hy, .45): maison(u, hy, B[(k0 + i * 2) % 5], .6 + (i % 2) * .18, .44, toit=ARD if i == 1 else TUI)
                for u, v in ((sx * (w / 2 - .18), -sy * .32), (-sx * .36, sy * (bord - .2))): ok(u, v) and lampadaire(u, v)
                for i in range(5): flaneur(-sx * alea.uniform(-.1, w / 2 - .3), sy * alea.uniform(.05, bord - .3) + (.0 if haut else .15))
                arbre(-sx * (w / 2 - .25), sy * (bord - .28), 0, .6) if nom != 'escalier' and ok(-sx * (w / 2 - .25), sy * (bord - .28), .3) else None
            elif PAY:
                for c in (-1, 1): ok(c * 1.24, (bord - 1.5) if haut else -(bord - 2.05), .4) and maison(c * 1.24, (bord - 1.5) if haut else -(bord - 2.05), B[1 if c > 0 else 3], .66, .42)
                if haut: [echoppe(u, v, c, r_) for u, v, c, r_ in ((-1.1, .05, '#c8365c', .3), (1.12, -.35, '#2d6ca8', -.4), (-1.2, .75, '#c8365c', .3), (1.2, .75, '#2d6ca8', -.3)) if ok(u, v, .3)]
                for i in range(6): flaneur(alea.choice((-1, 1)) * alea.uniform(.95, 1.35), (-1 if haut else 1) * alea.uniform(.3, 1.3))
                for c in (-1, 1): ok(c * 1.38, (-1 if haut else 1) * 1.55) and lampadaire(c * 1.38, (-1 if haut else 1) * 1.55)
            else:
                for u, b_, k_, t_ in ((.5, 2, .62, TUI), (1.0, 3, .76, ARD)): ok(sx * u, bord - .4, .4) and maison(sx * u, bord - .4, B[b_], k_, .44, toit=t_)
                ok(sx * 1.45, -(bord - .3), .3) and arbre(sx * 1.45, -(bord - .3), 0, .6)
                if nom == 'fete' and ok(sx * .2, -(bord - .25), .3): echoppe(sx * .2, -(bord - .25), '#2d6ca8', .15)
                for i in range(5): flaneur(sx * alea.uniform(-.2, .5), -alea.uniform(.75, 1.3))
GROUPE[0] = ''
# --- la campagne : chaque parcelle dans son propre repère, u en travers et v en long sur la tablette
SANS = []
def parcelle(a, b, la=1.6, lb=1.6): x, y = P(a, b); return x, y, (la if PAY else lb), (lb if PAY else la)
def semis(n, x, y, w, d): return np.stack([RG.uniform(x - w / 2, x + w / 2, n), RG.uniform(y - d / 2, y + d / 2, n), np.full(n, .05)], 1)
# blé
x, y, w, d = parcelle(-2.95, 1.05); NU.append((x, y, w, d)); boite(terre('#a3823f', '#8a6a30'), w, d, .07, x, y, .0, .03); n = 15000; p = semis(n, x, y, w - .06, d - .06); p[:, 0 if PAY else 1] = np.round(p[:, 0 if PAY else 1] / .055) * .055 + RG.normal(0, .008, n); p[:, 2] = .06; h = .17
V = brins(p, h, .012, .22); objet(nappe('ble', V, [(0, 1, 2)], feuille('#d9b553', '#c99f3c', '#ecd07c'))); t = V[:, 2]; u = np.stack([t + RG.normal(0, .004, (n, 3)) + o for o in ([-.006, 0, -.045], [.006, 0, -.045], [0, 0, .012])], 1); objet(nappe('epi', u, [(0, 1, 2)], feuille('#e3c066', '#d4ab4c', '#f4dc98')))
# tulipes en rangs de couleur
x, y, w, d = parcelle(2.95, -1.05); NU.append((x, y, w, d)); boite(terre('#5b4028', '#45301e'), w, d, .07, x, y, 0, .03); nr = 7; TU = ['#b3202a', '#e0a51f', '#d9587e', '#e8e0d0', '#7b2f74', '#d9641f', '#b3202a']
with Dans(x, y, .07):
    for i in range(nr):
        m = peint(TU[i], .45)
        for j in range(17):
            u = (-.5 + (i + .5) / nr) * (w - .1); v = (-.5 + (j + .5) / 17) * (d - .1); u += alea.uniform(-.015, .015); v += alea.uniform(-.015, .015); k = alea.uniform(.85, 1.15); tube(m, .012 * k, .028 * k, .05, u, v, .1 * k, 6); boule(m, .025 * k, u, v, .11 * k, (1, 1, 1.15), sub=1)
        pp = np.stack([np.full(700, (-.5 + (i + .5) / nr) * (w - .1)) + RG.normal(0, .022, 700), RG.uniform(-d / 2 + .05, d / 2 - .05, 700), np.zeros(700)], 1); objet(nappe('ft', brins(pp, .11, .022, .5), [(0, 1, 2)], feuille('#4f7d3a', '#3c6a2f', '#7aa052')))
# étang
x, y, w, d = parcelle(-2.95, -1.05); EAU = (x, y, w, d)
with Dans(x, y, .03): ew, ed = w * .43, d * .4; boule(pierre('#8b7a58', '#6b5c40', 6), 1, 0, 0, .0, (ew + .07, ed + .07, .045), .05, 1, 4); boule(eau('#1e4f55', '#2f6f6b', 9), 1, 0, 0, .022, (ew, ed, .038), .05, 1, 4); ETANG = (x, y, ew + .05, ed + .05)
with Dans(x, y, .06):
    for i in range(26): a = alea.uniform(0, 6.28); (buisson(1.04 * ew * math.cos(a), 1.04 * ed * math.sin(a), -.03, .4) if i % 3 else boule(pierre('#9a968c', '#76736a', 5), .045, 1.05 * ew * math.cos(a), 1.05 * ed * math.sin(a), 0, (1, 1.2, .6), .3, i % 4, 2))
    for i in range(3): boule(peint('#f4f1ea', .5), .04, -.1 + i * .13, .05 - i * .09, .03, (1.5, .9, .8), sub=2); boule(peint('#f4f1ea', .5), .02, -.05 + i * .13, .05 - i * .09, .07, sub=2)
    for i in range(7): tube(peint('#3f7a3a', .5), .045, .045, .004, ew * .5 * math.cos(i), -ed * .5 + .08 * (i % 3), .015, 12)
# moulin, pâtures, bois
x, y, w, d = parcelle(2.95, 1.05); MO = (x, y)
moulin_xy = (-.12, .25) if PAY else (.25, .0)
GROUPE[0] = 'moulin'
with Dans(x + moulin_xy[0], y + moulin_xy[1], .05, .95): moulin()
GROUPE[0] = ''
with Dans(x, y, .06):
    if PAY: vache(.25, -.62, 0, .7); cloture(-.56, -.86, .56, -.86)
    else: vache(-.62, -.3, 0, .5); cloture(-.9, -.56, -.3, -.56)
# la pâture, dans la poche à l'abri de la première route ; l'autre poche reste nue : le dé y attend
x, y = P(-7.2, 0)
with Dans(x, y, .05):
    e, f = (1.0, 1.05) if PAY else (1.05, 1.0); cloture(-e, -f, e, -f); cloture(-e, -f, -e, f)
    for u, v, r in ((-.45, -.35, .5), (.4, .3, 2.8), (-.1, .65, 3.6)): vache(u, v, 0, r)
# bosquets et lisières, partout où il reste de la place
def place_libre(x, y, r): return loin(x, y, r) and all(abs(x - u) > w / 2 + r or abs(y - v) > d / 2 + r for u, v, w, d in NU + [EAU]) and math.hypot(x - P(-7.2, 0)[0], y - P(-7.2, 0)[1]) > 1.25 + r
PLANTES = []
for i in range(900):
    a, b = alea.uniform(-8.3, 8.3), alea.uniform(-4.5, 4.5); x, y = P(a, b); k = alea.uniform(.45, .85); r = .3 * k
    if place_libre(x, y, r) and all(math.hypot(x - u, y - v) > .62 * (r + s) / .3 * .5 for u, v, s in PLANTES) and len(PLANTES) < 95: PLANTES.append((x, y, r)); arbre(x, y, .05, k, alea.random() < .3)
x, y = P(3.3, 4.15) if PAY else (1.5, 7.6)
GROUPE[0] = 'ballon'
with Dans(x, y, .05, .8), Anime(lambda t: Matrix.Translation((.06 * math.sin(2 * PI * t), 0, .09 * math.cos(2 * PI * t)))): ballon(1.55)
GROUPE[0] = ''
# --- l'herbe, partout où rien n'est posé
n = 420000; p = np.stack([RG.uniform(-SOLW / 2 + .05, SOLW / 2 - .05, n), RG.uniform(-SOLD / 2 + .05, SOLD / 2 - .05, n), np.full(n, .05)], 1); ok = np.ones(n, bool)
for x, y, w, d in NU: ok &= ~((abs(p[:, 0] - x) < w / 2 + .01) & (abs(p[:, 1] - y) < d / 2 + .01))
for k in range(0, len(RS), 4): ok &= (p[:, 0] - RS[k, 0]) ** 2 + (p[:, 1] - RS[k, 1]) ** 2 > .5
x, y, a, b = ETANG; ok &= ((p[:, 0] - x) / a) ** 2 + ((p[:, 1] - y) / b) ** 2 > 1; p = p[ok]
objet(nappe('herbe', brins(p, .06, .016, .6), [(0, 1, 2)], feuille('#6a8f38', '#557b2e', '#9fb155', .8)))
q = p[RG.choice(len(p), 1500)]; q[:, 2] = .1; objet(nappe('fleurs', feuilles(q, np.tile([0, 0, 1.], (len(q), 1)), .028), QUAD, peint('#f4ecd0', .6)))
# --- lumière et regard
sc = bpy.context.scene; W = bpy.data.worlds.new('ciel'); sc.world = W; W.use_nodes = True; nt = W.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0]); rp.color_ramp.elements[0].color = (.95, .9, .82, 1); rp.color_ramp.elements[1].color = (.34, .52, .85, 1); bg.inputs[1].default_value = .75
so = bpy.data.lights.new('soleil', 'SUN'); so.energy = 4.6; so.angle = .045; so.color = (1, .9, .74); o = bpy.data.objects.new('soleil', so); bpy.context.collection.objects.link(o); o.rotation_euler = Vector((-7.5, -3.5, 11)).to_track_quat('Z', 'Y').to_euler()
T = math.radians(36); up = (0, math.cos(T), math.sin(T)); bpy.context.view_layer.update(); X, Y = [], []
for o in VISIBLES:
    M = np.array(o.matrix_world); me = o.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; s = v @ np.array(up); X += [v[:, 0].min(), v[:, 0].max()]; Y += [s.min(), s.max()]
x0, x1, y0, y1 = min(X) - .05, max(X) + .05, min(Y) - .05, max(Y) + .05; w, h = x1 - x0, y1 - y0; HAUT = round(LARG * h / w); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(w, h); c.clip_end = 200; co = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(co); sc.camera = co; co.rotation_euler = (T, 0, 0); co.location = Vector((cx, 0, 0)) + Vector(up) * cy + Vector((0, -math.sin(T), math.cos(T))) * 60
def ecran(x, y, z): return [round(float((x - x0) / w), 4), round(float(1 - (y * up[1] + z * up[2] - y0) / h), 4)]
r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = LARG, HAUT; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = SORTIE; cy_ = sc.cycles; cy_.samples = ECH; cy_.use_denoising = True; cy_.denoiser = 'OPENIMAGEDENOISE'; cy_.max_bounces = 6; cy_.diffuse_bounces = 3; cy_.glossy_bounces = 3; cy_.transmission_bounces = 2; cy_.caustics_reflective = False; cy_.sample_clamp_indirect = 4; cy_.use_adaptive_sampling = True; cy_.adaptive_threshold = .03
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .45
print('scène', round(time.time() - t0), 's', len(bpy.data.objects), 'objets', flush=True)
# --- où tombe chaque chose à l'écran
SOL = np.array((7.5 / 11, 3.5 / 11)); ZONES = {}
def points(o): me = o.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); M = np.array(o.matrix_world); return v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
for i in range(BOUCLE):
    instant(i / BOUCLE); bpy.context.view_layer.update()
    for o, g, *_ in MOBILES:
        v = points(o); om = np.c_[v[:, :2] + v[:, 2:] * SOL, 0 * v[:, 2]]; e = np.array([ecran(*q) for q in (v[::3] if len(v) > 60 else v)] + [ecran(*q) for q in (om[::3] if len(v) > 60 else om)]); z = ZONES.setdefault(g, [1, 1, 0, 0]); z[0], z[1], z[2], z[3] = min(z[0], e[:, 0].min()), min(z[1], e[:, 1].min()), max(z[2], e[:, 0].max()), max(z[3], e[:, 1].max())
instant(0)
for g, z in ZONES.items():  # au pixel près : l'image du jeu se recolle sans décalage
    px = [max(0, math.floor(z[0] * LARG) - 6), max(0, math.floor(z[1] * HAUT) - 6), min(LARG, math.ceil(z[2] * LARG) + 6), min(HAUT, math.ceil(z[3] * HAUT) + 6)]; ZONES[g] = [int(v) for v in px]
json.dump({'ratio': round(LARG / HAUT, 4), 'tile': round(float(COTE / min(w, h)), 3), 'taille': [LARG, HAUT], 'cases': {n: ecran(x, y, .307) for n, x, y in CASES}, 'villes': {f'{a},{b}': ecran(x, y, .36) for (a, b), (x, y) in VILLES.items()}, 'repos': ecran(*REPOS, .05), 'mobiles': ZONES}, open(SORTIE.replace('.png', '.json'), 'w'))
if BOUCLE:
    for o, *_ in MOBILES: o.hide_render = True
bpy.ops.render.render(write_still=True); print('rendu', round(time.time() - t0), 's', LARG, HAUT, flush=True)
if BOUCLE:
    for o, *_ in MOBILES: o.hide_render = False
    r.use_persistent_data = True; r.use_border = r.use_crop_to_border = True
    for i in range(BOUCLE):
        instant(i / BOUCLE)
        for g, (a, b, c_, d) in ZONES.items():
            r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = a / LARG, c_ / LARG, 1 - d / HAUT, 1 - b / HAUT; r.filepath = SORTIE.replace('.png', f'-{g}-{i:02d}.png')
            if not os.path.exists(r.filepath): bpy.ops.render.render(write_still=True)
        print('instant', i, round(time.time() - t0), 's', flush=True)
