import assert from 'node:assert/strict';
import test from 'node:test';
import { CATEGORIES, CATEGORY_IDS } from '../src/data/categories';

/** OKLab : la distance y suit ce que l'œil sépare, ce que les hexadécimaux ne font pas. */
function oklab(hex: string): number[] {
  const [r, g, b] = [1, 3, 5].map(at => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}
const gap = (a: string, b: string) => Math.hypot(...oklab(a).map((value, index) => value - oklab(b)[index]));
const MIN_GAP = 0.13;

test('aucune paire de catégories ne se confond, quelles que soient les six choisies', () => {
  for (const a of CATEGORY_IDS) for (const b of CATEGORY_IDS) {
    if (a >= b) continue;
    const found = gap(CATEGORIES[a].color, CATEGORIES[b].color);
    assert.ok(found >= MIN_GAP, `${a} et ${b} : ${found.toFixed(3)}`);
  }
});

test('le seuil attrape les deux oranges signalés en partie', () => {
  assert.ok(gap('#F97316', '#D97706') < MIN_GAP);
});
