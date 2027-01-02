import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTIONS_DATABASE } from '../src/data/questions';
import { spinPredictionWheel } from '../src/server/bonuses';
import { advanceTurn, resetGameForNewRound, resolveAnswer } from '../src/server/gameEngine';
import { createGameStateView } from '../src/server/gameStateView';
import { reviveStoredPlayer } from '../src/server/inputValidation';
import { useOtherCardBonus } from '../src/server/otherCard';
import { hasJustWonSpin, placePrediction } from '../src/server/predictions';
import { READING_TIME_MS } from '../src/server/readingTime';
import { reviseVerdict } from '../src/server/verdictRevision';
import { GameState } from '../src/types';
import { createGameState, createPlayer, testBoard, testQuestion, testSettings } from './fixtures';

/** Juste après le tirage : les paris sont ouverts. */
const NOW = 500;
const settings = { ...testSettings, isReaderMode: true, enableBonuses: true, timerSeconds: 30 };
const table = (overrides: Partial<GameState> = {}) => createGameState({
  settings,
  players: ['tom', 'lea', 'zoe', 'papy'].map(id => createPlayer(id)),
  activePlayerIndex: 0,
  readerId: 'lea',
  phase: 'question',
  ...overrides,
});
const zoe = (state: GameState) => state.players[2];
let card = 0;
/** Zoé parie sur une carte de Tom, qui répond. */
const bet = (state: GameState, willKnow: boolean | null, isCorrect: boolean) => {
  Object.assign(state, { phase: 'question', activePlayerIndex: 0, readerId: 'lea', currentQuestion: { ...testQuestion, id: `c${card += 1}` } });
  if (willKnow !== null) placePrediction(state, 'zoe', willKnow, NOW);
  resolveAnswer(state, state.settings, testBoard, isCorrect ? testQuestion.correctAnswerIndex : -1);
};

test('cinq pronostics justes d’affilée donnent un tour de roue, une erreur remet à zéro', () => {
  const state = table();
  for (const correct of [true, false, true, true]) bet(state, correct, correct);
  assert.equal(zoe(state).predictionStreak, 4);
  bet(state, true, false);
  assert.deepEqual([zoe(state).predictionStreak, zoe(state).wheelSpins], [0, 0]);
  for (let i = 0; i < 4; i += 1) bet(state, true, true);
  bet(state, null, true);
  assert.equal(zoe(state).predictionStreak, 4, 'ne pas parier ne casse rien');
  bet(state, true, true);
  assert.deepEqual([zoe(state).predictionStreak, zoe(state).wheelSpins], [0, 1]);
  assert.equal(hasJustWonSpin(zoe(state), true, true), true);
  bet(state, true, true);
  assert.equal(hasJustWonSpin(zoe(state), true, true), false, 'la série suivante a commencé');
});

test('sans le mode bonus, aucune série', () => {
  const state = table({ settings: { ...settings, enableBonuses: false } });
  for (let i = 0; i < 6; i += 1) bet(state, true, true);
  assert.equal(zoe(state).predictionStreak, undefined);
  assert.equal(zoe(state).wheelSpins, undefined);
});

test('une correction du verdict rend la série, dans les deux sens', () => {
  const state = table();
  for (let i = 0; i < 5; i += 1) bet(state, true, true);
  reviseVerdict(state, settings, testBoard, false, 0);
  assert.deepEqual([zoe(state).predictionStreak, zoe(state).wheelSpins], [0, 0]);
  reviseVerdict(state, settings, testBoard, true, 0);
  assert.deepEqual([zoe(state).predictionStreak, zoe(state).wheelSpins], [0, 1]);
  assert.ok(createGameStateView(state, 'papy', 'hote').predictions?.bets.every(item => !('before' in item)));
});

