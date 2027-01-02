import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, CheckCircle2, Gift, HelpCircle, Timer, WifiOff, XCircle } from 'lucide-react';
import { GameState } from '../types';
import { PredictionReveal, PredictionWaiting } from './Predictions';
import { AVATARS } from '../data/avatars';
import { CATEGORIES } from '../data/categories';
import { resolveBoardCategories } from '../data/boards';
import { PREDICTION_STREAK_GOAL } from '../server/predictions';
import { friendHelpText } from './FriendHelp';
import { BONUS_LOOK, BONUS_ROSTER } from '../server/bonuses';
import { cardReaderId, isCardReadAloud } from '../server/turnRoles';
import { resolveQuestionTimerSeconds } from '../utils/questionTimer';
import { typeset, typesetExplanation } from '../utils/displayText';
import { useMediaQuery, usePrefersReducedMotion } from '../utils/motion';
import { CITIES_ART } from '../data/citiesLayout';
import { useFitZoom } from '../utils/useFitZoom';
import { GameCanvasBoard } from './GameCanvasBoard';
import { PlayerWedgeBadge } from './PlayerWedgeBadge';
import { Celebration, CorrectCelebration, prepareFireworks } from './CorrectCelebration';
import { VerdictBanner } from './VerdictBanner';
import { useReadingSeconds } from '../utils/useReadingSeconds';
import { SurpriseWheelDisc, useSurpriseWheel } from './SurpriseWheel';

interface TableScreenProps {
  gameState: GameState;
  /** La carte attend que le pion ait fini sa marche, comme sur les téléphones. */
  isCardVisible: boolean;
  /** Code du salon, pause et réglages : au bas de la colonne, loin du plateau. */
  menu: React.ReactNode;
}

const LETTERS = ['A', 'B', 'C', 'D'];
const noop = () => {};

/** Secondes restantes, ou `null` quand aucun décompte ne court. */
function useRemainingSeconds(gameState: GameState): number | null {
  const duration = resolveQuestionTimerSeconds(gameState.settings.timerSeconds);
  const startedAt = gameState.phase === 'question' ? gameState.questionStartTime : null;
  const isRunning = duration > 0 && typeof startedAt === 'number';
  // En pause, le décompte se fige : le serveur décalera le départ à la reprise.
  const pausedAt = gameState.isPaused ? gameState.pausedAt ?? null : null;
  const read = () => (isRunning
    ? Math.max(0, Math.min(duration, Math.ceil(duration - ((pausedAt ?? Date.now()) - startedAt) / 1000)))
    : null);
  // On regarde souvent, pour être à l'heure ; l'écran, lui, ne se refait qu'au changement.
  const [, setShown] = useState(read);

  useEffect(() => {
    if (!isRunning || pausedAt !== null) return;
    const ticker = setInterval(() => setShown(read()), 250);
    return () => clearInterval(ticker);
  }, [isRunning, startedAt, pausedAt, duration]);

  return read();
}

/**
 * L'écran posé au milieu de la table (mode tablette).
 *
 * Il ne se touche pas : il montre. Contrairement aux téléphones, où la carte
 * recouvre tout, le plateau y reste visible en permanence — c'est sa raison
 * d'être — et la carte se lit à côté.
 *
 * Le plateau prend toute la hauteur tant qu'on y joue, et ne se resserre que le
 * temps d'une carte. Une taille unique le condamnait à celle du pire moment :
 * signalé en partie, « le plateau de jeu n'est pas assez grand ».
 *
 * La solution ne s'y affiche qu'une fois la réponse donnée. Ce n'est pas une
 * précaution d'affichage : le serveur ne la lui envoie pas avant
 * (`gameStateView.ts`).
 */
