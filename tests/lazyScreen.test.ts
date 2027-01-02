import assert from 'node:assert/strict';
import test from 'node:test';
import { mayReload } from '../src/utils/lazyScreen';

test('une page à qui il manque un fichier se recharge une fois, jamais en boucle', () => {
  assert.equal(mayReload(100_000, null), true);
  assert.equal(mayReload(100_000, '90000'), false);
  assert.equal(mayReload(200_000, '90000'), true);
  assert.equal(mayReload(100_000, 'abîmé'), true);
});
