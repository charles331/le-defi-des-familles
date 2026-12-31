import assert from 'node:assert/strict';
import test from 'node:test';
import { toDeviceClock } from '../src/utils/serverClock';
import { createGameState } from './fixtures';

const SERVER = 1_000_000;

test('un téléphone en avance de quarante secondes décompte comme les autres', () => {
  const device = SERVER + 40_000;
  const state = toDeviceClock({ ...createGameState({ questionStartTime: SERVER - 7000 }), serverNow: SERVER }, device);
  assert.equal(device - state.questionStartTime!, 7000);
});

test('la latence d’un message ne déplace pas le départ du décompte', () => {
  const send = (serverNow: number, device: number) => toDeviceClock(
    { ...createGameState({ questionStartTime: SERVER }), serverNow }, device,
  ).questionStartTime;
  const first = send(SERVER, SERVER + 40_000);
  assert.equal(send(SERVER + 5000, SERVER + 45_300), first, '300 ms de latence en plus');
});

test('sans départ de décompte, rien n’est inventé', () => {
  const state = toDeviceClock({ ...createGameState({ questionStartTime: null }), serverNow: SERVER }, SERVER);
  assert.equal(state.questionStartTime, null);
});
