import { BOARD_CATEGORY_COUNT, resolveBoardCategories } from '../data/boards';
import { Finale, FinaleEntry, GameState, Question } from '../types';
import { pickQuestionForPlayer } from './questionSelection';
import { READER_RECONNECT_GRACE_MS } from './turnRoles';

/**
 * La Dernière Manche (ADR 0019).
 *
 * Le premier joueur au complet ne gagne pas seul dans son coin : il lance la finale, et toute
 * la table la joue. Chacun répond en même temps, à une question de son niveau dans la même
 * catégorie ; une erreur coûte une vie, et le dernier debout l'emporte.
 *
 * Tout est pur ici. Le serveur applique les échéances, et un redémarrage en pleine finale
 * ne perd rien : les départs de chrono vivent dans l'état.
 */
export const FINALE_LIVES = 3;
/** Une vie de plus pour qui la lance. Sans elle, arriver premier ne valait presque rien. */
export const FINALE_TRIGGER_LIVES = 4;
/** Passé ce nombre de questions, le plus de vies l'emporte. */
export const FINALE_ROUNDS = 6;
/** Le temps de lire le verdict avant que quiconque ne passe à la suite. */
export const FINALE_REVEAL_MS = 2500;
/** Une réponse partie à la dernière seconde doit encore traverser le réseau. */
export const FINALE_GRACE_MS = 1000;
const MAX_SECONDS = 60;

type Random = () => number;

export const isStanding = (entry: FinaleEntry): boolean => entry.lives > 0;
const standing = (finale: Finale): FinaleEntry[] => finale.entries.filter(isStanding);

/** L'appareil qui joue cette place : le sien, ou l'unique appareil quand on se le passe. */
export function finaleDeviceOf(state: GameState, playerId: string, hostSocketId: string): string {
  return state.settings.isLocalMode || playerId.startsWith('local_') ? hostSocketId : playerId;
}

/** La place que cet appareil fait répondre maintenant : une seule à la fois. */
export function finaleEntryFor(state: GameState, socketId: string, hostSocketId: string): FinaleEntry | null {
  if (state.finale?.step !== 'question') return null;
  return standing(state.finale).find(entry => (
    !entry.hasAnswered && finaleDeviceOf(state, entry.playerId, hostSocketId) === socketId
  )) ?? null;
}

/** Ouvre la finale si quelqu'un est au complet. À appeler quand la carte se referme. */
export function startFinale(state: GameState, random: Random = Math.random): boolean {
  if (state.settings.boardType !== 'cities' || state.finale) return false;
  const target = state.settings.wedgesToWin || BOARD_CATEGORY_COUNT;
  const trigger = state.players.find(player => player.wedges.length >= target);
  if (!trigger) return false;

  state.answerUndo = null;
  state.lastTurnEventMessage = null;
  // Seul, il n'y a personne à départager.
  if (state.players.length < 2) {
    state.winnerId = trigger.id;
    state.phase = 'game_over';
    return true;
  }

  state.phase = 'finale';
  state.finale = {
    step: 'intro',
    triggeredBy: trigger.id,
    round: 0,
    categoryId: nextCategory(state, null, random),
    seconds: Math.min(state.settings.timerSeconds || MAX_SECONDS, MAX_SECONDS),
    entries: state.players.map(player => {
      const lives = player.id === trigger.id ? FINALE_TRIGGER_LIVES : FINALE_LIVES;
      return { playerId: player.id, lives, maxLives: lives, startedAt: null, hasAnswered: false };
    }),
  };
  return true;
}

function nextCategory(state: GameState, previous: Finale['categoryId'] | null, random: Random): Finale['categoryId'] {
  const others = resolveBoardCategories(state.boardCategories).filter(category => category !== previous);
  return others[Math.floor(random() * others.length)];
}

/** Une carte à quatre choix : un Vrai/Faux se gagne une fois sur deux, une carte ouverte n'a pas de juge. */
function drawFinaleQuestion(state: GameState, entry: FinaleEntry, random: Random): Question | null {
  const player = state.players.find(candidate => candidate.id === entry.playerId);
  if (!player) return null;
  const view: GameState = {
    ...state,
    questionsPool: state.questionsPool.filter(question => (question.format ?? 'mcq') === 'mcq'),
  };
  const question = pickQuestionForPlayer(view, state.finale!.categoryId, player.difficulty, random);
  state.usedQuestionIds = view.usedQuestionIds;
  return question;
}

