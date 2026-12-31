import { GameState } from '../types';
import { resolveQuestionTimerSeconds } from '../utils/questionTimer';
import { OTHER_CARD_BONUS, bonusCount } from './bonuses';
import { pickQuestionForPlayer } from './questionSelection';
import { cardStartTime } from './readingTime';

/**
 * « Autre carte » : la question posée s'en va, une autre la remplace — même catégorie, même
 * niveau (ADR 0016). Le seul bonus de carte utile sur un Vrai/Faux ou une question ouverte.
 *
 * La nouvelle carte repart de zéro : temps de lecture, paris et réponse touchée. Le bonus
 * reste armé, si bien qu'on n'en joue pas un second sur la même carte.
 */
export function useOtherCardBonus(state: GameState, now: number, random: () => number = Math.random): boolean {
  if (state.settings.enableBonuses !== true || state.phase !== 'question' || state.isPaused) return false;
  const previous = state.currentQuestion;
  if (!previous || state.activeQuestionBonus) return false;
  // Pas avant que la roue Surprise soit refermée, ni une fois le temps écoulé.
  if (typeof state.questionStartTime !== 'number') return false;
  const duration = resolveQuestionTimerSeconds(state.settings.timerSeconds) * 1000;
  if (duration > 0 && now - state.questionStartTime >= duration) return false;

  const player = state.players[state.activePlayerIndex];
  if (!player || bonusCount(player, OTHER_CARD_BONUS) < 1) return false;

  const next = pickQuestionForPlayer(state, previous.categoryId, player.difficulty, random);
  if (next.id === previous.id) return false;

  player.bonuses = { ...player.bonuses, [OTHER_CARD_BONUS]: bonusCount(player, OTHER_CARD_BONUS) - 1 };
  state.currentQuestion = next;
  state.activeQuestionBonus = { type: OTHER_CARD_BONUS, playerId: player.id, hiddenOptionIndexes: [] };
  state.predictions = null;
  state.pendingAnswer = null;
  state.formerReaderIds = [];
  state.questionStartTime = cardStartTime(state, now);
  return true;
}
