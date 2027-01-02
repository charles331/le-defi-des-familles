import React, { useEffect, useRef, useState } from 'react';
import { THROW_MIN_DRAG_PX, powerFromDrag } from '../server/diceThrow';
import { FlipPush, FlipTracker, createFlipTracker, watchOrientation } from '../utils/phoneFlip';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '../utils/motion';
import { Dice3D } from './Dice3D';

interface PourDieProps {
  /** `ask` : le navigateur veut d'abord un toucher pour ouvrir le capteur. */
  access: 'ask' | 'ready';
  onRequestAccess: () => void;
  /** `isFlip` : le téléphone a vraiment tourné, et non le doigt glissé. */
  onThrow: (push: FlipPush | null, isFlip: boolean) => void;
  /** Ce joueur n'a encore jamais retourné son téléphone : on lui explique. */
  isFirstTime: boolean;
}

/**
 * Le dé dans la main, sur le téléphone de celui qui joue, quand la tablette porte le
 * plateau : on le tient du pouce et on retourne le téléphone (ADR 0017).
 *
 * Le pouce n'est pas un détail : sans lui, poser son téléphone face contre la table
 * lancerait le dé. Et relâcher lance toujours, comme le dé du plateau : un glissé, un
 * appui ou un retournement à moitié fait ne laissent jamais un joueur bloqué.
 */
export const PourDie: React.FC<PourDieProps> = ({ access, onRequestAccess, onThrow, isFirstTime }) => {
  const reducedMotion = usePrefersReducedMotion();
  const [isHeld, setIsHeld] = useState(false);
  const hold = useRef<{ x: number; y: number; tracker: FlipTracker; stop: () => void } | null>(null);

  const letGo = () => {
    const held = hold.current;
    held?.stop();
    hold.current = null;
    setIsHeld(false);
    return held;
  };

  useEffect(() => () => hold.current?.stop(), []);

  const circle = 'absolute left-1/2 top-1/2 flex aspect-square w-[62%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-4 bg-slate-950/95 p-5 text-center text-white';

  if (access === 'ask') {
    return (
      <button type="button" onClick={onRequestAccess} className={`${circle} border-amber-400`}>
        <span className="text-4xl" aria-hidden="true">📱</span>
        <span className="text-base font-black leading-tight">Lancer en retournant le téléphone</span>
        <span className="text-sm font-bold text-amber-300">Touchez, puis « Autoriser »</span>
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Tenir le dé, puis retourner le téléphone au-dessus de la tablette"
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') onThrow(null, false); }}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (hold.current) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        const tracker = createFlipTracker();
        // Le capteur n'est écouté que sous le pouce : le reste du temps, il ne coûte rien.
        const stop = watchOrientation((up, time) => {
          if (!hold.current || !tracker.add(up, time)) return;
          letGo();
          navigator.vibrate?.(40);
          onThrow(tracker.push(), true);
        });
        hold.current = { x: event.clientX, y: event.clientY, tracker, stop };
        setIsHeld(true);
      }}
      onPointerUp={event => {
        const held = letGo();
        if (!held) return;
        if (held.tracker.hasStarted()) {
          onThrow(held.tracker.push(), true);
          return;
        }
        const dx = event.clientX - held.x;
        const dy = event.clientY - held.y;
        const distance = Math.hypot(dx, dy);
        onThrow(distance >= THROW_MIN_DRAG_PX
          ? { power: powerFromDrag(distance), angle: (Math.atan2(dy, dx) * 180) / Math.PI }
          : null, false);
      }}
      // L'écran qui pivote en plein geste annule le toucher : le lancer, lui, a eu lieu.
      onPointerCancel={() => {
        const held = letGo();
        if (held?.tracker.hasStarted()) onThrow(held.tracker.push(), true);
      }}
      className={`${circle} cursor-grab touch-none select-none [-webkit-touch-callout:none] ${isHeld ? 'border-amber-300 bg-amber-950/95' : 'border-amber-400'}`}
    >
      <div className="pointer-events-none">
        <Dice3D value={null} isRolling={false} disabled size={isFirstTime ? 40 : 60} compact hideTriggerButton />
      </div>
      <span className="text-base font-black leading-tight">{isHeld ? 'Retournez\u00a0!' : 'Tenez le dé'}</span>
      {isHeld ? (
        <span className="text-sm font-bold leading-tight text-amber-300">vers la tablette</span>
      ) : isFirstTime && (
        <span className="mt-1 flex flex-col items-center text-sm font-bold leading-tight text-amber-300">
          {/* Le geste se montre deux fois puis s'arrête : rien ne bouge pendant qu'on attend. */}
          <motion.span
            aria-hidden="true"
            className="order-last mt-1 text-2xl leading-none"
            animate={reducedMotion ? undefined : { rotate: [0, 0, 180, 180, 0] }}
            transition={{ duration: 2.2, times: [0, 0.2, 0.5, 0.8, 1], delay: 0.5, repeat: 1 }}
          >
            📱
          </motion.span>
          Sans lâcher, retournez le téléphone vers la tablette
        </span>
      )}
    </div>
  );
};