/** De l'intro à la première question, d'un verdict à la question suivante, ou au podium. */
export function continueFinale(state: GameState, now: number, random: Random = Math.random): boolean {
  const finale = state.finale;
  if (state.phase !== 'finale' || !finale || finale.step === 'question') return false;
  if (finale.step === 'reveal' && now - (finale.revealedAt ?? 0) < FINALE_REVEAL_MS) return false;
  if (finale.winnerId) {
    state.winnerId = finale.winnerId;
    state.phase = 'game_over';
    return true;
  }

  if (finale.round > 0) finale.categoryId = nextCategory(state, finale.categoryId, random);
  finale.round += 1;
  finale.step = 'question';
  finale.revealedAt = null;
  for (const entry of finale.entries) {
    entry.choice = null;
    entry.isCorrect = null;
    entry.isSaved = false;
    entry.hasAnswered = false;
    entry.question = isStanding(entry) ? drawFinaleQuestion(state, entry, random) : null;
    // Quand l'appareil passe de main en main, chacun lance son propre chrono.
    const sharesDevice = state.settings.isLocalMode || entry.playerId.startsWith('local_');
    entry.startedAt = isStanding(entry) && !sharesDevice ? now : null;
  }
  return true;
}

/** « J'ai l'appareil » : la question s'ouvre, et le chrono de ce joueur part. */
export function openFinaleCard(state: GameState, socketId: string, hostSocketId: string, now: number): boolean {
  const entry = finaleEntryFor(state, socketId, hostSocketId);
  if (!entry || entry.startedAt !== null) return false;
  entry.startedAt = now;
  return true;
}

/** Une réponse touchée, ou validée. */
export function answerFinale(
  state: GameState,
  socketId: string,
  hostSocketId: string,
  answer: { round: number; playerId: string; optionIndex: number; isFinal: boolean },
  now: number,
): boolean {
  const entry = finaleEntryFor(state, socketId, hostSocketId);
  if (!entry || state.finale!.round !== answer.round || entry.playerId !== answer.playerId) return false;
  if (entry.startedAt === null || now > deadlineOf(state.finale!, entry)) return false;
  if (!entry.question || answer.optionIndex >= entry.question.options.length) return false;
  entry.choice = answer.optionIndex;
  entry.hasAnswered = answer.isFinal;
  if (answer.isFinal) settleFinaleRound(state, now);
  return true;
}

const deadlineOf = (finale: Finale, entry: FinaleEntry): number => (
  (entry.startedAt ?? Infinity) + finale.seconds * 1000 + FINALE_GRACE_MS
);

/** Cette place ne répondra plus : temps écoulé, ou téléphone parti depuis trop longtemps. */
function closesAt(state: GameState, entry: FinaleEntry): number {
  const deadline = deadlineOf(state.finale!, entry);
  const player = state.players.find(candidate => candidate.id === entry.playerId);
  const isRemote = !state.settings.isLocalMode && !entry.playerId.startsWith('local_');
  if (isRemote && player && !player.isConnected && typeof player.disconnectedAt === 'number') {
    return Math.min(deadline, Math.max(player.disconnectedAt, entry.startedAt ?? 0) + READER_RECONNECT_GRACE_MS);
  }
  return deadline;
}

/** Quand repasser, si personne ne répond d'ici là. `null` : rien ne court. */
export function finaleDueAt(state: GameState): number | null {
  if (state.phase !== 'finale' || state.finale?.step !== 'question' || state.isPaused) return null;
  const pending = standing(state.finale).filter(entry => !entry.hasAnswered).map(entry => closesAt(state, entry));
  const next = Math.min(...pending);
  return Number.isFinite(next) ? next : null;
}

