import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_BOARD_CATEGORIES, buildBoard, findTilePath } from '../src/data/boards';
import { currentCitiesTileId, placeCitiesTiles } from '../src/data/citiesBoard';
import { CITIES_ART } from '../src/data/citiesLayout';
import { jokerBlock, useLeapBonus } from '../src/server/bonuses';
import { advanceTurn, calculateMoves, cityChoices, resetGameForNewRound, resolveAnswer } from '../src/server/gameEngine';
import { reviveStoredPlayer } from '../src/server/inputValidation';
import { reviseVerdict } from '../src/server/verdictRevision';
import { GameState } from '../src/types';
import { createGameState, createPlayer, testQuestion, testSettings } from './fixtures';

const board = buildBoard('cities', DEFAULT_BOARD_CATEGORIES);
const cities = board.tiles.filter(tile => tile.type === 'city').map(tile => tile.id);
const tileById = (id: number) => board.tiles.find(tile => tile.id === id)!;
const settings = { ...testSettings, boardType: 'cities' as const, wedgesToWin: 6 };

/** Un joueur devant sa carte, dans la première ville. */
function inCity(overrides: Partial<GameState> = {}): GameState {
  const state = createGameState({ settings, boardCategories: DEFAULT_BOARD_CATEGORIES, cityCategory: 'sciences', ...overrides });
  state.players[0].currentTileId = cities[0];
  return state;
}

test('six villes, quatre cases par catégorie, et jamais deux pareilles côte à côte', () => {
  assert.equal(board.tiles.length, 34);
  assert.equal(cities.length, 6);
  for (const category of DEFAULT_BOARD_CATEGORIES) {
    assert.equal(board.tiles.filter(tile => tile.categoryId === category).length, 4, category);
  }
  for (const tile of board.tiles) {
    for (const next of tile.nextTileIds) {
      assert.ok(tileById(next).nextTileIds.includes(tile.id), 'les rues vont dans les deux sens');
      if (tile.categoryId) assert.notEqual(tileById(next).categoryId, tile.categoryId, `cases ${tile.id} et ${next}`);
    }
  }
});

test('chaque case a sa place dans les deux dessins, qui existent', () => {
  for (const view of ['portrait', 'paysage'] as const) {
    assert.ok(existsSync(`public${CITIES_ART.folder}/fond-${view}.webp`));
    const placed = placeCitiesTiles(board.tiles, view);
    assert.equal(new Set(placed.map(tile => `${tile.x},${tile.y}`)).size, 34);
    for (const item of CITIES_ART.views[view].moving) {
      assert.ok(existsSync(`public${CITIES_ART.folder}/${item.name}-${view}.webp`), item.name);
    }
  }
});

test('d’une ville à chaque voisine, toujours quatre cases', () => {
  for (const city of cities) {
    for (const first of tileById(city).nextTileIds) {
      let [previous, current, count] = [city, first, 0];
      while (tileById(current).type !== 'city') {
        count += 1;
        [previous, current] = [current, tileById(current).nextTileIds.find(id => id !== previous)!];
      }
      assert.equal(count, 4, `de ${city} à ${current}`);
    }
  }
});

test('une partie sauvegardée sur l’ancien tracé retombe sur une case qui existe', () => {
  for (let id = 0; id <= 36; id += 1) assert.ok(tileById(currentCitiesTileId(id)), `case ${id}`);
  assert.equal(currentCitiesTileId(35), 0, 'le port a changé de numéro');
  assert.equal(currentCitiesTileId(31), 31);
});

test('on n’entre dans une ville qu’au compte exact', () => {
  const [city] = cities;
  const beside = tileById(city).nextTileIds[0];
  assert.ok(calculateMoves(beside, 1, board).includes(city));
  for (const dice of [2, 3]) assert.ok(!calculateMoves(beside, dice, board).includes(city), `dé ${dice}`);
});

test('on part du port, et seul un cinq ouvre une ville dès le premier lancer', () => {
  assert.equal(tileById(0).type, 'city');
  for (let dice = 1; dice <= 6; dice += 1) {
    assert.equal(calculateMoves(0, dice, board).some(id => cities.includes(id)), dice === 5, `dé ${dice}`);
  }
});

