import React, { useContext, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CategoryId, Player } from '../types';
import { AVATARS } from '../data/avatars';
import { CATEGORIES } from '../data/categories';
import { EASE_OUT_SOFT, EASE_SPRING, safeCssColor } from '../utils/motion';
import { soundManager } from '../utils/sound';
import { PawnStyleContext } from './pawnStyle';
import { PlayerWedgeBadge } from './PlayerWedgeBadge';
import { EMBLEM_SIZE, EMBLEM_SPOTS, QuestionPawn, emblemImage } from './QuestionPawn';

export interface Celebration {
  id: string;
  player: Player;
  /** L'emblème gagné : la fête prend tout l'écran. Sinon, elle reste sur le plateau. */
  wedge: CategoryId | null;
  /** La victoire : le pion complet, et le plus grand feu d'artifice de la partie. */
  isVictory?: boolean;
}

/** La fusée arrive, en secondes. */
const LAUNCH_S = 0.6;
/** La part s'emboîte dans le camembert géant. */
const SNAP_S = 1.2;
const PLAIN_MS = 2000;
const WEDGE_MS = 3600;
const VICTORY_MS = 3800;

/**
 * Le feu d'artifice, dont chaque éclat est une part de camembert. Chargé et préparé dès que
 * la tablette s'installe : tracer la forme prend un instant, qu'une vieille tablette
 * paierait en plein décollage.
 */
let fireworks: Promise<{ fire: (x: number, y: number, colors: string[]) => void; stop: () => void }> | null = null;
export function prepareFireworks() {
  fireworks ??= import('canvas-confetti').then(({ default: confetti }) => {
    const slice = confetti.shapeFromPath({ path: 'M0 0 L10 0 A10 10 0 0 1 5 8.66 Z' });
    return {
      fire: (x: number, y: number, colors: string[]) => {
        void confetti({
          particleCount: 30,
          spread: 360,
          startVelocity: 34,
          gravity: 0.75,
          decay: 0.92,
          // Éteints d'eux-mêmes avant la fin : effacés d'un coup, ils sautaient aux yeux.
          ticks: 80,
          scalar: 4,
          shapes: [slice],
          origin: { x, y },
          colors,
          disableForReducedMotion: true,
        });
      },
      stop: () => confetti.reset(),
    };
  });
  // Sans feu d'artifice, la fusée et le camembert géant suffisent ; on réessaiera.
  fireworks.catch(() => { fireworks = null; });
  return fireworks;
}

function slicePath(index: number): string {
  const point = (angle: number) => `${50 + 48 * Math.cos(angle)} ${50 + 48 * Math.sin(angle)}`;
  const start = ((index * 60 - 90) * Math.PI) / 180;
  return `M 50 50 L ${point(start)} A 48 48 0 0 1 ${point(start + Math.PI / 3)} Z`;
}

/**
 * Une bonne réponse, fêtée par toute la table : l'avatar décolle comme une fusée et éclate en
 * confettis. S'il gagne un emblème, celui-ci vole jusqu'à son pion, géant, et s'y sertit.
 *
 * Une bonne réponse simple arrive vingt fois par partie : elle se fête sur le plateau, sans
 * cacher la réponse ni le « Le saviez-vous ? ». Rien n'attend la fin : la partie continue.
 */
