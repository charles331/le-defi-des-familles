import { GameState, Player } from '../types';
import { cardReaderId, isCardReadAloud } from './turnRoles';

/** Assez court pour qu'un changement d'avis immédiat ne soit pas perdu. */
export const PREDICTION_MIN_INTERVAL_MS = 200;

/** Tant de pronostics justes d'affilée valent un tour de roue, en mode bonus (ADR 0016). */
export const PREDICTION_STREAK_GOAL = 5;

/**
 * Les pronostics : ceux qui regardent parient que le joueur saura, ou non (ADR 0014).
 *
 * Ni celui qui répond, ni le lecteur : l'un parierait sur lui-même, l'autre a la solution
 * sous les yeux et tranche les cartes ouvertes.
 */
export function canPredict(state: OnlookerState & Pick<GameState, 'isPaused' | 'currentQuestion'>, playerId: string): boolean {
  return state.phase === 'question' && !state.isPaused && Boolean(state.currentQuestion) && isOnlooker(state, playerId);
}

type OnlookerState = Pick<GameState, 'phase' | 'players' | 'activePlayerIndex' | 'settings' | 'readerId' | 'formerReaderIds'>;

/** Un joueur qui n'a rien d'autre à faire que regarder : il parie, et il réagit. */
export function isOnlooker(state: OnlookerState, playerId: string): boolean {
  return state.settings.isLocalMode !== true
    && state.players.some(player => player.id === playerId)
    && state.players[state.activePlayerIndex]?.id !== playerId
    && !state.formerReaderIds?.includes(playerId)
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
      ? predictions.bets.map(({ playerId, willKnow }) => ({ playerId, willKnow }))
      : predictions.bets.map(bet => (bet.playerId === viewerId ? bet : { playerId: bet.playerId })),
  };
}

/**
 * Inscrit les paris de la carte au bilan de chacun, ou les en retire (`sign` à -1) quand le
 * lecteur corrige le verdict : la correction repasse ensuite par ici avec le bon.
 */
export function tallyPredictions(state: GameState, questionId: string, isCorrect: boolean, sign: 1 | -1 = 1): void {
  if (!state.predictions || state.predictions.questionId !== questionId) return;
  for (const bet of state.predictions.bets) {
    const player = state.players.find(candidate => candidate.id === bet.playerId);
    if (!player) continue;
    const tally = player.predictionTally ?? { right: 0, total: 0 };
    player.predictionTally = {
      right: Math.max(0, tally.right + (bet.willKnow === isCorrect ? sign : 0)),
      total: Math.max(0, tally.total + sign),
    };
    if (state.settings.enableBonuses !== true) continue;
    if (sign === -1) {
      Object.assign(player, bet.before);
      continue;
    }
    // Seule une carte où l'on a parié compte : jouer, lire ou s'abstenir ne casse rien.
    const { predictionStreak = 0, wheelSpins = 0 } = player;
    bet.before = { predictionStreak, wheelSpins };
    const streak = bet.willKnow === isCorrect ? predictionStreak + 1 : 0;
    const isWon = streak >= PREDICTION_STREAK_GOAL;
    player.predictionStreak = isWon ? 0 : streak;
    player.wheelSpins = wheelSpins + (isWon ? 1 : 0);
  }
}

/** Ce pari-ci vient-il de compléter la série ? Seule façon d'être à zéro après un pari juste. */
export function hasJustWonSpin(player: Player | undefined, willKnow: boolean | undefined, isCorrect: boolean): boolean {
  return Boolean(player && willKnow === isCorrect && player.predictionStreak === 0 && (player.wheelSpins ?? 0) > 0);
}

/** Ceux qui ont le plus souvent vu juste ; à égalité, avec le moins de paris. */
export function bestPredictors(players: readonly Player[]): Player[] {
  const right = (player: Player) => player.predictionTally?.right ?? 0;
  const total = (player: Player) => player.predictionTally?.total ?? 0;
  const mostRight = Math.max(0, ...players.map(right));
  if (mostRight === 0) return [];
  const best = players.filter(player => right(player) === mostRight);
  const fewest = Math.min(...best.map(total));
  return best.filter(player => total(player) === fewest);
}
