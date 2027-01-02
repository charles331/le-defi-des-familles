import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '../utils/motion';
import { FlipPush, createFlipTracker, watchOrientation } from '../utils/phoneFlip';
import { Dice3D } from './Dice3D';

/** Le temps de se pencher sur la table ; au-delà, un téléphone qu'on pose ne lance rien. */
const ARMED_MS = 15_000;

interface PourDieProps {
  /** `ask` : le navigateur veut d'abord un toucher pour ouvrir le capteur. */
  access: 'ask' | 'ready';
  onRequestAccess: () => void;
  /** `isFlip` : le téléphone a vraiment tourné. */
  onThrow: (push: FlipPush | null, isFlip: boolean) => void;
  /** Ce joueur n'a encore jamais retourné son téléphone : on lui explique. */
  isFirstTime: boolean;
}

/**
 * Le dé dans la main, sur le téléphone de celui qui joue, quand la tablette porte le
 * plateau : on touche une fois, puis on retourne le téléphone (ADR 0017).
 *
 * Toucher d'abord n'est pas un détail : sans cela, poser son téléphone face contre la table
 * lancerait le dé. Mais rien n'est à tenir pendant le geste : garder le pouce au milieu de
 * l'écran en tournant le poignet obligeait à tenir le téléphone du bout des doigts.
 */
export const PourDie: React.FC<PourDieProps> = ({ access, onRequestAccess, onThrow, isFirstTime }) => {
  const reducedMotion = usePrefersReducedMotion();
  /** Change à chaque toucher, pour repartir de zéro ; `0` : au repos. */
  const [armed, setArmed] = useState(0);
  const isArmed = armed > 0 && access === 'ready';
  const throwRef = useRef(onThrow);
  throwRef.current = onThrow;

  useEffect(() => {
    if (!isArmed) return;
    const tracker = createFlipTracker();
    // Le capteur n'est écouté que pendant ce délai : le reste du temps, il ne coûte rien.
    const stop = watchOrientation((up, time) => {
      if (!tracker.add(up, time)) return;
      stop();
      setArmed(0);
      navigator.vibrate?.(40);
      throwRef.current(tracker.push(), true);
    });
    const timer = window.setTimeout(() => setArmed(0), ARMED_MS);
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [isArmed, armed]);

  const arm = () => setArmed(count => count + 1);

  return (
    <button
      type="button"
      // Au doigt, dès l'appui : qui garde le pouce posé en tournant lance aussi.
      onPointerDown={() => { if (access === 'ready') arm(); }}
      onClick={event => {
        if (access === 'ask') {
          onRequestAccess();
          // L'accord donné, il ne reste qu'à retourner le téléphone.
          arm();
        } else if (event.detail === 0) {
          // Au clavier ou au lecteur d'écran, on ne retourne pas son appareil.
          onThrow(null, false);
        }
      }}
      onContextMenu={event => event.preventDefault()}
      className={`absolute left-1/2 top-1/2 flex aspect-square w-[64%] -translate-x-1/2 -translate-y-1/2 touch-none select-none flex-col items-center justify-center rounded-full border-4 p-3 text-center text-white [-webkit-touch-callout:none] ${isArmed ? 'border-emerald-400 bg-emerald-950/95' : 'border-amber-400 bg-slate-950/95'}`}
    >
      {isArmed ? (
        <>
          {/* Le geste se montre deux fois puis s'arrête : rien ne bouge pendant qu'on attend. */}
          <motion.span
            key={armed}
            aria-hidden="true"
            className="mb-2 text-5xl leading-none"
            animate={reducedMotion ? undefined : { rotate: [0, 180, 180, 0] }}
            transition={{ duration: 1.6, times: [0, 0.4, 0.75, 1], repeat: 1 }}
          >
            📱
          </motion.span>
          <span className="text-lg font-black leading-tight">Retournez le téléphone</span>
          <span className="text-sm font-bold leading-tight text-emerald-200">vers la tablette</span>
        </>
      ) : (
        <>
          <span className="pointer-events-none">
            <Dice3D value={null} isRolling={false} disabled size={isFirstTime || access === 'ask' ? 36 : 60} compact hideTriggerButton />
          </span>
          <span className="text-lg font-black leading-tight">Touchez ici</span>
          {access === 'ask' ? (
            <span className="text-sm font-bold leading-tight text-amber-300">puis « Autoriser », pour lancer en retournant le téléphone</span>
          ) : isFirstTime && (
            <span className="text-sm font-bold leading-tight text-amber-300">puis retournez le téléphone vers la tablette</span>
          )}
        </>
      )}
    </button>
  );
};
