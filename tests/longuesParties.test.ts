import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTIONS_DATABASE } from '../src/data/questions';
import { handOverAbsentReader, skipAbsentActivePlayer } from '../src/server/absentPlayers';
import { togglePauseState } from '../src/server/gameEngine';
import { canPredict } from '../src/server/predictions';
import { pickQuestionForPlayer } from '../src/server/questionSelection';
import { transferSeatReferences } from '../src/server/seats';
import { CategoryId } from '../src/types';
import { createGameState, createPlayer, testSettings } from './fixtures';

/** Défauts trouvés en simulant des parties de plusieurs centaines de cartes. */

test('aucune carte ne revient tant que le niveau en garde de neuves', () => {
  const categories: CategoryId[] = ['histoire', 'geographie', 'cinema', 'sciences', 'art', 'sports'];
  for (const difficulty of ['ado', 'adulte'] as const) {
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const state = createGameState({
      settings: { ...testSettings, isReaderMode: true },
      players: [createPlayer('a'), createPlayer('b')],
      questionsPool: QUESTIONS_DATABASE,
      usedQuestionIds: [],
    });
    const served = Array.from({ length: 300 }, (_, i) => pickQuestionForPlayer(state, categories[i % 6], difficulty, random).id);
    assert.equal(new Set(served).size, served.length, difficulty);
  }
});

const paused = () => {
  const state = createGameState({
    settings: { ...testSettings, isReaderMode: true, timerSeconds: 30 },
    players: ['tom', 'lea', 'zoe'].map(id => createPlayer(id)),
    activePlayerIndex: 0, readerId: 'zoe', phase: 'question', questionStartTime: 1_000_000,
  });
  return state;
};

test('une pause fige aussi le délai d’un joueur absent', () => {
  const state = paused();
  Object.assign(state.players[0], { isConnected: false, disconnectedAt: 1_005_000 });
  togglePauseState(state, 1_006_000);
  Object.assign(state.players[2], { isConnected: false, disconnectedAt: 1_300_000 });
  togglePauseState(state, 1_606_000);
  assert.equal(state.players[0].disconnectedAt, 1_605_000, 'une seconde d’absence avant la pause, une après');
  assert.equal(state.players[2].disconnectedAt, 1_606_000, 'parti pendant la pause : le délai commence à la reprise');
  assert.equal(skipAbsentActivePlayer(state, 1_607_000), false);
  assert.equal(handOverAbsentReader(state, 1_607_000), false);
});

test('un lecteur remplacé ne parie pas : il a vu la solution', () => {
  const state = paused();
  state.currentQuestion = { ...QUESTIONS_DATABASE[0] };
  Object.assign(state.players[2], { isConnected: false, disconnectedAt: 1_000_000 });
  assert.equal(handOverAbsentReader(state, 1_030_000), true);
  transferSeatReferences(state, 'zoe', 'zoe2');
  Object.assign(state.players[2], { id: 'zoe2', isConnected: true });
  assert.equal(canPredict(state, 'zoe2'), false);
});

test('un doublon fusionné ne garde qu’un pari', () => {
  const state = paused();
  state.predictions = { questionId: 'q', bets: [{ playerId: 'lea', willKnow: true }, { playerId: 'doublon', willKnow: false }] };
  transferSeatReferences(state, 'lea', 'doublon');
  assert.deepEqual(state.predictions.bets, [{ playerId: 'doublon', willKnow: false }]);
});
