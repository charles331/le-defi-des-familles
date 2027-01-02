"""Le plateau des six villes en maquette réaliste. python plateau.py <portrait|paysage> <largeur px> <échantillons> <sortie.png> [x0,y0,x1,y1]"""
import sys, json, time
t0 = time.time(); import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from decor import *; from PIL import Image
VUE, LARG, ECH, SORTIE = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), __import__('os').path.abspath(sys.argv[4]); PAY = VUE == 'paysage'; ZOOM = [float(v) for v in sys.argv[5].split(',')] if len(sys.argv) > 5 else None
P = (lambda a, b: (a, b)) if PAY else (lambda a, b: (b, -a))
E, K, L = 1.22, 6.33, 3.15; COTE = 1.02; NU = []; CASES = []
def rect(a, b, la, lb, marge=0.): x, y = P(a, b); w, d = (la, lb) if PAY else (lb, la); return x, y, w + 2 * marge, d + 2 * marge
def plaque(m, a, b, la, lb, h, z, r=.02, nu=True): x, y, w, d = rect(a, b, la, lb); nu and NU.append((x, y, w, d)); return boite(m, w, d, h, x, y, z, r)
# --- socle de bois et campagne
x, y, w, d = rect(0, 0, 17.5, 9.9); pave_rond(bois('#6b4023', '#3f2413', 1.1, 0 if PAY else 1), w, d, .5, x, y, -.56, .3, .07); pave_rond(or_(), w - .32, d - .32, .05, x, y, -.085, .2, .012)
x, y, w, d = rect(0, 0, 17.05, 9.45); pave_rond(terre(), w, d, .2, x, y, -.14, .15, .04); SOLW, SOLD = w, d
route = paves('#b9ab90', '#9a8c72', 17)
RUES = []
def rue(a0, b0, a1, b1): RUES.append(1); plaque(route, (a0 + a1) / 2, (b0 + b1) / 2, abs(a1 - a0) + 1.24, abs(b1 - b0) + 1.24, .1, -.02 + len(RUES) * .0015, .012)  # jamais deux pavés au même niveau : ils se feraient de l'ombre
for s in (-1, 1):
    for t in (-1, 1): rue(s * 1, t * L, s * 5.3, t * L)
    rue(s * 3.66, -L, s * 3.66, L); rue(s * K, -L, s * K, L)
rue(-K, 0, K, 0); rue(0, -2, 0, 2)
ENMAIL = dalle(); BORD = pierre('#d8cdb6', '#bfb298', 8)
def case(a, b): x, y = P(a, b); CASES.append((a, b, x, y)); pave_rond(BORD, COTE, COTE, .2, x, y, .08, .1, .035); pave_rond(ENMAIL, COTE * .88, COTE * .88, .035, x, y, .272, .075, .014)
for b in (L, -L):
    for i in (-4, -3, -2, 2, 3, 4): case(i * E, b)
for i in range(-4, 5): case(i * E, 0)
for a in (-3, 3):
    for b in (-1.57, 1.57): case(a * E, b)
for a in (-K, K):
    for b in (-1.06, 0, 1.06): case(a, b)
# --- les villes
QUAI = pierre('#cfc5b0', '#aba08a', 7); B = [brique('#a8452f', '#8c3623'), brique('#c8955a', '#b07e45'), brique('#8f3a2c', '#743024'), brique('#d8c7a2', '#c2ae86'), brique('#b9603c', '#a04f2f')]
PLACE = {'beffroi': paves('#c3a07c', '#a98461', 15), 'hotel': paves('#d3c4a0', '#b9a880', 15), 'citadelle': paves('#a9afb5', '#8b9199', 15), 'escalier': paves('#c09a8c', '#a57d70', 15), 'port': paves('#b3b9b8', '#949c9d', 13), 'fete': paves('#cfae9f', '#b8938a', 15)}
NOMS = {(-1, 1): 'beffroi', (0, 1): 'fete', (1, 1): 'hotel', (-1, -1): 'citadelle', (0, -1): 'port', (1, -1): 'escalier'} if PAY else {(-1, -1): 'beffroi', (-1, 1): 'hotel', (0, -1): 'port', (0, 1): 'fete', (1, -1): 'citadelle', (1, 1): 'escalier'}
VILLES = {}
def etoile(m, R, r, h, x, y, z):
    pts = [((R if i % 2 == 0 else r) * math.cos(i * PI / 5 + PI / 2), (R if i % 2 == 0 else r) * math.sin(i * PI / 5 + PI / 2)) for i in range(10)]; prisme(m, pts, h, x, y, z, .016, rx=PI / 2)