export const CorrectCelebration: React.FC<{
  celebration: Celebration;
  categories: CategoryId[];
  wedgesToWin: number;
  /** Où mènent tous les emblèmes : le centre, ou la Dernière Manche des six villes. */
  goal?: string;
  onDone: () => void;
}> = ({ celebration, categories, wedgesToWin, goal = 'Direction le centre', onDone }) => {
  const { player, wedge, isVictory = false } = celebration;
  const { style } = useContext(PawnStyleContext);
  /** L'emblème est serti : il passe de la fête au pion, qui s'allume s'il est complet. */
  const [isSet, setIsSet] = useState(wedge === null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const isFullScreen = wedge !== null || isVictory;
  const hasAll = player.wedges.length >= wedgesToWin;
  const color = safeCssColor(player.color);
  const seconds = (isVictory ? VICTORY_MS : wedge ? WEDGE_MS : PLAIN_MS) / 1000;
  const sliceIndex = wedge ? categories.indexOf(wedge) : -1;
  const sliceAngle = ((sliceIndex * 60 - 60) * Math.PI) / 180;

  useEffect(() => {
    let stop = () => {};
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (time: number, action: () => void) => timers.push(setTimeout(action, time * 1000));
    const bangs: number[] = [];
    const burst = (time: number, x: number, y: number, colors: string[]) => {
      bangs.push(time);
      at(time, () => {
      let isLate = false;
      at(0.4, () => { isLate = true; });
      void prepareFireworks().then(ready => {
        if (isLate || isGone) return;
        stop = ready.stop;
        // Les gerbes partent du cadre de la fête, plein écran ou plateau.
        const box = boxRef.current?.getBoundingClientRect();
        if (box) ready.fire((box.left + box.width * x) / window.innerWidth, (box.top + box.height * y) / window.innerHeight, colors);
      }).catch(() => {});
      });
    };
    let isGone = false;

    const allColors = [color, ...categories.map(category => CATEGORIES[category].color)];
    if (isVictory) {
      [[0.5, 0.45], [0.15, 0.3], [0.85, 0.3], [0.3, 0.55], [0.7, 0.55]].forEach(([x, y], index) => {
        burst(LAUNCH_S + index * 0.4, x, y, allColors);
      });
    } else if (wedge) {
      const colors = hasAll ? allColors : [CATEGORIES[wedge].color, '#FBBF24', '#FFFFFF'];
      burst(SNAP_S, 0.5, 0.45, colors);
      burst(SNAP_S + 0.35, 0.2, 0.35, colors);
      burst(SNAP_S + 0.65, 0.8, 0.35, colors);
      burst(SNAP_S + 1, 0.5, 0.25, colors);
      at(SNAP_S, () => { setIsSet(true); soundManager.playWedgeWin(); });
    } else {
      burst(LAUNCH_S, 0.5, 0.42, allColors);
      burst(LAUNCH_S + 0.25, 0.5, 0.3, allColors);
    }
    soundManager.playFireworks(LAUNCH_S, bangs);
    at(seconds, onDone);
    return () => { isGone = true; timers.forEach(clearTimeout); stop(); };
    // Une fête par montage : la clé change avec la carte.
  }, []);

  const rocket = (
    <motion.span
      initial={{ y: '75vh', rotate: -14, scale: 0.7 }}
      animate={{ y: 0, rotate: [-14, 10, 0], scale: [0.7, 0.9, 1.25, 1] }}
      transition={{
        y: { duration: LAUNCH_S, ease: EASE_OUT_SOFT },
        rotate: { duration: LAUNCH_S + 0.2 },
        scale: { duration: LAUNCH_S + 0.45, times: [0, 0.55, 0.75, 1] },
      }}
      className={`relative flex items-center justify-center rounded-full border-[0.8vmin] border-white shadow-2xl ${
        isVictory
          ? 'h-[32vmin] w-[32vmin] text-[20vmin]'
          : wedge ? 'h-[17vmin] w-[17vmin] text-[10vmin]' : 'h-[34vmin] w-[34vmin] text-[21vmin] portrait:h-[24vmin] portrait:w-[24vmin] portrait:text-[15vmin]'
      }`}
      style={{ backgroundColor: color }}
    >
      {AVATARS.find(avatar => avatar.id === player.avatarId)?.emoji || '🦁'}
      {/* La flamme, coupée à l'arrivée. */}
      <motion.span
        initial={{ opacity: 1, scaleY: 1 }}
        animate={{ opacity: 0, scaleY: 0.2 }}
        transition={{ delay: LAUNCH_S * 0.55, duration: 0.25 }}
        className="absolute left-1/2 top-[104%] h-[24vmin] w-[13vmin] origin-top -translate-x-1/2 bg-gradient-to-b from-amber-200 via-orange-500 to-red-600 [clip-path:polygon(18%_0,82%_0,100%_22%,50%_100%,0_22%)]"
      />
    </motion.span>
  );

  const spot = EMBLEM_SPOTS[sliceIndex];
  const goldenPawn = (
    <motion.div
      initial={{ y: '80vh', scale: 0.6 }}
      animate={{ y: 0, scale: wedge ? [0.6, 1, 1, 1.14, 1] : [0.6, 1.12, 1] }}
      transition={{
        y: { duration: LAUNCH_S, ease: EASE_OUT_SOFT },
        scale: wedge ? { duration: SNAP_S + 0.5, times: [0, 0.35, 0.7, 0.85, 1] } : { duration: LAUNCH_S + 0.5 },
      }}
      className="relative h-[66vmin] w-[66vmin]"
    >
      <QuestionPawn
        color={color}
        avatarId={(AVATARS.find(avatar => avatar.id === player.avatarId) ?? AVATARS[0]).id}
        wedges={isSet ? player.wedges : player.wedges.filter(owned => owned !== wedge)}
        categories={categories}
        isComplete={hasAll && isSet}
      />
      {wedge && spot && !isSet && (
        <motion.img
          src={emblemImage(wedge)}
          alt=""
          initial={{ x: `${spot[0] < 50 ? -60 : 60}vmin`, y: '-30vmin', scale: 0, rotate: 300 }}
          animate={{ x: 0, y: 0, scale: [0, 3, 1], rotate: 0 }}
          transition={{ delay: 0.3, duration: SNAP_S - 0.3, ease: 'easeIn', scale: { delay: 0.3, duration: SNAP_S - 0.3, times: [0, 0.45, 1] } }}
          className="absolute"
          style={{ left: `${spot[0] - EMBLEM_SIZE / 2}%`, top: `${spot[1] - EMBLEM_SIZE / 2}%`, width: `${EMBLEM_SIZE}%` }}
        />
      )}
    </motion.div>
  );

  return (
    <motion.div
      ref={boxRef}
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={{ duration: seconds, times: [0, 0.07, 0.86, 1] }}
      className={`pointer-events-none fixed isolate z-50 flex flex-col items-center justify-center overflow-hidden ${
        isFullScreen
          ? 'inset-0 gap-[3vmin] bg-slate-950/80'
          : 'left-0 top-0 gap-[2vmin] bg-[radial-gradient(closest-side,rgb(2_6_23/0.88)_55%,transparent)] landscape:h-dvh landscape:w-[min(100dvh,60vw)] portrait:h-[43dvh] portrait:w-full'
      }`}
    >
      {isFullScreen && style === 'question' ? goldenPawn : isFullScreen ? (
        <motion.div
          initial={{ scale: 0, rotate: 0 }}
          animate={{ scale: [0, 1, 1, 1.12, 1], rotate: [0, 0, 0, 360, 360] }}
          transition={{ duration: SNAP_S + 1, times: [0, 0.16, 0.6, 0.85, 1], ease: 'easeInOut' }}
          className="relative h-[60vmin] w-[60vmin]"
        >
          <div className="[&_svg]:h-[60vmin] [&_svg]:w-[60vmin]">
            <PlayerWedgeBadge wedges={player.wedges.filter(owned => owned !== wedge)} size={100} categories={categories} />
          </div>
          {wedge && sliceIndex >= 0 && (
            <motion.svg
              viewBox="0 0 100 100"
              initial={{ x: `${Math.cos(sliceAngle) * 70}vmin`, y: `${Math.sin(sliceAngle) * 70}vmin`, scale: 0, rotate: 200 }}
              animate={{ x: 0, y: 0, scale: [0, 1.8, 1], rotate: 0 }}
              transition={{ delay: 0.3, duration: SNAP_S - 0.3, ease: 'easeIn', scale: { delay: 0.3, duration: SNAP_S - 0.3, times: [0, 0.3, 1] } }}
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              <path d={slicePath(sliceIndex)} fill={CATEGORIES[wedge].color} stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
            </motion.svg>
          )}
          <span className="absolute inset-0 flex items-center justify-center">{rocket}</span>
        </motion.div>
      ) : rocket}
      <motion.div
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: wedge ? SNAP_S : LAUNCH_S, duration: 0.4, ease: EASE_SPRING }}
        className="max-w-[92%] text-center font-black leading-tight text-white"
      >
        <p className={isVictory ? 'text-[10vmin]' : isFullScreen ? 'text-[8vmin]' : 'text-[7vmin] portrait:text-[6vmin]'}>
          {isVictory ? `${player.name} a gagné !` : wedge ? `Emblème ${CATEGORIES[wedge].name} !` : `Bravo ${player.name} !`}
        </p>
        {wedge && (
          <p className={`mt-[1vmin] text-[5vmin] ${hasAll ? 'text-amber-300' : ''}`}>
            {hasAll ? `${player.name} a tout ! ${goal}` : `${player.name} · ${Math.min(player.wedges.length, wedgesToWin)}/${wedgesToWin}`}
          </p>
        )}
      </motion.div>
    </motion.div>
  );
};
