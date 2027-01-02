import { createContext } from 'react';
import { DEFAULT_PAWN_STYLE } from '../config/gameSettings';
import { BOARD_CATEGORY_COUNT } from '../data/boards';
import { PawnStyle } from '../types';

/**
 * Le pion choisi par la table, et le nombre d'emblèmes à réunir. Le pion, les scores, les
 * cases et la fête doivent dessiner le même objet : un seul écran resté sur l'autre, et l'on
 * croit à deux jeux. Un contexte évite de faire passer ce réglage à travers chacun d'eux.
 */
export const PawnStyleContext = createContext<{ style: PawnStyle; target: number }>({
  style: DEFAULT_PAWN_STYLE,
  target: BOARD_CATEGORY_COUNT,
});
