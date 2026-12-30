/**
 * Un QR code pour le lien d'invitation, dessiné sur place.
 *
 * Rejoindre une table demandait de taper une adresse puis dix caractères, sur
 * chaque téléphone. Une bibliothèque ferait davantage — et entrerait dans le
 * bundle et dans l'audit des dépendances pour une seule adresse courte. On s'en
 * tient donc aux versions 1 à 5 en correction « L » : un seul bloc, 106 octets.
 */

/** Octets de données et de correction, par version (1 à 5), niveau L. */
const VERSIONS = [
  { data: 19, ecc: 7 },
  { data: 34, ecc: 10 },
  { data: 55, ecc: 15 },
  { data: 80, ecc: 20 },
  { data: 108, ecc: 26 },
];

/** Les quinze bits de format pour « correction L, masque 0 », déjà protégés. */
const FORMAT_BITS = 0x77c4;

/** Produit dans le corps à 256 éléments du QR code (polynôme 0x11D). */
function multiply(x: number, y: number): number {
  let product = 0;
  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((y >>> bit) & 1) * x;
  }
  return product;
}

/** Les octets de correction de Reed-Solomon. */
function errorCorrection(data: number[], degree: number): number[] {
  const divisor: number[] = new Array(degree).fill(0);
  divisor[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      divisor[j] = multiply(divisor[j], root);
      if (j + 1 < degree) divisor[j] ^= divisor[j + 1];
    }
    root = multiply(root, 2);
  }

  const remainder: number[] = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift()!;
    remainder.push(0);
    divisor.forEach((coefficient, i) => { remainder[i] ^= multiply(coefficient, factor); });
  }
  return remainder;
}

/** La grille du QR code (`true` = module noir), ou `null` si le texte est trop long. */
export function encodeQrCode(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  const versionIndex = VERSIONS.findIndex(({ data }) => bytes.length <= data - 2);
  if (versionIndex < 0) return null;
  const { data: capacity, ecc } = VERSIONS[versionIndex];
  const size = 21 + versionIndex * 4;

  // En-tête « octets » (4 bits), longueur (8 bits), données, fin, remplissage.
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach(byte => push(byte, 8));
  push(0, 4);
  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  }
  for (let pad = 0xec; codewords.length < capacity; pad ^= 0xec ^ 0x11) codewords.push(pad);
  const stream = [...codewords, ...errorCorrection(codewords, ecc)];

  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    modules[y][x] = dark;
    reserved[y][x] = true;
  };

  // Lignes de cadence, puis les trois repères d'angle et le repère d'alignement.
  for (let i = 0; i < size; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  if (versionIndex > 0) {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }

  // Bits de format, en deux exemplaires.
  const format = (i: number) => ((FORMAT_BITS >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i += 1) set(8, i, format(i));
  set(8, 7, format(6));
  set(8, 8, format(7));
  set(7, 8, format(8));
  for (let i = 9; i < 15; i += 1) set(14 - i, 8, format(i));
  for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, format(i));
  for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, format(i));
  set(8, size - 8, true);

  // Les données serpentent par colonnes de deux, de bas en haut puis de haut en bas.
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vertical : vertical;
        if (reserved[y][x]) continue;
        const bit = index < stream.length * 8
          ? (stream[index >>> 3] >>> (7 - (index & 7))) & 1
          : 0;
        index += 1;
        modules[y][x] = (bit === 1) !== ((x + y) % 2 === 0);
      }
    }
  }
  return modules;
}
