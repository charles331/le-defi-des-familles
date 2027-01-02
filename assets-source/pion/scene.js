import * as THREE from 'three';
// Le pion « La Question d'or ». Paramètres : c=couleur, a=avatar, calque=corps|complet|emblème|tete, cat=catégorie.
import ICONES from './icones.js'; import { tete } from './tetes.js';
const q = new URLSearchParams(location.hash.slice(1)), P = (k, d) => q.get(k) ?? d;
const COUL = '#' + P('c', 'EF4444'), TETE = P('a', 'lion'), CALQUE = P('calque', 'corps');
const PLEIN = CALQUE === 'complet', SS = +P('ss', 1);
const CATEGORIES = { histoire: ['landmark', '#EAB308'], geographie: ['globe', '#3B82F6'], cinema: ['film', '#F472B6'], sciences: ['microscope', '#16A34A'], art: ['palette', '#7C3AED'], sports: ['trophy', '#F97316'], popculture: ['music', '#67E8F9'], gastronomie: ['utensils', '#92400E'] };
const ENCRE_SOMBRE = ['histoire', 'popculture'];

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setPixelRatio(SS); r.setSize(1024, 1024); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05;
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
document.body.append(r.domElement);
const s = new THREE.Scene(), g = new THREE.Group(); s.add(g);

// ---------- Studio de joaillier : des boîtes à lumière sur fond sombre (c'est le contraste qui fait l'or)
const studio = new THREE.Scene();
studio.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float h=p.y*.5+.5;gl_FragColor=vec4(mix(vec3(.10,.07,.10),vec3(.55,.58,.72),smoothstep(.25,.95,h)),1.);}' })));
const boite = (x, y, z, w, h, i, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
boite(-7, 7, 7, 6, 5, 9); boite(9, 3, 4, 2, 9, 7, 0xfff0d8); boite(0, 11, -1, 12, 4, 6); boite(-10, -1, 2, 1.5, 8, 4, 0xcfe0ff); boite(2, -6, 8, 9, 2, 1.6, 0xffd9a0); boite(0, 3, -10, 14, 3, 5); boite(-2.5, 3.2, 12, 7, 2.6, 5, 0xfff3dd); boite(3, -2.5, 12, 8, 2, 1.8, 0xffdca8);
s.environment = new THREE.PMREMGenerator(r).fromScene(studio, .015).texture; s.environmentIntensity = .95;

const cle = new THREE.DirectionalLight(0xfff4e2, 2.2); cle.position.set(-3, 5, 6); cle.castShadow = true; cle.shadow.mapSize.set(2048, 2048); cle.shadow.radius = 5; cle.shadow.bias = -.0006; cle.shadow.normalBias = .01;
Object.assign(cle.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 }); s.add(cle);

