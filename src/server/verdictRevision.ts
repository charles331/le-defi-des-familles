import { BoardConfig, GameSettings, GameState } from '../types';
import { resolveAnswer } from './gameEngine';
import { tallyPredictions } from './predictions';
import { cardReaderId, isCardReadAloud } from './turnRoles';

/**
 * Revenir sur un verdict.
 *
 * Demandé en partie : « Vrai » touché pour « Faux », un « Raté » de trop, un temps
 * écoulé alors que la réponse venait d'être dite. Seul le lecteur corrige : la
 * solution est à l'écran, celui qui répondait se donnerait raison.
 *
 * On rejoue le verdict depuis l'instant qui l'a précédé, au lieu de défaire ses
 * effets un à un : score, camembert, joker, tour et victoire en dépendent, et un
 * oubli laisserait un camembert de trop.
 */

/**
 * Laps laissé une fois la carte refermée. Celui qui répond peut passer à la suite
 * dès le verdict, avant que le lecteur ait vu son erreur.
 */
export const VERDICT_GRACE_MS = 15_000;

/** Le temps qu'il reste à cet appareil pour corriger ; `null` : tant que la carte est là. */
export function verdictRevisionFor(
  state: GameState,
  socketId: string,
  hostSocketId: string,
  now: number,
): { playerName: string; isCorrect: boolean; remainingMs: number | null } | null {
  const undo = state.answerUndo;
  if (!undo || !isCardReadAloud(state.settings)) return null;

  const isCardShown = state.phase === 'evaluating';
  if (!isCardShown && state.phase !== 'rolling' && state.phase !== 'game_over') return null;
  const readerId = isCardShown ? cardReaderId(state) : undo.readerId;
  if (socketId !== (state.settings.isLocalMode ? hostSocketId : readerId)) return null;

  const remainingMs = isCardShown ? null : (undo.closesAt ?? 0) - (state.isPaused ? state.pausedAt ?? now : now);
  if (remainingMs !== null && remainingMs <= 0) return null;
  const player = state.players.find(candidate => candidate.id === undo.playerId);
  return player ? { playerName: player.name, isCorrect: undo.isCorrect, remainingMs } : null;
}

/** Applique le verdict voulu par le lecteur. Renvoie faux si plus rien n'est à corriger. */
export function reviseVerdict(
  state: GameState,
  settings: GameSettings,
  board: BoardConfig,
  isCorrect: boolean,
  now: number,
): boolean {
  const undo = state.answerUndo;
  const index = state.players.findIndex(player => player.id === undo?.playerId);
  if (!undo || index < 0 || undo.isCorrect === isCorrect) return false;

  tallyPredictions(state, undo.question.id, undo.isCorrect, -1);
  Object.assign(state.players[index], undo.before);
  state.activePlayerIndex = index;
  state.currentQuestion = undo.question;
  state.activeQuestionBonus = undo.activeQuestionBonus;
  state.cityCategory = undo.cityCategory;
  state.cityThemes = undo.cityThemes;
  // Carte encore ouverte : le rôle a pu passer à un autre lecteur, on ne le lui reprend pas.
  if (state.phase !== 'evaluating') state.readerId = undo.readerId;
  state.winnerId = null;
  state.lastTurnEventMessage = null;
  state.lastQuestionRecap = null;
  state.phase = 'question';

  resolveAnswer(state, settings, board, isCorrect ? undo.question.correctAnswerIndex : -1, now);
  state.lastAnswerResult!.isRevised = true;
  return true;
}
