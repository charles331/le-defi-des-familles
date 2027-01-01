import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlipTracker, upVector } from '../src/utils/phoneFlip';

/** Tourne d'une orientation à l'autre en `ms`, une mesure toutes les 16 ms. */
const turn = (from: [number, number], to: [number, number], ms: number) => {
  const tracker = createFlipTracker();
  let firedAt: number | null = null;
  for (let t = 0; t <= ms; t += 16) {
    const k = t / ms;
    const isFlipped = tracker.add(upVector(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k), t);
    if (isFlipped && firedAt === null) firedAt = t;
  }
  return { tracker, firedAt };
};

test('retourner le téléphone lance le dé, par le haut comme par le côté', () => {
  assert.ok(turn([45, 0], [180, 0], 500).firedAt);
  assert.ok(turn([0, 0], [180, 0], 500).firedAt, 'posé à plat dans la main');
  assert.ok(turn([20, 0], [20, 170], 500).firedAt);
  assert.ok(turn([20, 0], [20, -170], 500).firedAt);
});

test('le lire, le redresser ou le secouer un peu ne lance rien', () => {
  assert.equal(turn([45, 0], [90, 0], 400).firedAt, null, 'tenu droit');
  assert.equal(turn([30, -20], [60, 25], 200).firedAt, null);
  assert.equal(turn([45, 0], [45, 60], 300).firedAt, null);
  assert.equal(turn([45, 0], [50, 3], 300).tracker.hasStarted(), false);
});

test('le passage de la verticale ne fait pas sauter la mesure', () => {
  // Le même instant, écrit des deux façons qu'emploient les navigateurs.
  const a = upVector(89, 0);
  const b = upVector(91, 0);
  const c = upVector(-89, 179.9);
  assert.ok(Math.abs(a[1] - b[1]) < 0.01 && Math.abs(a[2] - b[2]) < 0.04);
  assert.ok(Math.abs(c[2]) < 0.02);
});

test('un geste vif pousse plus fort qu’un geste doux, toujours dans les bornes', () => {
  const powers = [1500, 500, 250, 60].map(ms => turn([45, 0], [180, 0], ms).tracker.push().power);
  assert.ok(powers[0] >= 10 && powers[3] === 100);
  assert.ok(powers[0] < powers[1] && powers[1] < powers[2] && powers[2] <= powers[3], String(powers));
});

test('le dé part vers le plateau, et dévie du côté où l’on verse', () => {
  const angle = (to: [number, number]) => turn([20, 0], to, 400).tracker.push().angle;
  assert.ok(Math.abs(angle([180, 0]) + 135) < 1);
  const [left, right] = [angle([20, -170]), angle([20, 170])];
  assert.ok(left < -135 && right > -135, 'versé à droite, il part plus à droite');
  for (const value of [left, right]) assert.ok(value >= -170 && value <= -100);
});
