"""Matières de la maquette : tout est calculé, aucune photo ni texture récupérée ailleurs."""
import bpy

def rgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)

class N:
    """Un peu de sucre autour des nœuds de Blender."""
    def __init__(s, nom):
        s.m = bpy.data.materials.new(nom); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes['Principled BSDF']
        s.g = s.n('ShaderNodeNewGeometry')
    def n(s, k, **e):
        o = s.t.nodes.new(k)
        for a, v in e.items(): setattr(o, a, v)
        return o
    def l(s, a, b): s.t.links.new(a, b); return s
    def v(s, sock, val):
        if hasattr(val, 'links'): s.l(val, sock)
        else: sock.default_value = val
    def math(s, op, a, b=0.):
        o = s.n('ShaderNodeMath', operation=op); s.v(o.inputs[0], a); s.v(o.inputs[1], b); return o.outputs[0]
    def noise(s, sc, det=4., vec=None, rough=.55):
        o = s.n('ShaderNodeTexNoise'); o.inputs['Scale'].default_value = sc; o.inputs['Detail'].default_value = det; o.inputs['Roughness'].default_value = rough
        s.l(vec or s.g.outputs['Position'], o.inputs['Vector']); return o.outputs['Fac']
    def mix(s, f, a, b, mode='MIX'):
        o = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode); s.v(o.inputs[0], f); s.v(o.inputs[6], a); s.v(o.inputs[7], b); return o.outputs[2]
    def ramp(s, f, lo, hi):
        o = s.n('ShaderNodeMapRange'); s.v(o.inputs[0], f); o.inputs[1].default_value = lo; o.inputs[2].default_value = hi; return o.outputs[0]
    def bump(s, h, f=.4, d=.02, prev=None):
        o = s.n('ShaderNodeBump'); o.inputs['Strength'].default_value = f; o.inputs['Distance'].default_value = d; s.l(h, o.inputs['Height'])
        if prev: s.l(prev, o.inputs['Normal'])
        return o.outputs['Normal']
    def mur(s, ech=1.):
        """Coordonnées d'un mur ou d'un toit : le long de la façade, puis en hauteur."""
        p = s.n('ShaderNodeSeparateXYZ'); s.l(s.g.outputs['Position'], p.inputs[0]); q = s.n('ShaderNodeSeparateXYZ'); s.l(s.g.outputs['True Normal'], q.inputs[0])
        cote = s.math('GREATER_THAN', s.math('ABSOLUTE', q.outputs[0]), s.math('ABSOLUTE', q.outputs[1]))
        m = s.n('ShaderNodeMix', data_type='FLOAT'); s.l(cote, m.inputs[0]); s.l(p.outputs[0], m.inputs[2]); s.l(p.outputs[1], m.inputs[3])
        c = s.n('ShaderNodeCombineXYZ'); s.l(m.outputs[0], c.inputs[0]); s.l(p.outputs[2], c.inputs[1]); c2 = s.n('ShaderNodeVectorMath', operation='SCALE'); s.l(c.outputs[0], c2.inputs[0]); c2.inputs['Scale'].default_value = ech; return c2.outputs[0]
    def sol(s, rot=0.):
        m = s.n('ShaderNodeMapping'); m.inputs['Rotation'].default_value = (0, 0, rot); s.l(s.g.outputs['Position'], m.inputs[0]); return m.outputs[0]
    def fin(s, col=None, rough=None, metal=None, nor=None, **k):
        I = s.b.inputs
        for a, v in (('Base Color', col), ('Roughness', rough), ('Metallic', metal)):
            if v is not None: s.v(I[a], v)
        if nor: s.l(nor, I['Normal'])
        for a, v in k.items(): s.v(I[a.replace('_', ' ')], v)
        return s.m

_c = {}
def memo(f):
    def g(*a, **k):
        cle = (f.__name__, a, tuple(sorted(k.items())))
        if cle not in _c: _c[cle] = f(*a, **k)
        return _c[cle]
    return g

@memo
def peint(c, rough=.45, metal=0., grain=.15):
    n = N('peint'); b = n.noise(22, 5); return n.fin(n.mix(n.ramp(b, .35, .75), rgb(c), n.mix(.22, rgb(c), (0, 0, 0, 1))), rough, metal, n.bump(b, grain, .01))
@memo
def brique(c, c2, joint='#cdbfae', l=.085, h=.034, sol=False):
    n = N('brique'); t = n.n('ShaderNodeTexBrick'); n.l(n.sol(.0) if sol else n.mur(), t.inputs['Vector']); I = t.inputs
    for k, v in (('Color1', rgb(c)), ('Color2', rgb(c2)), ('Mortar', rgb(joint)), ('Scale', 1.), ('Mortar Size', .0045), ('Mortar Smooth', .3), ('Brick Width', l), ('Row Height', h)): I[k].default_value = v
    s = n.noise(5, 5); col = n.mix(n.math('MULTIPLY', n.ramp(s, .35, .8), .45), t.outputs['Color'], n.mix(.55, rgb(c), (.02, .015, .01, 1)))
    return n.fin(col, .85, 0., n.bump(n.noise(70, 3), .25, .006, n.bump(n.math('SUBTRACT', 1., t.outputs['Fac']), .7, .008)))
