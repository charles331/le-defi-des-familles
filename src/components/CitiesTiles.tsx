import React from 'react';
import { Gift, RefreshCw } from 'lucide-react';
import { AVATARS } from '../data/avatars';
import { CATEGORIES } from '../data/categories';
import { BoardTile, CategoryId, Player } from '../types';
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
 * catégories choisies pour la partie, et le thème que chaque ville a pris.
 */
export const CitiesTiles: React.FC<{
  tiles: BoardTile[];
  /** Côté d'une case, en unités du plateau. */
  side: number;
  themes: Record<number, CategoryId>;
  /** Les destinations possibles ; les autres cases s'effacent. */
  lit: number[] | null;
}> = ({ tiles, side, themes, lit }) => {
  const width = side * 0.84;
  const height = width * SQUASH;
  const icon = side * 0.5;
  return (
    <g>
      {tiles.map(tile => {
        if (tile.type === 'city') {
          const theme = themes[tile.id];
          const themeColor = theme && CATEGORIES[theme].color;
          const ThemeIcon = theme && CATEGORY_ICONS[theme];
          return (
            // Le thème fixé par le premier gagnant remplace l'étoile, qui dit « au choix ».
            themeColor && ThemeIcon && (
                <g key={`ville_${tile.id}`}>
                  <ellipse cx={tile.x} cy={tile.y} rx={side * 0.58} ry={side * 0.58 * SQUASH} fill={themeColor} stroke={CITY_COLOR} strokeWidth={side * 0.07} />
                  <g transform={`translate(${tile.x - side * 0.36} ${tile.y - side * 0.36 * SQUASH}) scale(1 ${SQUASH})`}>
                    <ThemeIcon width={side * 0.72} height={side * 0.72} color={readableInk(themeColor)} strokeWidth={2.6} />
                  </g>
                </g>
            )
          );
        }
        const { color, ink, Icon } = faceOf(tile);
        return (
          <g key={`case_${tile.id}`} opacity={lit && !lit.includes(tile.id) ? 0.5 : undefined}>
            {/* Multipliée, la couleur teinte la pierre sans en cacher le grain ni l'ombre. */}
            <ellipse
              cx={tile.x}
              cy={tile.y}
              rx={width / 2}
              ry={height / 2}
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

/**
 * La tête de chaque joueur qui a déjà gagné dans une ville, en couronne autour de l'étoile : un
 * fanion de couleur ne disait ni à qui il était, ni ce qu'il voulait dire. Dessinée à part des
 * cases, au-dessus de ce qui bouge dans les villes.
 */
export const CityWinners: React.FC<{ tiles: BoardTile[]; side: number; players: Player[] }> = ({ tiles, side, players }) => (
  <g>
    {tiles.filter(tile => tile.type === 'city').map(tile => {
      const winners = players.filter(player => player.wonCities?.includes(tile.id));
      return winners.map((player, index) => {
        const angle = ((index - (winners.length - 1) / 2) * 52 - 90) * (Math.PI / 180);
        const x = tile.x + Math.cos(angle) * side * 0.74;
        const y = tile.y + Math.sin(angle) * side * 0.74 * SQUASH;
        return (
          <g key={`gagnee_${tile.id}_${player.id}`}>
            <circle cx={x} cy={y} r={side * 0.27} fill={safeCssColor(player.color)} stroke="#FFFFFF" strokeWidth={side * 0.05} />
            <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={side * 0.34}>
              {AVATARS.find(avatar => avatar.id === player.avatarId)?.emoji || '🦁'}
            </text>
          </g>
        );
      });
    })}
  </g>
);
