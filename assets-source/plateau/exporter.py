"""Rend les deux fonds du jeu et la position de chaque case. Dix minutes environ, sur un simple processeur.

    uv venv -p 3.13 v && uv pip install -p v/bin/python bpy==5.2.6 pillow numpy
    v/bin/python assets-source/plateau/exporter.py <dossier de travail> [deja]

« deja » : ne refait pas les rendus présents dans le dossier de travail.
Une image modifiée change de dossier (VERSION) : elles se gardent un an dans les navigateurs.
"""
import json, os, subprocess, sys
from PIL import Image
VERSION = 3; LARGEUR = {'portrait': 1080, 'paysage': 2000}; ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.join(ICI, '../..'); T = os.path.abspath(sys.argv[1]); os.makedirs(T, exist_ok=True)
SORTIE = os.path.join(RACINE, 'public/plateau', str(VERSION)); os.makedirs(SORTIE, exist_ok=True)
E, K, L = 1.22, 6.33, 3.15; NOM = {}
def nom(n, a, b): NOM[f'{a:.2f},{b:.2f}'] = n
for k, i in enumerate((-4, -3, -2, 2, 3, 4)): nom(f'h{k}', i * E, L); nom(f'b{k}', i * E, -L)
for i in range(-4, 5): nom(f'm{i + 4}', i * E, 0)
for n, a, b in (('x1', -3, 1.57), ('y1', -3, -1.57), ('x2', 3, 1.57), ('y2', 3, -1.57)): nom(n, a * E, b)
for k, b in enumerate((1.06, 0, -1.06)): nom(f'g{k}', -K, b); nom(f'd{k}', K, b)
VILLE = {'-1,1': 'A', '0,1': 'M', '1,1': 'B', '-1,-1': 'C', '0,-1': 'N', '1,-1': 'D'}
vues = []
for vue, large in LARGEUR.items():
    png = os.path.join(T, vue + '.png')
    if 'deja' not in sys.argv or not os.path.exists(png): subprocess.run([sys.executable, os.path.join(ICI, 'plateau.py'), vue, str(large), '64', png], check=True)
    Image.open(png).save(os.path.join(SORTIE, f'fond-{vue}.webp'), quality=82, method=6, alpha_quality=90); d = json.load(open(png.replace('.png', '.json')))
    places = {NOM[c]: v for c, v in d['cases'].items()} | {VILLE[c]: v for c, v in d['villes'].items()}; assert len(places) == 37
    vues.append(f"    {vue}: {{\n      ratio: {d['ratio']},\n      tile: {d['tile']},\n      spots: {{\n" + ''.join(f'        {n}: [{x}, {y}],\n' for n, (x, y) in places.items()) + '      },\n    },\n')
open(os.path.join(RACINE, 'src/data/citiesLayout.ts'), 'w').write(f"""/**
 * Généré par `assets-source/plateau/exporter.py` : ne pas retoucher à la main.
 *
 * Où tombe chaque case dans les deux dessins du plateau, en part de la largeur et de la
 * hauteur. `tile` : le côté d'une case, en part du petit côté de l'image.
 */
export const CITIES_ART = {{
  folder: '/plateau/{VERSION}',
  views: {{
{''.join(vues)}  }},
}} as const;
""")
