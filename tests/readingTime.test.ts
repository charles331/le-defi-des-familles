import assert from 'node:assert/strict';
import test from 'node:test';
import { handOverAbsentReader } from '../src/server/absentPlayers';
import { togglePauseState } from '../src/server/gameEngine';
import { READING_TIME_MS, cardStartTime, finishReading } from '../src/server/readingTime';
import { createGameState, createPlayer, testSettings } from './fixtures';

const NOW = 1_000_000;
const table = (settings = {}) => createGameState({
  settings: { ...testSettings, isReaderMode: true, timerSeconds: 30, ...settings },
  players: ['tom', 'lea', 'zoe'].map(id => createPlayer(id)),
  activePlayerIndex: 0,
  readerId: 'zoe',
  phase: 'question',
});

test('le chrono attend la lecture, seulement quand quelqu’un lit', () => {
  assert.equal(cardStartTime(table(), NOW), NOW + READING_TIME_MS);
  assert.equal(cardStartTime(table({ isReaderMode: false }), NOW), NOW, 'carte affichée');
  assert.equal(cardStartTime(table({ isLocalMode: true }), NOW), NOW, 'un seul appareil : l’écran attend déjà');
  assert.equal(cardStartTime(table({ timerSeconds: 0 }), NOW), NOW, 'sans chrono, rien à attendre');
  assert.equal(cardStartTime({ ...table(), readerId: null }, NOW), NOW, 'personne pour lire');
});

test('seul le lecteur lance le chrono, une seule fois', () => {
  const state = table();
  state.questionStartTime = NOW + READING_TIME_MS;
  assert.equal(finishReading(state, 'tom', NOW), false);
  assert.equal(finishReading(state, 'lea', NOW), false);
  assert.equal(finishReading({ ...state, isPaused: true }, 'zoe', NOW), false);
  assert.equal(finishReading(state, 'zoe', NOW + 5000), true);
  assert.equal(state.questionStartTime, NOW + 5000);
  assert.equal(finishReading(state, 'zoe', NOW + 9000), false, 'un second appui ne rend pas de temps');
  assert.equal(finishReading({ ...state, questionStartTime: null }, 'zoe', NOW), false, 'la roue surprise d’abord');
});

test('une pause pendant la lecture ne la raccourcit pas', () => {
  const state = table();
  state.questionStartTime = NOW + READING_TIME_MS;
  togglePauseState(state, NOW + 1000);
  togglePauseState(state, NOW + 61_000);
  assert.equal(state.questionStartTime, NOW + READING_TIME_MS + 60_000);
});

test('un lecteur parti avant la fin laisse au suivant le temps de tout relire', () => {
  for (const [leftAt, expected] of [[NOW + 5000, NOW + 25_000 + READING_TIME_MS], [NOW + 21_000, NOW + READING_TIME_MS]]) {
    const state = table();
    state.questionStartTime = NOW + READING_TIME_MS;
    Object.assign(state.players[2], { isConnected: false, disconnectedAt: leftAt });
    assert.equal(handOverAbsentReader(state, leftAt + 20_000), true);
    assert.equal(state.readerId, 'lea');
    assert.equal(state.questionStartTime, expected);
  }
});
