import React from 'react';
import { GameState, Player } from '../types';
import { PREDICTION_STREAK_GOAL, hasJustWonSpin } from '../server/predictions';
import { AVATARS } from '../data/avatars';
import { safeCssColor } from '../utils/motion';
import { useReadingSeconds } from '../utils/useReadingSeconds';
import { soundManager } from '../utils/sound';

type Bets = NonNullable<GameState['predictions']>['bets'];

const Faces: React.FC<{ bets: Bets; players: Player[]; showNames?: boolean }> = ({ bets, players, showNames }) => (
  <span className="flex min-w-0 flex-wrap items-center gap-1.5">
    {bets.map(bet => {
      const player = players.find(candidate => candidate.id === bet.playerId);
      return player && (
        <span key={player.id} className="flex min-w-0 items-center gap-1.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white text-base"
            style={{ backgroundColor: safeCssColor(player.color) }}
          >
            {AVATARS.find(avatar => avatar.id === player.avatarId)?.emoji || '🦁'}
          </span>
          {showNames && <span className="max-w-32 truncate font-bold">{player.name}</span>}
        </span>
      );
    })}
  </span>
);

interface PredictionPadProps {
  answererName: string;
  myBet: boolean | null;
  onPredict: (willKnow: boolean) => void;
  closesAt: number | null;
  isReadAloud: boolean;
  /** Pronostics justes d'affilée ; absent quand les bonus sont coupés. */
  streak?: number;
}

/** Sur le téléphone de ceux qui regardent. On parie une fois, pendant la lecture. */
export const PredictionPad: React.FC<PredictionPadProps> = ({ answererName, myBet, onPredict, closesAt, isReadAloud, streak }) => {
  const secondsLeft = useReadingSeconds(closesAt);
  const isClosed = closesAt !== null && secondsLeft === 0;
  const isLocked = myBet !== null || isClosed;
  return (
  <div className="space-y-2 rounded-2xl border-2 border-indigo-300 bg-indigo-50 p-3 text-center dark:border-indigo-700 dark:bg-indigo-950">
    <p className="text-base font-black text-indigo-950 dark:text-indigo-100">
      {myBet !== null ? 'C’est noté ! Verdict à la réponse.' : isClosed ? 'Les paris sont fermés.' : `Votre pronostic sur ${answererName} ?`}
    </p>
    <div className="grid grid-cols-2 gap-2.5">
      {[true, false].map(willKnow => (
        <button
          key={String(willKnow)}
          type="button"
          aria-pressed={myBet === willKnow}
          disabled={isLocked}
          onClick={() => { soundManager.playClick(); onPredict(willKnow); }}
          className={`flex min-h-20 flex-col items-center justify-center rounded-2xl border-4 text-base font-black transition-colors ${
            myBet === willKnow
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : `border-indigo-200 bg-white text-indigo-950 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-100 ${isLocked ? 'opacity-40' : ''}`
          }`}
        >
          <span className="text-2xl" aria-hidden="true">{willKnow ? '👍' : '👎'}</span>
          {willKnow ? 'Saura' : 'Saura pas'}
        </button>
      ))}
    </div>
    {!isLocked && <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">{isReadAloud || closesAt === null ? 'Un seul choix, avant la fin de la lecture' : `Un seul choix, encore ${secondsLeft} s`}</p>}
    {streak !== undefined && <StreakLine streak={streak} />}
  </div>
  );
};

/** La série en cours, et ce qu'elle rapporte. */
export const StreakLine: React.FC<{ streak: number }> = ({ streak }) => (
  <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm font-bold text-indigo-900 dark:text-indigo-200">
    <span className="flex gap-1" aria-hidden="true">
      {Array.from({ length: PREDICTION_STREAK_GOAL }, (_, index) => (
        <span key={index} className={`h-3 w-3 rounded-full border-2 border-indigo-500 ${index < streak ? 'bg-indigo-500' : ''}`} />
      ))}
    </span>
    Série {streak}/{PREDICTION_STREAK_GOAL} · à {PREDICTION_STREAK_GOAL}, un tour de roue 🎡
  </p>
);

/** Avant la réponse : qui a parié, jamais quoi. */
export const PredictionWaiting: React.FC<{ bets: Bets; players: Player[] }> = ({ bets, players }) => (
  bets.length > 0 ? (
    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-indigo-200">
      🔮 Ont parié <Faces bets={bets} players={players} />
    </div>
  ) : null
);

/** Au verdict : qui avait vu juste. Aucun point en jeu, juste de quoi se chambrer. */
export const PredictionReveal: React.FC<{ bets: Bets; players: Player[]; isCorrect: boolean }> = ({ bets, players, isCorrect }) => {
  const groups = [
    { label: '🔮 Bien vu', bets: bets.filter(bet => bet.willKnow === isCorrect) },
    { label: '🙈 À côté', bets: bets.filter(bet => bet.willKnow === !isCorrect) },
  ].filter(group => group.bets.length > 0);
  if (groups.length === 0) return null;

  return (
    <div className="space-y-2 rounded-2xl border-2 border-indigo-700 bg-indigo-950 p-3 text-sm text-indigo-100">
      {groups.map(group => (
        <div key={group.label} className="flex items-center gap-2.5">
          <span className="w-20 shrink-0 font-black">{group.label}</span>
          <Faces bets={group.bets} players={players} showNames />
        </div>
      ))}
      {bets.map(bet => players.find(player => player.id === bet.playerId && hasJustWonSpin(player, bet.willKnow, isCorrect)))
        .filter(player => player !== undefined)
        .map(player => (
          <p key={player.id} className="text-base font-black text-amber-300">
            🎡 {player.name} : {PREDICTION_STREAK_GOAL} d’affilée ! Un tour de roue à son prochain tour
          </p>
        ))}
    </div>
  );
};
