import React, { useContext } from 'react';
import { Gift, RefreshCw, Star } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { BoardConfig, BoardTile, CategoryId } from '../types';
import { readableInk } from '../utils/motion';
import { CITY_COLOR } from './CitiesTiles';
import { CATEGORY_ICONS } from './categoryIcons';
import { PawnStyleContext } from './pawnStyle';

/**
 * Le dessin fixe des plateaux, partagé par la partie et par les images du menu
 * (`BoardPreview.tsx`) : une image à part aurait vieilli au premier changement de plateau.
 */

const SPECIAL_TILES = {
  // Ni bleu, ni glacier : ces teintes-là sont des catégories.
  reroll: { color: '#94A3B8', label: 'Re-lance', icon: RefreshCw },
  surprise: { color: '#EC4899', label: 'Surprise', icon: Gift },
  hub: { color: '#F59E0B', label: 'Centre', icon: Star }
} as const;

export function tileColor(tile: BoardTile): string {
  if (tile.type === 'reroll') return SPECIAL_TILES.reroll.color;
  if (tile.type === 'surprise') return SPECIAL_TILES.surprise.color;
  if (tile.type === 'hub') return SPECIAL_TILES.hub.color;
  if (tile.type === 'city') return CITY_COLOR;
  return tile.categoryId ? CATEGORIES[tile.categoryId].color : '#475569';
}

export function tileIconOf(tile: BoardTile) {
  if (tile.type === 'reroll') return SPECIAL_TILES.reroll.icon;
  if (tile.type === 'surprise') return SPECIAL_TILES.surprise.icon;
  if (tile.type === 'hub') return SPECIAL_TILES.hub.icon;
  return tile.categoryId ? CATEGORY_ICONS[tile.categoryId] : Star;
}

/** Vector glyph placed at the centre of a tile, with contrast-aware ink. */
const TileGlyph: React.FC<{ tile: BoardTile; size: number; ink: string }> = ({ tile, size, ink }) => {
  const Icon = tileIconOf(tile);
  return (
    <g transform={`translate(${-size / 2}, ${-size / 2})`}>
      <Icon size={size} color={ink} strokeWidth={2.3} />
    </g>
  );
};

/** Rounded polyline through a list of points, used for tracks and previews. */
export function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/** Les dégradés que le fond réclame : à poser dans les `defs` du dessin. */
export const BoardGradients: React.FC = () => (
  <>
    <radialGradient id="boardFelt" cx="48%" cy="38%" r="72%">
      <stop offset="0%" stopColor="#1B2A4A" />
      <stop offset="58%" stopColor="#101C33" />
      <stop offset="100%" stopColor="#060B16" />
    </radialGradient>

    <linearGradient id="hubGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#FDE68A" />
      <stop offset="48%" stopColor="#F59E0B" />
      <stop offset="100%" stopColor="#92400E" />
    </linearGradient>
  </>
);