for (sa, sb), nom in NOMS.items():
    mil = sa == 0; x, y = P(sa * 6.97, sb * (2.95 if mil else 3.12)); w = (3.1 if PAY else 3.5) if mil else 2.95 if PAY else 3.2; d = (3.5 if PAY else 3.1) if mil else 3.2 if PAY else 2.95; sx, sy = -round(math.copysign(1, x) if abs(x) > .1 else 0), -round(math.copysign(1, y) if abs(y) > .1 else 0); haut = y > 0
    NU.append((x, y, w, d))
    with Dans(x, y, .0):
        pave_rond(QUAI, w, d, .28, 0, 0, -.05, .14, .03); pave_rond(PLACE[nom], w - .2, d - .2, .05, 0, 0, .2, .1, .008); px, py = sx * (w / 2 - (.84 if mil else .66)), sy * (d / 2 - .8); VILLES[sa, sb] = (x + px, y + py)
        with Dans(px, py, .25): tube(CALC2, .84, .82, .05, n=64); tube(or_(), .76, .74, .13, z=.0, n=64); tube(email('#0b1838'), .655, .655, .04, z=.1, n=64); tore(or_(), .66, .02, 0, 0, .14); etoile(or_(), .52, .225, .07, 0, 0, .14)
        bord = d / 2
        def flaneur(u, v):
            if math.hypot(u - px, v - py) > .95: passant(u, v, 0, alea.choice(TON))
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
                    if abs(u) < w / 2 - .22: maison(u, hy, B[(k0 + i * 2) % 5], .6 + (i % 2) * .18, .44, toit=ARD if i == 1 else TUI)
                for u, v in ((sx * (w / 2 - .18), -sy * .32), (-sx * .36, sy * (bord - .2))): lampadaire(u, v)
                for i in range(5): flaneur(-sx * alea.uniform(-.1, w / 2 - .3), sy * alea.uniform(.05, bord - .3) + (.0 if haut else .15))
                arbre(-sx * (w / 2 - .25), sy * (bord - .28), 0, .6) if nom != 'escalier' else None
            elif PAY:
                for c in (-1, 1): maison(c * 1.24, (bord - 1.5) if haut else -(bord - 2.05), B[1 if c > 0 else 3], .66, .42)
                if haut: echoppe(-1.1, .05, '#c8365c', .3); echoppe(1.12, -.35, '#2d6ca8', -.4); 
                for i in range(6): flaneur(alea.choice((-1, 1)) * alea.uniform(.95, 1.35), (-1 if haut else 1) * alea.uniform(.3, 1.3))
                for c in (-1, 1): lampadaire(c * 1.38, (-1 if haut else 1) * 1.55)
            else:
                maison(sx * .5, bord - .4, B[2], .62, .44); maison(sx * 1.0, bord - .4, B[3], .76, .44, toit=ARD); arbre(sx * 1.45, -(bord - .3), 0, .6)
                if nom == 'fete': echoppe(sx * .2, -(bord - .25), '#2d6ca8', .15)
                for i in range(5): flaneur(sx * alea.uniform(-.2, .5), -alea.uniform(.75, 1.3))
