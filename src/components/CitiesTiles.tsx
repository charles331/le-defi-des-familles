import React from 'react';
import { Gift, RefreshCw } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { BoardTile, Player } from '../types';
import { readableInk, safeCssColor } from '../utils/motion';
import { CATEGORY_ICONS } from './categoryIcons';

export const CITY_COLOR = '#E8B023';
/** Le plateau est vu de biais : une case carrée y paraît plus large que haute. */
const SQUASH = 0.82;

function faceOf(tile: BoardTile) {
  if (tile.type === 'reroll') return { color: '#DFE7F2', ink: '#33415C', Icon: RefreshCw };
  if (tile.type === 'surprise') return { color: '#EC4899', ink: '#FFFFFF', Icon: Gift };
  const color = CATEGORIES[tile.categoryId!].color;
  return { color, ink: readableInk(color), Icon: CATEGORY_ICONS[tile.categoryId!] };
}

/**
 * Ce que le dessin du plateau ne peut pas porter : la couleur des cases, qui dépend des six
 * catégories choisies pour la partie, et les fanions, qui s'y plantent en jouant.
 */
export const CitiesTiles: React.FC<{
  tiles: BoardTile[];
  /** Côté d'une case, en unités du plateau. */
  side: number;
  players: Player[];
  /** Les destinations possibles ; les autres cases s'effacent. */
  lit: number[] | null;
}> = ({ tiles, side, players, lit }) => {
  const width = side * 0.83;
  const height = width * SQUASH;
  const icon = side * 0.5;
  return (
    <g>
      {tiles.map(tile => {
        if (tile.type === 'city') {
          const flags = players.filter(player => player.wonCities?.includes(tile.id));
          return flags.map((player, index) => {
            const x = tile.x + (index - (flags.length - 1) / 2) * side * (flags.length > 4 ? 0.3 : 0.42);
            const y = tile.y - side * 0.22;
            return (
              <g key={`fanion_${tile.id}_${player.id}`}>
                <path d={`M${x} ${y}V${y - side * 0.56}`} stroke="#F8FAFC" strokeWidth={side * 0.05} strokeLinecap="round" />
                <path
                  d={`M${x} ${y - side * 0.56}l${side * 0.42} ${side * 0.15}l${-side * 0.42} ${side * 0.15}Z`}
                  fill={safeCssColor(player.color)}
                  stroke="#0B1220"
                  strokeWidth={side * 0.03}
                  strokeLinejoin="round"
                />
              </g>
            );
          });
        }
        const { color, ink, Icon } = faceOf(tile);
        return (
          <g key={`case_${tile.id}`} opacity={lit && !lit.includes(tile.id) ? 0.5 : undefined}>
            {/* Multipliée, la couleur teinte la pierre sans en cacher le grain ni l'ombre. */}
            <rect
              x={tile.x - width / 2}
              y={tile.y - height / 2}
              width={width}
              height={height}
              rx={side * 0.07}
              fill={color}
              style={{ mixBlendMode: 'multiply' }}
            />
            {[
              { dy: side * 0.018, stroke: ink === '#FFFFFF' ? '#0B1220' : '#FFFFFF', opacity: 0.35 },
              { dy: 0, stroke: ink, opacity: 1 },
            ].map(layer => (
              <g
                key={layer.dy}
                opacity={layer.opacity}
                transform={`translate(${tile.x - icon / 2} ${tile.y - (icon * SQUASH) / 2 + layer.dy}) scale(1 ${SQUASH})`}
              >
                <Icon size={icon} color={layer.stroke} strokeWidth={2.4} />
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
};
