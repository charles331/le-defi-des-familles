// node assets-source/plateau/exporter.cjs <dossier de three et esbuild>
// Rend les deux fonds du jeu (public/plateau/<n>/) et la position de chaque case (src/data/citiesLayout.ts).
// Une image modifiée change de dossier : elles se gardent un an dans les navigateurs.
const { execSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), outils = path.resolve(process.argv[2]), racine = path.join(__dirname, '../..');
const VERSION = 1, LARGEUR = { portrait: 840, paysage: 1800 }, sortie = path.join(racine, `public/plateau/${VERSION}`), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plateau-'));
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
const E = 1.22, K = 6.33, L = 3.15, N = {}, nom = (n, a, b) => { N[`${a.toFixed(2)},${b.toFixed(2)}`] = n; };
[-4, -3, -2, 2, 3, 4].forEach((i, k) => { nom('h' + k, i * E, L); nom('b' + k, i * E, -L); }); for (let i = -4; i <= 4; i++) nom('m' + (i + 4), i * E, 0);
nom('x1', -3 * E, 1.57); nom('y1', -3 * E, -1.57); nom('x2', 3 * E, 1.57); nom('y2', 3 * E, -1.57); [1.06, 0, -1.06].forEach((b, k) => { nom('g' + k, -K, b); nom('d' + k, K, b); });
Object.entries({ A: '-1,1', M: '0,1', B: '1,1', C: '-1,-1', N: '0,-1', D: '1,-1' }).forEach(([n, k]) => { N['ville:' + k] = n; });
(async () => {
  execSync(`node ${path.join(__dirname, 'rendre.cjs')} ${outils} ${tmp}`); fs.mkdirSync(sortie, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), R = {};
  for (const o of ['portrait', 'paysage']) { const w = LARGEUR[o]; let h = 1000, p;
    for (const passe of [0, 1]) { p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); await p.goto(`file://${tmp}/scene.html#b=villes&nu=1&o=${o}&w=${w}&h=${h}&dpr=1`); await p.waitForFunction('window.__done', null, { timeout: 90000 }); if (!passe) h = Math.round(w / (await p.evaluate('window.__info.ratio'))); }
    const url = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/webp', .88)); fs.writeFileSync(path.join(sortie, `fond-${o}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    const [info, places] = await p.evaluate('[window.__info, window.__places]'); R[o] = { ratio: +(w / h).toFixed(4), tile: Math.round(info.case_px / Math.min(w, h) * 1000) / 1000, spots: Object.fromEntries(places.map(([k, x, y]) => { if (!N[k]) throw Error('case inconnue ' + k); return [N[k], [+x.toFixed(4), +y.toFixed(4)]]; })) }; }
  await b.close();
  const ligne = ([k, v]) => `    ${k}: {\n      ratio: ${v.ratio},\n      tile: ${v.tile},\n      spots: {\n${Object.entries(v.spots).map(([n, xy]) => `        ${n}: [${xy.join(', ')}],`).join('\n')}\n      },\n    },`;
  fs.writeFileSync(path.join(racine, 'src/data/citiesLayout.ts'), `/**\n * Généré par \`assets-source/plateau/exporter.cjs\` : ne pas retoucher à la main.\n *\n * Où tombe chaque case dans les deux dessins du plateau, en part de la largeur et de la\n * hauteur. \`tile\` : le côté d'une case, en part du petit côté de l'image.\n */\nexport const CITIES_ART = {\n  folder: '/plateau/${VERSION}',\n  views: {\n${Object.entries(R).map(ligne).join('\n')}\n  },\n} as const;\n`);
})();