# --- la campagne : chaque parcelle dans son propre repère, u en travers et v en long sur la tablette
SANS = []
def parcelle(a, b, la=1.2, lb=1.86): x, y = P(a, b); return x, y, (la if PAY else lb), (lb if PAY else la)
def semis(n, x, y, w, d): return np.stack([RG.uniform(x - w / 2, x + w / 2, n), RG.uniform(y - d / 2, y + d / 2, n), np.full(n, .05)], 1)
# blé
x, y, w, d = parcelle(-2.44, 1.575); NU.append((x, y, w, d)); boite(terre('#a3823f', '#8a6a30'), w, d, .07, x, y, .0, .03); n = 15000; p = semis(n, x, y, w - .06, d - .06); p[:, 0 if PAY else 1] = np.round(p[:, 0 if PAY else 1] / .055) * .055 + RG.normal(0, .008, n); p[:, 2] = .06; h = .17
V = brins(p, h, .012, .22); objet(nappe('ble', V, [(0, 1, 2)], feuille('#d9b553', '#c99f3c', '#ecd07c'))); t = V[:, 2]; u = np.stack([t + RG.normal(0, .004, (n, 3)) + o for o in ([-.006, 0, -.045], [.006, 0, -.045], [0, 0, .012])], 1); objet(nappe('epi', u, [(0, 1, 2)], feuille('#e3c066', '#d4ab4c', '#f4dc98')))
# tulipes en rangs de couleur
x, y, w, d = parcelle(4.9, -1.575); NU.append((x, y, w, d)); boite(terre('#5b4028', '#45301e'), w, d, .07, x, y, 0, .03); nr = 7; TU = ['#b3202a', '#e0a51f', '#d9587e', '#e8e0d0', '#7b2f74', '#d9641f', '#b3202a']
with Dans(x, y, .07):
    for i in range(nr):
        m = peint(TU[i], .45)
        for j in range(17):
            u = (-.5 + (i + .5) / nr) * (w - .1); v = (-.5 + (j + .5) / 17) * (d - .1); u += alea.uniform(-.015, .015); v += alea.uniform(-.015, .015); k = alea.uniform(.85, 1.15); tube(m, .012 * k, .028 * k, .05, u, v, .1 * k, 6); boule(m, .025 * k, u, v, .11 * k, (1, 1, 1.15), sub=1)
        pp = np.stack([np.full(700, (-.5 + (i + .5) / nr) * (w - .1)) + RG.normal(0, .022, 700), RG.uniform(-d / 2 + .05, d / 2 - .05, 700), np.zeros(700)], 1); objet(nappe('ft', brins(pp, .11, .022, .5), [(0, 1, 2)], feuille('#4f7d3a', '#3c6a2f', '#7aa052')))
# étang
x, y, w, d = parcelle(-2.44, -1.575)
with Dans(x, y, .03): ew, ed = w * .43, d * .4; boule(pierre('#8b7a58', '#6b5c40', 6), 1, 0, 0, .0, (ew + .07, ed + .07, .045), .05, 1, 4); boule(eau('#1e4f55', '#2f6f6b', 9), 1, 0, 0, .022, (ew, ed, .038), .05, 1, 4); ETANG = (x, y, ew + .05, ed + .05)
with Dans(x, y, .06):
    for i in range(26): a = alea.uniform(0, 6.28); (buisson(1.04 * ew * math.cos(a), 1.04 * ed * math.sin(a), -.03, .4) if i % 3 else boule(pierre('#9a968c', '#76736a', 5), .045, 1.05 * ew * math.cos(a), 1.05 * ed * math.sin(a), 0, (1, 1.2, .6), .3, i % 4, 2))
    for i in range(3): boule(peint('#f4f1ea', .5), .04, -.1 + i * .13, .05 - i * .09, .03, (1.5, .9, .8), sub=2); boule(peint('#f4f1ea', .5), .02, -.05 + i * .13, .05 - i * .09, .07, sub=2)
    for i in range(7): tube(peint('#3f7a3a', .5), .045, .045, .004, ew * .5 * math.cos(i), -ed * .5 + .08 * (i % 3), .015, 12)
# moulin, pâtures, bois
x, y, w, d = parcelle(2.44, 1.575); MO = (x, y)
moulin_xy = (-.12, .25) if PAY else (.25, .0)
with Dans(x + moulin_xy[0], y + moulin_xy[1], .05, .95): moulin()
with Dans(x, y, .06):
    if PAY: vache(.25, -.62, 0, .7); cloture(-.56, -.86, .56, -.86)
    else: vache(-.62, -.3, 0, .5); cloture(-.9, -.56, -.3, -.56)
