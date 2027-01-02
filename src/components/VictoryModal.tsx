import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { GameState } from '../types';
import { resolveBoardCategories } from '../data/boards';
import { usePrefersReducedMotion } from '../utils/motion';
import { CorrectCelebration } from './CorrectCelebration';
import { TurnBackdrop } from './TurnBackdrop';
import { AVATARS } from '../data/avatars';
import { bestPredictors } from '../server/predictions';
import { soundManager } from '../utils/sound';
import { Trophy, Crown, Sparkles, RotateCcw, Home } from 'lucide-react';

interface VictoryModalProps {
  gameState: GameState;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  /** Relancer ou revenir au salon appartient à l'organisateur seul. */
  isHost?: boolean;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  gameState,
  onPlayAgain,
  onReturnToLobby,
  isHost = false
}) => {
  const winner = gameState.players.find(p => p.id === gameState.winnerId) || gameState.players[0];
  // L'objectif se règle de 1 à 6 camemberts au salon : l'écran affichait « /6 »
  // en dur, si bien qu'une partie gagnée à 4 se concluait sur « 4/6 ».
  const wedgesToWin = gameState.settings.wedgesToWin || 6;
  const avatar = AVATARS.find(a => a.id === winner.avatarId) || AVATARS[0];

  const isTable = gameState.isTableScreen === true;
  const reducedMotion = usePrefersReducedMotion();
  // La tablette ouvre par un plein écran : un simple camembert se fêtait plus fort que la victoire.
  const [isOpening, setIsOpening] = useState(isTable && !reducedMotion);

  useEffect(() => {
    soundManager.playVictory();
    if (isOpening) return;

    // Two bounded bursts replace the former 3.5-second requestAnimationFrame
    // loop, which could create thousands of particles on a phone.
    const options = {
      particleCount: 55,
      spread: 60,
      ticks: 140,
      disableForReducedMotion: true
    };
    void confetti({ ...options, angle: 60, origin: { x: 0, y: 0.65 } });
    void confetti({ ...options, angle: 120, origin: { x: 1, y: 0.65 } });

    return () => confetti.reset();
  }, []);

  const predictors = bestPredictors(gameState.players);

  // La victoire se joue au centre, pas aux points : un autre joueur peut avoir autant
  // d'emblèmes et un meilleur score, et recevait la médaille d'or à sa place.
  const livesOf = (id: string) => gameState.finale?.entries.find(entry => entry.playerId === id)?.lives ?? 0;
  const sortedPlayers = [...gameState.players].sort((a, b) => {
    if ((a.id === winner?.id) !== (b.id === winner?.id)) return a.id === winner?.id ? -1 : 1;
    const livesGap = livesOf(b.id) - livesOf(a.id);
    if (livesGap !== 0) return livesGap;
    if (b.wedges.length !== a.wedges.length) {
      return b.wedges.length - a.wedges.length;
    }
    return b.score - a.score;
  });

  return (
    <>
    <div className={`fixed inset-0 isolate z-50 flex items-start justify-center overflow-y-auto p-4 bg-slate-950 animate-fadeIn ${isTable ? 'tablet-ui' : ''}`}>
      <TurnBackdrop player={winner} />
      <div className={`relative my-auto w-full max-w-lg bg-slate-900 border-4 border-amber-500 rounded-3xl p-6 shadow-2xl text-white text-center space-y-6 ${isTable ? 'landscape:max-w-4xl' : ''}`}>
        <div className={`space-y-6 ${isTable ? 'landscape:grid landscape:grid-cols-2 landscape:items-center landscape:gap-6 landscape:space-y-0' : ''}`}>
        <div className="space-y-6">
        {/* Crown & Trophy Header */}
        <div className="relative inline-block">
          <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 flex items-center justify-center text-5xl shadow-xl ring-4 ring-amber-300">
            {avatar.emoji}
          </div>
          <div className="absolute -top-4 -right-2 bg-amber-400 text-slate-950 p-2 rounded-full shadow-lg">
            <Crown className="w-6 h-6 stroke-[3]" />
          </div>
        </div>

        <div>
          <div className="text-xs font-black uppercase tracking-widest text-amber-400 mb-1 flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4" /> GRAND CHAMPION DU SALON <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="text-3xl font-black text-white">{winner.name} a gagné ! 🎉</h2>
          <p className="text-xs text-slate-400 mt-1">
            Félicitations ! {gameState.finale ? 'La Dernière Manche est remportée.' : gameState.settings.boardType === 'cities' ? 'Tous les emblèmes sont récoltés.' : <>{wedgesToWin === 1 ? 'L’emblème récolté' : `Les ${wedgesToWin} emblèmes récoltés`} et l&apos;épreuve centrale réussie.</>}
          </p>
        </div>

        {predictors.length > 0 && (
          <p className="rounded-2xl border border-indigo-700 bg-indigo-950 p-3 text-sm font-bold text-indigo-100">
            🔮 {predictors.length > 1 ? 'Meilleurs pronostics' : 'Meilleur pronostiqueur'} :{' '}
            <strong className="text-white">{predictors.map(player => player.name).join(' et ')}</strong>
            <span className="block text-xs font-semibold text-indigo-200">
              {predictors[0].predictionTally!.right} {predictors[0].predictionTally!.right > 1 ? 'justes' : 'juste'} sur {predictors[0].predictionTally!.total}
            </span>
          </p>
        )}

        </div>

        {/* Podium Ranking Breakdown */}
        <div className="bg-slate-800/80 rounded-2xl p-4 border border-slate-700/80 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 text-left">
            CLASSEMENT FINAL
          </h3>

          <div className="space-y-2">
            {sortedPlayers.map((p, rank) => {
              const pAvatar = AVATARS.find(a => a.id === p.avatarId) || AVATARS[0];
              const medals = ['🥇', '🥈', '🥉', '4️⃣'];

              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border ${
                    rank === 0 ? 'bg-amber-500/10 border-amber-500 text-amber-300 font-bold' : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-lg">{medals[rank] || `${rank + 1}.`}</span>
                    <span className="text-xl">{pAvatar.emoji}</span>
                    <span className="min-w-0 break-words text-left text-sm font-bold">{p.name}</span>
                  </div>

                  <div className="shrink-0 whitespace-nowrap pl-2 text-right text-xs font-semibold leading-snug">
                    <div>{Math.min(p.wedges.length, wedgesToWin)}/{wedgesToWin} {wedgesToWin === 1 ? 'emblème' : 'emblèmes'}</div>
                    <div className="opacity-80">{p.score} pts</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        </div>

        {/* Action Buttons — le serveur réserve les deux à l'organisateur. Les
            afficher à tout le monde produisait un clic sans effet et sans
            explication : les autres attendent, et on le leur dit. */}
        {!isHost ? (
          <p className="pt-2 text-center text-xs font-semibold text-slate-400">
            L’organisateur peut relancer une partie ou ramener la table au salon.
          </p>
        ) : (
        <div className="sticky bottom-0 flex flex-col gap-3 bg-slate-900 py-2 sm:flex-row">
          <button
            onClick={onPlayAgain}
            className="flex-1 py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm rounded-2xl flex items-center justify-center gap-2 shadow-xl transition-all"
          >
            <RotateCcw className="w-4 h-4 stroke-[3]" /> Rejouer une Partie
          </button>
          <button
            onClick={onReturnToLobby}
            className="flex-1 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm rounded-2xl flex items-center justify-center gap-2 transition-all"
          >
            <Home className="w-4 h-4" /> Retour au Salon
          </button>
        </div>
        )}
      </div>
    </div>
      {/* Hors de `.tablet-ui`, qui grossirait aussi le camembert géant. */}
      {isOpening && (
        <CorrectCelebration
          celebration={{ id: 'victoire', player: winner, wedge: null, isVictory: true }}
          categories={resolveBoardCategories(gameState.boardCategories)}
          wedgesToWin={wedgesToWin}
          onDone={() => setIsOpening(false)}
        />
      )}
    </>
  );
};
