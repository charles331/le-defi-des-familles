"""Formes de la maquette. Repère : x à droite, y vers le fond, z en haut ; une case mesure à peu près 1."""
import bpy, bmesh, math, random, numpy as np
from mathutils import Matrix, Vector
from matieres import *
PILE = [Matrix()]; VISIBLES = []; POSES = []; MOBILES = []; GROUPE = ['']
class Anime:
    """with Anime(f): ce qui suit bouge selon f(t), t de 0 à 1, et f(1) doit valoir f(0) à l'œil : la boucle se referme."""
    def __init__(s, f): s.f = f
    def __enter__(s): s.p = PILE[-1].copy(); s.n = len(POSES)
    def __exit__(s, *a): MOBILES.extend((o, GROUPE[0], s.p, s.f, o.matrix_world.copy()) for o in POSES[s.n:])
def instant(t):
    for o, g, p, f, m in MOBILES: o.matrix_world = p @ f(t) @ p.inverted() @ m
def tourne(axe, a, phase=0.): return lambda t: Matrix.Rotation(a * math.sin(2 * math.pi * (t + phase)), 4, axe)
class Dans:
    """with Dans(x, y, z, ech, rz): ce qui suit se pose dans ce repère."""
    def __init__(s, x=0, y=0, z=0, e=1., rz=0., rx=0., ry=0.): s.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Scale(e, 4)
    def __enter__(s): PILE.append(PILE[-1] @ s.m)
    def __exit__(s, *a): PILE.pop()
_m = {}
def maille(cle, f):
    if cle not in _m:
        bm = bmesh.new(); f(bm); me = bpy.data.meshes.new(str(cle)[:40]); bm.to_mesh(me); bm.free(); _m[cle] = me
    return _m[cle]
def pose(me, m, x=0, y=0, z=0, rx=0., ry=0., rz=0., e=(1, 1, 1), lisse=False, cadre=True):
    o = bpy.data.objects.new('o', me); bpy.context.collection.objects.link(o)
    if not me.materials: me.materials.append(None)
    o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = m
    o.matrix_world = PILE[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*e, 1))
    if lisse: me.shade_smooth()
    if cadre: VISIBLES.append(o)
    POSES.append(o)
    return o
def boite(m, w, d, h, x=0, y=0, z=0, r=.012, **k):
    """z : le dessous. Arêtes cassées : une arête parfaite trahit l'ordinateur."""
    r = min(r, w / 2.2, d / 2.2, h / 2.2); w, d, h, r = (round(v, 4) for v in (w, d, h, r))
    def f(bm): bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=3 if r > .03 else 2, affect='EDGES', profile=.5)
    return pose(maille(('b', w, d, h, r), f), m, x, y, z + h / 2, **k)
def pave_rond(m, w, d, h, x, y, z, coin=.12, r=.03, **k):
    def f(bm): bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts); bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h / 2], offset=coin, segments=6, affect='EDGES', profile=.5); bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.verts[0].co.z > 0 and e.verts[1].co.z > 0 and len(e.link_faces) == 2 and any(abs(l.normal.z) < .5 for l in e.link_faces) and any(l.normal.z > .5 for l in e.link_faces)], offset=r, segments=3, affect='EDGES', profile=.5)
    return pose(maille(('p', w, d, h, coin, r), f), m, x, y, z + h / 2, **k)
def tube(m, r0, r1, h, x=0, y=0, z=0, n=32, **k):
    def f(bm): bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r0, radius2=max(r1, .0005), depth=h)
    o = pose(maille(('t', round(r0, 4), round(r1, 4), round(h, 4), n), f), m, x, y, z + h / 2, **k)
    if n > 12: o.data.shade_auto_smooth(angle=.6) if hasattr(o.data, 'shade_auto_smooth') else doux(o.data)
    return o
def doux(me):
    if me.get('doux'): return
    me['doux'] = 1; me.shade_smooth(); bm = bmesh.new(); bm.from_mesh(me)
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < .6
    bm.to_mesh(me); bm.free()
def boule(m, r, x=0, y=0, z=0, e=(1, 1, 1), bosse=0., graine=0, sub=3, plat=False, **k):
    def f(bm):
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        if bosse:
            from mathutils import noise
            for v in bm.verts: v.co *= 1 + bosse * noise.fractal(v.co * (2.2 / r) + Vector((graine * 7.3, 1, 2)), 1, 2, 4)
    return pose(maille(('s', r, bosse, graine, sub, plat), f), m, x, y, z, e=e, lisse=not plat, **k)
def prisme(m, pts, prof, x=0, y=0, z=0, r=0., **k):
    """Contour (u, z) poussé vers le fond ; la face avant est en y."""
    def f(bm):
        a = [bm.verts.new((u, 0, v)) for u, v in pts]; fa = bm.faces.new(a); q = bmesh.ops.extrude_face_region(bm, geom=[fa]); bmesh.ops.translate(bm, vec=(0, prof, 0), verts=[v for v in q['geom'] if isinstance(v, bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=2, affect='EDGES')
    return pose(maille(('x', tuple(pts), prof, r), f), m, x, y, z, **k)
def tore(m, R, r, x=0, y=0, z=0, **k):
    def f(bm):
        n, p = 72, 12; V = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in (j * 2 * math.pi / p for j in range(p))] for a in (i * 2 * math.pi / n for i in range(n))]
        for i in range(n):
            for j in range(p): bm.faces.new((V[i][j], V[(i + 1) % n][j], V[(i + 1) % n][(j + 1) % p], V[i][(j + 1) % p]))
    return pose(maille(('o', R, r), f), m, x, y, z, lisse=True, **k)
def tige(m, p, q, r):
    p, q = Vector(p), Vector(q); d = q - p; e = d.to_track_quat('Z', 'Y').to_euler()
    with Dans(): PILE[-1] = PILE[-1] @ Matrix.Translation(p) @ e.to_matrix().to_4x4(); tube(m, r, r, d.length, n=8)

def nappe(nom, V, tri, m, cadre=False):
    """Beaucoup de petites facettes d'un seul tenant : V (n, k, 3), k sommets par brin."""
    n, k, _ = V.shape; me = bpy.data.meshes.new(nom); T = np.asarray(tri); F = (T[None] + (np.arange(n) * k)[:, None, None]).reshape(-1, 3)
    me.vertices.add(n * k); me.vertices.foreach_set('co', V.reshape(-1).astype('f')); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.reshape(-1).astype('i')); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype='i') * 3); me.update(calc_edges=True)
    me.materials.append(m); return me
def objet(me, cadre=False, **k):
    return pose(me, me.materials[0], cadre=cadre, **k)
RG = np.random.default_rng(7)
def brins(P, h, l, pench=.5):
    """Un brin d'herbe : un triangle pointu, couché au hasard."""
    n = len(P); a = RG.uniform(0, 6.283, n); b = RG.uniform(0, 6.283, n); H = h * RG.uniform(.55, 1.25, n); u = np.stack([np.cos(a), np.sin(a), 0 * a], 1) * l / 2; t = np.stack([np.cos(b) * pench, np.sin(b) * pench, 0 * b + 1], 1) * H[:, None]
    return np.stack([P - u, P + u, P + t], 1)
def feuilles(P, nor, t):
    n = len(P); d = nor + RG.normal(0, .55, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; a = np.cross(d, RG.normal(0, 1, (n, 3))); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(d, a); s = (t * RG.uniform(.6, 1.3, n))[:, None]
    return np.stack([P - a * s * .5, P - b * s * .32, P + a * s * .5, P + b * s * .32], 1)
