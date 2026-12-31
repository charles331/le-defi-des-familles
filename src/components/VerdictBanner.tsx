import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { CategoryId, GameState, Player } from '../types';
import { AVATARS } from '../data/avatars';
import { CATEGORIES } from '../data/categories';
import { EASE_SPRING, safeCssColor, usePrefersReducedMotion } from '../utils/motion';
import { soundManager } from '../utils/sound';
import { PlayerWedgeBadge } from './PlayerWedgeBadge';

interface VerdictBannerProps {
  player: Player;
  result: NonNullable<GameState['lastAnswerResult']>;
  categories: CategoryId[];
}

/**
 * Le verdict au milieu de la table. C'est le moment que tout le monde attend, et il
 * tenait sur une ligne, camembert gagné compris.
 */
export const VerdictBanner: React.FC<VerdictBannerProps> = ({ player, result, categories }) => {
  const reducedMotion = usePrefersReducedMotion();
  const wedge = result.earnedWedge;

  useEffect(() => {
    if (!wedge) return;
    soundManager.playWedgeWin();
    let isGone = false;
    let stop = () => {};
    // Chargés à la demande : la plupart des cartes ne rapportent pas de camembert.
    void import('canvas-confetti').then(({ default: confetti }) => {
      if (isGone) return;
      stop = () => confetti.reset();
      void confetti({
        particleCount: 70,
        spread: 80,
        ticks: 160,
        origin: { y: 0.6 },
        colors: [CATEGORIES[wedge].color, '#FBBF24', '#FFFFFF'],
        disableForReducedMotion: true,
      });
    }).catch(() => {});
    return () => { isGone = true; stop(); };
  }, [wedge]);

  return (
    <motion.div
      // Un verdict corrigé se rejoue : la table doit voir qu'il a changé.
      key={String(result.isCorrect)}
      initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.45, ease: EASE_SPRING }}
      className={`flex flex-col gap-3 p-4 text-white portrait:flex-row portrait:items-center ${result.isCorrect ? 'bg-emerald-700' : 'bg-red-700'}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <motion.span
          initial={reducedMotion ? false : { rotate: result.isCorrect ? -25 : 0, x: result.isCorrect ? 0 : -10 }}
          animate={{ rotate: 0, x: 0 }}
          transition={{ duration: 0.6, delay: 0.15, ease: EASE_SPRING }}
          className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl border-4 border-white text-5xl"
          style={{ backgroundColor: safeCssColor(player.color) }}
        >
          {AVATARS.find(avatar => avatar.id === player.avatarId)?.emoji || '🦁'}
        </motion.span>
        <div className="min-w-0">
          <p className="text-4xl font-black leading-none">{result.isCorrect ? 'Bonne réponse !' : 'Raté !'}</p>
          <p className="mt-1.5 truncate text-xl font-bold">
            {player.name}{result.isRevised && ' · verdict corrigé'}
          </p>
        </div>
      </div>
      {wedge && (
        <div className="flex items-center gap-3 rounded-2xl bg-amber-400 p-3 text-slate-950">
          <PlayerWedgeBadge wedges={player.wedges} size={56} categories={categories} />
          <p className="min-w-0 text-2xl font-black leading-tight">Camembert {CATEGORIES[wedge].name} gagné !</p>
        </div>
      )}
    </motion.div>
  );
};
