import React from 'react';
import { buildBoard } from '../data/boards';
import { placeCitiesTiles } from '../data/citiesBoard';
import { CITIES_ART } from '../data/citiesLayout';
import { BoardType, CategoryId } from '../types';
import { BoardBackdrop, BoardGradients, WheelTile } from './boardDrawing';
import { CitiesTiles } from './CitiesTiles';

/**
 * L'image d'un plateau dans le menu : le vrai dessin de la partie, avec les catégories choisies,
 * sans pion ni commande. Toutes dans le même cadre large, pour que les choix s'alignent.
 */
export const BoardPreview: React.FC<{ type: BoardType; categories: CategoryId[] }> = ({ type, categories }) => {
  const board = buildBoard(type, categories);
  const isCities = board.layout === 'cities';
  const { ratio, tile: side } = CITIES_ART.views.paysage;
  const height = 1000 / ratio;
  return (
    <svg
      viewBox={`0 0 1000 ${isCities ? height : 1000}`}
      className="mb-2 w-full rounded-lg bg-slate-300 dark:bg-slate-700"
      style={{ aspectRatio: ratio }}
      aria-hidden="true"
    >
      <defs><BoardGradients /></defs>
      {isCities ? (
        <>
          <image href={`${CITIES_ART.folder}/apercu.webp`} width={1000} height={height} preserveAspectRatio="none" />
          <CitiesTiles tiles={placeCitiesTiles(board.tiles, 'paysage')} side={side * height} players={[]} themes={{}} lit={null} />
        </>
      ) : (
        <>
          <BoardBackdrop config={board} categories={categories} />
          {board.tiles.map(tile => {
            if (tile.type === 'hub' && board.layout === 'radial') return null;
            const isPrize = tile.type === 'camembert' || tile.isCamembert;
            return <WheelTile key={tile.id} tile={tile} radius={isPrize ? 48 : 36} isGrid={board.layout === 'grid'} />;
          })}
        </>
      )}
    </svg>
  );
};
