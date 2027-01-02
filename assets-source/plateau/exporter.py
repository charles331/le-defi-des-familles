"""Rend les deux fonds du jeu, ce qui y bouge, et la position de chaque case. Une heure environ, sur un simple processeur.

    uv venv -p 3.13 v && uv pip install -p v/bin/python bpy==5.2.6 pillow numpy
    v/bin/python assets-source/plateau/exporter.py <dossier de travail> [deja]

« deja » : ne refait pas les rendus présents dans le dossier de travail.
Une image modifiée change de dossier (VERSION) : elles se gardent un an dans les navigateurs.

Le fond est rendu sans rien de mobile. Chaque ville a ensuite sa planche : 24 instants d'une boucle,
où ne restent que les points qui diffèrent du fond. Le reste est transparent, donc ne pèse rien.
"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
VERSION = 4; IMAGES = 24; COLONNES = 6; LARGEUR = {'paysage': 2000, 'portrait': 1080}; ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.join(ICI, '../..'); T = os.path.abspath(sys.argv[1]); os.makedirs(T, exist_ok=True)
SORTIE = os.path.join(RACINE, 'public/plateau', str(VERSION)); os.makedirs(SORTIE, exist_ok=True)
VILLE = {'-1,1': 'A', '0,1': 'M', '1,1': 'B', '-1,-1': 'C', '0,-1': 'N', '1,-1': 'D'}
def differe(f, i):
    a, b = (np.asarray(v, 'f') for v in (f, i)); a, b = (np.concatenate([v[..., :3] * v[..., 3:] / 255, v[..., 3:]], 2) for v in (a, b))
    m = Image.fromarray(((abs(a - b).max(2) > 16) * 255).astype('uint8')); return np.asarray(m.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(5))) > 0
vues = []
for vue, large in LARGEUR.items():
    png = os.path.join(T, vue + '.png')
    if 'deja' not in sys.argv or not os.path.exists(png): subprocess.run([sys.executable, os.path.join(ICI, 'plateau.py'), vue, str(large), '64', png, str(IMAGES)], check=True)
    fond = Image.open(png).convert('RGBA'); d = json.load(open(png.replace('.png', '.json'))); W, H = d['taille']; complet = fond.copy(); mobiles = []
    # Rien de mobile sur une case ni sur une étoile : le jeu les colorie, une ombre de passage y laisserait la pierre nue.
    yy, xx = np.mgrid[0:H, 0:W]; cases = np.zeros((H, W), bool)
    for k, places in ((.53, d['cases']), (.74, d['villes'])):
        for u, v in places.values(): r = k * d['tile'] * min(W, H); cases |= ((xx - u * W) / r) ** 2 + ((yy - v * H) / (r * .82)) ** 2 < 1
    fond.save(os.path.join(SORTIE, f'fond-{vue}.webp'), quality=82, method=6, alpha_quality=90)
    for nom, (x0, y0, x1, y1) in d['mobiles'].items():
        w, h = x1 - x0, y1 - y0; carre = fond.crop((x0, y0, x1, y1)); planche = Image.new('RGBA', (w * COLONNES, h * (IMAGES // COLONNES)))
        for i in range(IMAGES):
            im = Image.open(png.replace('.png', f'-{nom}-{i:02d}.png')).convert('RGBA').resize((w, h)); t = np.array(im); m = differe(carre, im) & ~cases[y0:y1, x0:x1]; t[~m] = 0; im = Image.fromarray(t); planche.paste(im, (i % COLONNES * w, i // COLONNES * h))
            if i == 0: complet.paste(im, (x0, y0), Image.fromarray((m * 255).astype('uint8')))
        planche.save(os.path.join(SORTIE, f'{nom}-{vue}.webp'), quality=72, method=6, alpha_quality=80); mobiles.append(f"        {{ name: '{nom}', x: {x0}, y: {y0}, width: {w}, height: {h} }},\n")
    if vue == 'paysage': complet.resize((800, round(800 * H / W)), Image.LANCZOS).save(os.path.join(SORTIE, 'apercu.webp'), quality=80, method=6)
    places = d['cases'] | {VILLE[c]: v for c, v in d['villes'].items()}; assert len(places) == 34
    vues.append(f"    {vue}: {{\n      ratio: {d['ratio']},\n      tile: {d['tile']},\n      size: [{W}, {H}],\n      dice: {d['repos']},\n      moving: [\n{''.join(mobiles)}      ],\n      spots: {{\n" + ''.join(f'        {n}: [{x}, {y}],\n' for n, (x, y) in places.items()) + '      },\n    },\n')
open(os.path.join(RACINE, 'src/data/citiesLayout.ts'), 'w').write(f"""/**
 * Généré par `assets-source/plateau/exporter.py` : ne pas retoucher à la main.
 *
 * Où tombe chaque case dans les deux dessins du plateau, en part de la largeur et de la
 * hauteur. `tile` : le côté d'une case, en part du petit côté de l'image. `dice` : là où le dé
 * attend. `moving` : ce qui bouge, en pixels de l'image, une planche par élément.
 */
export const CITIES_ART = {{
  folder: '/plateau/{VERSION}',
  frames: {IMAGES},
  columns: {COLONNES},
  views: {{
{''.join(vues)}  }},
}} as const;
""")
