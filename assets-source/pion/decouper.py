"""Réduit et découpe les PNG de `rendre.cjs` en calques WebP : python3 decouper.py <rendus> public/pion/<n>

Les fractions viennent de ce que `rendre.cjs` affiche ; `QuestionPawn.tsx` les reprend.
"""
import pathlib, sys
from PIL import Image

source, sortie = map(pathlib.Path, sys.argv[1:3])
sortie.mkdir(parents=True, exist_ok=True)
CADRES = {'embleme': (.4714, .4007, 176, 160), 'tete': (.4694, .402, 480, 288)}  # centre, côté découpé, côté rendu
for png in sorted(source.glob('*-*.png')):
    image, sorte = Image.open(png).convert('RGBA'), png.stem.split('-')[0]
    taille = 512
    if sorte in CADRES:
        x, y, cote, taille = CADRES[sorte]
        gauche, haut = round(x * 1024 - cote / 2), round(y * 1024 - cote / 2)
        boite = (gauche, haut, gauche + cote, haut + cote)
        b = image.getbbox()
        assert b[0] >= boite[0] and b[1] >= boite[1] and b[2] <= boite[2] and b[3] <= boite[3], f'{png.name} déborde : {b}'
        image = image.crop(boite)
    image.resize((taille, taille), Image.LANCZOS).save(sortie / f'{png.stem}.webp', quality=86, method=6)
