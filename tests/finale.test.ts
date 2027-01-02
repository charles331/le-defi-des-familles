import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_BOARD_CATEGORIES } from '../src/data/boards';
import {
  FINALE_GRACE_MS, FINALE_REVEAL_MS, FINALE_ROUNDS, answerFinale, continueFinale, finaleDueAt, finaleView, isUsableFinale,
  openFinaleCard, settleFinaleRound, startFinale,
} from '../src/server/finale';
import { advanceTurn, removePlayerFromGame, togglePauseState } from '../src/server/gameEngine';
import { transferSeatReferences } from '../src/server/seats';
import { createGameStateView } from '../src/server/gameStateView';
import { READER_RECONNECT_GRACE_MS } from '../src/server/turnRoles';
import { GameSettings, GameState } from '../src/types';
import { createGameState, createPlayer, testSettings } from './fixtures';

const HOST = 'a';
/** Les propositions sont mélangées au tirage : l'index juste se lit sur la carte. */
const right = (state: GameState, playerId: string) => (
  state.finale!.entries.find(entry => entry.playerId === playerId)!.question!.correctAnswerIndex
);
const wrong = (state: GameState, playerId: string) => (right(state, playerId) + 1) % 4;

/** Trois joueurs, dont le premier est au complet. */
function table(overrides: Partial<GameSettings> = {}, ids = ['a', 'b', 'c']): GameState {
  const state = createGameState({
    phase: 'evaluating',
    settings: { ...testSettings, boardType: 'cities', wedgesToWin: 4, timerSeconds: 30, ...overrides },
    players: ids.map((id, index) => createPlayer(id, index === 0)),
    boardCategories: DEFAULT_BOARD_CATEGORIES,
  });
  state.players[0].wedges = ['histoire', 'geographie', 'cinema', 'sciences'];
  return state;
}

let now = 0;
/** Fait répondre la table : une lettre majuscule a bon, une minuscule se trompe. */
function playRound(state: GameState, letters: string): void {
  now += FINALE_REVEAL_MS;
  assert.ok(continueFinale(state, now));
  for (const letter of letters) {
    const playerId = letter.toLowerCase();
    const optionIndex = letter === playerId ? wrong(state, playerId) : right(state, playerId);
    assert.ok(answerFinale(state, playerId, HOST, { round: state.finale!.round, playerId, optionIndex, isFinal: true }, now), letter);
  }
  assert.equal(state.finale!.step, 'reveal');
}
const lives = (state: GameState) => state.finale!.entries.map(entry => entry.lives);

test('le premier au complet lance la finale quand sa carte se referme, avec une vie de plus', () => {
  const state = table();
  advanceTurn(state);
  assert.equal(state.phase, 'finale');
  assert.equal(state.finale!.triggeredBy, 'a');
  assert.deepEqual(lives(state), [4, 3, 3]);
  assert.equal(state.answerUndo, null);
});

test('pas de finale sur les anciens plateaux, ni pour un joueur seul', () => {
  const wheel = table({ boardType: 'wheel' });
  assert.equal(startFinale(wheel), false);
  const solo = table({}, ['a']);
  startFinale(solo);
  assert.equal(solo.phase, 'game_over');
  assert.equal(solo.winnerId, 'a');
});

test('une erreur coûte une vie, et le dernier debout gagne', () => {
  const state = table();
  startFinale(state);
  playRound(state, 'Abc');
  playRound(state, 'Abc');
  assert.deepEqual(lives(state), [4, 1, 1]);
  playRound(state, 'Abc');
  assert.equal(state.finale!.winnerId, 'a');
  assert.equal(state.phase, 'finale', 'la table lit le verdict avant le podium');
  assert.ok(continueFinale(state, now + FINALE_REVEAL_MS));
  assert.equal(state.phase, 'game_over');
  assert.equal(state.winnerId, 'a');
});

test('après six questions, le plus de vies l’emporte', () => {
  const state = table();
  startFinale(state);
  for (let round = 1; round < FINALE_ROUNDS; round += 1) playRound(state, 'ABC');
  assert.equal(state.finale!.winnerId ?? null, null);
  playRound(state, 'ABC');
  assert.equal(state.finale!.winnerId, 'a');
});

test('à égalité après six questions, seuls les ex æquo continuent', () => {
  const state = table();
  startFinale(state);
  playRound(state, 'aBc');
  for (let round = 2; round <= FINALE_ROUNDS; round += 1) playRound(state, 'ABC');
  assert.deepEqual(lives(state), [1, 1, 0]);
  playRound(state, 'aB');
  assert.equal(state.finale!.winnerId, 'b');
});

test('les derniers qui tombent ensemble continuent', () => {
  const state = table({}, ['a', 'b']);
  startFinale(state);
  playRound(state, 'aB');
  for (let round = 0; round < 3; round += 1) playRound(state, 'ab');
  assert.deepEqual(lives(state), [1, 1]);
  assert.ok(state.finale!.entries.every(entry => entry.isSaved));
  assert.equal(state.finale!.winnerId ?? null, null);
});

test('à la fin du temps, la réponse touchée compte, et le silence coûte une vie', () => {
  const state = table();
  startFinale(state);
  assert.ok(continueFinale(state, 1000));
  assert.ok(answerFinale(state, 'b', HOST, { round: 1, playerId: 'b', optionIndex: right(state, 'b'), isFinal: false }, 2000));
  const due = finaleDueAt(state)!;
  assert.equal(due, 1000 + 30_000 + FINALE_GRACE_MS);
  assert.equal(settleFinaleRound(state, due - 1), false);
  assert.ok(settleFinaleRound(state, due));
  assert.deepEqual(lives(state), [3, 3, 2]);
});

