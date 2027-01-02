import { GameState } from '../types';
import { cardReaderId, isCardReadAloud } from './turnRoles';

/** Laps laissé au lecteur avant que le chrono ne parte tout seul. */
export const READING_TIME_MS = 20_000;

/**
 * L'instant où le chrono de la carte démarre (ADR 0015).
 *
 * Lue à voix haute, une carte longue mangeait le temps de celui qui répond. Le départ est
 * donc posé dans l'avenir, et « J'ai fini de lire » le ramène à maintenant. Aucune
 * minuterie à tenir : un oubli, une coupure ou un redémarrage n'y changent rien.
 */
export function cardStartTime(state: ReadState, now: number): number {
  return hasReadingTime(state) ? now + READING_TIME_MS : now;
}

type ReadState = Pick<GameState, 'settings' | 'players' | 'activePlayerIndex' | 'phase' | 'readerId'>;

/** Cette carte a-t-elle un temps de lecture, avant son chrono ? */
export function hasReadingTime(state: ReadState): boolean {
  return isCardReadAloud(state.settings)
    && state.settings.isLocalMode !== true
    && state.settings.timerSeconds > 0
    && cardReaderId(state) !== null;
}

/** Le lecteur, et lui seul, lance le chrono. Renvoie faux s'il court déjà. */
export function finishReading(state: GameState, socketId: string, now: number): boolean {
  if (state.phase !== 'question' || state.isPaused || cardReaderId(state) !== socketId) return false;
  if (typeof state.questionStartTime !== 'number' || state.questionStartTime <= now) return false;
  state.questionStartTime = now;
  return true;
}