// ---------- Matières
// Sur l'ambre, l'or jaune se fondait dans la couleur du joueur : ce pion-là est serti d'or blanc.
const BLANC = COUL.toUpperCase() === '#F59E0B';
const or = new THREE.MeshPhysicalMaterial({ color: BLANC && CALQUE !== 'embleme' ? 0xd9e2f0 : 0xffb938, metalness: 1, roughness: .2, clearcoat: .6, clearcoatRoughness: .08 });
const orClair = new THREE.MeshPhysicalMaterial({ color: BLANC && CALQUE !== 'embleme' ? 0xf1f5fb : 0xffd574, metalness: 1, roughness: .14, clearcoat: 1 });
const canv = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
const col = new THREE.Color(COUL), fonce = col.clone().multiplyScalar(.45);
// guilloché : rayons gravés sous l'émail, le long de la courbe
const guilloche = canv(512, (x, n) => { const im = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n, v = j / n, a = Math.sin(2 * Math.PI * (v * 14 + .22 * Math.sin(2 * Math.PI * u * 2))); const b = 128 + 110 * a; im.data.set([b, b, b, 255], (j * n + i) * 4); } x.putImageData(im, 0, 0); });
guilloche.wrapS = guilloche.wrapT = THREE.RepeatWrapping; guilloche.repeat.set(1, 8);
// l'émail s'assombrit au bord, là où il est le plus épais ; la gravure se lit aussi en couleur
const teinte = canv(512, (x, n) => { const im = x.createImageData(n, n), c0 = new THREE.Color(COUL).convertLinearToSRGB(); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n * 2 - 1, v = j / n, a = Math.sin(2 * Math.PI * (v * 14 + .22 * Math.sin(Math.PI * (u + 1) * 2))), k = (.95 - .45 * Math.abs(u) ** 5) * (1 + .09 * a); im.data.set([c0.r * k * 255, c0.g * k * 255, c0.b * k * 255, 255], (j * n + i) * 4); } x.putImageData(im, 0, 0); });
teinte.colorSpace = THREE.SRGBColorSpace; teinte.wrapS = teinte.wrapT = THREE.RepeatWrapping; teinte.repeat.set(1, 8);
const email = new THREE.MeshPhysicalMaterial({ color: 0xe4e4e4, map: teinte, emissiveMap: teinte, metalness: .25, roughness: .28, bumpMap: guilloche, bumpScale: +P('bump', .35), clearcoat: 1, clearcoatRoughness: .03, emissive: 0xffffff, emissiveIntensity: .24, envMapIntensity: .8 });
const emailLisse = new THREE.MeshPhysicalMaterial({ color: col.clone().multiplyScalar(.72), metalness: .2, roughness: .18, clearcoat: 1, clearcoatRoughness: .03, emissive: col, emissiveIntensity: .16 });
const emailPied = emailLisse.clone(); emailPied.envMapIntensity = .35; emailPied.roughness = .3; emailPied.clearcoat = .5; emailPied.color.multiplyScalar(.75);
const nuit = new THREE.MeshPhysicalMaterial({ color: 0x0b1226, metalness: .3, roughness: .35, clearcoat: 1 });

// ---------- Le point d'interrogation : crosse + hampe
const R = .92, DEG = Math.PI / 180, A0 = 200, A1 = -52;
const arc = []; for (let i = 0; i <= 160; i++) { const a = (A0 + (A1 - A0) * i / 160) * DEG; arc.push(new THREE.Vector2(R * Math.cos(a), R * Math.sin(a))); }
const fin = arc.at(-1), ta = new THREE.Vector2(Math.sin(A1 * DEG), -Math.cos(A1 * DEG));
const BAS = -1.12, bz = new THREE.CubicBezierCurve(fin, fin.clone().addScaledVector(ta, .3), new THREE.Vector2(0, BAS + .36), new THREE.Vector2(0, BAS)).getPoints(60);
const brut = new THREE.SplineCurve([...arc.filter((_, i) => i % 8 === 0), ...bz.filter((_, i) => i && i % 6 === 0)]);
const N = 360, axe = brut.getSpacedPoints(N), L = brut.getLength();
const norm = axe.map((p, i) => { const a = axe[Math.max(0, i - 1)], b = axe[Math.min(N, i + 1)], t = b.clone().sub(a).normalize(); return new THREE.Vector2(-t.y, t.x); });
const larg = t => 1 - .36 * THREE.MathUtils.smoothstep(t, .66, .92);
const contour = w => { const g1 = [], d1 = []; axe.forEach((p, i) => { const h = w / 2 * larg(i / N); g1.push(p.clone().addScaledVector(norm[i], h)); d1.push(p.clone().addScaledVector(norm[i], -h)); });
  const cap = (c, n, h, sens) => { const o = [], t = new THREE.Vector2(n.y, -n.x); for (let k = 1; k < 24; k++) { const a = Math.PI * k / 24; o.push(c.clone().addScaledVector(n, h * Math.cos(a) * sens).addScaledVector(t, h * Math.sin(a) * sens)); } return o; };
  return [...g1, ...cap(axe[N], norm[N], w / 2 * larg(1), 1), ...d1.reverse(), ...cap(axe[0], norm[0], w / 2, -1)]; };
