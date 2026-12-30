import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { typeset, typesetExplanation } from '../src/utils/displayText';
import { encodeQrCode } from '../src/utils/qrCode';

test('le QR code reste celui qu’un décodeur indépendant a relu', () => {
  // Empreinte prise le jour où jsQR relisait les cinq versions (5 à 106 octets).
  const modules = encodeQrCode('https://exemple.up.railway.app/?code=FAM-YFMXAX');
  assert.ok(modules);
  const digest = createHash('sha256')
    .update(modules.map(row => row.map(Number).join('')).join('\n'))
    .digest('hex');
  assert.equal(digest, '71a184f10f05fdb72ee8886a4017f53adf594594371e5ea9ee8fbc1a0ef93967');
});

test('le QR code change de taille avec le texte et renonce au-delà de 106 octets', () => {
  assert.deepEqual([17, 32, 53, 78, 106].map(n => encodeQrCode('a'.repeat(n))?.length), [21, 25, 29, 33, 37]);
  assert.equal(encodeQrCode('a'.repeat(107)), null);
});

test('la ponctuation double ne passe jamais seule à la ligne', () => {
  assert.equal(typeset('Que dit « Papy » ? Rien !'), 'Que dit «\u00a0Papy\u00a0»\u00a0? Rien\u00a0!');
});

test('l’explication ne répète pas le titre de son encadré', () => {
  assert.equal(typesetExplanation('Le saviez-vous ? la tour penche.'), 'La tour penche.');
  assert.equal(typesetExplanation('Bruges a 80 ponts.'), 'Bruges a 80 ponts.');
});