export const TableScreen: React.FC<TableScreenProps> = ({ gameState, isCardVisible, menu }) => {
  const activePlayer = gameState.players[gameState.activePlayerIndex] || gameState.players[0];
  const remaining = useRemainingSeconds(gameState);
  const reducedMotion = usePrefersReducedMotion();
  const [isDieFlying, setIsDieFlying] = useState(false);
  // La même roue pour une case Surprise et pour cinq pronostics justes d'affilée.
  const predictionWheel = gameState.phase === 'rolling' ? gameState.predictionWheel ?? null : null;
  const awarded = predictionWheel ? predictionWheel.awarded : gameState.bonusAwardedThisTurn;
  const wheelSpin = useSurpriseWheel(predictionWheel ?? gameState.surpriseWheel, awarded);
  const boardCategories = resolveBoardCategories(gameState.boardCategories);

  const question = gameState.currentQuestion;
  const isEvaluating = gameState.phase === 'evaluating';
  const showCard = Boolean(question) && (isEvaluating || (gameState.phase === 'question' && isCardVisible));
  const showWheel = predictionWheel !== null || (showCard && !isEvaluating
    && gameState.settings.enableBonuses === true
    && gameState.surpriseSpinThisTurn === true
    && (gameState.questionStartTime ?? null) === null);
  const recap = gameState.lastQuestionRecap;
  // Le serveur crédite le bonus dès l'arrivée sur la case Surprise. L'afficher
  // aussitôt dans les scores annoncerait le lot avant que la roue ait tourné.
  const isWheelPending = predictionWheel !== null
    || (gameState.surpriseSpinThisTurn === true && (gameState.questionStartTime ?? null) === null);
  const secretBonus = isWheelPending && !wheelSpin.settled ? awarded : null;
  const { boxRef, contentRef } = useFitZoom([
    gameState.phase, gameState.lastAnswerResult?.isCorrect, question?.id, showCard, showWheel, wheelSpin.settled, recap?.question,
    gameState.predictions?.bets.length, gameState.activePlayerIndex, gameState.bigLeapThisTurn, gameState.activeQuestionBonus?.type, gameState.readerId,
    ...gameState.players.map(player => `${player.name}${player.isConnected}${Object.values(player.bonuses ?? {})}${player.predictionStreak}${player.wheelSpins}`),
  ].join('|'));

  // À côté d'une carte, les scores se réduisent à une ligne par paire : la
  // question est ce qu'on lit de loin.
  const isCompact = showCard;
  const isBigTable = gameState.players.length > 4;
  // Les six villes sont en rectangle : couchées, elles prennent toute la largeur et les scores
  // passent dessous ; pendant une carte, elles se rangent à côté d'elle.
  const isLandscape = useMediaQuery('(orientation: landscape)');
  const isCities = gameState.settings.boardType === 'cities';
  const ratio = CITIES_ART.views[isLandscape ? 'paysage' : 'portrait'].ratio;
  const isScoresBelow = isCities && isLandscape && !showCard && !showWheel;
  const citiesWidth = isLandscape
    ? isScoresBelow ? `min(calc(100vw - 1rem), calc((100dvh - 12.5rem) * ${ratio}))` : 'min(54vw, calc(100vw - 27rem))'
    : `min(calc(100vw - 1rem), calc((${showCard ? '40dvh' : isBigTable ? '100dvh - 23rem' : '100dvh - 19rem'}) * ${ratio}))`;

  // La fête vit ici et non dans la carte : le joueur enchaîne souvent avant la fin, et la
  // carte disparaît avec elle. Seul un verdict corrigé en « raté » l'interrompt.
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const verdict = isEvaluating ? gameState.lastAnswerResult : null;
  // Une tablette rechargée devant un verdict déjà donné ne le refête pas.
  const isVerdictOld = useRef(verdict !== null);
  useEffect(() => { void prepareFireworks().catch(() => {}); }, []);
  useEffect(() => {
    // Le dé du joueur suivant est lancé : la table doit le voir rouler.
    if (gameState.phase === 'moving' || gameState.phase === 'game_over' || gameState.predictionWheel) setCelebration(null);
    if (isVerdictOld.current) {
      isVerdictOld.current = false;
      return;
    }
    if (!verdict || !question) return;
    setCelebration(verdict.isCorrect && !reducedMotion
      ? { id: question.id, player: activePlayer, wedge: verdict.earnedWedge }
      : null);
  }, [gameState.phase, question?.id, verdict?.isCorrect, gameState.predictionWheel?.startedAt]);

  if (!activePlayer) return null;

  return (
    <main className={`flex min-h-0 w-full flex-1 flex-col items-center gap-3 p-2 ${isScoresBelow ? '' : 'landscape:flex-row landscape:items-stretch'}`}>
      {/* `layout` glisse d'une taille à l'autre par une transformation : le plateau
          ne se redessine qu'une fois, à sa taille d'arrivée. */}
      <motion.div
        layout
        style={isCities ? { width: citiesWidth } : undefined}
        transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
        className={`shrink-0 self-center ${
          isCities ? '' : showCard
            ? 'w-[min(calc(100vw-1rem),42dvh)] landscape:w-[min(calc(100dvh-1rem),60vw)]'
            : `${isBigTable ? 'w-[min(calc(100vw-1rem),calc(100dvh-23rem))]' : 'w-[min(calc(100vw-1rem),calc(100dvh-19rem))]'} landscape:w-[min(calc(100dvh-1rem),calc(100vw-17rem))]`
        }`}
      >
        <GameCanvasBoard
          gameState={gameState}
          currentUserId=""
          onRollDice={noop}
          onSelectTile={noop}
          onUseBonus={noop}
          isTableScreen
          onRevealChange={setIsDieFlying}
        />
      </motion.div>

      <div className={`flex min-h-0 w-full min-w-0 flex-1 gap-2 ${isScoresBelow ? 'flex-row items-stretch' : 'flex-col'}`}>
      <div ref={boxRef} className="min-h-0 w-full flex-1 overflow-y-auto">
      <div ref={contentRef} className={isScoresBelow ? 'grid grid-cols-2 items-start gap-3' : 'flex flex-col gap-3'}>
        {showWheel ? (
          <section className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-pink-500/40 bg-slate-900 p-5 text-center">
            <p className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-pink-300">
              <Gift className="h-5 w-5" /> La roue de {activePlayer.name}
            </p>
            <SurpriseWheelDisc spin={wheelSpin} size={240} pointerColor="#FFFFFF" />
            <p className="text-xl font-black text-white">
              {wheelSpin.settled
                ? awarded
                  ? `🎉 Gagné : ${BONUS_LOOK[awarded].label} !`
                  : '😅 Case vide — pas de bonus cette fois.'
                : wheelSpin.spinning
                  ? 'La roue tourne…'
                  : `${activePlayer.name}, lancez la roue sur votre téléphone`}
            </p>
          </section>
        ) : showCard && question ? (
          <TableCard gameState={gameState} remaining={remaining} />
        ) : (
          <section className="space-y-3 rounded-3xl bg-slate-900 p-4">
            <div className="flex items-center gap-4">
              <span
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border-2 border-amber-400 text-4xl"
                style={{ backgroundColor: activePlayer.color }}
              >
                {AVATARS.find(a => a.id === activePlayer.avatarId)?.emoji || '🦁'}
              </span>
              <div className="min-w-0">
                {/* « Christelle » s'affichait « Chris… » : un prénom long rétrécit avant d'être coupé. */}
                <h2 data-fit className={`truncate font-black text-white ${activePlayer.name.length > 8 ? 'text-lg' : activePlayer.name.length > 6 ? 'text-2xl' : 'text-3xl'}`}>{activePlayer.name}</h2>
                <p className="text-base font-bold text-amber-300">
                  {!activePlayer.isConnected
                    ? 'a perdu la connexion, on l’attend…'
                    : gameState.phase === 'rolling'
                      ? gameState.settings.enableBonuses && (activePlayer.wheelSpins ?? 0) > 0
                        ? '🎡 a gagné un tour de roue en pronostics !'
                        : 'lance le dé sur son téléphone'
                      : isDieFlying
                        ? 'a lancé le dé…'
                      : gameState.phase === 'moving'
                        ? gameState.bigLeapThisTurn
                          ? '🦘 Grand saut ! choisit sa case sur son téléphone'
                          : 'choisit sa case sur son téléphone'
                        : gameState.phase === 'city'
                          ? '🏙️ entre en ville et choisit sa catégorie'
                        : 'avance…'}
                </p>
              </div>
            </div>
            {recap && (
              <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-4">
                <p className="text-sm font-semibold text-slate-400">
                  {recap.isCorrect ? '✅' : '❌'} {recap.playerName} · {typeset(recap.question)}
                </p>
                <p className="mt-1 text-xl font-black text-emerald-300">{recap.answer}</p>
                {recap.explanation && (
                  <p className="mt-2 text-base font-medium leading-relaxed text-slate-300">{typesetExplanation(recap.explanation)}</p>
                )}
              </div>
            )}
          </section>
        )}

        <ul className={`grid gap-2 ${isCompact ? isBigTable ? 'grid-cols-3' : 'grid-cols-2' : isScoresBelow ? isBigTable ? 'grid-cols-3' : 'grid-cols-2' : isBigTable ? 'grid-cols-4 landscape:grid-cols-1' : 'grid-cols-2 landscape:grid-cols-1'}`}>
          {gameState.players.map((player, index) => {
            const bonuses = (gameState.settings.enableBonuses ? BONUS_ROSTER : [])
              .map(type => ({
                type,
                count: (player.bonuses?.[type] ?? 0)
                  - (type === secretBonus && player.id === activePlayer.id ? 1 : 0),
              }))
              .filter(({ count }) => count > 0);
            return (
              <li
                key={player.id}
                className={`flex items-center justify-between rounded-2xl border ${isCompact || isBigTable ? 'gap-1.5 p-2' : 'gap-2 p-2.5'} ${
                  index === gameState.activePlayerIndex
                    ? 'border-amber-500 bg-slate-800 ring-2 ring-amber-500/40'
                    : 'border-slate-800 bg-slate-900'
                }`}
              >
                <div className={`flex min-w-0 items-center ${isCompact || isBigTable ? 'gap-1.5' : 'gap-2.5'}`}>
                  <span
                    className={`flex shrink-0 items-center justify-center rounded-full ${isCompact ? 'h-3 w-3' : isBigTable ? 'h-8 w-8 text-base' : 'h-10 w-10 text-xl'}`}
                    style={{ backgroundColor: player.color }}
                  >
                    {!isCompact && (AVATARS.find(a => a.id === player.avatarId)?.emoji || '🦁')}
                  </span>
                  <div className="min-w-0">
                    <p className={`flex items-center gap-1.5 font-bold text-slate-100 ${isCompact ? 'text-sm' : 'text-base'}`}>
                      <span data-fit className="truncate">{player.name}</span>
                      {!player.isConnected && <WifiOff className="h-3.5 w-3.5 shrink-0 text-red-400" />}
                    </p>
                    <p className="text-sm font-semibold text-slate-400">
                      {Math.min(player.wedges.length, gameState.settings.wedgesToWin || 6)}/{gameState.settings.wedgesToWin || 6}
                      {!isCompact && bonuses.map(({ type, count }) => ` · ${BONUS_LOOK[type].emoji} ${count}`)}
                      {/* La série ne s'affiche qu'à l'approche du but : c'est là qu'elle se suit. */}
                      {!isCompact && gameState.settings.enableBonuses && (player.predictionStreak ?? 0) >= PREDICTION_STREAK_GOAL - 2
                        && ` · 🔮 ${player.predictionStreak}/${PREDICTION_STREAK_GOAL}`}
                    </p>
                  </div>
                </div>
                <PlayerWedgeBadge wedges={player.wedges} size={isCompact ? 26 : isBigTable ? 36 : 52} categories={boardCategories} />
              </li>
            );
          })}
        </ul>
      </div>
      </div>
      {menu}
      </div>
      <AnimatePresence>
      {celebration && (
        <CorrectCelebration
          key={celebration.id}
          celebration={celebration}
          categories={boardCategories}
          wedgesToWin={gameState.settings.wedgesToWin || 6}
          goal={isCities ? 'Place à la Dernière Manche' : undefined}
          onDone={() => setCelebration(null)}
        />
      )}
      </AnimatePresence>
    </main>
  );
};

