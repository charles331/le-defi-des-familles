import assert from 'node:assert/strict';
import test from 'node:test';
import { THROW_TIPS_STORAGE_KEY, knowsThrow, rememberThrow } from '../src/utils/throwTips';

const withStorage = (storage: unknown, run: () => void) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  try {
    run();
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
};

const memory = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

test('un geste réussi ne s’explique plus, mais l’autre geste et les autres joueurs si', () => {
  withStorage(memory(), () => {
    assert.equal(knowsThrow('flip', 'Léa'), false);
    rememberThrow('flip', 'Léa');
    assert.equal(knowsThrow('flip', ' léa '), true);
    assert.equal(knowsThrow('swipe', 'Léa'), false);
    assert.equal(knowsThrow('flip', 'Tom'), false);
  });
});

test('un stockage refusé ou abîmé réexplique sans jamais casser le jeu', () => {
  withStorage({ getItem() { throw new Error('refusé'); }, setItem() { throw new Error('refusé'); } }, () => {
    rememberThrow('swipe', 'Léa');
    assert.equal(knowsThrow('swipe', 'Léa'), false);
  });
  withStorage(memory({ [THROW_TIPS_STORAGE_KEY]: '{"a":1}' }), () => assert.equal(knowsThrow('swipe', 'Léa'), false));
});
