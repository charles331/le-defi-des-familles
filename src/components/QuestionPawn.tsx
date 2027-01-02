import React, { useState } from 'react';
import { AVATARS, PLAYER_COLORS } from '../data/avatars';
import { CategoryId } from '../types';
import { parseHex, safeCssColor } from '../utils/motion';

/**
 * Dossier des calques rendus en 3D (`assets-source/pion/`). Ils sont mis en cache pour un an :
 * toute image modifiée change de numéro de dossier, sans quoi les téléphones gardent l'ancienne.
 */
const LAYERS = '/pion/1';

/** Centre de chaque logement dans le cadre, en %, dans l'ordre des catégories du plateau. */
export const EMBLEM_SPOTS = [[24.48, 44.95], [27.43, 26.04], [43.37, 15.8], [62.21, 21.35], [71.24, 39.29], [64.44, 57.44]] as const;
export const EMBLEM_SIZE = 17.19;
const HEAD = { x: 46.94, y: 40.2, size: 46.88 };

/** Le serveur accepte toute couleur, mais le pion n'existe qu'en huit : on prend la plus proche. */
export function closestPawnColor(color: string): string {
  const wanted = parseHex(color);
  const distance = (hex: string) => {
    const { r, g, b } = parseHex(hex);
    return (r - wanted.r) ** 2 + (g - wanted.g) ** 2 + (b - wanted.b) ** 2;
  };
  return PLAYER_COLORS.map(({ value }) => value).reduce((best, value) => (distance(value) < distance(best) ? value : best)).slice(1);
}

export const emblemImage = (category: CategoryId) => `${LAYERS}/embleme-${category}.webp`;

const centred = (x: number, y: number, size: number): React.CSSProperties => ({
  position: 'absolute', left: `${x - size / 2}%`, top: `${y - size / 2}%`, width: `${size}%`, height: `${size}%`,
});

/**
 * « La Question d'or » : le pion est la question elle-même, et se sertit d'un emblème par
 * catégorie gagnée. Au complet, son point s'allume. Il remplit son cadre, carré.
 */
export const QuestionPawn: React.FC<{
  color: string;
  avatarId: string;
  wedges: CategoryId[];
  categories: CategoryId[];
  isComplete?: boolean;
}> = ({ color, avatarId, wedges, categories, isComplete = false }) => {
  const [isMissing, setIsMissing] = useState(false);
  // Réseau coupé avant la première image : un jeton simple, plutôt qu'une image cassée.
  if (isMissing) {
    return (
      <div
        className="absolute left-[21%] top-[8%] flex h-[62%] w-[52%] items-center justify-center rounded-full border-4 border-amber-300 text-2xl"
        style={{ backgroundColor: safeCssColor(color) }}
      >
        {AVATARS.find(({ id }) => id === avatarId)?.emoji}
      </div>
    );
  }
  const layer = { alt: '', draggable: false, onError: () => setIsMissing(true) };
  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      <img {...layer} src={`${LAYERS}/${isComplete ? 'complet' : 'corps'}-${closestPawnColor(color)}.webp`} className="absolute inset-0 h-full w-full" />
      {categories.map((category, index) => wedges.includes(category) && EMBLEM_SPOTS[index] && (
        <img {...layer} key={category} src={emblemImage(category)} style={centred(EMBLEM_SPOTS[index][0], EMBLEM_SPOTS[index][1], EMBLEM_SIZE)} />
      ))}
      <img {...layer} src={`${LAYERS}/tete-${avatarId}.webp`} style={centred(HEAD.x, HEAD.y, HEAD.size)} />
    </div>
  );
};