const plaque = (w, ep, bis, mat, z) => { const geo = new THREE.ExtrudeGeometry(new THREE.Shape(contour(w - 2 * bis)), { depth: ep - 2 * bis, bevelEnabled: true, bevelThickness: bis, bevelSize: bis, bevelSegments: 10, curveSegments: 4 }); const m = new THREE.Mesh(geo, mat); m.position.z = z + bis; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const W = .7, Z = .0;
plaque(W, .42, .085, or, -.42);            // corps d'or, épais
plaque(W - .13, .06, .02, nuit, -.045);    // gorge nocturne : détache l'émail de l'or (indispensable pour l'ambre)
// émail bombé, en ruban
{ const nu = 40, we = W - .18, pos = [], uv = [], idx = [];
  const ax = [], nx = [], M = 24, ext = (c, n, s2, h) => Array.from({ length: M }, (_, k) => c.clone().addScaledVector(new THREE.Vector2(n.y, -n.x), s2 * h * (1 - Math.cos((k + 1) / M * Math.PI / 2 )) ** .5));
  const hA = we / 2, hB = we / 2 * larg(1), dep = ext(axe[0], norm[0], -1, hA).reverse(), arr = ext(axe[N], norm[N], 1, hB);
  const pts = [...dep, ...axe, ...arr], nn = [...dep.map(() => norm[0]), ...norm, ...arr.map(() => norm[N])], NN = pts.length - 1;
  for (let i = 0; i <= NN; i++) { const t = THREE.MathUtils.clamp((i - M) / N, 0, 1), dd = i < M ? pts[i].distanceTo(axe[0]) / hA : i > M + N ? pts[i].distanceTo(axe[N]) / hB : 0, h0 = we / 2 * larg(t), e = Math.sqrt(Math.max(0, 1 - dd * dd));
    for (let j = 0; j <= nu; j++) { const u = j / nu * 2 - 1, p = pts[i].clone().addScaledVector(nn[i], u * h0 * e); pos.push(p.x, p.y, .0 + .15 * Math.pow(Math.max(0, 1 - Math.abs(u) ** 4.5), .5) * e); uv.push(j / nu, t); } }
  for (let i = 0; i < NN; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  email.side = 2; const m = new THREE.Mesh(geo, email); m.receiveShadow = true; g.add(m); }

// ---------- Six chatons : vides (nuit) ou sertis (émail de la catégorie)
const svg = (corps, n, vb) => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${vb} ${vb}" ${corps}</svg>`); });
const angles = Array.from({ length: 6 }, (_, i) => 194 - i * 47.5);
const place = i => new THREE.Vector3(R * Math.cos(angles[i] * DEG), R * Math.sin(angles[i] * DEG), .19);
const chatons = async () => { const seul = CALQUE === 'embleme';
  for (let i = 0; i < (seul ? 1 : 6); i++) { const ok = seul || PLEIN, rg = ok ? .265 : .165, c = new THREE.Group(); c.userData.k = seul ? 'embleme' : PLEIN ? 'silhouette' : 'corps';
    if (!seul) c.position.copy(place(i)); c.position.z = ok ? .19 : .165; g.add(c);
    const cat = P('cat', 'histoire'), [ic, cc] = CATEGORIES[cat];
    const an = new THREE.Mesh(new THREE.TorusGeometry(rg, ok ? .046 : .028, 20, 72), ok ? orClair : or); an.castShadow = true; c.add(an);
    const im = await svg(`fill="none" stroke="${ok ? (ENCRE_SOMBRE.includes(cat) ? '#1B1405' : '#fff') : '#7C8BB0'}" stroke-width="${ok ? 2.6 : 2}" stroke-linecap="round" stroke-linejoin="round">` + ICONES[ic], 300, 24);
    const tx = canv(512, (x, n) => { if (ok) { const gr = x.createRadialGradient(n * .5, n * .62, 10, n * .5, n * .5, n * .5), k = new THREE.Color(cc); gr.addColorStop(0, '#' + k.clone().lerp(new THREE.Color('#fff'), .22).getHexString()); gr.addColorStop(.75, cc); gr.addColorStop(1, '#' + k.clone().multiplyScalar(.6).getHexString()); x.fillStyle = gr; } else x.fillStyle = '#0A1024'; x.fillRect(0, 0, n, n); if (ok) x.drawImage(im, 106, 106, 300, 300); }); tx.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.CircleGeometry(rg, 64, 0, Math.PI * 2); { // disque bombé (serti) ou creux (vide)
      const ring = new THREE.RingGeometry(0.0001, rg, 64, 16), p = ring.attributes.position; for (let k = 0; k < p.count; k++) { const d = Math.hypot(p.getX(k), p.getY(k)) / rg; p.setZ(k, ok ? .07 * Math.sqrt(Math.max(0, 1 - d * d)) : 0); } ring.computeVertexNormals(); geo.copy(ring); }
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, color: ok ? 0xd0d0d0 : 0xffffff, emissiveIntensity: ok ? .34 : .16, roughness: ok ? .15 : .5, clearcoat: ok ? 1 : .2, clearcoatRoughness: .03 })); m.position.z = .015; m.receiveShadow = true; c.add(m);
    if (ok) { const f = new THREE.Mesh(new THREE.CylinderGeometry(rg, rg, .2, 64), or); f.rotation.x = Math.PI / 2; f.position.z = -.1; f.castShadow = true; c.add(f); } } };