/** Static artwork of the board: felt, sectors, rails and central medallion. */
export const BoardBackdrop: React.FC<{ config: BoardConfig; categories: CategoryId[] }> = ({ config, categories }) => {
  if (config.layout === 'grid') {
    const ordered = [...config.tiles].sort((a, b) => a.id - b.id);
    return (
      <g>
        <rect x="18" y="18" width="964" height="964" rx="72" fill="url(#boardFelt)" stroke="#1E293B" strokeWidth="6" />
        <rect x="46" y="46" width="908" height="908" rx="56" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.07" />
        <path
          d={smoothPath(ordered)}
          fill="none"
          stroke="#0B1220"
          strokeWidth="76"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={smoothPath(ordered)}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="72"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.06"
        />
      </g>
    );
  }

  return (
    <g>
      {/* Felt surface */}
      <circle cx="500" cy="500" r="492" fill="url(#boardFelt)" />
      <circle cx="500" cy="500" r="492" fill="none" stroke="#1E293B" strokeWidth="8" />
      <circle cx="500" cy="500" r="474" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.08" />

      {/* Six 60° category sectors: each branch of the wheel gets its own
          coloured region, which is what makes the board readable at a glance
          once it is scaled down to a phone screen. */}
      {categories.map((categoryId, index) => {
        const color = CATEGORIES[categoryId].color;
        const start = ((index * 60 - 30) - 90) * (Math.PI / 180);
        const end = ((index * 60 + 30) - 90) * (Math.PI / 180);
        const inner = 112;
        const outer = 470;
        const d = [
          `M ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
          `L ${500 + outer * Math.cos(start)} ${500 + outer * Math.sin(start)}`,
          `A ${outer} ${outer} 0 0 1 ${500 + outer * Math.cos(end)} ${500 + outer * Math.sin(end)}`,
          `L ${500 + inner * Math.cos(end)} ${500 + inner * Math.sin(end)}`,
          `A ${inner} ${inner} 0 0 0 ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
          'Z'
        ].join(' ');

        return (
          <g key={`sector_${categoryId}`}>
            <path d={d} fill={color} opacity={index % 2 === 0 ? 0.16 : 0.11} />
            <path
              d={`M ${500 + 466 * Math.cos(start)} ${500 + 466 * Math.sin(start)} A 466 466 0 0 1 ${
                500 + 466 * Math.cos(end)
              } ${500 + 466 * Math.sin(end)}`}
              fill="none"
              stroke={color}
              strokeWidth="14"
              strokeLinecap="butt"
              opacity="0.85"
            />
          </g>
        );
      })}

      {/* Spoke tracks */}
      {categories.map((_, index) => {
        const rad = (index * 60 - 90) * (Math.PI / 180);
        return (
          <line
            key={`spoke_track_${index}`}
            x1={500 + 105 * Math.cos(rad)}
            y1={500 + 105 * Math.sin(rad)}
            x2={500 + 384 * Math.cos(rad)}
            y2={500 + 384 * Math.sin(rad)}
            stroke="#0B1220"
            strokeWidth="72"
            strokeLinecap="round"
            opacity="0.92"
          />
        );
      })}

      {/* Outer ring track */}
      <circle cx="500" cy="500" r="380" fill="none" stroke="#0B1220" strokeWidth="76" opacity="0.92" />
      <circle cx="500" cy="500" r="418" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.12" />
      <circle cx="500" cy="500" r="342" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.12" />

      {/* Central hub: wedge ring + gold medallion */}
      <g>
        {categories.map((categoryId, index) => {
          const outer = 104;
          const inner = 62;
          const start = (index * 60 - 90) * (Math.PI / 180);
          const end = ((index + 1) * 60 - 90) * (Math.PI / 180);
          const d = [
            `M ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
            `L ${500 + outer * Math.cos(start)} ${500 + outer * Math.sin(start)}`,
            `A ${outer} ${outer} 0 0 1 ${500 + outer * Math.cos(end)} ${500 + outer * Math.sin(end)}`,
            `L ${500 + inner * Math.cos(end)} ${500 + inner * Math.sin(end)}`,
            `A ${inner} ${inner} 0 0 0 ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
            'Z'
          ].join(' ');
          return <path key={`hub_slice_${categoryId}`} d={d} fill={CATEGORIES[categoryId].color} opacity="0.95" />;
        })}
        <circle cx="500" cy="500" r="104" fill="none" stroke="#0B1220" strokeWidth="4" />
        <circle cx="500" cy="500" r="60" fill="url(#hubGold)" stroke="#0B1220" strokeWidth="4" />
        <circle cx="500" cy="500" r="48" fill="#0B1220" opacity="0.92" />
        <text x="500" y="494" textAnchor="middle" fontSize="26">
          🏆
        </text>
        <text x="500" y="520" textAnchor="middle" fill="#FDE047" fontSize="13" fontWeight="900" letterSpacing="1.5">
          CENTRE
        </text>
      </g>
    </g>
  );
};

