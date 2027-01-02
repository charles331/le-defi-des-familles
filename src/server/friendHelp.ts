import { GameState, Player } from '../types';
import { resolveQuestionTimerSeconds } from '../utils/questionTimer';
import { HELP_FRIEND_BONUS, bonusCount } from './bonuses';
import { cardReaderId, isCardReadAloud } from './turnRoles';

type HelpState = Pick<GameState, 'players' | 'activePlayerIndex' | 'settings' | 'readerId' | 'formerReaderIds'>;

/** Un conseil se renvoie à toute la table : un appareil ne la noie pas. */
export const ADVICE_MIN_INTERVAL_MS = 200;

/** Qui peut aider : ni celui qui répond, ni celui qui a — ou a eu — la solution sous les yeux. */
export function possibleHelpers(state: HelpState): Player[] {
  const activeId = state.players[state.activePlayerIndex]?.id;
  const readerId = isCardReadAloud(state.settings) ? cardReaderId(state) : null;
  return state.players.filter(player => player.isConnected
    && player.id !== activeId
    && player.id !== readerId
    && !state.formerReaderIds?.includes(player.id));
}

/**
 * « L'aide d'un ami » : le joueur en choisit un, qui le conseille ; il garde le dernier mot
 * (ADR 0020). Le chrono repart, le temps d'en parler.
 *
 * L'appel ferme les paris, et reprend celui de l'ami : il pourrait mal conseiller pour le gagner.
 */
export function useHelpFriendBonus(state: GameState, helperId: unknown, now: number): boolean {
  if (state.settings.enableBonuses !== true || state.phase !== 'question' || state.isPaused) return false;
  if (!state.currentQuestion || state.activeQuestionBonus) return false;
  // Pas avant que la roue Surprise soit refermée, ni une fois le temps écoulé. En appareil
  // partagé avec lecteur, le chrono vit sur l'appareil : le serveur ne sait pas où il en est.
  if (typeof state.questionStartTime !== 'number') return false;
  const isCountdownLocal = state.settings.isLocalMode === true && isCardReadAloud(state.settings);
  const duration = resolveQuestionTimerSeconds(state.settings.timerSeconds) * 1000;
  if (duration > 0 && !isCountdownLocal && now - state.questionStartTime >= duration) return false;

  const player = state.players[state.activePlayerIndex];
  if (!player || bonusCount(player, HELP_FRIEND_BONUS) < 1) return false;
  const helper = possibleHelpers(state).find(candidate => candidate.id === helperId);
  if (!helper) return false;

  player.bonuses = { ...player.bonuses, [HELP_FRIEND_BONUS]: bonusCount(player, HELP_FRIEND_BONUS) - 1 };
  state.activeQuestionBonus = {
    type: HELP_FRIEND_BONUS, playerId: player.id, hiddenOptionIndexes: [], helperId: helper.id, advice: null,
  };
  if (state.predictions) state.predictions.bets = state.predictions.bets.filter(bet => bet.playerId !== helper.id);
  // Pendant la lecture, le départ est encore à venir : on n'y touche pas.
  state.questionStartTime = Math.max(state.questionStartTime, now);
  return true;
}

/** Le conseil de l'ami, qu'il peut changer jusqu'à la réponse. Renvoie faux si rien ne bouge. */
export function giveAdvice(state: GameState, playerId: string, optionIndex: unknown): boolean {
  const bonus = state.activeQuestionBonus;
  const question = state.currentQuestion;
  if (state.phase !== 'question' || state.isPaused || !question) return false;
  if (bonus?.type !== HELP_FRIEND_BONUS || bonus.helperId !== playerId) return false;
  // Devenu lecteur entre-temps, il a la solution.
  if (!possibleHelpers(state).some(helper => helper.id === playerId)) return false;
  if ((question.format ?? 'mcq') === 'open') return false;
  if (!Number.isInteger(optionIndex) || (optionIndex as number) < 0 || (optionIndex as number) >= question.options.length) return false;
  if (bonus.advice === optionIndex) return false;
  bonus.advice = optionIndex as number;
  return true;
}
