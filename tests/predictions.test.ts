import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceTurn, resolveAnswer } from '../src/server/gameEngine';
import { createGameStateView } from '../src/server/gameStateView';
import { canPredict, placePrediction } from '../src/server/predictions';
import { transferSeatReferences } from '../src/server/seats';
import { reviseVerdict } from '../src/server/verdictRevision';
import { createGameState, createPlayer, testBoard, testQuestion, testSettings } from './fixtures';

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

test('un pari reste secret jusqu’au verdict, sauf pour son auteur', () => {
  const state = table();
  assert.equal(placePrediction(state, 'zoe', false), true);
  for (const viewer of ['tom', 'lea', 'papy', 'hote']) assert.deepEqual(seen(state, viewer), [{ playerId: 'zoe' }]);
  assert.deepEqual(seen(state, 'zoe'), [{ playerId: 'zoe', willKnow: false }]);
  resolveAnswer(state, settings, testBoard, -1);
  assert.deepEqual(seen(state, 'tom'), [{ playerId: 'zoe', willKnow: false }]);
});

test('on change d’avis sans parier deux fois, et le score n’en sait rien', () => {
  const state = table();
  placePrediction(state, 'zoe', false);
  placePrediction(state, 'zoe', true);
  assert.equal(placePrediction(state, 'zoe', true), false);
  assert.deepEqual(state.predictions?.bets, [{ playerId: 'zoe', willKnow: true }]);
  const plain = table();
  for (const played of [state, plain]) resolveAnswer(played, settings, testBoard, 1);
  assert.deepEqual(state.players, plain.players);
});

test('les paris ne débordent pas sur la carte suivante, mais une correction les retrouve', () => {
  const state = table();
  placePrediction(state, 'zoe', true);
  resolveAnswer(state, settings, testBoard, -1);
  advanceTurn(state);
  assert.equal(seen(state, 'papy'), undefined);
  reviseVerdict(state, settings, testBoard, true, Date.now());
  assert.equal(seen(state, 'papy')?.length, 1);
  state.phase = 'question';
  state.currentQuestion = { ...testQuestion, id: 'suivante' };
  assert.equal(seen(state, 'papy'), undefined);
  placePrediction(state, 'papy', false);
  assert.deepEqual(state.predictions?.bets.map(bet => bet.playerId), ['papy']);
});

test('le pari suit le joueur qui se reconnecte', () => {
  const state = table();
  placePrediction(state, 'zoe', true);
  transferSeatReferences(state, 'zoe', 'zoe2');
  assert.equal(state.predictions?.bets[0].playerId, 'zoe2');
});
