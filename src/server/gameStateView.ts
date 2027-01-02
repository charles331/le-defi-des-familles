import { GameState, Question } from '../types';
import { isTableScreenSocket } from './tableScreen';
import { finaleView } from './finale';
import { visiblePredictions } from './predictions';
import { verdictRevisionFor } from './verdictRevision';
import { cardReaderId, isCardReadAloud } from './turnRoles';

export interface PublicQuestion extends Omit<Question, 'correctAnswerIndex' | 'explanation' | 'answer'> {
  correctAnswerIndex?: number;
  explanation?: string;
  answer?: string;
}

export interface PublicGameState extends Omit<
  GameState,
  'currentQuestion' | 'questionsPool' | 'usedQuestionIds' | 'seenQuestionIds' | 'customPacks' | 'answerUndo'
> {
  currentQuestion: PublicQuestion | null;
  customPacks?: Array<{ name: string; questionCount: number }>;
}

/**
 * Le lecteur désigné : celui qui reçoit la solution, et donc le seul qui puisse
 * juger une carte ouverte (`answerRules.ts`). En pass & play, c'est l'appareil
 * de l'organisateur.
 */
export function isDesignatedReader(state: GameState, socketId: string, hostSocketId: string): boolean {
  if (!isCardReadAloud(state.settings) || state.players.length === 0) return false;
  if (state.settings.isLocalMode) return socketId === hostSocketId;

  return cardReaderId(state) === socketId;
}

/**
 * Builds the only representation of a game state that may leave the server.
 *
 * The full question pool is server-only. Before an answer is submitted, the
 * solution is also server-only, except for the designated reader.
 */
export function createGameStateView(
  state: GameState,
  socketId: string,
  hostSocketId: string,
  isHostOnline = true,
  now: number = Date.now(),
): PublicGameState {
  const {
    questionsPool: _questionsPool,
    usedQuestionIds: _usedQuestionIds,
    seenQuestionIds: _seenQuestionIds,
    answerUndo: _answerUndo,
    pendingAnswer,
    customPacks,
    currentQuestion,
    ...publicState
  } = state;

  const maySeeSolution = state.phase !== 'question'
    || isDesignatedReader(state, socketId, hostSocketId);

  let publicQuestion: PublicQuestion | null = null;
  if (currentQuestion) {
    const { correctAnswerIndex, explanation, answer, ...questionWithoutSolution } = currentQuestion;
    publicQuestion = maySeeSolution
      ? { ...questionWithoutSolution, correctAnswerIndex, explanation, answer }
      : questionWithoutSolution;
  }

  return {
    ...publicState,
    serverNow: now,
    pendingAnswer: pendingAnswer?.isFromPlayer && state.phase === 'question'
      && pendingAnswer.questionId === currentQuestion?.id
      && state.players[state.activePlayerIndex]?.id === socketId
      ? pendingAnswer
      : undefined,
    finale: finaleView(state, socketId, hostSocketId),
    predictions: visiblePredictions(state, socketId),
    isTableScreen: isTableScreenSocket(state.settings, socketId, hostSocketId) || undefined,
    isTableScreenOnline: state.settings.isTabletMode === true ? isHostOnline : undefined,
    verdictRevision: verdictRevisionFor(state, socketId, hostSocketId, now) ?? undefined,
    currentQuestion: publicQuestion,
    customPacks: customPacks?.map(pack => ({
      name: pack.name,
      questionCount: pack.questions.length,
    })),
  };
}
