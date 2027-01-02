import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { closestPawnColor } from '../src/components/QuestionPawn';
import { AVATARS, PLAYER_COLORS } from '../src/data/avatars';
import { CATEGORY_IDS } from '../src/data/categories';
import { defaultSettings, reviveStoredSettings, sanitizeSettings } from '../src/server/inputValidation';

const hasLayer = (name: string) => existsSync(new URL(`../public/pion/1/${name}.webp`, import.meta.url));

test('chaque couleur, chaque avatar et chaque catégorie a son calque', () => {
  // Une image oubliée ne casse rien à la compilation : elle laisse un pion sans tête en partie.
  for (const { value } of PLAYER_COLORS) {
    assert.ok(hasLayer(`corps-${closestPawnColor(value)}`), value);
    assert.ok(hasLayer(`complet-${closestPawnColor(value)}`), value);
    assert.equal(closestPawnColor(value), value.slice(1));
  }
  for (const { id } of AVATARS) assert.ok(hasLayer(`tete-${id}`), id);
  for (const id of CATEGORY_IDS) assert.ok(hasLayer(`embleme-${id}`), id);
});

test('une couleur hors palette, courte ou en minuscules donne quand même un pion', () => {
  assert.equal(closestPawnColor('#06b6d4'), '14B8A6');
  assert.equal(closestPawnColor('#f00'), 'EF4444');
  assert.equal(closestPawnColor('#3b82f6'), '3B82F6');
});

test('le pion choisi est validé, relu du disque, et vaut « ? » par défaut', () => {
  assert.equal(defaultSettings('FAM-AAAAAA', false).pawnStyle, 'question');
  assert.deepEqual(sanitizeSettings({ pawnStyle: 'camembert' }), { pawnStyle: 'camembert' });
  assert.deepEqual(sanitizeSettings({ pawnStyle: 'url(x)' }), {});
  assert.equal(reviveStoredSettings({ pawnStyle: 'camembert' }, 'FAM-AAAAAA').pawnStyle, 'camembert');
  assert.equal(reviveStoredSettings({}, 'FAM-AAAAAA').pawnStyle, 'question');
});