// ---------- L'avatar, en médaillon : l'emoji est gonflé en relief
const avatar = async () => {
  const fond = canv(512, (x, n) => { const gr = x.createRadialGradient(n / 2, n * .42, 20, n / 2, n / 2, n / 2); const k = new THREE.Color(COUL), w = new THREE.Color('#FFF8E8'); gr.addColorStop(0, '#fffdf4'); gr.addColorStop(.62, '#' + k.clone().lerp(w, .8).getHexString()); gr.addColorStop(1, '#' + k.clone().lerp(w, .35).getHexString()); x.fillStyle = gr; x.fillRect(0, 0, n, n); }); fond.colorSpace = THREE.SRGBColorSpace;
  const Rm = R - W / 2 + .03, d = new THREE.Mesh(new THREE.CylinderGeometry(Rm, Rm, .2, 96), or); d.rotation.x = Math.PI / 2; d.position.z = -.2; d.receiveShadow = true; g.add(d);
  const f = new THREE.Mesh(new THREE.CircleGeometry(Rm - .03, 96), new THREE.MeshPhysicalMaterial({ map: fond, emissiveMap: fond, emissive: 0xffffff, emissiveIntensity: .35, roughness: .3, clearcoat: 1 })); f.position.z = -.095; f.receiveShadow = true; g.add(f);
  const b = new THREE.Mesh(new THREE.TorusGeometry(Rm - .01, .035, 20, 120), orClair); b.position.z = -.08; b.castShadow = true; g.add(b);
  const phy = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: .28, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: .6, ...o });
  const M = { or, ivoire: phy('#fff1dc'), noir: phy('#07080d', { roughness: .1 }), blanc: new THREE.MeshBasicMaterial({ color: '#fff' }), roux: phy('#f25c05'), brun: phy('#4a1d0e'), cognac: phy('#96380a'), caramel: phy('#d9660e'), miel: phy('#ffb01f'), chocolat: phy('#743c1a'), ambre: phy('#ff9d00'), orange: phy('#ff8a00'), argent: phy('#b9c6d6', { metalness: .75 }), nuit: phy('#1b2740'), rouge: phy('#e02424') };
  const m = tete({ fox: 'renard', owl: 'hibou' }[TETE] ?? TETE, M), bb = new THREE.Box3().setFromObject(m), t = bb.getSize(new THREE.Vector3()), k = +P('tete', 1.3) / Math.max(t.x, t.y), ce = bb.getCenter(new THREE.Vector3());
  const h = new THREE.Group(); m.position.set(-ce.x, -ce.y, -ce.z); h.add(m); h.scale.set(k, k, k * .8); h.position.set(0, .0, .22); h.rotation.y = .2; h.userData.k = 'tete'; h.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); g.add(h); };

