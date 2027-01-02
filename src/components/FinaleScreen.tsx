import React, { useContext, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, CheckCircle2, Timer, XCircle } from 'lucide-react';
import { AVATARS } from '../data/avatars';
import { resolveBoardCategories } from '../data/boards';
import { CATEGORIES } from '../data/categories';
import { Finale, FinaleEntry, GameState, Player } from '../types';
import { FINALE_REVEAL_MS, FINALE_ROUNDS } from '../server/finale';
import { typeset, typesetExplanation } from '../utils/displayText';
import { EASE_OUT_SOFT, readableInk, safeCssColor, usePrefersReducedMotion } from '../utils/motion';
import { soundManager } from '../utils/sound';
import { useFitZoom } from '../utils/useFitZoom';
import { CATEGORY_ICONS } from './categoryIcons';
import { PawnStyleContext } from './pawnStyle';
import { QuestionPawn } from './QuestionPawn';

const LETTERS = ['A', 'B', 'C', 'D'];

interface FinaleScreenProps {
  gameState: GameState;
  currentUserId: string;
  isHost: boolean;
  onContinue: (round: number) => void;
  onOpenCard: () => void;
  onAnswer: (answer: { round: number; playerId: string; optionIndex: number; isFinal: boolean }) => void;
}

/** Secondes restantes d'une place, figées en pause. L'écran ne se refait que quand le chiffre change. */
function useSecondsLeft(startedAt: number | null, seconds: number, pausedAt: number | null): number {
  const read = () => (startedAt === null
    ? seconds
    : Math.max(0, Math.min(seconds, Math.ceil(seconds - ((pausedAt ?? Date.now()) - startedAt) / 1000))));
  const [, setShown] = useState(read);
  useEffect(() => {
    if (startedAt === null || pausedAt !== null) return;
    const ticker = setInterval(() => setShown(read()), 250);
    return () => clearInterval(ticker);
  }, [startedAt, seconds, pausedAt]);
  return read();
}

const Lives: React.FC<{ entry: FinaleEntry; className?: string }> = ({ entry, className = '' }) => (
  <span className={`inline-flex gap-0.5 leading-none ${className}`} role="img" aria-label={`${entry.lives} ${entry.lives > 1 ? 'vies' : 'vie'}`}>
    {Array.from({ length: entry.maxLives }, (_, index) => (
      <span key={index} aria-hidden="true" className={index < entry.lives ? '' : 'opacity-25 grayscale'}>❤️</span>
    ))}
  </span>
);

const Token: React.FC<{ player: Player; gameState: GameState; className: string }> = ({ player, gameState, className }) => {
  const { style } = useContext(PawnStyleContext);
  const categories = resolveBoardCategories(gameState.boardCategories);
  return (
    <span className={`relative block shrink-0 ${className}`}>
      {style === 'question' ? (
        <QuestionPawn color={player.color} avatarId={player.avatarId} wedges={player.wedges} categories={categories} />
      ) : (
        <span className="absolute inset-1 flex items-center justify-center rounded-full border-4 border-amber-300 text-3xl" style={{ backgroundColor: safeCssColor(player.color) }}>
          {AVATARS.find(avatar => avatar.id === player.avatarId)?.emoji || '🦁'}
        </span>
      )}
    </span>
  );
};

function statusOf(finale: Finale, entry: FinaleEntry, player: Player): { text: string; tone: string } {
  if (finale.step === 'intro') {
    return entry.playerId === finale.triggeredBy
      ? { text: 'lance la finale ⭐', tone: 'text-amber-300' }
      : { text: 'prêt à répondre', tone: 'text-slate-300' };
  }
  if (finale.step === 'reveal' && typeof entry.isCorrect === 'boolean') {
    if (entry.isCorrect) return entry.lives > 0 ? { text: 'bonne réponse ✓', tone: 'text-emerald-300' } : { text: 'bravo quand même', tone: 'text-slate-300' };
    return entry.isSaved
      ? { text: 'repêché !', tone: 'text-amber-300' }
      : { text: entry.lives > 0 ? 'une vie en moins' : 'éliminé', tone: 'text-red-300' };
  }
  if (entry.lives === 0) return { text: 'encourage 👏', tone: 'text-slate-300' };
  if (!player.isConnected) return { text: 'a perdu la connexion', tone: 'text-red-300' };
  if (entry.hasAnswered) return { text: 'a répondu ✓', tone: 'text-emerald-300' };
  return { text: 'réfléchit…', tone: 'text-amber-300' };
}