test('la roue se lance à son tour, une fois, et s’efface avec le tour', () => {
  const state = table();
  for (let i = 0; i < 5; i += 1) bet(state, true, true);
  assert.equal(spinPredictionWheel(state, 0), false, 'pas pendant une carte');
  advanceTurn(state);
  assert.equal(spinPredictionWheel(state, 0), false, 'pas au tour d’un autre');
  state.activePlayerIndex = 2;
  assert.ok(state.answerUndo);
  assert.equal(spinPredictionWheel(state, 7, () => 0.7), true);
  assert.deepEqual(state.predictionWheel, { slot: 4, startedAt: 7, awarded: 'other_card' });
  assert.equal(zoe(state).bonuses?.other_card, 1);
  assert.equal(state.answerUndo, null, 'un tour de roue joué ne se reprend plus');
  assert.equal(spinPredictionWheel(state, 8), false);
  advanceTurn(state);
  assert.equal(state.predictionWheel, null);
  resetGameForNewRound(state);
  assert.equal(zoe(state).wheelSpins, undefined);
});

test('la série et le nouveau bonus survivent à un redémarrage, pas une valeur absurde', () => {
  const stored = { ...createPlayer('zoe'), predictionStreak: 4, wheelSpins: 1, bonuses: { other_card: 2 } };
  const revived = reviveStoredPlayer(stored);
  assert.deepEqual([revived?.predictionStreak, revived?.wheelSpins, revived?.bonuses?.other_card], [4, 1, 2]);
  assert.equal(reviveStoredPlayer({ ...stored, wheelSpins: -3 })?.wheelSpins, undefined);
  assert.equal(reviveStoredPlayer({ ...stored, wheelSpins: 'beaucoup' })?.wheelSpins, undefined);
});

test('« Autre carte » change la question, même catégorie et même niveau, avec un vrai départ', () => {
  for (const format of ['mcq', 'boolean', 'open'] as const) {
    const question = QUESTIONS_DATABASE.find(item => (item.format ?? 'mcq') === format && item.difficulty === 'adulte')!;
    const state = table({ questionsPool: QUESTIONS_DATABASE, usedQuestionIds: [question.id], currentQuestion: question, questionStartTime: 1000 });
    Object.assign(state.players[0], { difficulty: 'adulte', bonuses: { other_card: 1 } });
    placePrediction(state, 'zoe', true, NOW);
    state.pendingAnswer = { questionId: question.id, optionIndex: 1 };
    assert.equal(useOtherCardBonus(state, 5000), true, format);
    assert.notEqual(state.currentQuestion?.id, question.id);
    assert.equal(state.currentQuestion?.categoryId, question.categoryId);
    assert.equal(state.currentQuestion?.difficulty, 'adulte');
    assert.equal(state.questionStartTime, 5000 + READING_TIME_MS);
    assert.equal(state.predictions, null);
    assert.equal(state.pendingAnswer, null);
    assert.equal(state.players[0].bonuses?.other_card, 0);
    assert.equal(createGameStateView(state, 'tom', 'hote').currentQuestion?.correctAnswerIndex, undefined);
    state.players[0].bonuses = { other_card: 1 };
    assert.equal(useOtherCardBonus(state, 6000), false, 'un seul bonus par carte');
  }
});

test('« Autre carte » se refuse hors temps, en pause, avant la roue ou sans jeton', () => {
  const ready = (overrides: Partial<GameState> = {}) => {
    const state = table({ questionsPool: QUESTIONS_DATABASE, questionStartTime: 1000, ...overrides });
    state.players[0].bonuses = { other_card: 1 };
    return state;
  };
  assert.equal(useOtherCardBonus(ready(), 31_000), false, 'temps écoulé');
  assert.equal(useOtherCardBonus(ready({ isPaused: true }), 2000), false);
  assert.equal(useOtherCardBonus(ready({ questionStartTime: null }), 2000), false, 'la roue tourne encore');
  assert.equal(useOtherCardBonus(ready({ phase: 'evaluating' }), 2000), false);
  assert.equal(useOtherCardBonus(ready({ settings: { ...settings, enableBonuses: false } }), 2000), false);
  assert.equal(useOtherCardBonus(table({ questionStartTime: 1000 }), 2000), false, 'rien en poche');
});
