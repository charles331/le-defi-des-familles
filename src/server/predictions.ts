import { GameState } from '../types';
import { cardReaderId, isCardReadAloud } from './turnRoles';

/** Assez court pour qu'un changement d'avis immédiat ne soit pas perdu. */
export const PREDICTION_MIN_INTERVAL_MS = 200;

/**
 * Les pronostics : ceux qui regardent parient que le joueur saura, ou non (ADR 0014).
 *
 * Ni celui qui répond, ni le lecteur : l'un parierait sur lui-même, l'autre a la solution
 * sous les yeux et tranche les cartes ouvertes.
 */
export function canPredict(
  state: Pick<GameState, 'phase' | 'isPaused' | 'currentQuestion' | 'players' | 'activePlayerIndex' | 'settings' | 'readerId'>,
  playerId: string,
): boolean {
  return state.phase === 'question'
    && !state.isPaused
    && Boolean(state.currentQuestion)
    && state.settings.isLocalMode !== true
    && state.players.some(player => player.id === playerId)
    && state.players[state.activePlayerIndex]?.id !== playerId
    && !(isCardReadAloud(state.settings) && cardReaderId(state) === playerId);
}

/** Pose ou change un pronostic. Renvoie faux s'il n'est pas permis ou ne change rien. */
export function placePrediction(state: GameState, playerId: string, willKnow: boolean): boolean {
  if (!canPredict(state, playerId)) return false;
  const questionId = state.currentQuestion!.id;
  const bets = state.predictions?.questionId === questionId ? state.predictions.bets : [];
  if (bets.some(bet => bet.playerId === playerId && bet.willKnow === willKnow)) return false;
  state.predictions = {
    questionId,
    bets: [...bets.filter(bet => bet.playerId !== playerId), { playerId, willKnow }],
  };
  return true;
}

/**
 * Ce qu'un appareil peut en voir. Avant le verdict : qui a parié, et son propre pari —
 * le reste influencerait celui qui réfléchit comme ceux qui hésitent. Rien n'est effacé
 * entre deux cartes : le pari nomme la sienne, et une correction (ADR 0012) le retrouve.
 */
export function visiblePredictions(state: GameState, viewerId: string): GameState['predictions'] {
  const predictions = state.predictions;
  if (!predictions || predictions.questionId !== state.currentQuestion?.id) return undefined;
  if (state.phase !== 'question' && state.phase !== 'evaluating') return undefined;
  return {
    questionId: predictions.questionId,
    bets: state.phase === 'evaluating'
      ? predictions.bets
      : predictions.bets.map(bet => (bet.playerId === viewerId ? bet : { playerId: bet.playerId })),
  };
}
