import { GameSettings, Question } from '../types';
import { isCardReadAloud } from './turnRoles';

/**
 * Ce qu'une réponse reçue vaut vraiment, une fois les règles du tour appliquées.
 *
 * Deux trous relevés par l'audit de sécurité, que l'interface masquait sans les
 * fermer :
 *
 *  - une carte ouverte se juge par celui qui détient la réponse — le lecteur —
 *    avec « Réussi » (0) ou « Raté » (-1). Le serveur acceptait pourtant le 0 du
 *    joueur actif lui-même : il lui suffisait d'envoyer `{ optionIndex: 0 }`
 *    pour se valider sa propre carte. Le joueur actif ne peut plus que passer ;
 *  - le minuteur ne vivait que dans le navigateur : une réponse envoyée bien
 *    après la fin du temps était comptée.
 */

/**
 * Marge accordée au-delà du minuteur : le client soumet à l'échéance, en
 * secondes entières, et sa réponse doit encore traverser le réseau.
 */
export const ANSWER_GRACE_MS = 3000;

/**
 * Ce que vaut un temps écoulé : la réponse déjà touchée, même sans « Valider ».
 *
 * Le téléphone du joueur et celui du lecteur annoncent tous deux la fin du temps. Si
 * celui du lecteur, qui n'a rien touché, arrivait premier, une bonne réponse affichée
 * chez le joueur comptait « Raté ». Une carte ouverte n'est pas concernée : « -1 » y est
 * le jugement du lecteur.
 */
export function answerAtTimeout(
  question: Pick<Question, 'id' | 'format'>,
  pending: { questionId: string; optionIndex: number } | null | undefined,
  hiddenOptionIndexes: readonly number[] = [],
): number {
  if ((question.format ?? 'mcq') === 'open' || pending?.questionId !== question.id) return -1;
  return hiddenOptionIndexes.includes(pending.optionIndex) ? -1 : pending.optionIndex;
}

export interface AnswerContext {
  question: Pick<Question, 'format'>;
  optionIndex: number;
  /** L'appareil qui répond détient-il la solution (lecteur désigné) ? */
  isReader: boolean;
  settings: Pick<GameSettings, 'timerSeconds' | 'isLocalMode' | 'isReaderMode' | 'enableLiveCamera'>;
  /** Début du décompte, déjà décalé des pauses ; `null` tant que la roue tourne. */
  questionStartTime: number | null;
  now: number;
}

export type AnswerVerdict =
  | { accepted: true; optionIndex: number; late: boolean }
  | { accepted: false; reason: string };

export function judgeAnswer({
  question,
  optionIndex,
  isReader,
  settings,
  questionStartTime,
  now,
}: AnswerContext): AnswerVerdict {
  // Carte ouverte : « Réussi » n'appartient qu'au lecteur. Sans lecteur — il
  // s'est déconnecté en cours de carte —, le joueur actif garde « Passer ».
  if ((question.format ?? 'mcq') === 'open' && optionIndex !== -1 && !isReader) {
    return { accepted: false, reason: 'Seul le lecteur peut valider une carte ouverte.' };
  }

  // Le minuteur, appliqué par le serveur. Deux cas où il ne s'applique pas :
  // aucun minuteur (0), et le mode lecteur du pass & play, où le décompte
  // démarre sur l'appareil quand le lecteur se déclare prêt — le serveur n'en
  // connaît pas l'instant.
  const timerSeconds = settings.timerSeconds;
  const localCountdown = settings.isLocalMode === true && isCardReadAloud(settings);

  // Roue surprise : le décompte n'est lancé que par « start-question-timer ».
  // Accepter une réponse avant revenait à jouer sans échéance — il suffisait de
  // ne jamais envoyer cet événement. Seul « Passer » reste possible.
  if (optionIndex !== -1 && timerSeconds > 0 && questionStartTime === null && !localCountdown) {
    return { accepted: false, reason: 'Le minuteur de la carte n’a pas encore démarré.' };
  }

  if (
    optionIndex !== -1
    && timerSeconds > 0
    && questionStartTime !== null
    && !localCountdown
    && now > questionStartTime + timerSeconds * 1000 + ANSWER_GRACE_MS
  ) {
    // Comptée comme un temps écoulé, et non ignorée : ignorer laisserait la
    // table devant une carte que plus personne ne pourrait trancher.
    return { accepted: true, optionIndex: -1, late: true };
  }

  return { accepted: true, optionIndex, late: false };
}
