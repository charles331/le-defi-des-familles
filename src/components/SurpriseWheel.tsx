import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BonusType } from '../types';
import { BONUS_LOOK, EMPTY_SLOT_COLOR, SURPRISE_WHEEL } from '../server/bonuses';
import { soundManager } from '../utils/sound';

/** Durée de la rotation de la roue surprise, la même sur tous les écrans. */
const WHEEL_SPIN_MS = 3500;

const WHEEL_BACKGROUND = `conic-gradient(${SURPRISE_WHEEL
  .map((slot, i) => {
    const color = slot ? BONUS_LOOK[slot].color : EMPTY_SLOT_COLOR;
    return `${color} ${i * 60}deg ${(i + 1) * 60}deg`;
  })
  .join(', ')})`;

export interface SurpriseWheelSpin {
  settled: boolean;
  spinning: boolean;
  angle: number;
  spinMs: number;
}

/**
 * La rotation de la roue, partagée par la carte des téléphones et l'écran de
 * table. Rien n'est tiré ici : le quartier vient du serveur, c'est la condition
 * pour que la roue s'arrête au même endroit partout — le client tirait son propre
 * quartier, et deux quartiers portaient alors le même 50/50.
 */
export function useSurpriseWheel(
  wheel: { slot: number; startedAt: number | null } | null | undefined,
  awarded: BonusType | null | undefined,
): SurpriseWheelSpin {
  const [settled, setSettled] = useState(false);
  const [spinMs, setSpinMs] = useState(0);
  const startedAt = wheel?.startedAt ?? null;

  // L'arrivée de l'instant du lancer déclenche la même roue partout.
  //
  // `startedAt` sert de **signal**, pas de chronomètre : la durée part de l'instant
  // où l'écran reçoit le lancer, et non d'une comparaison avec l'horloge du
  // serveur. Un premier jet retranchait le temps écoulé, ce qui avait l'air plus
  // juste et ne l'était pas : un téléphone dont l'horloge avance de quatre
  // secondes calculait une roue déjà terminée et sautait toute l'animation. Le prix
  // de ce choix est qu'un écran qui revient en pleine roue la rejoue en entier —
  // il verra ce qu'il a manqué, et il s'arrête sur le même quartier.
  useEffect(() => {
    setSettled(false);
    if (startedAt === null) {
      setSpinMs(0);
      return;
    }
    setSpinMs(WHEEL_SPIN_MS);
    soundManager.playClick();
    const timer = window.setTimeout(() => {
      setSettled(true);
      if (awarded) soundManager.playCorrect(); else soundManager.playWrong();
    }, WHEEL_SPIN_MS);
    return () => window.clearTimeout(timer);
  }, [startedAt]);

  // La roue ne bouge qu'une fois sa durée connue. L'angle vient de la propriété,
  // la durée d'un effet : au premier rendu qui suit le lancer, l'angle était déjà
  // celui de l'arrivée alors que la durée valait encore zéro — la roue sautait sur
  // son quartier sans tourner. Elle reste donc à zéro un rendu de plus.
  const landing = 360 * 5 - ((wheel?.slot ?? 0) * 60 + 30);
  return {
    settled,
    spinning: startedAt !== null && !settled,
    angle: startedAt !== null && (spinMs > 0 || settled) ? landing : 0,
    spinMs,
  };
}

/** Le disque et son curseur. `size` en pixels : 176 sur un téléphone. */
export const SurpriseWheelDisc: React.FC<{
  spin: SurpriseWheelSpin;
  size?: number;
  /** Sur un fond toujours sombre, le curseur ne peut pas suivre le thème de l'appareil. */
  pointerColor?: string;
}> = ({ spin, size = 176, pointerColor }) => (
  <div className="relative" style={{ width: size, height: size }}>
    <div className="absolute left-1/2 top-[-2px] z-10 h-0 w-0 -translate-x-1/2 border-x-8 border-t-[14px] border-x-transparent border-t-slate-900 dark:border-t-white"
      style={pointerColor ? { borderTopColor: pointerColor } : undefined}
    />
    {/* La rotation est confiée à Motion, et non à une transition CSS.
        Une transition ne démarre que si sa durée existait *avant* le
        changement de valeur : React posait les deux dans le même
        rendu, la roue sautait donc directement à son quartier, sans
        tourner. Mesuré au banc — 150° dès la cinquantième
        milliseconde, immobile ensuite. */}
    <motion.div
      className="h-full w-full rounded-full border-4 border-white shadow-lg dark:border-slate-700"
      style={{ background: WHEEL_BACKGROUND }}
      animate={{ rotate: spin.angle }}
      transition={spin.spinMs > 0
        ? { duration: spin.spinMs / 1000, ease: [0.17, 0.67, 0.12, 0.99] }
        : { duration: 0 }}
    >
      {SURPRISE_WHEEL.map((slot, i) => (
        <span
          key={i}
          className="absolute left-1/2 top-1/2"
          style={{
            fontSize: size * 0.115,
            transform: `translate(-50%, -50%) rotate(${i * 60 + 30}deg) translateY(${-size * 0.33}px) rotate(-${i * 60 + 30}deg)`,
          }}
        >
          {slot ? BONUS_LOOK[slot].emoji : ''}
        </span>
      ))}
    </motion.div>
    <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-200 bg-white shadow dark:border-slate-600 dark:bg-slate-800" />
  </div>
);