/** La carte lue par toute la table : l'énoncé et les choix, jamais la solution avant la réponse. */
const TableCard: React.FC<{ gameState: GameState; remaining: number | null }> = ({ gameState, remaining }) => {
  const question = gameState.currentQuestion!;
  const activePlayer = gameState.players[gameState.activePlayerIndex];
  const category = CATEGORIES[question.categoryId] || CATEGORIES.histoire;
  const format = question.format ?? 'mcq';
  const result = gameState.phase === 'evaluating' ? gameState.lastAnswerResult : null;
  const hidden = gameState.activeQuestionBonus?.type === 'fifty_fifty'
    ? gameState.activeQuestionBonus.hiddenOptionIndexes
    : [];
  const readingSeconds = useReadingSeconds(result ? null : gameState.questionStartTime, gameState.isPaused ? gameState.pausedAt ?? null : null);
  const reader = isCardReadAloud(gameState.settings)
    ? gameState.players.find(player => player.id === cardReaderId(gameState))
    : undefined;

  return (
    <section className="overflow-hidden rounded-3xl border-[6px] bg-slate-900" style={{ borderColor: category.color }}>
      {/* Le verdict prend la place du bandeau : le nom et l'avatar y sont, en plus grand. */}
      {result && activePlayer ? (
        <VerdictBanner player={activePlayer} result={result} categories={resolveBoardCategories(gameState.boardCategories)} />
      ) : (
      <div
        className="flex items-center justify-between gap-3 px-4 pb-3 pt-1.5 text-slate-950"
        style={{ backgroundColor: category.color }}
      >
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-white text-2xl"
          style={{ backgroundColor: activePlayer?.color }}
        >
          {AVATARS.find(a => a.id === activePlayer?.avatarId)?.emoji || '🦁'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-black uppercase tracking-widest">{category.name}</p>
          <h2 data-fit className="line-clamp-2 break-words text-xl font-black leading-tight">Question pour {activePlayer?.name}</h2>
        </div>
        {remaining !== null && (
          <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xl font-black text-white ${
            remaining <= 5 ? 'bg-red-700' : 'bg-slate-950/85'
          }`}>
            {readingSeconds > 0 ? <><BookOpen className="h-5 w-5" /> Lecture</> : <><Timer className="h-5 w-5" /> {remaining}s</>}
          </span>
        )}
      </div>
      )}

      <div className="space-y-4 p-5">
        {reader && !result && (
          <p className="text-sm font-bold text-amber-300">
            {reader.isConnected
              ? `📖 ${reader.name} lit la carte à voix haute${readingSeconds > 0 ? ` · chrono dans ${readingSeconds} s` : ''}`
              : `📵 ${reader.name} a perdu la connexion : un autre joueur lira la carte s’il ne revient pas`}
          </p>
        )}
        {/* Un camembert est en jeu : toute la table doit le savoir avant la réponse. */}
        {gameState.activeQuestionBonus && !result && (
          <p className="rounded-xl bg-pink-500/20 px-3 py-2 text-lg font-black text-pink-100">
            {gameState.activeQuestionBonus.type === 'camembert_joker'
              ? '🏅 Joker ! Une bonne réponse rapporte un emblème'
              : gameState.activeQuestionBonus.type === 'help_friend'
              ? friendHelpText(gameState.activeQuestionBonus, question, gameState.players)
              : gameState.activeQuestionBonus.type === 'other_card'
              ? '🔄 Autre carte ! Voici une nouvelle question'
              : '🎯 50/50 ! Deux mauvaises réponses en moins'}
          </p>
        )}
        <p className="text-2xl font-black leading-snug text-white">{typeset(question.question)}</p>

        {format !== 'open' ? (
          <ul className={`grid gap-2.5 ${result?.isCorrect ? '' : 'portrait:grid-cols-2'}`}>
            {question.options.map((option, index) => {
              if (hidden.includes(index) && !result) return null;
              // Au verdict, la bonne réponse et celle du joueur suffisent, et se lisent de plus loin.
              if (result && index !== question.correctAnswerIndex && index !== result.selectedOption) return null;
              const isSolution = result !== null && index === question.correctAnswerIndex;
              const isMistake = result !== null && !isSolution && index === result.selectedOption;
              return (
                <li
                  key={index}
                  className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-lg font-bold ${
                    isSolution
                      ? 'border-emerald-400 bg-emerald-700 text-white'
                      : isMistake
                        ? 'border-red-400 bg-red-600 text-white'
                        : 'border-slate-700 bg-slate-800 text-slate-100'
                  }`}
                >
                  {format === 'mcq' && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/25 text-base font-black">
                      {LETTERS[index]}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">{typeset(option)}</span>
                  {isSolution && <CheckCircle2 className="h-6 w-6 shrink-0" />}
                  {isMistake && <XCircle className="h-6 w-6 shrink-0" />}
                </li>
              );
            })}
          </ul>
        ) : result ? (
          <p className="rounded-2xl bg-emerald-700 px-4 py-3 text-xl font-black text-white">{question.answer}</p>
        ) : (
          <p className="rounded-2xl border-2 border-dashed border-slate-700 px-4 py-3 text-base font-bold text-slate-300">
            Question ouverte : {activePlayer?.name} répond de vive voix.
          </p>
        )}

        {!result && gameState.predictions && (
          <PredictionWaiting bets={gameState.predictions.bets} players={gameState.players} />
        )}

        {result && (
          <>
            {gameState.predictions && (
              <PredictionReveal bets={gameState.predictions.bets} players={gameState.players} isCorrect={result.isCorrect} />
            )}
            {question.explanation && (
              <div className="rounded-2xl border border-amber-800/60 bg-amber-950/40 p-4">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-400">
                  <HelpCircle className="h-4 w-4" /> Le saviez-vous ?
                </p>
                <p className="mt-1 text-base font-medium leading-relaxed text-slate-200">{typesetExplanation(question.explanation)}</p>
              </div>
            )}
            <p className="text-sm font-bold text-amber-300">
              {activePlayer?.name}{reader && reader.id !== activePlayer?.id ? ` ou ${reader.name}` : ''} passe à la suite sur son téléphone
            </p>
          </>
        )}
      </div>
    </section>
  );
};