@memo
def tuiles(c, c2, l=.05, h=.045):
    n = N('tuiles'); t = n.n('ShaderNodeTexBrick'); n.l(n.mur(), t.inputs['Vector']); I = t.inputs
    for k, v in (('Color1', rgb(c)), ('Color2', rgb(c2)), ('Mortar', n.mix(.0, (.03, .02, .02, 1), rgb(c)) and (.03, .02, .02, 1)), ('Scale', 1.), ('Mortar Size', .005), ('Mortar Smooth', .6), ('Brick Width', l), ('Row Height', h)): I[k].default_value = v
    s = n.noise(6, 5); return n.fin(n.mix(n.math('MULTIPLY', n.ramp(s, .4, .8), .4), t.outputs['Color'], (.05, .045, .03, 1)), .7, 0., n.bump(n.math('SUBTRACT', 1., t.outputs['Fac']), .9, .014))
@memo
def paves(c, c2, ech=8., joint='#6d6352'):
    n = N('paves'); p = n.sol(); w = n.n('ShaderNodeVectorMath', operation='ADD'); n.l(p, w.inputs[0])
    d = n.n('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); f = n.n('ShaderNodeTexVoronoi', feature='F1')
    for o in (d, f): o.inputs['Scale'].default_value = ech; o.inputs['Randomness'].default_value = .38; n.l(p, o.inputs['Vector'])
    bw = n.n('ShaderNodeSeparateColor'); n.l(f.outputs['Color'], bw.inputs[0]); e = n.ramp(d.outputs['Distance'], .0, .09)
    col = n.mix(e, rgb(joint), n.mix(bw.outputs[0], rgb(c), rgb(c2))); tache = n.ramp(n.noise(1.3, 4), .3, .75)
    col = n.mix(n.math('MULTIPLY', tache, .28), col, rgb('#6e6350')); return n.fin(col, .78, 0., n.bump(n.noise(60, 3), .2, .006, n.bump(e, .7, .012)))
@memo
def pierre(c, c2=None, ech=9., b=.35, rough=.72):
    n = N('pierre'); a = n.noise(ech, 7, rough=.65); return n.fin(n.mix(n.ramp(a, .3, .72), rgb(c), rgb(c2 or c)), rough, 0., n.bump(n.noise(ech * 6, 4), b, .008, n.bump(a, b, .03)))
@memo
def dalle():
    """Le dessus d'une case : clair et presque uni, le jeu y pose la couleur de la catégorie."""
    n = N('dalle'); a = n.noise(4, 8, rough=.7); return n.fin(n.mix(n.ramp(a, .35, .7), rgb('#fbf6ea'), rgb('#e4dbc8')), .42, 0., n.bump(n.noise(45, 5), .14, .005), Coat_Weight=.25, Coat_Roughness=.25)
@memo
def bois(c, c2, ech=1.4, axe=0):
    n = N('bois'); m = n.n('ShaderNodeMapping'); m.inputs['Scale'].default_value = (.6, 9, 9) if axe == 0 else (9, .6, 9); n.l(n.g.outputs['Position'], m.inputs[0]); a = n.noise(ech, 8, m.outputs[0], .65)
    return n.fin(n.mix(n.ramp(a, .3, .7), rgb(c), rgb(c2)), .38, 0., n.bump(a, .25, .01), Coat_Weight=.35, Coat_Roughness=.2)
@memo
def or_(): n = N('or'); return n.fin(rgb('#f4b636'), n.math('ADD', .2, n.math('MULTIPLY', n.noise(9, 4), .2)), 1., n.bump(n.noise(40, 3), .06, .004))
@memo
def email(c): return N('email').fin(rgb(c), .28, 0., Coat_Weight=1., Coat_Roughness=.05)
@memo
def verre(c='#1c2c3a', lum=0.):
    return N('verre').fin(rgb(c), .06, 0., Coat_Weight=1., Emission_Color=rgb('#ffc36b'), Emission_Strength=lum)
@memo
def eau(c, c2, vague=7.):
    n = N('eau'); a = n.noise(1.6, 3); m = n.n('ShaderNodeMapping'); m.inputs['Scale'].default_value = (1, 1.7, 1); n.l(n.g.outputs['Position'], m.inputs[0])
    return n.fin(n.mix(n.ramp(a, .35, .65), rgb(c), rgb(c2)), .05, 0., n.bump(n.noise(vague, 3, m.outputs[0]), .35, .035), Specular_IOR_Level=.8, Coat_Weight=.6, Coat_Roughness=.03)
@memo
def terre(c='#5d7a33', c2='#3f5a24'):
    n = N('terre'); return n.fin(n.mix(n.ramp(n.noise(1.1, 6), .35, .68), rgb(c), rgb(c2)), .95, 0., n.bump(n.noise(30, 5), .5, .02))
@memo
def feuille(c, c2, c3, var=1.):
    """Chaque brin a sa nuance, et laisse passer un peu de lumière."""
    n = N('feuille'); z = n.ramp(n.noise(.9, 4), .36, .66); col = n.mix(z, rgb(c), rgb(c2)); col = n.mix(n.math('MULTIPLY', n.g.outputs['Random Per Island'], .55 * var), col, rgb(c3))
    o = n.n('ShaderNodeObjectInfo'); h = n.n('ShaderNodeHueSaturation'); n.l(col, h.inputs['Color']); n.l(n.math('ADD', .485, n.math('MULTIPLY', o.outputs['Random'], .03)), h.inputs['Hue']); n.l(n.math('ADD', .82, n.math('MULTIPLY', o.outputs['Random'], .36)), h.inputs['Value'])
    n.fin(h.outputs['Color'], .6); tr = n.n('ShaderNodeBsdfTranslucent'); n.l(h.outputs['Color'], tr.inputs['Color']); mx = n.n('ShaderNodeMixShader'); mx.inputs[0].default_value = .32
    n.l(n.b.outputs[0], mx.inputs[1]).l(tr.outputs[0], mx.inputs[2]).l(mx.outputs[0], n.t.nodes['Material Output'].inputs['Surface']); return n.m
