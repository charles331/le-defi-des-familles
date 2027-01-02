/**
 * Qui sait déjà lancer le dé, et de quelle façon.
 *
 * L'explication s'efface dès que le geste est réussi une fois. On retient le prénom et non
 * l'appareil : en mode local, toute la famille joue sur le même téléphone. C'est une simple
 * commodité : sans stockage, l'explication revient, et le jeu se joue quand même.
 */
export const THROW_TIPS_STORAGE_KEY = 'ddf_lancers_appris';

/** `flip` : retourner le téléphone. `swipe` : glisser le dé du coin. */
export type ThrowWay = 'flip' | 'swipe';

const MAX_REMEMBERED = 40;

const entry = (way: ThrowWay, playerName: string) => `${way}:${playerName.trim().toLowerCase()}`;

function load(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(THROW_TIPS_STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export const knowsThrow = (way: ThrowWay, playerName: string): boolean => load().includes(entry(way, playerName));

export function rememberThrow(way: ThrowWay, playerName: string): void {
  const learned = load();
  if (learned.includes(entry(way, playerName))) return;
  try {
    localStorage.setItem(THROW_TIPS_STORAGE_KEY, JSON.stringify([...learned, entry(way, playerName)].slice(-MAX_REMEMBERED)));
  } catch {
    // Stockage plein ou refusé : on réexpliquera.
  }
}