test('on ne répond ni pour un autre, ni deux fois, ni hors délai, ni à la question d’avant', () => {
  const state = table();
  startFinale(state);
  continueFinale(state, 1000);
  const answer = { round: 1, playerId: 'b', optionIndex: right(state, 'b'), isFinal: true };
  assert.equal(answerFinale(state, 'c', HOST, answer, 1500), false);
  assert.equal(answerFinale(state, 'tablette', HOST, answer, 1500), false);
  assert.equal(answerFinale(state, 'b', HOST, { ...answer, round: 2 }, 1500), false);
  assert.equal(answerFinale(state, 'b', HOST, answer, 90_000), false);
  assert.ok(answerFinale(state, 'b', HOST, answer, 1500));
  assert.equal(answerFinale(state, 'b', HOST, { ...answer, optionIndex: wrong(state, 'b') }, 1600), false);
});

test('un double appui ne saute pas de verdict', () => {
  const state = table();
  startFinale(state);
  playRound(state, 'ABC');
  assert.equal(continueFinale(state, now + 10), false);
  assert.ok(continueFinale(state, now + FINALE_REVEAL_MS));
  assert.equal(continueFinale(state, now + FINALE_REVEAL_MS + 1), false);
});

test('personne ne reçoit la solution ni la question d’un autre avant le verdict', () => {
  const state = table({ isTabletMode: true });
  startFinale(state);
  continueFinale(state, 1000);
  answerFinale(state, 'b', HOST, { round: 1, playerId: 'b', optionIndex: right(state, 'b'), isFinal: false }, 1500);
  for (const viewer of ['a', 'b', 'c', 'tablette']) {
    const { finale } = createGameStateView(state, viewer, 'tablette', true, 1600);
    for (const entry of finale!.entries) {
      assert.equal(Boolean(entry.question), entry.playerId === viewer);
      assert.equal(entry.question?.correctAnswerIndex, undefined);
      assert.equal(entry.question?.explanation, undefined);
      assert.equal(entry.choice ?? null, entry.playerId === viewer && viewer === 'b' ? right(state, 'b') : null);
    }
  }
  settleFinaleRound(state, 99_000);
  assert.equal(finaleView(state, 'tablette', 'tablette')!.entries[2].question!.correctAnswerIndex, right(state, 'c'));
});

test('sur un seul appareil, chacun répond à son tour, avec son propre chrono', () => {
  const state = table({ isLocalMode: true }, ['a', 'local_b']);
  startFinale(state);
  continueFinale(state, 1000);
  assert.equal(finaleDueAt(state), null, 'rien ne court tant que personne n’a l’appareil');
  assert.equal(finaleView(state, HOST, HOST)!.entries[0].question, undefined);
  assert.ok(openFinaleCard(state, HOST, HOST, 5000));
  assert.ok(finaleView(state, HOST, HOST)!.entries[0].question);
  assert.ok(answerFinale(state, HOST, HOST, { round: 1, playerId: 'a', optionIndex: right(state, 'a'), isFinal: true }, 6000));
  assert.equal(finaleView(state, HOST, HOST)!.entries[0].question, undefined, 'le suivant ne voit pas la carte du précédent');
  assert.ok(openFinaleCard(state, HOST, HOST, 9000));
  assert.ok(answerFinale(state, HOST, HOST, { round: 1, playerId: 'local_b', optionIndex: wrong(state, 'local_b'), isFinal: true }, 9500));
  assert.deepEqual(lives(state), [4, 2]);
});

test('un téléphone coupé ne retient la table que quelques secondes', () => {
  const state = table();
  startFinale(state);
  continueFinale(state, 1000);
  for (const playerId of ['a', 'b']) answerFinale(state, playerId, HOST, { round: 1, playerId, optionIndex: right(state, playerId), isFinal: true }, 2000);
  Object.assign(state.players[2], { isConnected: false, disconnectedAt: 3000 });
  assert.equal(finaleDueAt(state), 3000 + READER_RECONNECT_GRACE_MS);
  transferSeatReferences(state, 'c', 'c2');
  Object.assign(state.players[2], { id: 'c2', isConnected: true, disconnectedAt: null });
  assert.ok(answerFinale(state, 'c2', HOST, { round: 1, playerId: 'c2', optionIndex: right(state, 'c2'), isFinal: true }, 4000));
  assert.deepEqual(lives(state), [4, 3, 3]);
});

test('un départ ne bloque pas la question, et le dernier qui reste gagne', () => {
  const state = table();
  startFinale(state);
  continueFinale(state, Date.now());
  for (const playerId of ['a', 'b']) answerFinale(state, playerId, HOST, { round: 1, playerId, optionIndex: right(state, playerId), isFinal: true }, Date.now());
  removePlayerFromGame(state, 'c');
  assert.equal(state.finale!.step, 'reveal');
  removePlayerFromGame(state, 'a');
  assert.equal(state.phase, 'game_over');
  assert.equal(state.winnerId, 'b');
});

test('la pause fige le chrono de chacun', () => {
  const state = table();
  startFinale(state);
  continueFinale(state, 1000);
  togglePauseState(state, 11_000);
  assert.equal(finaleDueAt(state), null);
  assert.equal(settleFinaleRound(state, 500_000), false);
  togglePauseState(state, 511_000);
  assert.equal(finaleDueAt(state), 1000 + 500_000 + 30_000 + FINALE_GRACE_MS);
});

test('une finale relue du disque ne nomme que des joueurs du salon', () => {
  const state = table();
  startFinale(state);
  const stored = JSON.parse(JSON.stringify(state.finale));
  assert.ok(isUsableFinale(stored, ['a', 'b', 'c']));
  assert.equal(isUsableFinale(stored, ['a', 'b']), false);
  assert.equal(isUsableFinale({ step: 'question' }, ['a']), false);
});
