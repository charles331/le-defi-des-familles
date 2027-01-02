import assert from 'node:assert/strict';
import test from 'node:test';
import { friendHelpText } from '../src/components/FriendHelp';
import { giveAdvice, possibleHelpers, useHelpFriendBonus } from '../src/server/friendHelp';
import { placePrediction } from '../src/server/predictions';
import { transferSeatReferences } from '../src/server/seats';
import { GameState } from '../src/types';
import { createGameState, createPlayer, testQuestion, testSettings } from './fixtures';

/** Léa joue, Tom lit, Zoé et Papy regardent. */
function table(overrides: Partial<GameState> = {}): GameState {
  const state = createGameState({
    players: ['lea', 'zoe', 'papy', 'tom'].map(id => createPlayer(id)),
    readerId: 'tom',
    settings: { ...testSettings, isReaderMode: true, enableBonuses: true },
    questionStartTime: 1000,
    ...overrides,
  });
  state.players[0].bonuses = { help_friend: 1 };
  return state;
}

test('l’ami conseille, le joueur garde la main et le chrono repart', () => {
  const state = table();
  assert.equal(useHelpFriendBonus(state, 'zoe', 9000), true);
  assert.equal(state.players[0].bonuses?.help_friend, 0);
  assert.equal(state.questionStartTime, 9000);
  assert.equal(giveAdvice(state, 'papy', 2), false, 'un autre ne conseille pas');
  assert.equal(giveAdvice(state, 'zoe', 2), true);
  assert.equal(giveAdvice(state, 'zoe', 2), false, 'rien ne bouge');
  assert.equal(giveAdvice(state, 'zoe', 0), true, 'on change d’avis');
  for (const absurd of [-1, 4, 1.5, '1', null, undefined]) assert.equal(giveAdvice(state, 'zoe', absurd), false);
  assert.equal(state.activeQuestionBonus?.advice, 0);
  assert.equal(state.pendingAnswer ?? null, null, 'un conseil n’est pas une réponse');
});

test('on n’appelle ni soi-même, ni celui qui a vu la solution, ni un absent', () => {
  const state = table({ formerReaderIds: ['papy'] });
  assert.deepEqual(possibleHelpers(state).map(player => player.id), ['zoe']);
  for (const id of ['lea', 'tom', 'papy', 'inconnu', null, {}]) assert.equal(useHelpFriendBonus(state, id, 2000), false);
  state.players[1].isConnected = false;
  assert.equal(useHelpFriendBonus(state, 'zoe', 2000), false);
  assert.equal(state.players[0].bonuses?.help_friend, 1, 'un refus ne coûte rien');
});

test('l’ami devenu lecteur ne conseille plus', () => {
  const state = table();
  useHelpFriendBonus(state, 'zoe', 2000);
  state.readerId = 'zoe';
  assert.equal(giveAdvice(state, 'zoe', 1), false);
});

test('l’appel reprend le pari de l’ami et ne rouvre pas les autres', () => {
  const state = table({ questionStartTime: 20_000 });
  placePrediction(state, 'zoe', false, 1000);
  placePrediction(state, 'papy', true, 1000);
  assert.equal(useHelpFriendBonus(state, 'zoe', 5000), true);
  assert.equal(state.questionStartTime, 20_000, 'la lecture continue');
  assert.deepEqual(state.predictions?.bets.map(bet => bet.playerId), ['papy']);
  assert.equal(placePrediction(state, 'zoe', true, 5001), false);
});

test('l’aide se refuse hors temps, en pause, avant la roue, ou après un autre bonus', () => {
  assert.equal(useHelpFriendBonus(table(), 'zoe', 31_000), false, 'temps écoulé');
  assert.equal(useHelpFriendBonus(table({ isPaused: true }), 'zoe', 2000), false);
  assert.equal(useHelpFriendBonus(table({ questionStartTime: null }), 'zoe', 2000), false);
  const armed = table({ activeQuestionBonus: { type: 'fifty_fifty', playerId: 'lea', hiddenOptionIndexes: [0, 2] } });
  assert.equal(useHelpFriendBonus(armed, 'zoe', 2000), false);
});

test('une carte ouverte se conseille à voix haute, et une coupure ne perd pas l’ami', () => {
  const state = table({ currentQuestion: { ...testQuestion, format: 'open', options: [], answer: 'B' } });
  useHelpFriendBonus(state, 'zoe', 2000);
  assert.equal(giveAdvice(state, 'zoe', 0), false);
  transferSeatReferences(state, 'zoe', 'zoe-2');
  assert.equal(state.activeQuestionBonus?.helperId, 'zoe-2');
});

test('la phrase ne révèle pas une option masquée', () => {
  const state = table();
  useHelpFriendBonus(state, 'zoe', 2000);
  giveAdvice(state, 'zoe', 1);
  const question = { ...testQuestion, options: ['Rome', 'Paris', 'Oslo', 'Madrid'] };
  const text = (hidesOption: boolean) => friendHelpText(state.activeQuestionBonus!, question, state.players, { hidesOption });
  assert.match(text(false), /Paris/);
  assert.doesNotMatch(text(true), /Paris/);
});
