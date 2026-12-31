import assert from 'node:assert/strict';
import test from 'node:test';
import { transferSeatReferences } from '../src/server/seats';
import { advanceTurn, removePlayerFromGame, resolveAnswer, togglePauseState } from '../src/server/gameEngine';
import { createGameStateView } from '../src/server/gameStateView';
import { VERDICT_GRACE_MS, reviseVerdict, verdictRevisionFor } from '../src/server/verdictRevision';
import { createGameState, createPlayer, testBoard, testSettings } from './fixtures';

const settings = { ...testSettings, isReaderMode: true };
const NOW = 1_000_000;

function played(optionIndex: number) {
  const state = createGameState({
    settings,
    players: [createPlayer('tom'), createPlayer('lea')],
    activePlayerIndex: 0,
    readerId: 'lea',
  });
  resolveAnswer(state, settings, testBoard, optionIndex, NOW);
  return state;
}

test('un « raté » corrigé rend exactement ce qu’une bonne réponse aurait donné', () => {
  const corrected = played(-1);
  assert.equal(reviseVerdict(corrected, settings, testBoard, true, NOW), true);
  const direct = played(1);
  assert.deepEqual(corrected.players, direct.players);
  assert.equal(corrected.lastAnswerResult?.isCorrect, true);
  assert.equal(corrected.lastAnswerResult?.isRevised, true);
});

test('une bonne réponse annulée reprend le camembert et les points', () => {
  const state = played(1);
  assert.equal(state.players[0].wedges.length, 1);
  reviseVerdict(state, settings, testBoard, false, NOW);
  assert.deepEqual(state.players, played(-1).players);
  assert.equal(state.lastAnswerResult?.earnedWedge, null);
});

test('corriger deux fois ramène au point de départ, sans compter la carte en double', () => {
  const state = played(1);
  reviseVerdict(state, settings, testBoard, false, NOW);
  reviseVerdict(state, settings, testBoard, true, NOW);
  assert.deepEqual(state.players, played(1).players);
  assert.equal(reviseVerdict(state, settings, testBoard, true, NOW), false, 'même verdict : rien à faire');
});

test('la carte refermée, le lecteur garde quinze secondes et le tour revient', () => {
  const state = played(-1);
  advanceTurn(state, NOW);
  assert.equal(state.activePlayerIndex, 1);
  assert.equal(verdictRevisionFor(state, 'lea', 'x', NOW + 1000)?.remainingMs, VERDICT_GRACE_MS - 1000);
  assert.equal(verdictRevisionFor(state, 'lea', 'x', NOW + VERDICT_GRACE_MS), null);
  reviseVerdict(state, settings, testBoard, true, NOW + 1000);
  assert.equal(state.phase, 'evaluating');
  assert.equal(state.activePlayerIndex, 0);
  assert.equal(state.players[0].wedges.length, 1);
});

test('une victoire validée par erreur se reprend', () => {
  const winning = { ...settings, wedgesToWin: 0 };
  const hub = { ...testBoard, tiles: testBoard.tiles.map(tile => ({ ...tile, type: 'hub' as const })) };
  const state = createGameState({
    settings: winning,
    players: [createPlayer('tom'), createPlayer('lea')],
    readerId: 'lea',
  });
  resolveAnswer(state, winning, hub, 1, NOW);
  assert.equal(state.phase, 'game_over');
  assert.ok(verdictRevisionFor(state, 'lea', 'x', NOW));
  reviseVerdict(state, winning, hub, false, NOW);
  assert.equal(state.phase, 'evaluating');
  assert.equal(state.winnerId, null);
});

test('celui qui répond ne corrige pas, et rien ne fuit du recours', () => {
  const state = played(-1);
  assert.equal(verdictRevisionFor(state, 'tom', 'x', NOW), null);
  assert.ok(verdictRevisionFor(state, 'lea', 'x', NOW));
  const view = createGameStateView(state, 'tom', 'x', true, NOW);
  assert.equal('answerUndo' in view, false);
  assert.equal(view.verdictRevision, undefined);
  assert.equal(verdictRevisionFor({ ...state, settings: { ...settings, isReaderMode: false } }, 'lea', 'x', NOW), null);
});

test('un départ ou une carte passée referment le recours', () => {
  const left = played(-1);
  removePlayerFromGame(left, 'lea');
  assert.equal(left.answerUndo, null);

  const skipped = played(-1);
  advanceTurn(skipped, NOW);
  skipped.phase = 'question';
  advanceTurn(skipped, NOW);
  assert.equal(skipped.answerUndo, null);
});

test('la pause ne consomme pas le délai du lecteur', () => {
  const state = played(-1);
  advanceTurn(state, NOW);
  togglePauseState(state, NOW + 5000);
  assert.equal(verdictRevisionFor(state, 'lea', 'x', NOW + 60_000)?.remainingMs, VERDICT_GRACE_MS - 5000);
  togglePauseState(state, NOW + 60_000);
  assert.equal(verdictRevisionFor(state, 'lea', 'x', NOW + 60_000)?.remainingMs, VERDICT_GRACE_MS - 5000);
});

test('carte ouverte, la correction laisse le rôle au lecteur qui a pris le relais', () => {
  const state = played(-1);
  state.players.push(createPlayer('zoe'));
  state.readerId = 'zoe';
  reviseVerdict(state, settings, testBoard, true, NOW);
  assert.equal(state.readerId, 'zoe');
});

test('le Joker armé compte encore quand on corrige après une reconnexion', () => {
  const state = createGameState({
    settings,
    players: [{ ...createPlayer('tom'), currentTileId: -1 }, createPlayer('lea')],
    activePlayerIndex: 0,
    readerId: 'lea',
    activeQuestionBonus: { type: 'camembert_joker', playerId: 'tom', hiddenOptionIndexes: [] },
  });
  resolveAnswer(state, settings, testBoard, -1, NOW);
  state.players[0].id = 'tom2';
  transferSeatReferences(state, 'tom', 'tom2');
  reviseVerdict(state, settings, testBoard, true, NOW);
  assert.equal(state.players[0].wedges.length, 1);
});
