import React from 'react';
import { GameState } from '../types';
import { BONUS_LOOK } from '../server/bonuses';
import { PREDICTION_STREAK_GOAL } from '../server/predictions';
import { soundManager } from '../utils/sound';
import { SurpriseWheelDisc, useSurpriseWheel } from './SurpriseWheel';

interface PredictionWheelProps {
  gameState: GameState;
  isMyTurn: boolean;
  onSpin: () => void;
  onClose: () => void;
}

/**
 * Le tour de roue gagné en pronostics, avant de lancer le dé (ADR 0016).
 *
 * Seul le joueur actif voit la roue avant de la lancer : tant qu'elle attend, un verdict peut
 * encore être corrigé, et le lecteur a besoin de son écran. Une fois lancée, toute la table
 * la regarde, et c'est le joueur actif qui la referme.
 */
export const PredictionWheel: React.FC<PredictionWheelProps> = ({ gameState, isMyTurn, onSpin, onClose }) => {
  const wheel = gameState.predictionWheel ?? null;
  const spin = useSurpriseWheel(wheel, wheel?.awarded);
  const player = gameState.players[gameState.activePlayerIndex];
  if (!player) return null;

  const button = 'tap-target w-full rounded-xl py-3 text-base font-black disabled:opacity-60';
  return (
    <div role="dialog" aria-label="Tour de roue des pronostics" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center shadow-2xl dark:bg-slate-900">
        <p className="text-lg font-black leading-tight text-slate-900 dark:text-white">
          {isMyTurn ? `🔮 ${PREDICTION_STREAK_GOAL} pronostics justes d’affilée\u00a0!` : `🔮 La roue de ${player.name}`}
        </p>
        <SurpriseWheelDisc spin={spin} />
        {spin.settled && (
          <p className="text-base font-black text-slate-900 dark:text-white">
            {wheel?.awarded ? `🎉 Gagné : ${BONUS_LOOK[wheel.awarded].label} !` : '😅 Case vide — pas de bonus cette fois.'}
          </p>
        )}
        {!isMyTurn ? (
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
            {spin.settled ? `${player.name} va lancer le dé…` : 'La roue tourne…'}
          </p>
        ) : spin.settled ? (
          <button type="button" onClick={() => { soundManager.playClick(); onClose(); }} className={`${button} bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950`}>
            Continuer
          </button>
        ) : (
          <button type="button" disabled={wheel !== null} onClick={onSpin} className={`${button} bg-pink-600 text-white hover:bg-pink-500`}>
            {wheel ? 'La roue tourne…' : 'Lancer la roue 🎡'}
          </button>
        )}
      </div>
    </div>
  );
};
