import { BoardTile, CategoryId } from '../types';
import { CITIES_ART } from './citiesLayout';

/**
 * Le plateau des six villes (ADR 0019) : une ville à chaque coin, deux au milieu des longs
 * côtés, des rues entre elles. On y gagne un emblème par ville, et la partie finit sur la
 * Dernière Manche — plus de centre à rejoindre.
 *
 * Le même plateau se joue debout sur un téléphone et couché sur une tablette. Seul le dessin
 * change : numéros de case et voisinages sont communs, donc le serveur n'en sait rien.
 */
export type CitiesView = keyof typeof CITIES_ART.views;
type Spot = keyof (typeof CITIES_ART.views)['portrait']['spots'];

const PATHS: Spot[][] = [
  ['A', 'h0', 'h1', 'h2', 'M', 'h3', 'h4', 'h5', 'B'],
  ['C', 'b0', 'b1', 'b2', 'N', 'b3', 'b4', 'b5', 'D'],
  ['A', 'g0', 'g1', 'g2', 'C'],
  ['B', 'd0', 'd1', 'd2', 'D'],
  ['g1', 'm0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'd1'],
  ['h1', 'x1', 'm1', 'y1', 'b1'],
  ['h4', 'x2', 'm7', 'y2', 'b4'],
];

/**
 * La case du milieu porte le numéro 0 : c'est de là que tout pion démarre. Aucune rue n'y monte
 * vers les villes voisines : un seul dé suffisait à y entrer.
 */
const ORDER: Spot[] = [
  'm4', 'm0', 'm1', 'm2', 'm3', 'm5', 'm6', 'm7', 'm8',
  'h0', 'h1', 'h2', 'h3', 'h4', 'h5', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5',
  'g0', 'g1', 'g2', 'd0', 'd1', 'd2', 'x1', 'y1', 'x2', 'y2',
  'A', 'M', 'B', 'C', 'N', 'D',
];

const REROLLS: Spot[] = ['m4', 'h5', 'b0'];
const SURPRISES: Spot[] = ['g1', 'd1', 'h1', 'b4'];
const CITIES: Spot[] = ['A', 'M', 'B', 'C', 'N', 'D'];

/** Le rang de la catégorie de chaque case : quatre cases chacune, jamais deux pareilles côte à côte. */
const CATEGORY_RANK: Partial<Record<Spot, number>> = {
  g0: 0, h0: 1, h2: 2, g2: 3, b1: 4, b2: 5,
  m0: 1, x1: 5, m1: 0, y1: 2, m2: 3, m3: 4,
  m5: 1, m6: 5, m7: 2, x2: 4, y2: 0, m8: 3,
  h3: 0, h4: 3, d0: 5, b3: 1, b5: 2, d2: 4,
};

export function generateCitiesBoard(categories: CategoryId[]): BoardTile[] {
  const idOf = (spot: Spot) => ORDER.indexOf(spot);
  const neighbours = new Map<Spot, Set<number>>(ORDER.map(spot => [spot, new Set<number>()]));
  for (const path of PATHS) {
    path.slice(1).forEach((spot, index) => {
      neighbours.get(path[index])!.add(idOf(spot));
      neighbours.get(spot)!.add(idOf(path[index]));
    });
  }

  const tiles = ORDER.map((spot, id): BoardTile => {
    const base = { id, x: 0, y: 0, nextTileIds: [...neighbours.get(spot)!] };
    if (CITIES.includes(spot)) return { ...base, type: 'city', label: 'Ville' };
    if (REROLLS.includes(spot)) return { ...base, type: 'reroll', label: 'RELANCER' };
    if (SURPRISES.includes(spot)) return { ...base, type: 'surprise', label: 'SURPRISE' };
    const categoryId = categories[CATEGORY_RANK[spot]!];
    return { ...base, type: 'category', categoryId, label: categoryId.toUpperCase() };
  });
  return placeCitiesTiles(tiles, 'portrait');
}

/**
 * Pose les cases là où ce dessin les montre. Mille unités font la **largeur** du dessin, en x
 * comme en y : la hauteur vaut donc `1000 / ratio`.
 */
export function placeCitiesTiles(tiles: BoardTile[], view: CitiesView): BoardTile[] {
  const { ratio, spots } = CITIES_ART.views[view];
  return tiles.map(tile => {
    const [x, y] = spots[ORDER[tile.id]];
    return { ...tile, x: Math.round(x * 1000), y: Math.round((y * 1000) / ratio) };
  });
}
