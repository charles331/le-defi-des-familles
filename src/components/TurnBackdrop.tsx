import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Player } from '../types';
import { AVATARS } from '../data/avatars';
import { ambientColor, EASE_OUT_SOFT, usePrefersReducedMotion, withAlpha } from '../utils/motion';

/**
 * L'ambiance de l'écran : la couleur de celui qui a la main, sur tous les appareils.
 *
 * Le fond dit **à qui** c'est, jamais la catégorie : joueurs et catégories partagent
 * cinq teintes, et un fond bleu aurait voulu dire « Léa » ou « Géographie » selon le
 * moment. L'avatar en filigrane l'accompagne, parce que deux joueurs peuvent avoir la
 * même couleur et que certaines se confondent pour un daltonien.
 *
 * Tout se déduit de l'état du serveur, sans minuterie : une correction de verdict, qui
 * rend la main à l'ancien joueur, rend aussi sa couleur.
 *
 * Le conteneur doit porter `isolate`, sans quoi ce calque passe derrière la page.
 */
export const TurnBackdrop: React.FC<{ player?: Player | null }> = React.memo(({ player }) => {
  const reducedMotion = usePrefersReducedMotion();
  const color = ambientColor(player?.color);
  const emoji = AVATARS.find(avatar => avatar.id === player?.avatarId)?.emoji;

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <AnimatePresence initial={false}>
        {player && (
          <motion.div
            // Pas l'identifiant : il change à chaque reconnexion et rejouerait la vague.
            key={`${player.name}|${color}|${player.avatarId}`}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.5, ease: EASE_OUT_SOFT }}
            style={{
              backgroundImage: [
                `radial-gradient(130% 75% at 50% 0%, ${withAlpha(color, 0.6)}, transparent 75%)`,
                `radial-gradient(130% 65% at 50% 100%, ${withAlpha(color, 0.45)}, transparent 75%)`,
                `linear-gradient(${withAlpha(color, 0.14)}, ${withAlpha(color, 0.14)})`,
              ].join(', '),
            }}
          >
            <span className="absolute -bottom-[6vmin] -right-[6vmin] select-none text-[46vmin] leading-none opacity-20">
              {emoji}
            </span>
            {/* La vague part une fois, au changement de main, puis l'écran se repose. */}
            {!reducedMotion && (
              <motion.div
                className="absolute left-1/2 top-0 -ml-[90vmax] -mt-[90vmax] h-[180vmax] w-[180vmax] rounded-full"
                style={{ backgroundColor: color }}
                initial={{ scale: 0, opacity: 0.8 }}
                animate={{ scale: 1.3, opacity: 0 }}
                // Elle s'efface plus tard qu'elle n'avance : à la même courbe, elle avait
                // disparu avant d'avoir quitté le haut de l'écran.
                transition={{ scale: { duration: 1, ease: 'easeOut' }, opacity: { duration: 1, ease: 'easeIn' } }}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