// ---------- Le point : une perle posée dans son pied d'or
const yP = -1.63, rP = .3, tour = (pts, mat, y) => { const c = new THREE.SplineCurve(pts.slice().reverse().map(p => new THREE.Vector2(...p))); const m = new THREE.Mesh(new THREE.LatheGeometry(c.getPoints(120).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), 128), mat); m.position.set(0, y, -.17); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
// collerette : elle sépare la hampe du point, comme le blanc d'un vrai « ? »
tour([[0, .37], [.17, .37], [.235, .34], [.245, .3], [.2, .26], [.15, .24], [0, .24]], orClair, yP);
const braise = canv(512, (x, n) => { x.fillStyle = '#FFB21E'; x.fillRect(0, 0, n, n); const gr = x.createRadialGradient(n * .5, n * .5, 4, n * .5, n * .5, n * .27); gr.addColorStop(0, '#fffef2'); gr.addColorStop(.35, '#fff3b0'); gr.addColorStop(1, 'rgba(255,190,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, n, n); }); braise.colorSpace = THREE.SRGBColorSpace;
const perle = new THREE.Mesh(new THREE.SphereGeometry(rP, 96, 64), PLEIN ? new THREE.MeshPhysicalMaterial({ color: 0x3a2400, emissive: 0xffffff, emissiveMap: braise, emissiveIntensity: 1, roughness: .1, clearcoat: 1 }) : emailLisse); perle.position.set(0, yP, -.1); perle.rotation.y = -Math.PI / 2 + .24; perle.castShadow = true; g.add(perle);
tour([[.24, -.1], [.33, -.12], [.35, -.16], [.31, -.2]], orClair, yP);
tour([[.3, -.18], [.42, -.21], [.56, -.27], [.64, -.34]], emailPied, yP);
tour([[.61, -.31], [.68, -.33], [.71, -.39], [.69, -.44], [.6, -.46], [0, -.46]], or, yP);

// ---------- Sacre : au complet, le point s'allume et la tête s'auréole
const aureole = () => { // lueur serrée, tirée de la silhouette même du pion
  const px = 1024, src = r.domElement, t = canv(px, x => { for (const [b, k] of [[20, 1], [9, 1], [4, 1]]) { x.filter = `blur(${b}px)`; x.globalAlpha = k; x.drawImage(src, 0, 0, px, px); } x.filter = 'none'; x.globalAlpha = 1; x.globalCompositeOperation = 'source-in'; x.fillStyle = '#FFC93C'; x.fillRect(0, 0, px, px); });
  t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: t } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,.9999,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 v;void main(){float a=texture2D(t,v).a;gl_FragColor=vec4(mix(vec3(1.,.66,.12),vec3(1.,.9,.5),a*a),a*.95);}' })); m.frustumCulled = false; m.renderOrder = -10; s.add(m);
  const e = canv(512, (x, n) => { x.translate(n / 2, n / 2); const gr = x.createRadialGradient(0, 0, 0, 0, 0, n * .5); gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(.3, 'rgba(255,240,170,.9)'); gr.addColorStop(1, 'rgba(255,220,110,0)'); x.fillStyle = gr; x.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? n * .045 : n * .5, a = k * Math.PI / 4; x.lineTo(q * Math.cos(a), q * Math.sin(a)); } x.fill(); });
  e.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: e, depthTest: false, transparent: true, toneMapped: false })); sp.scale.setScalar(1); sp.position.set(-.02, yP + .06, -.1); g.add(sp); };

g.rotation.y = +P('ry', -.24);
const c = new THREE.PerspectiveCamera(+P('fov', 15.3), 1, .1, 60); c.position.set(0, +P('cy', 2.2), 14); c.lookAt(0, +P('ly', -.41), 0); c.setViewOffset(1024, 1024, +P('dx', 17), +P('dy', 1), 1024, 1024);
(async () => { await chatons(); await avatar();
  const montre = f => g.children.forEach(o => { o.visible = f(o.userData.k ?? 'corps'); });
  if (PLEIN) { montre(k => k !== 'tete'); r.render(s, c); aureole(); } // l'auréole épouse la silhouette, emblèmes compris
  montre(k => k === (PLEIN ? 'corps' : CALQUE)); r.render(s, c);
  // Où poser chaque calque, en fraction du cadre : le composant recopie ces nombres.
  g.updateMatrixWorld(); const vu = v => { const p = v.clone().applyMatrix4(g.matrixWorld).project(c); return [+((p.x + 1) / 2).toFixed(4), +((1 - p.y) / 2).toFixed(4)]; };
  window.__places = { emblemes: angles.map((_, i) => vu(place(i))), embleme: vu(new THREE.Vector3(0, 0, .19)), tete: vu(new THREE.Vector3(0, 0, .22)) };
  window.__done = true; })();
