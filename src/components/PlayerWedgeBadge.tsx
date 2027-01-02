import React, { useContext } from 'react';
import { CategoryId } from '../types';
import { CATEGORIES } from '../data/categories';
import { readableInk, withAlpha } from '../utils/motion';
import { CATEGORY_ICONS } from './categoryIcons';
import { PawnStyleContext } from './pawnStyle';

interface PlayerWedgeBadgeProps {
  wedges: CategoryId[];
  size?: number;
  showLabels?: boolean;
  /**
   * Les six catégories du plateau, dans l'ordre. Comme le porte-camemberts du pion,
   * ce badge dessinait un ordre figé : un camembert gagné dans une catégorie hors
   * de cette liste n'avait aucune part où s'afficher.
   */
  categories?: CategoryId[];
}

/**
 * Les emblèmes en clair, rangés par trois : pleins et cerclés d'or une fois gagnés, éteints
 * sinon. Le pion les montre aussi, mais trop petits sur un téléphone pour dire lequel manque.
 */
const EmblemGrid: React.FC<{ categories: CategoryId[]; wedges: CategoryId[]; size: number }> = ({ categories, wedges, size }) => {
  const columns = Math.min(3, categories.length);
  const rows = Math.ceil(categories.length / columns);
  // Aussi large que le camembert qu'il remplace dès qu'il est grand : il rognait les prénoms.
  const cell = Math.min(size / 2, Math.max(14, size / 2.55));
  return (
    <svg width={columns * cell} height={rows * cell} viewBox={`0 0 ${columns * 24} ${rows * 24}`} className="shrink-0">
      {categories.map((category, index) => {
        const Icon = CATEGORY_ICONS[category];
        const isOwned = wedges.includes(category);
        return (
          <g key={category} transform={`translate(${(index % columns) * 24 + 12} ${Math.floor(index / columns) * 24 + 12})`}>
            <circle r="10.6" fill={isOwned ? CATEGORIES[category].color : '#1B2540'} stroke={isOwned ? '#FDE68A' : '#4B5B7C'} strokeWidth="1.8" />
            <g transform="translate(-7 -7)">
              <Icon size={14} color={isOwned ? readableInk(CATEGORIES[category].color) : '#8494B3'} strokeWidth={2.5} />
            </g>
          </g>
        );
      })}
    </svg>
  );
};

export const PlayerWedgeBadge: React.FC<PlayerWedgeBadgeProps> = ({ 
  wedges, 
  size = 48,
  showLabels = false,
  categories
}) => {
  const categoryKeys: CategoryId[] = categories ?? [
    'histoire',
    'geographie',
    'cinema',
    'sciences',
    'art',
    'sports'
  ];

  const { style } = useContext(PawnStyleContext);
  // Sans plateau, le badge ne parle que de l'emblème qu'on vient de gagner.
  if (style === 'question') return <EmblemGrid categories={categories ?? wedges} wedges={wedges} size={categories ? size * 0.85 : size * 2} />;

  const center = size / 2;
  const radius = (size / 2) - 2;

  const isComplete = categoryKeys.every(key => wedges.includes(key));

  return (
    <div className="flex flex-col items-center gap-1">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="drop-shadow-sm"
      >
        {/* Outer Circle Ring */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="#0F172A"
          stroke={isComplete ? '#FDE047' : '#475569'}
          strokeWidth="2"
        />

        {/* 6 Pie Wedges */}
        {categoryKeys.map((catKey, index) => {
          const startAngle = (index * 60 - 90) * (Math.PI / 180);
          const endAngle = ((index + 1) * 60 - 90) * (Math.PI / 180);

          const x1 = center + radius * Math.cos(startAngle);
          const y1 = center + radius * Math.sin(startAngle);
          const x2 = center + radius * Math.cos(endAngle);
          const y2 = center + radius * Math.sin(endAngle);

          const pathData = `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`;

          const hasWedge = wedges.includes(catKey);
          // Empty slots keep a faint tint of their category so the six targets
          // stay visible instead of reading as one dark disc.
          const fillColor = hasWedge ? CATEGORIES[catKey].color : withAlpha(CATEGORIES[catKey].color, 0.18);

          return (
            <path
              key={catKey}
              d={pathData}
              fill={fillColor}
              stroke="#0F172A"
              strokeWidth="1.5"
              className="transition-colors duration-300"
            />
          );
        })}

        {/* Center Pin */}
        <circle cx={center} cy={center} r={size * 0.12} fill="#F8FAFC" stroke="#0F172A" strokeWidth="1" />
      </svg>

      {showLabels && (
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {wedges.length}/{categoryKeys.length} emblèmes
        </span>
      )}
    </div>
  );
};