/** Ferme les places dont le temps est passé, et donne le verdict quand plus personne ne cherche. */
export function settleFinaleRound(state: GameState, now: number): boolean {
  const finale = state.finale;
  if (state.phase !== 'finale' || !finale || finale.step !== 'question' || state.isPaused) return false;
  let hasChanged = false;
  for (const entry of standing(finale)) {
    if (entry.hasAnswered || now < closesAt(state, entry)) continue;
    entry.hasAnswered = true;
    hasChanged = true;
  }
  const playing = standing(finale);
  if (playing.some(entry => !entry.hasAnswered)) return hasChanged;

  for (const entry of playing) {
    entry.isCorrect = entry.question != null && entry.choice === entry.question.correctAnswerIndex;
    if (!entry.isCorrect) entry.lives -= 1;
    const player = state.players.find(candidate => candidate.id === entry.playerId);
    if (!player) continue;
    player.totalAnswersCount += 1;
    if (entry.isCorrect) {
      player.correctAnswersCount += 1;
      player.score += 100;
    }
  }
  finale.step = 'reveal';
  finale.revealedAt = now;
  judgeSurvivors(finale, playing);
  return true;
}

function judgeSurvivors(finale: Finale, playing: FinaleEntry[]): void {
  let left = playing.filter(isStanding);
  // Tous tombés ensemble : personne n'a perdu contre personne, ils continuent.
  if (left.length === 0) {
    for (const entry of playing) {
      entry.lives = 1;
      entry.isSaved = true;
    }
    return;
  }
  if (finale.round >= FINALE_ROUNDS) {
    const most = Math.max(...left.map(entry => entry.lives));
    left = left.filter(entry => entry.lives === most);
    // À égalité, mort subite : chacun garde une vie, et les autres sont hors course.
    if (left.length > 1) for (const entry of finale.entries) entry.lives = left.includes(entry) ? 1 : 0;
  }
  if (left.length === 1) finale.winnerId = left[0].playerId;
}

/** Quelqu'un est parti pendant la finale : il ne doit ni la bloquer, ni la gagner. */
export function settleFinaleAfterDeparture(state: GameState, now: number = Date.now()): void {
  const finale = state.finale;
  if (state.phase !== 'finale' || !finale || finale.entries.length === 0) return;
  if (finale.winnerId && !finale.entries.some(entry => entry.playerId === finale.winnerId)) finale.winnerId = null;
  let left = standing(finale);
  if (left.length === 0) {
    for (const entry of finale.entries) entry.lives = 1;
    left = finale.entries;
  }
  if (left.length === 1) {
    state.winnerId = left[0].playerId;
    state.phase = 'game_over';
    return;
  }
  settleFinaleRound(state, now);
}

export function shiftFinaleClock(finale: Finale | null | undefined, byMs: number): void {
  for (const entry of finale?.entries ?? []) if (entry.startedAt !== null) entry.startedAt += byMs;
}

/** Ce qu'un appareil a le droit de voir : sa question, et rien des réponses avant le verdict. */
export function finaleView(state: GameState, socketId: string, hostSocketId: string): Finale | null {
  const finale = state.finale;
  if (!finale) return null;
  if (finale.step !== 'question') return finale;
  const mine = finaleEntryFor(state, socketId, hostSocketId);
  return {
    ...finale,
    entries: finale.entries.map(entry => {
      const { question, choice, ...shown } = entry;
      if (entry.startedAt === null || finaleDeviceOf(state, entry.playerId, hostSocketId) !== socketId) return shown;
      // Sur un appareil partagé, la carte d'un voisin qui a déjà répondu reste cachée.
      if (entry !== mine && state.settings.isLocalMode) return shown;
      if (!question) return shown;
      const { correctAnswerIndex: _solution, explanation: _explanation, answer: _answer, ...card } = question;
      return { ...shown, choice, question: card as Question };
    }),
  };
}

/** Une finale relue du disque : ses joueurs doivent être ceux du salon. */
export function isUsableFinale(finale: unknown, playerIds: readonly string[]): finale is Finale {
  if (typeof finale !== 'object' || finale === null) return false;
  const { entries, step, round, seconds } = finale as Finale;
  return Array.isArray(entries)
    && entries.length > 0
    && ['intro', 'question', 'reveal'].includes(step)
    && Number.isInteger(round)
    && Number.isFinite(seconds)
    && entries.every(entry => playerIds.includes(entry?.playerId)
      && Number.isInteger(entry.lives)
      && (entry.startedAt === null || Number.isFinite(entry.startedAt))
      && (!entry.question || Array.isArray(entry.question.options)));
}
