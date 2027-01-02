# Le pion « La Question d'or »

Sources 3D des calques de `public/pion/<n>/` (ADR 0018). Le jeu n'en dépend pas : three et
esbuild s'installent à part.

```bash
mkdir /tmp/outils && (cd /tmp/outils && npm init -y && npm i three esbuild)
node assets-source/pion/rendre.cjs /tmp/outils /tmp/rendus      # ou : … tetes, … corps, … emblemes
python3 assets-source/pion/decouper.py /tmp/rendus public/pion/2
```

Puis mettre à jour `LAYERS` dans `src/components/QuestionPawn.tsx`. `scene.js` est le pion,
`tetes.js` les seize avatars, `sdf.js` l'outil de sculpture, `icones.js` les tracés Lucide.
