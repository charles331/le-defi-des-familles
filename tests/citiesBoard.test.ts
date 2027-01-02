import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_BOARD_CATEGORIES, buildBoard, findTilePath } from '../src/data/boards';
import { placeCitiesTiles } from '../src/data/citiesBoard';
import { CITIES_ART } from '../src/data/citiesLayout';
import { jokerBlock, useLeapBonus } from '../src/server/bonuses';
import { advanceTurn, calculateMoves, resetGameForNewRound, resolveAnswer } from '../src/server/gameEngine';
import { reviveStoredPlayer } from '../src/server/inputValidation';
import { reviseVerdict } from '../src/server/verdictRevision';
import { GameState } from '../src/types';
import { createGameState, createPlayer, testQuestion, testSettings } from './fixtures';

const board = buildBoard('cities', DEFAULT_BOARD_CATEGORIES);
const cities = board.tiles.filter(tile => tile.type === 'city').map(tile => tile.id);
const settings = { ...testSettings, boardType: 'cities' as const, wedgesToWin: 6 };

/** Un joueur devant sa carte, dans la première ville. */
function inCity(overrides: Partial<GameState> = {}): GameState {
  const state = createGameState({ settings, boardCategories: DEFAULT_BOARD_CATEGORIES, cityCategory: 'sciences', ...overrides });
  state.players[0].currentTileId = cities[0];
  return state;
}

test('six villes, quatre cases par catégorie, et jamais deux pareilles côte à côte', () => {
  assert.equal(board.tiles.length, 37);
  assert.equal(cities.length, 6);
  for (const category of DEFAULT_BOARD_CATEGORIES) {
    assert.equal(board.tiles.filter(tile => tile.categoryId === category).length, 4, category);
  }
  for (const tile of board.tiles) {
    for (const next of tile.nextTileIds) {
      assert.ok(board.tiles[next].nextTileIds.includes(tile.id), 'les rues vont dans les deux sens');
      if (tile.categoryId) assert.notEqual(board.tiles[next].categoryId, tile.categoryId, `cases ${tile.id} et ${next}`);
    }
  }
});

test('chaque case a sa place dans les deux dessins, qui existent', () => {
  for (const view of ['portrait', 'paysage'] as const) {
    assert.ok(existsSync(`public${CITIES_ART.folder}/fond-${view}.webp`));
    const placed = placeCitiesTiles(board.tiles, view);
    assert.equal(new Set(placed.map(tile => `${tile.x},${tile.y}`)).size, 37);
  }
});

test('on entre dans une ville dès que le dé suffit, et l’on s’y arrête', () => {
  const beside = board.tiles[cities[0]].nextTileIds[0];
  for (const dice of [1, 3, 6]) assert.ok(calculateMoves(beside, dice, board).includes(cities[0]));
  // Une fois gagnée, elle se traverse comme une case ordinaire.
  const moves = calculateMoves(beside, 2, board, [cities[0]]);
  assert.ok(!moves.includes(cities[0]));
  assert.ok(moves.includes(board.tiles[cities[0]].nextTileIds[1]));
});

test('le chemin dessiné ne traverse pas une ville pour en rejoindre une autre', () => {
  for (const start of board.tiles) {
    for (let dice = 1; dice <= 6; dice += 1) {
      for (const destination of calculateMoves(start.id, dice, board)) {
        const path = findTilePath(board.tiles, start.id, destination, dice);
        assert.ok(path.length - 1 <= dice, `${start.id} → ${destination}`);
        assert.ok(!path.slice(1, -1).some(id => cities.includes(id)), `${start.id} → ${destination}`);
      }
    }
  }
});

test('une bonne réponse dans une ville donne l’emblème choisi, et la ville une seule fois', () => {
  const state = inCity();
  const { earnedWedge, isWinner } = resolveAnswer(state, settings, board, 1);
  assert.equal(earnedWedge, 'sciences');
  assert.equal(isWinner, false);
  assert.deepEqual(state.players[0].wonCities, [cities[0]]);
  advanceTurn(state);
  assert.equal(state.activePlayerIndex, 1);
  assert.equal(state.cityCategory, null);

  // Revenu sur la même ville : une case ordinaire, qui fait rejouer.
  state.activePlayerIndex = 0;
  state.phase = 'question';
  state.currentQuestion = { ...testQuestion };
  assert.equal(resolveAnswer(state, settings, board, 1).earnedWedge, null);
});

test('une erreur dans une ville ne donne rien et passe la main', () => {
  const state = inCity();
  resolveAnswer(state, settings, board, 0);
  assert.deepEqual([state.players[0].wedges, state.players[0].wonCities ?? []], [[], []]);
  advanceTurn(state);
  assert.equal(state.activePlayerIndex, 1);
});

test('corriger un verdict rend la ville comme l’emblème, même une fois le tour passé', () => {
  const state = inCity();
  resolveAnswer(state, settings, board, 1);
  advanceTurn(state, 0);
  assert.ok(reviseVerdict(state, settings, board, false, 1));
  assert.deepEqual([state.players[0].wedges, state.players[0].wonCities], [[], []]);
  assert.ok(reviseVerdict(state, settings, board, true, 2));
  assert.deepEqual([state.players[0].wedges, state.players[0].wonCities], [['sciences'], [cities[0]]]);
});

test('le Joker ne se dépense pas dans une ville, qui donne déjà son emblème', () => {
  const state = inCity();
  assert.equal(jokerBlock(state), 'wedge_tile');
  state.players[0].wonCities = [cities[0]];
  assert.equal(jokerBlock(state), null);
});

test('le Grand saut entre aussi dans les villes sans compte exact', () => {
  const state = createGameState({
    settings: { ...settings, enableBonuses: true }, phase: 'moving', diceValue: 4, possibleMoves: [],
  });
  state.players[0] = { ...createPlayer('host'), currentTileId: 0, bonuses: { big_leap: 1 } };
  assert.ok(useLeapBonus(state, board));
  assert.ok(state.possibleMoves.some(id => cities.includes(id)));
});

test('une nouvelle manche retire les fanions, et une sauvegarde les garde', () => {
  const state = inCity();
  state.players[0].wonCities = [31, 32];
  const stored = reviveStoredPlayer({ ...state.players[0], wonCities: [31, 31, 'x', -2, 32] });
  assert.deepEqual(stored?.wonCities, [31, 32]);
  resetGameForNewRound(state);
  assert.deepEqual(state.players[0].wonCities, []);
});