/**
 * La Dernière Manche (ADR 0019), sur la tablette comme dans chaque main.
 *
 * Toute la table joue en même temps : la tablette montre qui cherche encore et combien de
 * vies il reste, chaque téléphone ne montre que sa propre question. Sur un seul appareil,
 * on se le passe, et les verdicts tombent ensemble à la fin du tour.
 */
export const FinaleScreen: React.FC<FinaleScreenProps> = ({ gameState, currentUserId, isHost, onContinue, onOpenCard, onAnswer }) => {
  const finale = gameState.finale!;
  const isTable = gameState.isTableScreen === true;
  const isLocal = gameState.settings.isLocalMode === true;
  const playerOf = (entry: FinaleEntry) => gameState.players.find(player => player.id === entry.playerId);
  const isMine = (entry: FinaleEntry) => entry.playerId === currentUserId
    || ((isLocal || entry.playerId.startsWith('local_')) && isHost && !isTable);

  const answering = finale.step === 'question' && !isTable
    ? finale.entries.find(entry => entry.lives > 0 && !entry.hasAnswered && isMine(entry))
    : undefined;
  const own = isLocal || isTable ? undefined : finale.entries.find(entry => entry.playerId === currentUserId);
  const pausedAt = gameState.isPaused ? gameState.pausedAt ?? null : null;
  const waiting = finale.entries.filter(entry => entry.lives > 0 && !entry.hasAnswered);
  const clock = answering ?? waiting[0] ?? null;
  const secondsLeft = useSecondsLeft(clock?.startedAt ?? null, finale.seconds, pausedAt);

  useEffect(() => {
    if (finale.step !== 'reveal' || isTable) return;
    if (own?.isCorrect === true) soundManager.playCorrect();
    else if (own?.isCorrect === false) soundManager.playWrong();
  }, [finale.step, finale.round]);

  const { boxRef, contentRef } = useFitZoom(
    [finale.step, finale.round, gameState.players.length, gameState.isPaused, ...finale.entries.map(entry => `${entry.lives}${entry.hasAnswered}`)].join('|'),
    isTable,
  );

  const category = CATEGORIES[finale.categoryId] ?? CATEGORIES.histoire;
  const CategoryIcon = CATEGORY_ICONS[finale.categoryId];
  const categoryBadge = (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-black ${isTable ? 'text-2xl' : 'text-sm'}`}
      style={{ backgroundColor: category.color, color: readableInk(category.color) }}
    >
      <CategoryIcon size={isTable ? 28 : 18} color={readableInk(category.color)} strokeWidth={2.5} /> {category.name}
    </span>
  );

  const header = (
    <header className="flex items-center justify-between gap-3 rounded-3xl bg-slate-950/85 px-4 py-3">
      <h1 className={`font-black uppercase tracking-wide text-amber-300 ${isTable ? 'text-4xl' : 'text-xl'}`}>La Dernière Manche</h1>
      {finale.round > 0 && (
        <span className={`shrink-0 font-black text-white ${isTable ? 'text-3xl' : 'text-base'}`}>
          {finale.round > FINALE_ROUNDS ? 'Mort subite' : `Question ${finale.round}`}
        </span>
      )}
    </header>
  );

  const roster = (
    <ul className={`grid gap-2 ${isTable ? gameState.players.length > 4 ? 'grid-cols-3' : 'grid-cols-2 landscape:grid-cols-4' : 'grid-cols-2'}`}>
      {finale.entries.map(entry => {
        const player = playerOf(entry);
        if (!player) return null;
        const status = statusOf(finale, entry, player);
        const isOut = entry.lives === 0;
        return (
          <li
            key={entry.playerId}
            className={`flex items-center rounded-2xl border border-slate-700 ${isTable ? 'flex-col gap-1 p-3 text-center' : 'gap-2 p-2'} ${isOut ? 'bg-slate-900/80' : 'bg-slate-900'}`}
          >
            <Token player={player} gameState={gameState} className={`${isTable ? 'h-28 w-28' : 'h-12 w-12'} ${isOut ? 'opacity-40' : ''}`} />
            <div className="min-w-0 max-w-full">
              <p data-fit className={`truncate font-black ${isOut ? 'text-slate-400' : 'text-white'} ${isTable ? 'text-2xl' : 'text-sm'}`}>{player.name}</p>
              <Lives entry={entry} className={isTable ? 'text-2xl' : 'text-xs'} />
              <p className={`font-bold ${status.tone} ${isTable ? 'text-lg' : 'text-xs'}`}>{status.text}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );

  const trigger = gameState.players.find(player => player.id === finale.triggeredBy);
  const winner = gameState.players.find(player => player.id === finale.winnerId);

  let body: React.ReactNode;
  if (finale.step === 'intro') {
    body = (
      <section className={`space-y-3 rounded-3xl bg-slate-900 text-center ${isTable ? 'p-6' : 'p-4'}`}>
        <p className={`font-black leading-tight text-white ${isTable ? 'text-4xl' : 'text-2xl'}`}>
          {trigger?.name ?? 'Un joueur'} a tous ses emblèmes !
        </p>
        <ul className={`mx-auto max-w-2xl space-y-1.5 text-left font-bold text-slate-200 ${isTable ? 'text-2xl' : 'text-base'}`}>
          <li>❤️ Trois vies chacun, quatre pour {trigger?.name ?? 'qui a lancé la finale'}.</li>
          <li>📱 {isLocal ? 'Chacun répond à son tour, sur cet appareil.' : 'Tout le monde répond en même temps, à une question de son niveau.'}</li>
          <li>💔 Une erreur coûte une vie. Le dernier debout gagne.</li>
        </ul>
      </section>
    );
  } else if (finale.step === 'reveal') {
    body = (
      <>
        <section className={`rounded-3xl bg-slate-900 text-center ${isTable ? 'p-5' : 'p-4'}`}>
          <p className={`font-black leading-tight text-white ${isTable ? 'text-4xl' : 'text-xl'}`}>
            {winner
              ? `🏆 ${winner.name} remporte la finale !`
              : finale.entries.some(entry => entry.isSaved)
                ? 'Tombés ensemble : ils continuent !'
                : finale.entries.every(entry => typeof entry.isCorrect !== 'boolean' || entry.isCorrect)
                  ? 'Tout le monde a bon !'
                  : 'Voici les réponses'}
          </p>
        </section>
        <div className={`grid items-start gap-2 ${isTable ? 'landscape:grid-cols-2' : ''}`}>
        {(own?.question ? [own] : finale.entries.filter(entry => entry.question)).map(entry => (
          <RevealCard key={entry.playerId} entry={entry} playerName={playerOf(entry)?.name ?? ''} isDetailed={own === entry} isTable={isTable} />
        ))}
        </div>
      </>
    );
  } else if (answering) {
    body = answering.startedAt === null || !answering.question ? (
      <section className="space-y-4 rounded-3xl bg-slate-900 p-5 text-center">
        <Token player={playerOf(answering)!} gameState={gameState} className="mx-auto h-28 w-28" />
        <div>
          <h2 className="text-3xl font-black text-white">À {playerOf(answering)?.name} de répondre</h2>
          <p className="mt-1 text-sm font-semibold text-slate-300">Passez-lui l’appareil. Les autres ne regardent pas !</p>
        </div>
        <button
          type="button"
          disabled={gameState.isPaused}
          onClick={() => { soundManager.playClick(); onOpenCard(); }}
          className="min-h-14 w-full rounded-2xl bg-amber-400 text-lg font-black text-slate-950 disabled:opacity-50"
        >
          J’ai l’appareil, montrer ma question
        </button>
      </section>
    ) : (
      <AnswerCard
        key={`${finale.round}_${answering.playerId}`}
        entry={answering}
        name={isLocal || answering.playerId !== currentUserId ? playerOf(answering)?.name ?? '' : null}
        color={category.color}
        badge={categoryBadge}
        secondsLeft={secondsLeft}
        totalSeconds={finale.seconds}
        isPaused={gameState.isPaused === true}
        onPick={(optionIndex, isFinal) => onAnswer({ round: finale.round, playerId: answering.playerId, optionIndex, isFinal })}
      />
    );
  } else {
    const names = waiting.map(entry => playerOf(entry)?.name).filter(Boolean);
    body = (
      <section className={`space-y-3 rounded-3xl border-4 bg-slate-900 text-center ${isTable ? 'p-6' : 'p-4'}`} style={{ borderColor: category.color }}>
        {categoryBadge}
        <p className={`text-balance font-black leading-tight text-white ${isTable ? 'text-4xl' : 'text-xl'}`}>
          {isTable
            ? 'Tout le monde répond sur son téléphone, en même temps'
            : own && own.lives > 0 ? 'Réponse enregistrée !' : own ? 'Encouragez les derniers en course !' : 'La finale est en cours'}
        </p>
        {!isTable && names.length > 0 && <p className="text-sm font-bold text-slate-300">On attend {names.join(', ')}.</p>}
        {clock?.startedAt != null && <Countdown secondsLeft={secondsLeft} totalSeconds={finale.seconds} isTable={isTable} />}
      </section>
    );
  }

  const canContinue = !isTable && finale.step !== 'question';
  return (
    <div
      ref={boxRef}
      className={`min-h-0 w-full flex-1 ${isTable ? 'overflow-y-auto p-3' : 'mx-auto max-w-xl p-3 pb-20'}`}
    >
      <div ref={contentRef} className="flex flex-col gap-3">
        {header}
        {body}
        {(!answering || finale.step !== 'question') && roster}
        {isTable && finale.step !== 'question' && (
          <p className="rounded-2xl bg-slate-950/85 p-3 text-center text-xl font-bold text-amber-300">
            {finale.step === 'intro' ? 'Lancez la première question depuis un téléphone' : winner ? 'Découvrez le podium depuis un téléphone' : 'Passez à la suite depuis un téléphone'}
          </p>
        )}
        {canContinue && (
          <ContinueButton
            key={`${finale.step}_${finale.round}`}
            delayMs={finale.step === 'reveal' ? FINALE_REVEAL_MS + 200 : 0}
            isPaused={gameState.isPaused === true}
            label={finale.step === 'intro' ? 'Tout le monde est prêt, on y va !' : winner ? 'Voir le podium' : 'Question suivante'}
            onClick={() => onContinue(finale.round)}
          />
        )}
      </div>
    </div>
  );
};

/** Le bouton attend que le verdict ait pu se lire : le serveur refuserait de toute façon un appui trop prompt. */
const ContinueButton: React.FC<{ delayMs: number; isPaused: boolean; label: string; onClick: () => void }> = ({ delayMs, isPaused, label, onClick }) => {
  const [isReady, setIsReady] = useState(delayMs === 0);
  useEffect(() => {
    if (delayMs === 0) return;
    const timer = setTimeout(() => setIsReady(true), delayMs);
    return () => clearTimeout(timer);
  }, []);
  return (
    <button
      type="button"
      disabled={!isReady || isPaused}
      onClick={() => { soundManager.playClick(); onClick(); }}
      className="min-h-14 w-full rounded-2xl bg-amber-400 text-lg font-black text-slate-950 shadow-lg transition-opacity active:scale-[0.98] disabled:opacity-50"
    >
      {label}
    </button>
  );
};

/** La barre avance par à-coups d'une seconde : une animation continue coûtait dix fois le reste. */
const Countdown: React.FC<{ secondsLeft: number; totalSeconds: number; isTable?: boolean }> = ({ secondsLeft, totalSeconds, isTable = false }) => (
  <div className="space-y-1.5">
    <div className={`w-full overflow-hidden rounded-full bg-slate-700 ${isTable ? 'h-5' : 'h-2.5'}`}>
      <div
        className={`h-full origin-left rounded-full ${secondsLeft <= 5 ? 'bg-red-500' : 'bg-amber-400'}`}
        style={{ transform: `scaleX(${secondsLeft / totalSeconds})` }}
      />
    </div>
    <p className={`flex items-center justify-center gap-1.5 font-black ${secondsLeft <= 5 ? 'text-red-300' : 'text-slate-200'} ${isTable ? 'text-2xl' : 'text-sm'}`}>
      <Timer className={isTable ? 'h-7 w-7' : 'h-4 w-4'} /> {secondsLeft} s
    </p>
  </div>
);

const AnswerCard: React.FC<{
  entry: FinaleEntry;
  name: string | null;
  color: string;
  badge: React.ReactNode;
  secondsLeft: number;
  totalSeconds: number;
  isPaused: boolean;
  onPick: (optionIndex: number, isFinal: boolean) => void;
}> = ({ entry, name, color, badge, secondsLeft, totalSeconds, isPaused, onPick }) => {
  const question = entry.question!;
  const [choice, setChoice] = useState<number | null>(entry.choice ?? null);
  const reducedMotion = usePrefersReducedMotion();
  const isOver = secondsLeft === 0;
  return (
    <motion.section
      initial={{ opacity: 0, y: reducedMotion ? 0 : 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
      className="space-y-4 rounded-3xl border-4 bg-slate-900 p-4"
      style={{ borderColor: color }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {badge}
        <Lives entry={entry} className="text-lg" />
      </div>
      {name && <p className="text-sm font-black text-amber-300">{name}, à vous</p>}
      <p className="text-xl font-black leading-snug text-white">{typeset(question.question)}</p>
      <div className="grid gap-2.5">
        {question.options.map((option, index) => (
          <button
            key={index}
            type="button"
            disabled={isOver || isPaused}
            aria-pressed={choice === index}
            onClick={() => {
              soundManager.playClick();
              setChoice(index);
              // Le choix part tout de suite : il compte si le temps s'écoule avant « Valider ».
              onPick(index, false);
            }}
            className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left text-base font-bold ${
              choice === index ? 'border-amber-300 bg-amber-400 text-slate-950' : 'border-slate-700 bg-slate-800 text-slate-100'
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/25 font-black">{LETTERS[index]}</span>
            <span className="min-w-0 flex-1">{typeset(option)}</span>
          </button>
        ))}
      </div>
      <Countdown secondsLeft={secondsLeft} totalSeconds={totalSeconds} />
      <button
        type="button"
        disabled={choice === null || isOver || isPaused}
        onClick={() => { soundManager.playClick(); onPick(choice!, true); }}
        className="min-h-14 w-full rounded-2xl bg-emerald-500 text-lg font-black text-slate-950 disabled:bg-slate-700 disabled:text-slate-300"
      >
        {isOver ? 'Temps écoulé' : choice === null ? 'Choisissez une réponse' : 'Valider ma réponse'}
      </button>
    </motion.section>
  );
};

/** La carte d'un joueur une fois le verdict tombé : en entier dans sa main, en deux lignes ailleurs. */
const RevealCard: React.FC<{ entry: FinaleEntry; playerName: string; isDetailed: boolean; isTable: boolean }> = ({ entry, playerName, isDetailed, isTable }) => {
  const question = entry.question!;
  const given = entry.choice == null ? null : question.options[entry.choice];
  const Icon = entry.isCorrect ? CheckCircle2 : XCircle;
  return (
    <section className={`rounded-2xl border-2 bg-slate-900 ${entry.isCorrect ? 'border-emerald-500' : 'border-red-500'} ${isTable ? 'p-4' : 'p-3'}`}>
      <p className={`flex items-start gap-2 font-bold text-slate-200 ${isTable ? 'text-xl' : 'text-sm'}`}>
        <Icon className={`h-6 w-6 shrink-0 ${entry.isCorrect ? 'text-emerald-400' : 'text-red-400'}`} />
        <span>{!isDetailed && <strong className="text-amber-300">{playerName} · </strong>}{typeset(question.question)}</span>
      </p>
      <p className={`mt-1.5 font-black text-emerald-300 ${isTable ? 'text-2xl' : 'text-lg'}`}>{typeset(question.options[question.correctAnswerIndex])}</p>
      {!entry.isCorrect && (
        <p className={`font-semibold text-red-300 ${isTable ? 'text-lg' : 'text-sm'}`}>{given ? `Réponse donnée : ${typeset(given)}` : 'Pas de réponse à temps'}</p>
      )}
      {isDetailed && question.explanation && (
        <p className="mt-2 flex gap-2 text-sm font-medium leading-relaxed text-slate-300">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> {typesetExplanation(question.explanation)}
        </p>
      )}
    </section>
  );
};
