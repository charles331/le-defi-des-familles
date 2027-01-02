// Les têtes : chaque avatar est un volume, peint par pièces comme une figurine moulée.
import * as THREE from 'three';
import { smin, smax, sph, ell, cone, rbox, sculpt } from './sdf.js';
const H = .026, B = [[-1.25, -1, -.8], [1.25, 1.35, 1.15]], { abs, max, min, hypot, cos, sin, PI, atan2 } = Math;
export function tete(nom, M) {
  const g = new THREE.Group(), add = (f, m, b = B, h = H) => { const o = new THREE.Mesh(sculpt(f, b[0], b[1], h), m); g.add(o); return o; };
  const boule = (x, y, z, a, b, c, m, rz = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.position.set(x, y, z); o.scale.set(a, b, c); o.rotation.z = rz; g.add(o); return o; };
  // yeux d'émail noir, avec un éclat blanc toujours du côté de la lumière
  const yeux = (x, y, z, r, ry = 1.2) => { for (const s of [-1, 1]) { const e = boule(s * x, y, z, r, r * ry, r * .6, M.noir); e.rotation.y = s * .25; boule(s * x - r * .3, y + r * .45, z + r * .5, r * .32, r * .32, r * .2, M.blanc); boule(s * x + r * .3, y - r * .45, z + r * .5, r * .15, r * .15, r * .1, M.blanc); } };
  if (nom === 'renard') {
    const crane = (x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, .04, 0, .76, .7, .66); d = smin(d, cone(X, y, z, .4, -.14, .14, .4, .93, -.36, .04, .015), .2); return smin(d, cone(x, y, z, 0, -.22, .42, .33, 0, -.27, .9, .13), .2); };
    const oreille = (x, y, z) => { const X = abs(x); return smax(cone(X, y, z, .42, .4, 0, .27, .72, 1.16, -.02, .03), -(z + .16), .12); };
    const tout = (x, y, z) => smin(crane(x, y, z), oreille(x, y, z), .1);
    add(tout, M.roux);
    add((x, y, z) => { const X = abs(x); return smax(tout(x, y, z) - .016, max(y + .2 - .75 * max(0, X - .12) + .5 * max(0, X - .5), -z - .05), .02); }, M.ivoire, [[-1.1, -.9, -.2], [1.1, .3, 1.15]], .016);
    add((x, y, z) => { const X = abs(x); return smax(tout(x, y, z) - .014, max(hypot((X - .535 - .38 * (y - .7)) / (.115 - .18 * (y - .7)), (y - .7) / .24) * .11 - .11, -z), .015); }, M.ivoire, [[-1, .35, -.1], [1, 1.05, .5]], .013);
    add((x, y, z) => smax(tout(x, y, z) - .018, .93 - y, .015), M.brun, [[-1, .85, -.2], [1, 1.3, .2]], .01);
    boule(0, -.18, 1.0, .135, .1, .09, M.noir); add((x, y, z) => { const X = abs(x); return smax(tout(x, y, z) - .014, max(abs(y + .375 - 2.2 * X * X) - .013, X - .17, .6 - z), .008); }, M.brun, [[-.25, -.5, .6], [.25, -.2, 1.15]], .007); yeux(.33, .1, .575, .165);
  }
  if (nom === 'lion') {
    const criniere = (x, y, z) => { const a = atan2(y + .02, x), t = abs(cos(a * 6.5 + PI / 4 * 0 + .0)); const R = .88 + .24 * (1 - Math.sqrt(sin(a * 5.5 + PI / 4 * 3) ** 2 + .03)); const r = hypot(x * .97, y + .02); const q = hypot(r / R, (z + .1) / .5); return (q - 1) * .42; };
    add(criniere, M.cognac, B, .022); add((x, y, z) => { const a = atan2(y, x), R = .74 + .2 * (1 - Math.sqrt(cos(a * 5.5 + PI / 4 * 3) ** 2 + .03)); return (hypot(hypot(x, y) / R, (z - .08) / .46) - 1) * .4; }, M.caramel, B, .022);
    const face = (x, y, z) => { let d = ell(x, y, z, 0, 0, .22, .66, .62, .5); return smin(d, ell(x, y, z, 0, -.2, .5, .34, .26, .3), .2); };
    const or = (x, y, z) => sph(abs(x), y, z, .54, .55, .3, .2); add((x, y, z) => smax(or(x, y, z), -sph(abs(x), y, z, .56, .57, .53, .15), .05), M.miel);
    add(face, M.miel);
    add((x, y, z) => { const X = abs(x); return smin(ell(X, y, z, .15, -.25, .68, .2, .165, .17), ell(x, y, z, 0, -.42, .6, .15, .12, .14), .04); }, M.ivoire);
    add((x, y, z) => { const X = abs(x); return smin(cone(X, y, z, .1, -.07, .84, .055, 0, -.16, .87, .05), cone(x, y, z, 0, -.07, .84, .055, 0, -.18, .86, .045), .06); }, M.noir, [[-.3, -.4, .6], [.3, .2, 1.1]], .012);
    yeux(.29, .12, .64, .15);
  }
  if (nom === 'hibou') {
    const t = (x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, 0, 0, .86, .78, .66); return smin(d, cone(X, y, z, .45, .42, .1, .28, .76, .92, .1, .05), .3); };
    add(t, M.chocolat);
    const disque = (x, y, z) => { const X = abs(x); return ell(X, y, z, .36, .02, .5, .43, .45, .2); };
    add((x, y, z) => smin(disque(x, y, z), ell(x, y, z, 0, -.3, .5, .3, .28, .2), .12), M.ivoire);
    // sourcils d'or en V : le trait de caractère du hibou
    add((x, y, z) => { const X = abs(x); return min(cone(X, y, z, .0, .24, .74, .07, .42, .5, .62, .085), cone(X, y, z, .42, .5, .62, .085, .74, .76, .36, .03)); }, M.or, [[-1, 0, .1], [1, 1, 1]], .018);
    for (const s of [-1, 1]) { const a = boule(s * .35, .0, .66, .28, .28, .1, M.ambre); a.rotation.y = s * .14; const p = boule(s * .335, .0, .73, .185, .19, .08, M.noir); p.rotation.y = s * .14; boule(s * .335 - .06, .08, .8, .06, .06, .03, M.blanc); boule(s * .335 + .06, -.07, .8, .028, .028, .02, M.blanc); }
    add((x, y, z) => cone(x, y, z, 0, -.1, .76, .11, 0, -.33, .84, .025), M.orange, [[-.3, -.5, .5], [.3, .2, 1.1]], .014);
  }
  if (nom === 'robot') {
    add((x, y, z) => rbox(x, y, z, 0, 0, 0, .74, .64, .56, .2), M.argent);
    add((x, y, z) => rbox(x, y, z, 0, .0, .5, .6, .5, .12, .11), M.nuit);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .18, 48), M.rouge); c.rotation.z = PI / 2; c.position.set(s * .8, 0, 0); g.add(c); const d = new THREE.Mesh(new THREE.TorusGeometry(.235, .04, 16, 48), M.or); d.rotation.y = PI / 2; d.position.set(s * .88, 0, 0); g.add(d);
      boule(s * .27, .1, .62, .2, .2, .07, M.blanc); boule(s * .27, .1, .68, .105, .105, .045, M.noir); boule(s * .27 - .04, .145, .72, .035, .035, .02, M.blanc); }
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .4, 24), M.or); a.position.y = .78; g.add(a); boule(0, 1.02, 0, .15, .15, .15, M.rouge);
    for (let i = -2; i <= 2; i++) { const o = new THREE.Mesh(sculpt((x, y, z) => rbox(x, y, z, 0, 0, 0, .06, .08, .05, .025), [-.1, -.12, -.08], [.1, .12, .08], .01), M.blanc); o.position.set(i * .145, -.3 + i * i * .014, .63); o.rotation.z = i * .08; g.add(o); }
  }
  // —— Les douze têtes suivantes. Outils : matière laquée à la demande, et pose d'un détail à même la surface.
  const laq = (color, o = {}) => { const m = M.roux.clone(); m.color.set(color); Object.assign(m, o); return m; };
  const surf = (f, x, y) => { let z = 1.3; for (let i = 0; i < 400 && z > -1; i++) { const d = f(x, y, z); if (d < .002) break; z -= max(d * .6, .003); } return z; };
  // trait peint en léger relief qui suit le volume : sourires, sourcils, moustaches, rayures
  const trait = (f, pts, r, m, z = 0) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, surf(f, x, y) + z))); const o = new THREE.Mesh(new THREE.TubeGeometry(c, 40, r, 12), m); g.add(o); for (const p of [c.getPoint(0), c.getPoint(1)]) boule(p.x, p.y, p.z, r, r, r, m); return o; };
  const sourire = (f, y, w, m = M.brun, r = .022) => trait(f, [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1].map(t => [t * w, y - .02 + w * .5 * t * t]), r, m);
  const regard = (f, x, y, r, ry = 1.2) => yeux(x, y, surf(f, x, y) - r * .2, r, ry);
  const pastille = (f, x, y, a, b, m, ep = .03) => { const e = .03, z = surf(f, x, y), o = boule(x, y, z, a, b, ep, m); const n = new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); return o; };
  const etoile = (f, x, y, r, m = M.or, rz = 0) => { const v = [], p = k => { const a = PI / 2 + rz + k * PI / 5, q = k % 2 ? r * .48 : r; return [q * cos(a), q * sin(a), 0]; }; for (let k = 0; k < 10; k++) { const b = p(k), c = p(k + 1); v.push(0, 0, r * .4, ...b, ...c, ...c, ...b, b[0], b[1], -.1, ...c, b[0], b[1], -.1, c[0], c[1], -.1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); q.computeVertexNormals(); const o = new THREE.Mesh(q, m); o.position.set(x, y, surf(f, x, y)); g.add(o); return o; };
  const corde = (pts, r, m) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 48, r, 16), m); g.add(o); return o; };
  const anneau = (x, y, z, R, r, m, rx = 0, sy = 1) => { const o = new THREE.Mesh(new THREE.TorusGeometry(R, r, 20, 72), m); o.position.set(x, y, z); o.rotation.x = rx; o.scale.y = sy; g.add(o); return o; };
  // le visage commun des personnages : une bouille ronde, deux oreilles, un petit nez, des joues roses
  const visage = (teint, joue, o = {}) => { const f = (x, y, z) => { const X = abs(x); return smin(ell(x, y, z, 0, -.12, .08, .7, .62, .58), ell(X, y, z, .7, -.12, .02, .14, .17, .1), .06); }; add(f, laq(teint)); boule(0, -.2, surf(f, 0, -.2) + .02, .085, .075, .08, laq(teint)); if (!o.sansJoues) for (const s of [-1, 1]) pastille(f, s * .45, -.3, .1, .07, laq(joue), .02); return f; };

  if (nom === 'wizard') {
    const f = visage('#ffcfa8', '#ff9a86'), bleu = laq('#4527c9', { clearcoat: .5, roughness: .45, envMapIntensity: .45 }), barbe = laq('#f7f4ff');
    const chap = (x, y, z) => { const c = cone(x, y, z, 0, .28, 0, .66, .12, .98, .02, .2); return min(smax(smin(c, cone(x, y, z, .12, .98, .02, .2, .46, 1.2, .1, .06), .12), .3 - y, .04), ell(x, y, z, 0, .3, .06, 1.0, .1, .84)); };
    add(chap, bleu, B, .022);
    add((x, y, z) => smax(chap(x, y, z) - .03, abs(y - .47) - .07, .02), M.or, [[-.9, .3, -.9], [.9, .65, 1]], .018);
    etoile(chap, -.24, .76, .16, M.or, .2); etoile(chap, .22, .74, .11, M.or, -.2); etoile(chap, .04, 1.02, .09);
    add((x, y, z) => { const X = abs(x), w = .035 * sin(x * 16); let d = ell(x, y, z, 0, -.5, .18, .66, .34, .48); d = smin(d, cone(x, y, z, 0, -.6, .34, .36, .05, -.94, .42, .05), .2); d = smin(d, cone(X, y, z, .62, -.15, .1, .1, .5, -.5, .2, .2), .12); return smax(d + w, -ell(x, y, z, 0, -.22, .6, .46, .24, .5), .04); }, barbe, [[-1, -1, -.5], [1, .1, 1.1]], .02);
    add((x, y, z) => { const X = abs(x); return cone(X, y, z, .1, -.33, .74, .1, .4, -.38, .58, .045); }, barbe, [[-.6, -.6, .4], [.6, -.1, 1]], .016);
    regard(f, .27, .0, .13); trait(f, [[-.42, .16], [-.28, .21], [-.16, .17]], .045, barbe, .03); trait(f, [[.42, .16], [.28, .21], [.16, .17]], .045, barbe, .03);
  }
  if (nom === 'astronaut') {
    const casque = (x, y, z) => smax(ell(x, y, z, 0, 0, 0, .9, .86, .8), -ell(x, y, z, 0, -.02, .78, .68, .58, .62), .06);
    add(casque, laq('#f4f6fb')); boule(0, -.02, .12, .72, .64, .5, laq('#122347'));
    const f = (x, y, z) => ell(x, y, z, 0, -.1, .2, .6, .54, .48); add(f, laq('#b06a3c'), B, .022);
    add((x, y, z) => smax(f(x, y, z) - .05, .2 + .07 * cos(x * 16) - y, .03), laq('#1c0c08', { clearcoat: .2, roughness: .5 }), [[-.8, 0, -.4], [.8, .7, .9]], .018);
    regard(f, .23, -.04, .13); boule(0, -.18, .68, .055, .05, .05, laq('#b06a3c')); sourire(f, -.34, .15, M.blanc, .03);
    const a = anneau(0, -.02, .52, .655, .085, M.or); a.scale.y = .87;
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.23, .25, .16, 48), M.orange); c.rotation.z = PI / 2; c.position.set(s * .9, -.02, 0); g.add(c); }
    const v = new THREE.MeshPhysicalMaterial({ color: '#9fd4ff', transparent: true, opacity: .13, roughness: .05, clearcoat: 1, depthWrite: false }); boule(0, -.02, .36, .63, .55, .46, v);
    const l = corde([[-.5, .06, .74], [-.45, .2, .75], [-.34, .32, .75]], .03, M.blanc); l.renderOrder = 2;
    add((x, y, z) => smax(casque(x, y, z) - .02, abs(x) - .1, .02) , M.rouge, [[-.2, .55, -.8], [.2, 1, .8]], .02);
  }
  if (nom === 'chef') {
    const f = visage('#f6b98a', '#f47f63'), blanc = laq('#fbfaf6');
    add((x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, .9, 0, .5, .38, .48); d = smin(d, sph(X, y, z, .52, .8, .05, .34), .06); return smin(d, sph(X, y, z, .24, .86, .34, .3), .05); }, blanc, B, .022);
    add((x, y, z) => smax(hypot(x / .68, z / .62) * .62 - .62, abs(y - .4) - .2, .05), laq('#ffffff'), B, .022);
    anneau(0, .24, 0, .66, .04, M.or, PI / 2, .93);
    regard(f, .27, -.02, .135);
    add((x, y, z) => { const X = abs(x); return smin(cone(X, y, z, .09, -.36, .66, .1, .32, -.4, .6, .085), cone(X, y, z, .32, -.4, .6, .085, .54, -.24, .5, .025), .06); }, M.brun, [[-.7, -.6, .3], [.7, -.05, 1]], .014);
    trait(f, [[-.38, .17], [-.27, .2], [-.16, .17]], .03, M.brun); trait(f, [[.38, .17], [.27, .2], [.16, .17]], .03, M.brun); pastille(f, 0, -.52, .1, .06, laq('#c33b35'));
  }
  if (nom === 'unicorn') {
    const b = laq('#fbf7ff'), rose = laq('#ff7ac0'), violet = laq('#9a5cf0'), ciel = laq('#45c4f5');
    const f = (x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, .1, 0, .66, .64, .58); d = smin(d, ell(x, y, z, 0, -.42, .34, .46, .36, .44), .22); return smin(d, cone(X, y, z, .42, .55, 0, .17, .6, .98, .02, .03), .08); };
    add(f, b); add((x, y, z) => smax(f(x, y, z) - .014, y + .36 + .1 * cos(x * 4), .02), laq('#ffb9d9'), B, .018);
    add((x, y, z) => { const t = (y - .5) / .8, a = atan2(z - .32, x); return cone(x, y, z, 0, .5, .3, .17, 0, 1.28, .38, .02) - .014 * sin(a + y * 44) * (1 - t * .7); }, M.or, [[-.3, .4, 0], [.3, 1.34, .7]], .012);
    regard(f, .34, .08, .16); for (const s of [-1, 1]) pastille(f, s * .17, -.42, .05, .06, laq('#c0457f')); sourire(f, -.6, .15, laq('#c0457f'));
    // crinière en mèches : trois couleurs pleines, elle se lit de loin
    const meche = (m, ...c) => add((x, y, z) => c.reduce((d, p) => smin(d, cone(x, y, z, ...p), .05), 9), m, B, .024);
    meche(rose, [-.06, .68, .28, .15, -.4, .48, .4, .15], [-.4, .48, .4, .15, -.62, .2, .36, .05]); meche(violet, [-.5, .62, .0, .2, -.76, .25, .1, .2], [-.76, .25, .1, .2, -.72, -.1, .2, .06]); meche(ciel, [-.66, .0, -.1, .2, -.74, -.4, .05, .17], [-.74, -.4, .05, .17, -.58, -.72, .15, .05]); meche(rose, [.5, .62, -.1, .2, .74, .25, -.02, .18], [.74, .25, -.02, .18, .7, -.12, .05, .05]); meche(violet, [.62, -.02, -.15, .18, .7, -.4, -.05, .15], [.7, -.4, -.05, .15, .56, -.68, .05, .05]);
  }
  if (nom === 'ninja') {
    const f = (x, y, z) => ell(x, y, z, 0, 0, 0, .82, .78, .7), tissu = laq('#232a4d');
    add((x, y, z) => smax(f(x, y, z), -ell(x, y, z, 0, -.02, .7, .64, .25, .5), .06), tissu); const p = (x, y, z) => ell(x, y, z, 0, 0, 0, .75, .7, .645); add(p, laq('#f2c48c'));
    add((x, y, z) => smax(f(x, y, z) - .05, abs(y - .36 - .05 * cos(x * 2)) - .11, .03), M.rouge, B, .02);
    add((x, y, z) => min(cone(x, y, z, .76, .38, .1, .13, .84, .36, .1, .11), cone(x, y, z, .8, .38, .05, .06, 1.08, .62, .0, .11), cone(x, y, z, .8, .34, .05, .06, 1.12, .16, .0, .11)), M.rouge, B, .02);
    for (const s of [-1, 1]) { const z = surf(p, s * .28, 0); const o = boule(s * .28, -.01, z - .03, .2, .17, .09, M.blanc); o.rotation.y = s * .3; }
    yeux(.27, -.01, .645, .115); trait(p, [[-.48, .17], [-.3, .18], [-.12, .12]], .045, M.noir, .05); trait(p, [[.48, .17], [.3, .18], [.12, .12]], .045, M.noir, .05);
    trait(f, [[-.55, -.3], [-.2, -.38], [.25, -.34], [.58, -.24]], .018, laq('#4a5590')); trait(f, [[-.45, -.48], [-.05, -.52], [.45, -.42]], .018, laq('#4a5590'));
  }
  if (nom === 'cat') {
    const f = (x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, -.04, 0, .84, .68, .62); d = smin(d, cone(X, y, z, .5, .34, 0, .3, .68, .95, 0, .05), .1); return smin(d, ell(X, y, z, .14, -.3, .5, .2, .15, .17), .06); };
    add(f, laq('#ffc53a')); add((x, y, z) => { const X = abs(x); return smax(f(x, y, z) - .016, min(hypot((X - .15) / .27, (y + .33) / .2) * .2 - .2, hypot(x / .32, (y + .52) / .2) * .2 - .2), .02); }, M.ivoire, [[-.6, -.9, .1], [.6, 0, 1]], .015);
    add((x, y, z) => { const X = abs(x); return smax(f(x, y, z) - .014, max(hypot((X - .6) / .12, (y - .6) / .22) * .12 - .12, -z), .015); }, laq('#ff8fa3'), [[-1, .3, -.1], [1, .9, .5]], .013);
    const r = laq('#d9780c'); for (const x of [-.17, 0, .17]) trait(f, [[x, .58 - abs(x) * .25], [x * .85, .4], [x * .7, .3 + abs(x) * .4]], .04, r); for (const s of [-1, 1]) for (const y of [-.02, -.2]) trait(f, [[s * .8, y + .03], [s * .7, y], [s * .62, y - .01]], .035, r);
    regard(f, .34, .06, .165); boule(0, -.2, surf(f, 0, -.2) + .03, .085, .06, .06, laq('#ff5f7e'));
    for (const s of [-1, 1]) { trait(f, [[0, -.27], [s * .07, -.37], [s * .17, -.37], [s * .22, -.31]], .018, M.brun); corde([[s * .36, -.3, .62], [s * .7, -.27, .62], [s * .9, -.2, .5]], .016, M.blanc); corde([[s * .36, -.37, .6], [s * .7, -.4, .6], [s * .88, -.42, .48]], .016, M.blanc); }
  }
  if (nom === 'superhero') {
    const f = visage('#a05c33', '#c9583a'), ch = laq('#33194f');
    // chevelure : une grande vague sur le front, des pans qui rebiquent vers le dehors — sa silhouette à elle
    add((x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, .14, -.14, .8, .74, .6); d = smin(d, cone(X, y, z, .68, .2, .08, .22, .78, -.4, .08, .22), .15); d = smin(d, cone(X, y, z, .78, -.4, .08, .22, 1.08, -.66, .12, .04), .12); d = smin(d, cone(x, y, z, .3, .5, .34, .24, -.4, .56, .34, .26), .15); d = smin(d, cone(x, y, z, -.4, .56, .34, .26, -.68, .2, .3, .14), .15); return smin(d, cone(x, y, z, .3, .5, .34, .24, .66, .18, .28, .15), .15); }, ch, B, .022);
    const masque = (x, y, z) => { const X = abs(x); return smax(f(x, y, z) - .045, smin(smin(hypot((X - .28) / .3, (y - .0) / .22) * .22 - .22, cone(X, y, 0, .4, .06, 0, .14, .72, .24, 0, .02), .08), cone(X, y, 0, 0, .06, 0, .1, .2, .06, 0, .12), .08), .025); };
    add(masque, laq('#ffc400'), [[-1, -.35, -.2], [1, .5, 1]], .014);
    for (const s of [-1, 1]) { const o = boule(s * .28, .0, surf(f, .28, 0) + .025, .17, .145, .07, M.blanc); o.rotation.y = s * .3; }
    yeux(.27, 0, surf(f, .27, 0) + .07, .105, 1.15); sourire(f, -.47, .18, M.blanc, .035);
  }
  if (nom === 'dragon') {
    const v = laq('#18a558'), cr = laq('#ffe08a');
    const f = (x, y, z) => { const X = abs(x); let d = ell(x, y, z, 0, .12, -.05, .68, .6, .56); d = smin(d, ell(x, y, z, 0, -.32, .42, .6, .32, .48), .18); d = smin(d, sph(X, y, z, .25, -.14, .78, .13), .1); return smin(d, sph(X, y, z, .36, .42, .28, .18), .1); };
    add(f, v); add((x, y, z) => smax(f(x, y, z) - .016, y + .4 - .12 * x * x, .02), cr, B, .018);
    add((x, y, z) => { const X = abs(x); return min(smin(cone(X, y, z, .36, .6, -.1, .14, .56, .86, -.12, .1), cone(X, y, z, .56, .86, -.12, .1, .5, 1.16, -.06, .02), .05)); }, M.or, B, .018);
    add((x, y, z) => min(cone(x, y, z, 0, .62, .2, .13, 0, .94, .12, .02), cone(x, y, z, 0, .42, .42, .1, 0, .64, .5, .02)), M.rouge, [[-.3, .2, -.2], [.3, 1.1, .8]], .014);
    add((x, y, z) => { const X = abs(x); const e = (yy, t) => cone(X, y, z, .6, yy * .5, -.1, .11, .98, t, -.15, .02); return smin(min(e(.3, .42), e(-.0, .08), e(-.3, -.22)), ell(X, y, z, .68, .05, -.12, .2, .24, .05), .08); }, M.rouge, B, .018);
    for (const s of [-1, 1]) { const z = surf(f, s * .32, .2); const o = boule(s * .32, .2, z - .02, .2, .22, .1, laq('#ffd21f')); o.rotation.y = s * .25; pastille(f, s * .23, -.1, .055, .045, laq('#0b5a2e'), .025); }
    yeux(.31, .19, surf(f, .31, .19) + .05, .125, 1.25); sourire(f, -.4, .36, laq('#0b5a2e'), .025);
    for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.ConeGeometry(.055, .14, 24), M.blanc); o.rotation.z = PI; o.position.set(s * .26, -.43, surf(f, .26, -.43) + .0); g.add(o); }
  }
  if (nom === 'pirate') {
    const f = visage('#f0b07c', '#e0664a'), n = laq('#1d2036'), roux = laq('#a8330a');
    add((x, y, z) => smax(f(x, y, z) - .05, .17 - y, .03), M.rouge, B, .02);
    // tricorne : un grand bord relevé en vague, galonné d'or
    const haut = x => .74 + .2 * cos(x * 2.6) + .1 * x * x, bord = (x, y, z) => smax(smax(hypot(x / 1.02, (z + .05) / .62) * .62 - .62, -(hypot(x / .94, (z + .05) / .52) * .52 - .5), .03), max(y - haut(x), .3 + .22 * x * x - y), .05);
    add((x, y, z) => smin(bord(x, y, z), ell(x, y, z, 0, .55, -.05, .62, .48, .5), .04), n, B, .022);
    const q = []; for (let i = -10; i <= 10; i++) { const x = i * .1; q.push([x, haut(x), -.05 + .6 * Math.sqrt(max(0, 1 - (x / 1.02) ** 2))]); } corde(q, .045, M.or);
    const cz = .6; boule(0, .62, cz, .15, .14, .07, M.ivoire); boule(0, .5, cz, .09, .07, .06, M.ivoire); for (const s of [-1, 1]) boule(s * .055, .62, cz + .06, .038, .045, .02, M.noir);
    add((x, y, z) => { const X = abs(x); let d = smin(cone(X, y, z, .64, -.25, .1, .1, .42, -.56, .26, .2), cone(X, y, z, .42, -.56, .26, .2, 0, -.68, .4, .2), .1); return min(d + .03 * sin(x * 15), cone(X, y, z, .07, -.34, .7, .09, .36, -.38, .58, .04)); }, roux, [[-1, -1, -.3], [1, 0, 1]], .018);
    yeux(.27, -.02, surf(f, .27, -.02) - .02, .135); // un œil vif, l'autre sous le cache
    pastille(f, .27, -.02, .22, .2, M.noir, .2); trait(f, [[-.3, .2], [0, .14], [.2, .06]], .025, M.noir, .05); trait(f, [[.4, .0], [.6, -.06]], .025, M.noir, .02);
    anneau(-.78, -.36, .06, .1, .028, M.or);
  }
  if (nom === 'koala') {
    const gr = laq('#8d9bb0'), f = (x, y, z) => ell(x, y, z, 0, -.08, .05, .76, .68, .6);
    const or = (x, y, z) => ell(abs(x), y, z, .68, .4, -.05, .39, .38, .2) - .022 * sin(atan2(y - .4, abs(x) - .68) * 7);
    add((x, y, z) => smin(f(x, y, z), or(x, y, z), .06), gr); add((x, y, z) => smax(ell(abs(x), y, z, .68, .4, -.05, .39, .38, .2) - .04, max(hypot(abs(x) - .7, y - .39) - .24, -z - .05), .02), laq('#ffc4d2'), [[-1.2, 0, -.2], [1.2, .8, .4]], .016);
    add((x, y, z) => smax(f(x, y, z) - .016, hypot(x / .42, (y + .56) / .2) * .2 - .2, .02), M.ivoire, [[-.6, -.9, 0], [.6, -.2, .9]], .016);
    add((x, y, z) => ell(x, y, z, 0, -.16, .68, .175, .27, .14), M.noir, [[-.3, -.5, .4], [.3, .2, .95]], .014); boule(-.06, -.03, .8, .035, .06, .02, M.blanc);
    regard(f, .38, .06, .13); sourire(f, -.5, .14); for (const s of [-1, 1]) pastille(f, s * .5, -.24, .1, .07, laq('#f59bb0'), .02);
  }
  if (nom === 'detective') {
    const f = visage('#c98850', '#c9603c'), feutre = laq('#8a5a2b', { clearcoat: .15, roughness: .6, envMapIntensity: .4 }), ch = laq('#21130d');
    add((x, y, z) => smax(ell(x, y, z, 0, -.05, -.06, .76, .66, .58), max(z - .32, -.3 - y), .04), ch, B, .024);
    const chap = (x, y, z) => smin(smax(smax(ell(x, y, z, 0, .42, 0, .64, .62, .58), .26 - y, .03), -cone(x, y, z, 0, 1.12, -.5, .1, 0, 1.08, .6, .17), .12), ell(x, y - .1 * x * x, z, 0, .28, .08, 1.0, .09, .8), .05);
    add(chap, feutre, B, .022); add((x, y, z) => smax(chap(x, y, z) - .025, abs(y - .5) - .08, .02), M.noir, [[-.9, .36, -.8], [.9, .6, .9]], .018);
    regard(f, .27, -.04, .125); trait(f, [[-.38, .12], [-.27, .16], [-.16, .12]], .032, ch); sourire(f, -.5, .15);
    // la loupe : l'œil qu'elle agrandit fait toute la tête d'enquêteur
    const z = surf(f, .3, -.06) + .2; anneau(.3, -.08, z, .29, .055, M.or); boule(.3, -.08, z - .05, .275, .275, .05, laq('#dff3ff')); boule(.29, -.08, z, .17, .2, .05, M.noir); boule(.23, .01, z + .05, .055, .055, .02, M.blanc); boule(.35, -.17, z + .05, .028, .028, .015, M.blanc);
    corde([[.5, -.3, z], [.64, -.48, z], [.82, -.72, z]], .07, laq('#5b2413')); boule(.82, -.72, z, .08, .08, .08, M.or);
  }
  if (nom === 'alien') {
    const f = (x, y, z) => smin(ell(x, y, z, 0, .24, 0, .84, .72, .64), cone(x, y, z, 0, -.1, .12, .5, 0, -.52, .2, .25), .3);
    add(f, laq('#8fdc3a')); for (const s of [-1, 1]) { const x = .33, y = .06, o = pastille(f, s * x, y, .2, .32, M.noir, .12), z = surf(f, x, y); o.rotateZ(s * -.5); boule(s * x - .05, y + .16, z + .1, .06, .07, .03, M.blanc); boule(s * x + .05, y - .1, z + .12, .03, .03, .02, M.blanc); pastille(f, s * .05, -.27, .018, .03, laq('#3f7d12')); }
    sourire(f, -.46, .17, laq('#3f7d12'), .028); for (const [x, y, r] of [[-.3, .7, .09], [.1, .8, .06], [.42, .62, .07]]) pastille(f, x, y, r, r * .8, laq('#6fbf22'), .02);
  }
  return g;
}
