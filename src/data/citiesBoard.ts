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

/** Sept routes, quatre cases chacune : d'une ville à sa voisine, le trajet est toujours le même. */
const PATHS: Spot[][] = [
  ['A', 'h0', 'h1', 'h2', 'h3', 'M'],
  ['M', 'h4', 'h5', 'h6', 'h7', 'B'],
  ['C', 'b0', 'b1', 'b2', 'b3', 'N'],
  ['N', 'b4', 'b5', 'b6', 'b7', 'D'],
  ['A', 'g0', 'g1', 'g2', 'g3', 'C'],
  ['B', 'd0', 'd1', 'd2', 'd3', 'D'],
  ['M', 'm0', 'm1', 'm2', 'm3', 'N'],
];

/**
 * Les numéros des cases. Le port porte le 0, d'où tout pion démarre : plus aucune case n'est au
 * milieu. Les autres villes gardent celui qu'elles avaient sur le premier tracé, où des parties
 * sont en cours : d'où les numéros sautés.
 */
const TILE_IDS: [number, Spot][] = [
  [0, 'N'],
  ...PATHS.flatMap(path => path.slice(1, -1)).map((spot, index): [number, Spot] => [index + 1, spot]),
  [31, 'A'], [32, 'M'], [33, 'B'], [34, 'C'], [36, 'D'],
];
const FORMER_PORT_ID = 35;
const SPOT_OF = new Map(TILE_IDS);
const ID_OF = new Map(TILE_IDS.map(([id, spot]) => [spot, id]));

const REROLLS: Spot[] = ['b5'];
const SURPRISES: Spot[] = ['g1', 'd2', 'm1'];
const CITIES: Spot[] = ['A', 'M', 'B', 'C', 'N', 'D'];

/** Le rang de la catégorie de chaque case : quatre cases chacune, toutes différentes sur une route et autour d'une ville. */
const CATEGORY_RANK: Partial<Record<Spot, number>> = {
  h0: 0, h1: 1, h2: 4, h3: 2, h4: 4, h5: 3, h6: 1, h7: 0,
  b0: 5, b1: 0, b2: 1, b3: 3, b4: 1, b6: 3, b7: 0,
  g0: 2, g2: 5, g3: 3, d0: 5, d1: 2, d3: 4,
  m0: 5, m2: 4, m3: 2,
};

/** Un numéro de case relu d'une sauvegarde du premier tracé, ramené sur celui-ci. */
export function currentCitiesTileId(id: number): number {
  return id === FORMER_PORT_ID || !SPOT_OF.has(id) ? 0 : id;
}

export function isCitiesCity(id: number): boolean {
  return CITIES.includes(SPOT_OF.get(id) as Spot);
}

export function generateCitiesBoard(categories: CategoryId[]): BoardTile[] {
  const neighbours = new Map<Spot, Set<number>>(TILE_IDS.map(([, spot]) => [spot, new Set<number>()]));
  for (const path of PATHS) {
    path.slice(1).forEach((spot, index) => {
      neighbours.get(path[index])!.add(ID_OF.get(spot)!);
      neighbours.get(spot)!.add(ID_OF.get(path[index])!);
    });
  }

  const tiles = TILE_IDS.map(([id, spot]): BoardTile => {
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
    const [x, y] = spots[SPOT_OF.get(tile.id)!];
    return { ...tile, x: Math.round(x * 1000), y: Math.round((y * 1000) / ratio) };
  });
}
