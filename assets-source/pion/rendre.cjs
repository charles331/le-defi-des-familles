// Rend les calques du pion. three et esbuild ne sont pas des dépendances du jeu : les installer ailleurs, puis
//   node assets-source/pion/rendre.cjs <dossier où ils sont installés> <dossier de sortie> [corps|emblemes|tetes…]
// Les PNG (1024 px) sont ensuite réduits et découpés par `decouper.py`.
const { execSync } = require('child_process'), fs = require('fs'), path = require('path');
const [, , outils, sortie, ...lots] = process.argv, nm = path.resolve(outils, 'node_modules');
const COULEURS = ['EF4444', '3B82F6', '10B981', 'F59E0B', '8B5CF6', 'F97316', 'EC4899', '14B8A6'];
const CATEGORIES = ['histoire', 'geographie', 'cinema', 'sciences', 'art', 'sports', 'popculture', 'gastronomie'];
const TETES = ['lion', 'owl', 'fox', 'robot', 'wizard', 'astronaut', 'chef', 'unicorn', 'ninja', 'cat', 'superhero', 'dragon', 'pirate', 'koala', 'detective', 'alien'];
const veut = lot => !lots.length || lots.includes(lot), jobs = [];
if (veut('corps')) for (const c of COULEURS) { jobs.push([`corps-${c}`, `c=${c}&calque=corps`]); jobs.push([`complet-${c}`, `c=${c}&calque=complet`]); }
if (veut('emblemes')) for (const k of CATEGORIES) jobs.push([`embleme-${k}`, `cat=${k}&calque=embleme`]);
if (veut('tetes')) for (const a of TETES) jobs.push([`tete-${a}`, `a=${a}&calque=tete`]);
fs.mkdirSync(sortie, { recursive: true });
const js = path.join(path.resolve(sortie), 'scene.js'), page = js.replace(/js$/, 'html');
require(path.join(nm, 'esbuild')).buildSync({ entryPoints: [path.join(__dirname, 'scene.js')], bundle: true, outfile: js, nodePaths: [nm], logLevel: 'error' });
fs.writeFileSync(page, '<body style="margin:0;background:transparent"><script src="scene.js"></script>');
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let places;
  await Promise.all([0, 1].map(async () => { for (let job; (job = jobs.shift());) {
    const p = await b.newPage({ viewport: { width: 1024, height: 1024 } }); p.on('pageerror', e => { console.error(job[0], e.message); process.exitCode = 1; });
    await p.goto(`file://${page}#${job[1]}`); await p.waitForFunction('window.__done', null, { timeout: 50000 });
    await p.locator('canvas').screenshot({ path: path.join(sortie, `${job[0]}.png`), omitBackground: true }); places = await p.evaluate('window.__places'); await p.close(); } }));
  console.log(JSON.stringify(places)); await b.close();
})();