test('le chemin dessiné compte autant de cases que le dé', () => {
  for (const start of board.tiles) {
    for (let dice = 1; dice <= 6; dice += 1) {
      for (const destination of calculateMoves(start.id, dice, board)) {
        if (destination === start.id) continue;
        assert.equal(findTilePath(board.tiles, start.id, destination, dice).length - 1, dice, `${start.id} → ${destination}`);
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

  // Revenu sur la même ville, au thème désormais fixé : une case ordinaire, qui fait rejouer.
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

test('le premier gagnant fixe le thème de la ville, et une autre ville ne peut plus le prendre', () => {
  const [first, second] = cities.map(tileById);
  const state = inCity();
  const other = state.players[1];
  assert.equal(cityChoices(state, first, other).length, 6, 'une ville libre laisse choisir');
  resolveAnswer(state, settings, board, 1);
  assert.deepEqual(cityChoices(state, first, other), ['sciences'], 'le thème s’impose aux autres');
  assert.deepEqual(cityChoices(state, first, state.players[0]), [], 'le gagnant l’a déjà');
  assert.ok(!cityChoices(state, second, other).includes('sciences'), 'un thème, une ville');

  assert.ok(reviseVerdict(state, settings, board, false, 1));
  assert.deepEqual(state.cityThemes, {}, 'un verdict corrigé rend la ville libre');
});

test('une erreur ne fixe aucun thème', () => {
  const state = inCity();
  resolveAnswer(state, settings, board, 0);
  assert.deepEqual(state.cityThemes ?? {}, {});
});

test('chacun peut toujours réunir ses six emblèmes, quel que soit l’ordre des gagnants', () => {
  for (let game = 0; game < 300; game += 1) {
    const state = inCity();
    // Le Joker donne parfois un emblème en chemin : il ne doit enfermer personne.
    state.players[1].wedges = [DEFAULT_BOARD_CATEGORIES[game % 6]];
    for (let turn = 0; state.players.some(player => player.wedges.length < 6); turn += 1) {
      assert.ok(turn < 50, 'un emblème est devenu introuvable');
      const player = state.players[turn % state.players.length];
      const open = cities.filter(id => cityChoices(state, tileById(id), player).length > 0);
      if (player.wedges.length === 6) continue;
      assert.ok(open.length > 0, `partie ${game} : plus aucune ville ouverte`);
      player.currentTileId = open[Math.floor(Math.random() * open.length)];
      const choices = cityChoices(state, tileById(player.currentTileId), player);
      state.activePlayerIndex = turn % state.players.length;
      state.phase = 'question';
      state.cityCategory = choices[Math.floor(Math.random() * choices.length)];
      state.currentQuestion = { ...testQuestion };
      resolveAnswer(state, settings, board, 1);
    }
  }
});

test('le Joker ne se dépense pas dans une ville, qui donne déjà son emblème', () => {
  const state = inCity();
  assert.equal(jokerBlock(state), 'wedge_tile');
  // Un emblème de cette ville déjà gagné : la carte redevient ordinaire, et le Joker y sert.
  state.cityThemes = { [cities[0]]: 'art' };
  state.players[0].wedges = ['art'];
  assert.equal(jokerBlock(state), null);
});

test('le Grand saut entre dans une ville au double du dé', () => {
  const state = createGameState({
    settings: { ...settings, enableBonuses: true }, phase: 'moving', diceValue: 2, possibleMoves: [],
  });
  state.players[0] = { ...createPlayer('host'), currentTileId: tileById(cities[0]).nextTileIds[0], bonuses: { big_leap: 1 } };
  assert.ok(useLeapBonus(state, board));
  assert.ok(state.possibleMoves.some(id => cities.includes(id)));
});

test('une nouvelle manche remet les villes à gagner, et une sauvegarde les garde', () => {
  const state = inCity();
  state.players[0].wonCities = [31, 32];
  const stored = reviveStoredPlayer({ ...state.players[0], wonCities: [31, 31, 'x', -2, 32] });
  assert.deepEqual(stored?.wonCities, [31, 32]);
  resetGameForNewRound(state);
  assert.deepEqual(state.players[0].wonCities, []);
});