def pature(a, b, arbres, vaches):
    x, y, w, d = parcelle(a, b, 1.22, 1.84)
    with Dans(x, y, .05):
        cloture(-w / 2 + .05, -d / 2 + .05, w / 2 - .05, -d / 2 + .05); cloture(-w / 2 + .05, -d / 2 + .05, -w / 2 + .05, d / 2 - .05)
        for u, v, k in arbres: arbre(u * w, v * d, 0, k)
        for u, v, r in vaches: vache(u * w, v * d, 0, r)
pature(4.9, 1.575, [(-.25, .22, .85), (.3, -.2, .75)], [(-.1, -.22, 2.6), (.2, .1, .4)]); pature(-4.9, -1.575, [(.25, .25, .8), (-.22, .1, .95)], [(.1, -.25, 3.4)]); pature(-4.9, 1.575, [(.25, .2, .85)], [(-.15, -.1, .5), (.15, -.25, 2.9)])
x, y, w, d = parcelle(2.44, -1.575)
with Dans(x, y, .05):
    nx, ny = (4, 6) if PAY else (6, 4)
    for i in range(nx):
        for j in range(ny): u, v = (i + .5) / nx - .5 + alea.uniform(-.05, .05), (j + .5) / ny - .5 + alea.uniform(-.04, .04); arbre(u * (w - .1), v * (d - .1), 0, alea.uniform(.55, .85), alea.random() < .72)
# lisières ; le pré du bas reste nu : le dé y attend
REPOS = (-2.94, -4.3) if PAY else (0, -7.9)
def libre(x, y): return math.hypot(x - REPOS[0], y - REPOS[1]) > .85
for i in range(44):
    c = 1 if i % 2 else -1; a = (1 if i % 4 < 2 else -1) * alea.uniform(1.95, 5.2); b = c * (4.02 + alea.random() * .48); x, y = P(a, b)
    if libre(x, y): arbre(x, y, .05, alea.uniform(.42, .68) if y < 0 else alea.uniform(.5, .85), i % 3 == 0)
for s in (-1, 1):
    for t in (-1, 1):
        for i in range(4):
            x, y = P(s * (7.3 + alea.random() * 1.0), t * alea.uniform(.15, 1.25)); k = alea.uniform(.45, .7)
            if libre(x, y): arbre(x, y, .05, k, i % 2 == 0)
x, y = P(3.5, 4.2) if PAY else (4.2, -3.4)
with Dans(x, y, .05, .8): ballon(1.55)
# --- l'herbe, partout où rien n'est posé
n = 420000; p = np.stack([RG.uniform(-SOLW / 2 + .05, SOLW / 2 - .05, n), RG.uniform(-SOLD / 2 + .05, SOLD / 2 - .05, n), np.full(n, .05)], 1); ok = np.ones(n, bool)
for x, y, w, d in NU: ok &= ~((abs(p[:, 0] - x) < w / 2 + .01) & (abs(p[:, 1] - y) < d / 2 + .01))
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
json.dump({'ratio': round(LARG / HAUT, 4), 'tile': round(float(COTE / min(w, h)), 3), 'cases': {f'{a:.2f},{b:.2f}': ecran(x, y, .307) for a, b, x, y in CASES}, 'villes': {f'{a},{b}': ecran(x, y, .42) for (a, b), (x, y) in VILLES.items()}}, open(SORTIE.replace('.png', '.json'), 'w'))
r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = LARG, HAUT; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = SORTIE; cy_ = sc.cycles; cy_.samples = ECH; cy_.use_denoising = True; cy_.denoiser = 'OPENIMAGEDENOISE'; cy_.max_bounces = 6; cy_.diffuse_bounces = 3; cy_.glossy_bounces = 3; cy_.transmission_bounces = 2; cy_.caustics_reflective = False; cy_.sample_clamp_indirect = 4; cy_.use_adaptive_sampling = True; cy_.adaptive_threshold = .03
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .45
if ZOOM: r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_y, r.border_max_x, r.border_min_y = ZOOM[0], 1 - ZOOM[1], ZOOM[2], 1 - ZOOM[3]
print('scène', round(time.time() - t0), 's', len(bpy.data.objects), 'objets'); bpy.ops.render.render(write_still=True); print('rendu', round(time.time() - t0), 's', LARG, HAUT)
