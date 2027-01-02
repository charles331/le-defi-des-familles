import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceTurn, resetGameForNewRound, resolveAnswer } from '../src/server/gameEngine';
import { createGameStateView } from '../src/server/gameStateView';
import { bestPredictors, canPredict, placePrediction } from '../src/server/predictions';
import { READING_TIME_MS, cardStartTime, finishReading } from '../src/server/readingTime';
import { transferSeatReferences } from '../src/server/seats';
import { reviseVerdict } from '../src/server/verdictRevision';
import { createGameState, createPlayer, testBoard, testQuestion, testSettings } from './fixtures';

/** Juste après le tirage : les paris sont ouverts. */
const NOW = 500;
const settings = { ...testSettings, isReaderMode: true };
const table = () => createGameState({
  settings,
  players: ['tom', 'lea', 'zoe', 'papy'].map(id => createPlayer(id)),
  activePlayerIndex: 0,
  readerId: 'lea',
  phase: 'question',
});
const seen = (state: ReturnType<typeof table>, viewer: string) => createGameStateView(state, viewer, 'hote').predictions?.bets;

test('seuls ceux qui regardent parient : ni le joueur, ni le lecteur, ni un inconnu', () => {
  const state = table();
  assert.deepEqual(['tom', 'lea', 'zoe', 'papy', 'inconnu'].map(id => canPredict(state, id)), [false, false, true, true, false]);
  assert.equal(canPredict({ ...state, isPaused: true }, 'zoe'), false);
  assert.equal(canPredict({ ...state, phase: 'evaluating' }, 'zoe'), false, 'plus de pari une fois la réponse connue');
  assert.equal(canPredict({ ...state, settings: testSettings, readerId: null }, 'lea'), true, 'sans lecteur, tous parient');
  assert.equal(canPredict({ ...state, settings: { ...settings, isLocalMode: true } }, 'zoe'), false);
});

test('à deux, le lecteur parie, et une seule fois ; jamais celui qui répond', () => {
  const duo = { ...table(), players: ['tom', 'lea'].map(id => createPlayer(id)) };
  assert.deepEqual(['tom', 'lea', 'inconnu'].map(id => canPredict(duo, id)), [false, true, false]);
  assert.equal(canPredict({ ...duo, settings: { ...settings, isLocalMode: true } }, 'lea'), false);
  assert.equal(placePrediction(duo, 'lea', true, NOW), true);
  assert.equal(placePrediction(duo, 'lea', false, NOW), false);
  assert.deepEqual(seen(duo, 'tom'), [{ playerId: 'lea' }], 'le joueur ne sait pas ce qu’elle a parié');
  resolveAnswer(duo, settings, testBoard, 1);
  assert.deepEqual(duo.players[1].predictionTally, { right: 1, total: 1 });
});

test('un pari reste secret jusqu’au verdict, sauf pour son auteur', () => {
  const state = table();
  assert.equal(placePrediction(state, 'zoe', false, NOW), true);
  for (const viewer of ['tom', 'lea', 'papy', 'hote']) assert.deepEqual(seen(state, viewer), [{ playerId: 'zoe' }]);
  assert.deepEqual(seen(state, 'zoe'), [{ playerId: 'zoe', willKnow: false }]);
  resolveAnswer(state, settings, testBoard, -1);
  assert.deepEqual(seen(state, 'tom'), [{ playerId: 'zoe', willKnow: false }]);
});

test('un pari posé ne se change plus, et le score n’en sait rien', () => {
  const state = table();
  placePrediction(state, 'zoe', true, NOW);
  assert.equal(placePrediction(state, 'zoe', false, NOW), false);
  assert.deepEqual(state.predictions?.bets, [{ playerId: 'zoe', willKnow: true }]);
  const plain = table();
  for (const played of [state, plain]) resolveAnswer(played, settings, testBoard, 1);
  assert.deepEqual(state.players.map(({ predictionTally, ...player }) => player), plain.players.map(({ predictionTally, ...player }) => player));
  assert.deepEqual(state.players[2].predictionTally, { right: 1, total: 1 });
});

test('les paris ne débordent pas sur la carte suivante, mais une correction les retrouve', () => {
  const state = table();
  placePrediction(state, 'zoe', true, NOW);
  resolveAnswer(state, settings, testBoard, -1);
  advanceTurn(state);
  assert.equal(seen(state, 'papy'), undefined);
  reviseVerdict(state, settings, testBoard, true, Date.now());
  assert.equal(seen(state, 'papy')?.length, 1);
  state.phase = 'question';
  state.currentQuestion = { ...testQuestion, id: 'suivante' };
  assert.equal(seen(state, 'papy'), undefined);
  placePrediction(state, 'papy', false, NOW);
  assert.deepEqual(state.predictions?.bets.map(bet => bet.playerId), ['papy']);
});

test('le pari suit le joueur qui se reconnecte', () => {
  const state = table();
  placePrediction(state, 'zoe', true, NOW);
  transferSeatReferences(state, 'zoe', 'zoe2');
  assert.equal(state.predictions?.bets[0].playerId, 'zoe2');
});

test('un verdict corrigé corrige aussi le bilan des pronostics', () => {
  const state = table();
  state.players[2].predictionTally = { right: 3, total: 4 };
  placePrediction(state, 'zoe', true, NOW);
  placePrediction(state, 'papy', false, NOW);
  resolveAnswer(state, settings, testBoard, -1);
  assert.deepEqual([state.players[2], state.players[3]].map(p => p.predictionTally), [{ right: 3, total: 5 }, { right: 1, total: 1 }]);
  reviseVerdict(state, settings, testBoard, true, Date.now());
  assert.deepEqual([state.players[2], state.players[3]].map(p => p.predictionTally), [{ right: 4, total: 5 }, { right: 0, total: 1 }]);
  resetGameForNewRound(state);
  assert.deepEqual(bestPredictors(state.players), []);
});

test('la mention finale va à qui a le plus souvent vu juste', () => {
  const players = [[3, 5], [4, 9], [4, 6], [0, 0]].map(([right, total], i) => ({ ...createPlayer(`j${i}`), predictionTally: { right, total } }));
  assert.deepEqual(bestPredictors(players).map(p => p.id), ['j2']);
  assert.deepEqual(bestPredictors([createPlayer('a')]), []);
});

test('les paris ferment avec la lecture, avant que le joueur ait répondu', () => {
  const read = { ...settings, timerSeconds: 30 };
  const draw = (overrides = {}) => {
    const state = { ...table(), settings: read, ...overrides };
    state.questionStartTime = cardStartTime(state, 1000);
    return state;
  };
  const end = 1000 + READING_TIME_MS;
  assert.equal(placePrediction(draw(), 'zoe', true, end - 1), true);
  assert.equal(placePrediction(draw(), 'zoe', true, end), false);
  const quick = draw();
  finishReading(quick, 'lea', 5000);
  assert.equal(placePrediction(quick, 'zoe', true, 5000), false, '« J’ai fini de lire » les ferme');
  // Sans lecteur, ou sans chrono : le même délai, compté du tirage.
  for (const open of [draw({ settings: { ...read, isReaderMode: false }, readerId: null }), draw({ settings: { ...read, timerSeconds: 0 } })]) {
    assert.equal(placePrediction(open, 'zoe', true, end - 1), true);
    assert.equal(placePrediction(open, 'papy', true, end), false);
  }
  assert.equal(placePrediction(draw(), 'zoe', true, 1000), true);
  assert.equal(placePrediction({ ...table(), questionStartTime: null }, 'zoe', true, 9e12), true, 'la roue Surprise tourne encore');
});
