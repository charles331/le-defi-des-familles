import { Question } from '../../types';
import { applyCardRewrites } from './cardRewrites';
import { ART_REWRITES } from './qualiteArtRewrites';
import { HISTOIRE_ECRANS_REWRITES } from './qualiteHistoireEcransRewrites';
import { NIVEAUX_REWRITES } from './qualiteNiveauxRewrites';
import { TERRAIN_REWRITES } from './qualiteTerrainRewrites';
import { VRAI_FAUX_REWRITES } from './vraiFauxRewrites';

/** Passe « qualité » de décembre 2026 (ADR 0011) : un fichier par famille de sujets. */
export const QUALITE_REWRITES = [
  ...ART_REWRITES,
  ...HISTOIRE_ECRANS_REWRITES,
  ...TERRAIN_REWRITES,
  ...NIVEAUX_REWRITES,
  ...VRAI_FAUX_REWRITES,
];

export function applyQualiteRewrites(questions: Question[]): Question[] {
  return applyCardRewrites(questions, QUALITE_REWRITES);
}