/** Le socle d'une case camembert : un secteur doré, de la case au bord du plateau. */
function qgPadPath(tile: { x: number; y: number }): string {
  const angle = Math.atan2(tile.y - 500, tile.x - 500);
  const half = (8.6 * Math.PI) / 180;
  const at = (r: number, a: number) => `${500 + r * Math.cos(a)} ${500 + r * Math.sin(a)}`;
  return `M ${at(384, angle - half)} L ${at(466, angle - half)} A 466 466 0 0 1 ${at(466, angle + half)} L ${at(384, angle + half)} Z`;
}

/** Vers l'extérieur sur la roue, où la place est libre ; en coin sur la grille. */
function qgBadgeSpot(tile: { x: number; y: number }, radius: number, isGrid: boolean) {
  if (isGrid) return { x: tile.x + radius * 0.72, y: tile.y + radius * 0.72 };
  const angle = Math.atan2(tile.y - 500, tile.x - 500);
  return { x: 500 + 446 * Math.cos(angle), y: 500 + 446 * Math.sin(angle) };
}

/**
 * Ce que rapporte une case au bord doré. Avec le camembert, la part remplie du porte-camemberts ;
 * avec le « ? », une étoile : l'emblème à gagner est déjà dessiné, en grand, sur la case.
 */
export const PrizeBadge: React.FC<{ x: number; y: number; color: string }> = ({ x, y, color }) => {
  const { style } = useContext(PawnStyleContext);
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle r="22" fill="#050B18" stroke="#FFFFFF" strokeWidth="3" />
      {style === 'question' ? (
        <path d="M0 -15L4.4 -5.5L14.5 -4.6L6.9 2.2L9.2 12.2L0 6.9L-9.2 12.2L-6.9 2.2L-14.5 -4.6L-4.4 -5.5Z" fill="#FDE047" />
      ) : (
        <>
          <path d="M 0 0 L 0 -17 A 17 17 0 0 1 14.7 8.5 Z" fill={color} stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
          <path d="M 0 0 L 14.7 8.5 M 0 0 L -14.7 8.5 M 0 0 L -14.7 -8.5 M 0 0 L 0 17" stroke="#64748B" strokeWidth="2" />
        </>
      )}
    </g>
  );
};

/** Une case des plateaux à pastilles : sa couleur, son symbole, et son socle doré s'il y a un emblème. */
export const WheelTile: React.FC<{ tile: BoardTile; radius: number; isGrid: boolean }> = ({ tile, radius, isGrid }) => {
  const isCamembert = tile.type === 'camembert' || tile.isCamembert;
  const color = tileColor(tile);
  const ink = readableInk(color);
  return (
    <>
      <g>
        {/* Une case camembert se repère de loin : un socle doré plein qui
            rejoint le bord du plateau, et non plus un fin pointillé que
            rien ne distinguait d'un décor. Tout est fixe, pour ne pas
            redessiner le plateau sans cesse sur un téléphone. */}
        {isCamembert && !isGrid && (
          <path d={qgPadPath(tile)} fill="#FACC15" stroke="#050B18" strokeWidth="4" strokeLinejoin="round" />
        )}
        {isCamembert && <circle cx={tile.x} cy={tile.y} r={radius + 7} fill="#FACC15" stroke="#050B18" strokeWidth="3" />}

        <circle cx={tile.x} cy={tile.y} r={radius} fill={color} />
        {/* Bevel: light catches the top of every tile */}
        <circle
          cx={tile.x}
          cy={tile.y - radius * 0.16}
          r={radius * 0.82}
          fill="#FFFFFF"
          opacity="0.14"
        />
        <circle
          cx={tile.x}
          cy={tile.y}
          r={radius}
          fill="none"
          stroke="#050B18"
          strokeWidth={isCamembert ? 5 : 4}
        />
        <circle
          cx={tile.x}
          cy={tile.y}
          r={radius - 4}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          opacity="0.3"
        />
      </g>

      <g transform={`translate(${tile.x}, ${tile.y})`}>
        <TileGlyph tile={tile} size={radius * (isCamembert ? 1.05 : 1.15)} ink={ink} />
      </g>

      {isCamembert && (
        <PrizeBadge {...qgBadgeSpot(tile, radius, isGrid)} color={color} />
      )}
    </>
  );
};
