import React, { useState, useEffect, useRef } from 'react';
import { PredictionPad, PredictionReveal } from './Predictions';
import { FriendPicker, friendHelpText } from './FriendHelp';
import { TurnBackdrop } from './TurnBackdrop';
import { AVATARS } from '../data/avatars';
import { ActiveQuestionBonus, BonusType, GameState, Question, Player, CategoryId } from '../types';
import { CATEGORIES } from '../data/categories';
import { PlayerWedgeBadge } from './PlayerWedgeBadge';
import { LiveSpotlight } from './LiveSpotlight';
import { resolveReaderId } from '../server/turnRoles';
import { typeset, typesetExplanation } from '../utils/displayText';
import { SurpriseWheelDisc, useSurpriseWheel } from './SurpriseWheel';
import { BONUS_LOOK, jokerBlock } from '../server/bonuses';
import { soundManager } from '../utils/sound';
import { REACTION_EMOJIS } from '../config/reactions';
import { useReadingSeconds } from '../utils/useReadingSeconds';
import { resolveQuestionTimerSeconds } from '../utils/questionTimer';
import { Timer, CheckCircle2, XCircle, Sparkles, HelpCircle, ArrowRight, Eye, EyeOff, BookOpen, Gift, Undo2 } from 'lucide-react';

const LETTERS = ['A', 'B', 'C', 'D'];

interface QuestionModalProps {
  question: Question;
  /**
   * Le lecteur de la carte, tel que le serveur l'a fixé (`cardReaderId`). Absent,
   * il se déduit de l'ordre de la table.
   */
  readerId?: string | null;
  activePlayer: Player;
  timerSeconds: number;
  questionStartTime?: number | null;
  lastAnswerResult: {
    playerId: string;
    isCorrect: boolean;
    selectedOption: number;
    earnedWedge: CategoryId | null;
  } | null;
  isMyTurn: boolean;
  isReaderMode?: boolean;
  isLocalMode?: boolean;
  /** Mode tablette : la question se lit au milieu de la table, pas sur ce téléphone. */
  isCardOnTable?: boolean;
  /** La tablette a perdu la connexion : la question ne s'y lit plus, le lecteur la donne. */
  isTableScreenOffline?: boolean;
  /** Partie en pause : le serveur décalera le décompte à la reprise, l'écran l'arrête. */
  isPaused?: boolean;
  /** Présent pour l'organisateur seul : la carte recouvre l'en-tête, et son bouton. */
  onResume?: () => void;
  allPlayers?: Player[];
  currentUserId?: string;
  onSubmitAnswer: (optionIndex: number) => void;
  /** La réponse touchée, avant validation ; `-1` quand elle est annulée. */
  onSelectAnswer?: (optionIndex: number) => void;
  /** Les pronostics visibles d'ici, et de quoi en poser un quand on regarde. */
  predictions?: GameState['predictions'];
  onPredict?: (willKnow: boolean) => void;
  /** Fermeture des paris, à l'heure de cet appareil ; `null` tant que la carte attend. */
  predictionsCloseAt?: number | null;
  /** « J'ai fini de lire » : lance le chrono. */
  onFinishReading?: () => void;
  /** Fourni à ceux qui regardent : la carte couvre le bouton de réactions du plateau. */
  onReact?: (emoji: string) => void;
  onUseBonus: (bonusType: BonusType, helperId?: string) => void;
  /** Ceux que le joueur peut appeler à l'aide (`friendHelp.ts`). */
  helpers?: readonly Player[];
  /** L'ami appelé montre la réponse qu'il donnerait. */
  onGiveAdvice?: (optionIndex: number) => void;
  onNextTurn: () => void;
  /** Fourni au seul lecteur, quand le verdict peut encore se corriger. */
  onReviseVerdict?: (isCorrect: boolean) => void;
  /** Le joueur actif signale la fin de la roue surprise pour lancer le minuteur. */
  onSurpriseWheelDone?: () => void;
  /** Le joueur actif lance la roue ; le serveur en retient l'instant pour tous. */
  onSpinSurpriseWheel?: () => void;
  /** Nombre de camemberts requis pour gagner : dit si le Joker sert encore. */
  /** Ce qui rendrait le Joker inutile sur cette carte (`jokerBlock`). */
  jokerBlocked?: ReturnType<typeof jokerBlock>;
  bonusesEnabled?: boolean;
  bonusAwardedThisTurn?: BonusType | null;
  surpriseSpinThisTurn?: boolean;
  /** La roue du tour, décidée par le serveur : quartier d'arrivée et instant du lancer. */
  surpriseWheel?: { slot: number; startedAt: number | null } | null;
  /** La réponse déjà touchée, rendue par le serveur à qui recharge sa page. */
  initialChoice?: number | null;
  pausedAt?: number | null;
  activeQuestionBonus?: ActiveQuestionBonus | null;
}

export const QuestionModal: React.FC<QuestionModalProps> = ({
  question,
  activePlayer,
  timerSeconds,
  questionStartTime,
  lastAnswerResult,
  isMyTurn,
  isReaderMode = false,
  isLocalMode = false,
  isCardOnTable = false,
  isTableScreenOffline = false,
  isPaused = false,
  onResume,
  allPlayers = [],
  readerId: pinnedReaderId,
  currentUserId,
  onSubmitAnswer,
  onSelectAnswer,
  predictions,
  onPredict,
  predictionsCloseAt = null,
  onFinishReading,
  onReact,
  onUseBonus,
  helpers = [],
  onGiveAdvice,
  onNextTurn,
  onReviseVerdict,
  onSurpriseWheelDone,
  onSpinSurpriseWheel,
  jokerBlocked = null,
  bonusesEnabled = false,
  bonusAwardedThisTurn = null,
  surpriseSpinThisTurn = false,
  surpriseWheel = null,
  initialChoice = null,
  pausedAt = null,
  activeQuestionBonus = null,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(initialChoice);
  const [localReaderReady, setLocalReaderReady] = useState(false);
  // The reader's solution is shown only while the button is held down. Phones
  // get put flat on the table between two questions, and a permanently
  // highlighted answer was simply read by the player who had to guess it.
  const [isSolutionHeld, setIsSolutionHeld] = useState(false);
  // Vrai/Faux en mode lecteur : les deux choix restent cachés tant que le
  // lecteur n'a pas révélé au moins une fois la bonne réponse. Le premier
  // maintien les déverrouille ; ils restent ensuite affichés pour trancher.
  const [hasRevealedOnce, setHasRevealedOnce] = useState(false);
  // Boîte mystère : le bonus gagné se dévoile en lançant une roue. Le serveur a
  // déjà décidé du résultat *et* du quartier ; la roue ne fait que le révéler
  // avec du panache, sur tous les écrans à la fois.
  const [wheelDismissed, setWheelDismissed] = useState(false);
  // L'inventaire des bonus vit dans un popup ouvert par un bouton en bas de
  // carte, au lieu d'occuper en permanence l'espace de la question.
  const [bonusPickerOpen, setBonusPickerOpen] = useState(false);

  const category = CATEGORIES[question.categoryId] || CATEGORIES.histoire;
  const format = question.format ?? 'mcq';
  const isMcqFormat = format === 'mcq';
  const isBooleanFormat = format === 'boolean';
  const isOpenFormat = format === 'open';

  // Determine if current client is the active player
  const isIActivePlayer = !localReaderReady && (isMyTurn || (currentUserId ? activePlayer.id === currentUserId : false) || activePlayer.id.startsWith('local_'));

  // The reader is the player seated just *before* the one being questioned, so
  // the card is handed over in table order. The server pins them when the card
  // is drawn (`cardReaderId`) and that is who receives the solution; the local
  // fallback only serves states that predate the field.
  const activeIndex = allPlayers.findIndex(p => p.id === activePlayer.id);
  const readerId = pinnedReaderId !== undefined
    ? pinnedReaderId
    : activeIndex >= 0 ? resolveReaderId(allPlayers, activeIndex) : null;
  // Le lecteur vient de perdre la connexion : la table l'attend quelques
  // secondes avant que le rôle ne passe au joueur suivant.
  const isReaderAway = Boolean(
    readerId && allPlayers.find(p => p.id === readerId)?.isConnected === false,
  );
  const readerPlayer = allPlayers.find(p => p.id === readerId) ?? activePlayer;

  // Determine if current client is the designated Reader (MUST be a non-active player when Reader Mode is ENABLED).
  // The match is exact: a spectator who wrongly believed they were the reader
  // used to be told to read a card the server never sent them.
  const isIReader = Boolean(
    isReaderMode &&
    (
      (isLocalMode && localReaderReady) ||
      (
        !isIActivePlayer &&
        (
          readerPlayer.id === currentUserId
          // Pass-and-play seats own no socket: the host acts on their behalf.
          || (readerPlayer.id.startsWith('local_') && readerPlayer.id !== activePlayer.id)
        )
      )
    )
  );

  // La carte du joueur actif est masquée en mode lecteur jusqu'à la réponse, et
  // sans bouton pour la révéler : c'est tout l'intérêt du mode.
  //
  // Mais elle ne se masque que s'il y a quelqu'un pour la lire. Sans lecteur —
  // partie solo, ou tous les autres joueurs déconnectés —, le joueur actif restait
  // devant « Option A / Option B / Option C / Option D » sans que personne ne
  // puisse lui lire l'énoncé : sans minuteur, le tour ne pouvait plus avancer que
  // par un choix à l'aveugle. Les cartes ouvertes avaient déjà leur filet (« passer
  // la question »), les QCM et les Vrai/Faux n'en avaient aucun. Faute de lecteur,
  // la carte s'affiche donc normalement, comme hors mode lecteur.
  //
  // Devant la tablette, tous les téléphones se taisent sauf celui du lecteur :
  // l'énoncé est au milieu de la table (`isQuestionOffPhones`).
  const isCardMasked = !lastAnswerResult && !isIReader && Boolean(
    isCardOnTable || (isReaderMode && isIActivePlayer && readerId !== null),
  );
  // Les réponses en grandes touches ; l'énoncé, lui, reste sur la table.
  const isHelper = activeQuestionBonus?.type === 'help_friend' && activeQuestionBonus.helperId === currentUserId
    && !lastAnswerResult && helpers.some(helper => helper.id === currentUserId);
  // L'ami appelé reçoit les mêmes touches : il montre une réponse au lieu de la donner.
  const showsAnswerPad = !isOpenFormat && ((isCardMasked && isCardOnTable) || (isHelper && !isIActivePlayer));
  const questionPlace = isTableScreenOffline
    ? `${readerPlayer.name} lit la question à voix haute.`
    : 'La question est sur la tablette.';
  const isAnswered = lastAnswerResult !== null;
  // Case Surprise : tant que la roue n'est pas terminée, le serveur laisse
  // `questionStartTime` à null. Le minuteur reste alors gelé sur toute la table
  // — le décompte ne doit pas courir pendant que la roue tourne.
  const surpriseTimerPending = surpriseSpinThisTurn === true
    && (questionStartTime === null || questionStartTime === undefined);
  const canAnswer = isMyTurn || isIReader;
  // L'écran « passez l'appareil » du mode local : rien ne doit s'afficher par
  // dessus, sans quoi le joueur interrogé verrait ce qui ne lui est pas destiné.
  // Sans lecteur possible, l'écran demandait de passer l'appareil au joueur actif
  // lui-même : une partie solo en mode lecteur s'ouvrait sur « Passez l'appareil à
  // Papa » alors que Papa le tenait déjà.
  const showLocalReaderGate = Boolean(
    isReaderMode && isLocalMode && !localReaderReady && !lastAnswerResult && readerId !== null,
  );
  // Dépenser un bonus n'est pas répondre : le lecteur peut trancher une réponse
  // orale, mais l'inventaire appartient au joueur actif seul. En pass & play, un
  // seul appareil circule et c'est le joueur actif qui l'a en main.
  const canUseBonus = isIActivePlayer || isLocalMode;
  // The server strips the solution from everyone but the reader, so this is
  // absent for spectators even though the type says otherwise.
  const solutionIndex = typeof question.correctAnswerIndex === 'number'
    ? question.correctAnswerIndex
    : null;
  // Le maintien-pour-révéler ne concerne que les cartes à options : une carte
  // ouverte a son propre dévoilement, suivi d'un jugement réussi / raté.
  const canHoldToReveal = isIReader && !isAnswered && solutionIndex !== null && !isOpenFormat;
  // Qui détient la réponse d'une carte ouverte (le lecteur) peut la révéler puis
  // trancher. Le serveur retire `answer` à tout autre client.
  const canJudgeOpen = isOpenFormat && !isAnswered && canAnswer && typeof question.answer === 'string';

  // Respect the host's choice in every mode. In local reader mode the timer
  // already waits until the device has been handed over and the reader is ready.
  const effectiveTimerSeconds = resolveQuestionTimerSeconds(timerSeconds);

  // Le temps de la lecture, le chrono est posé mais ne court pas encore.
  const readingSeconds = useReadingSeconds(isAnswered ? null : questionStartTime, isPaused ? pausedAt : null);
  const showsReadingDone = isIReader && !isAnswered && readingSeconds > 0 && selectedIdx === null;

  const [timeLeft, setTimeLeft] = useState<number>(() => {
    if (effectiveTimerSeconds <= 0) return 999;
    if (questionStartTime && !(isReaderMode && isLocalMode)) {
      const elapsed = Math.max(0, Math.floor((Date.now() - questionStartTime) / 1000));
      return Math.max(0, effectiveTimerSeconds - elapsed);
    }
    return effectiveTimerSeconds;
  });
  const timeLeftRef = useRef(timeLeft);
  const submitAnswerRef = useRef(onSubmitAnswer);
  const answerRoleRef = useRef({ isIActivePlayer, isIReader });

  // The interval below deliberately stays stable for the whole question. Refs
  // give it the latest role/callback without tearing it down every second.
  timeLeftRef.current = timeLeft;
  submitAnswerRef.current = onSubmitAnswer;
  answerRoleRef.current = { isIActivePlayer, isIReader };

  useEffect(() => {
    let initial = effectiveTimerSeconds <= 0 ? 999 : effectiveTimerSeconds;
    if (effectiveTimerSeconds > 0 && questionStartTime && !(isReaderMode && isLocalMode)) {
      const elapsed = Math.max(0, Math.floor((Date.now() - questionStartTime) / 1000));
      initial = Math.max(0, effectiveTimerSeconds - elapsed);
    }
    timeLeftRef.current = initial;
    setTimeLeft(initial);
  }, [question.id, effectiveTimerSeconds, questionStartTime, isReaderMode, isLocalMode]);

  // Countdown timer effect
  useEffect(() => {
    if (isPaused || effectiveTimerSeconds <= 0 || lastAnswerResult || (isReaderMode && isLocalMode && !localReaderReady) || surpriseTimerPending) return;

    let secondsOver = 0;
    const interval = setInterval(() => {
      let remaining = effectiveTimerSeconds;
      if (questionStartTime && !(isReaderMode && isLocalMode)) {
        const elapsed = Math.max(0, Math.floor((Date.now() - questionStartTime) / 1000));
        remaining = Math.max(0, effectiveTimerSeconds - elapsed);
      } else {
        remaining = Math.max(0, timeLeftRef.current - 1);
      }

      timeLeftRef.current = remaining;
      setTimeLeft(remaining);

      if (remaining <= 0) {
        // On redit la fin du temps tant que la carte est là : dite une seule fois pendant
        // une coupure, elle se perdait et la table restait figée à zéro.
        secondsOver += 1;
        if (secondsOver % 3 !== 1) return;
        const { isIActivePlayer: canActiveAnswer, isIReader: canReaderAnswer } = answerRoleRef.current;
        if ((canActiveAnswer || canReaderAnswer) && !lastAnswerResult) {
          // Le serveur connaît le choix en cours : le premier téléphone à sonner ne
          // parle pas pour l'autre.
          submitAnswerRef.current(-1);
        }
      } else if (remaining <= 6) {
        soundManager.playTick();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [
    question.id,
    effectiveTimerSeconds,
    questionStartTime,
    lastAnswerResult,
    isReaderMode,
    isLocalMode,
    localReaderReady,
    surpriseTimerPending,
    isPaused
  ]);

  const handleOptionClick = (idx: number) => {
    if (lastAnswerResult) return;
    setSelectedIdx(idx);
    onSelectAnswer?.(idx);
    soundManager.playClick();
  };

  const handleConfirmAnswer = () => {
    if (selectedIdx === null || lastAnswerResult) return;
    onSubmitAnswer(selectedIdx);
  };

  useEffect(() => {
    if (!lastAnswerResult) return;
    if (lastAnswerResult.isCorrect) {
      soundManager.playCorrect();
    } else {
      soundManager.playWrong();
    }
  }, [lastAnswerResult?.playerId, lastAnswerResult?.selectedOption, lastAnswerResult?.isCorrect]);

  useEffect(() => {
    setLocalReaderReady(false);
    setSelectedIdx(null);
    setIsSolutionHeld(false);
    setHasRevealedOnce(false);
    setWheelDismissed(false);
    setBonusPickerOpen(false);
  }, [question.id]);

  // Release the solution from anywhere, not only from the button: a finger that
  // slides off, a phone put down, a switch to another app. The answer must never
  // be left on screen because a pointerup landed somewhere else.
  useEffect(() => {
    if (!isSolutionHeld) return;
    // Relâcher masque la réponse et, du même coup, déverrouille les choix
    // Vrai/Faux : ils n'apparaissent qu'une fois le lecteur passé par la
    // révélation, sans jamais décaler la mise en page pendant le maintien.
    const release = () => { setIsSolutionHeld(false); setHasRevealedOnce(true); };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, [isSolutionHeld]);

  const timerPercent = effectiveTimerSeconds > 0 ? (timeLeft / effectiveTimerSeconds) * 100 : 100;
  const showTimer = effectiveTimerSeconds > 0 && !isAnswered;
  const fiftyFiftyCount = activePlayer.bonuses?.fifty_fifty ?? 0;
  const jokerCount = activePlayer.bonuses?.camembert_joker ?? 0;
  const otherCardCount = activePlayer.bonuses?.other_card ?? 0;
  const friendCount = helpers.length > 0 ? activePlayer.bonuses?.help_friend ?? 0 : 0;
  const jokerArmed = activeQuestionBonus?.type === 'camembert_joker';
  // Un 50/50 ne sert qu'aux QCM (il faut au moins deux distracteurs) ; le Joker
  // vaut pour tous les formats.
  // Un Joker ne vaut quelque chose que s'il peut encore rapporter un camembert :
  // celui qui les a tous, ou qui possède déjà celui de cette catégorie, le
  // dépenserait à vide. La même règle vaut côté serveur, qui refuse de le
  // consommer — ici elle évite d'abord de le proposer.
  const jokerCanEarn = jokerBlocked === null;
  const jokerUsable = jokerCount > 0 && jokerCanEarn;
  const hasUsableBonus = (isMcqFormat && fiftyFiftyCount > 0) || jokerUsable || otherCardCount > 0 || friendCount > 0;

  const wheelSpin = useSurpriseWheel(surpriseWheel, bonusAwardedThisTurn);
  // La roue est un rituel d'avant-question : jamais après la réponse. Sans le
  // garde `!isAnswered`, elle réapparaissait en phase « evaluating », car cette
  // phase remonte un nouveau modal (état local réinitialisé) alors que
  // `surpriseSpinThisTurn` reste vrai jusqu'au tour suivant.
  //
  // Elle s'affiche sur **tous** les écrans, et non plus sur celui du seul joueur
  // actif : signalé par le propriétaire du projet, « quand l'utilisateur lance sa
  // roue tout le monde devrait le voir ». Gagner un bonus est un moment de partie,
  // pas une notification privée. La condition de fermeture est donc commune, elle
  // aussi : le minuteur qui démarre. C'est le joueur actif qui le déclenche en
  // continuant, et `wheelDismissed` lui referme sa roue sans attendre l'aller-retour.
  const showWheelPopup = bonusesEnabled && surpriseTimerPending
    && !wheelDismissed && !isAnswered && !showLocalReaderGate;
  const hiddenOptionIndexes = activeQuestionBonus?.type === 'fifty_fifty'
    ? activeQuestionBonus.hiddenOptionIndexes
    : [];
  const hiddenOptionKey = hiddenOptionIndexes.join(',');

  useEffect(() => {
    if (selectedIdx !== null && hiddenOptionIndexes.includes(selectedIdx)) {
      setSelectedIdx(null);
    }
  }, [hiddenOptionKey, selectedIdx]);

  // La carte occupe tout l'écran en `fixed` : si la page dessous garde son
  // défilement, un glissé vers le bas déplace la carte sur iOS et son bandeau —
  // donc le minuteur — sort du champ. Signalé en partie : « durant cette
  // question, je ne voyais pas le timer ». On verrouille la page le temps de la
  // carte, en remettant la valeur d'avant pour ne rien casser au démontage.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.scrollTo(0, 0);
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div className="fixed inset-0 isolate z-50 flex justify-center bg-slate-950 animate-fadeIn sm:items-center sm:p-4">
      <TurnBackdrop player={activePlayer} />
      {showLocalReaderGate && (
        <div className="absolute inset-0 z-20 flex items-start justify-center overflow-y-auto bg-slate-950/95 p-4">
          <div className="my-auto w-full max-w-md space-y-4 rounded-3xl border-2 border-amber-500/50 bg-slate-900 p-5 text-center shadow-2xl">
            <div className="text-4xl">📱</div>
            <div>
              <h2 className="text-xl font-black text-white">Passez l’appareil à {readerPlayer.name}</h2>
              <p className="mt-1.5 text-sm text-slate-300">
                {readerPlayer.name} va lire la carte à voix haute pour {activePlayer.name}. Ne montrez pas l’écran au joueur interrogé.
              </p>
            </div>
            <button
              onClick={() => {
                soundManager.playClick();
                setLocalReaderReady(true);
              }}
              className="tap-target w-full rounded-2xl bg-amber-500 py-3.5 font-black text-slate-950 hover:bg-amber-400"
            >
              Je suis {readerPlayer.name}, afficher la carte
            </button>
          </div>
        </div>
      )}

      {/* A full-bleed sheet on a phone, a card on a larger screen. The header and
          the action bar stay put while only the question area scrolls, so the
          options and the validate button are always reachable — the card used to
          overflow a 667 px iPhone with no way to scroll to its bottom. */}
      <div role="dialog" aria-modal="true" aria-label={`Question pour ${activePlayer.name}`} className="relative flex h-full max-h-dvh w-full max-w-xl flex-col overflow-hidden border-4 border-t-0 bg-white dark:bg-slate-900 sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl sm:border-t-4 sm:shadow-2xl" style={{ borderColor: category.color }}>

        {/* La carte recouvre le bandeau de pause : sans rappel ici, on validait une
            réponse que le serveur ignorait, sans savoir pourquoi. */}
        {isPaused && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-950/90 p-6 text-center text-white">
            <p className="text-2xl font-black">⏸️ Partie en pause</p>
            {onResume ? (
              <button
                type="button"
                onClick={() => { soundManager.playClick(); onResume(); }}
                className="tap-target rounded-2xl bg-emerald-700 px-6 py-3 text-base font-black text-white hover:bg-emerald-600"
              >
                Reprendre la partie
              </button>
            ) : (
              <p className="text-sm font-semibold text-slate-300">L’organisateur la reprendra. Le chrono est arrêté.</p>
            )}
          </div>
        )}

        {/* Category Header — encre foncée : le blanc tombait à 1,92:1 sur le jaune
            d'Histoire et sous 3:1 sur trois autres couleurs. */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 px-3 py-2 text-slate-950 max-sm:pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 sm:py-3"
          style={{ backgroundColor: category.color }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {/* La carte porte la couleur de la catégorie ; la pastille, celle du joueur. */}
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-white text-lg"
              style={{ backgroundColor: activePlayer.color }}
              aria-hidden="true"
            >
              {AVATARS.find(a => a.id === activePlayer.avatarId)?.emoji || '🦁'}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-black uppercase tracking-widest">
                {category.name}
                {isReaderMode && ' · Mode lecteur'}
              </p>
              <h2 className="truncate text-sm font-extrabold leading-tight sm:text-base">
                Question pour {activePlayer.name} ({activePlayer.difficulty.toUpperCase()})
              </h2>
            </div>
          </div>

          {/* Timer Countdown Badge */}
          {showTimer && (
            <div className={`flex shrink-0 items-center gap-1 rounded-full bg-slate-950/85 px-2.5 py-1 text-sm font-black ${timeLeft <= 5 ? 'text-red-300' : 'text-white'}`}>
              {readingSeconds > 0 ? <BookOpen className="h-3.5 w-3.5" /> : <Timer className="h-3.5 w-3.5" />}
              <span>{readingSeconds > 0 ? 'Lecture' : `${timeLeft}s`}</span>
            </div>
          )}
        </div>

        {/* Live duo: the reader and the player being questioned. */}
        <LiveSpotlight />

        {/* Progress Timer Line */}
        {showTimer && (
          <div className="h-1 w-full shrink-0 bg-slate-200 dark:bg-slate-800">
            {/* Un cran par seconde, sans transition : enchaînée d'une seconde à l'autre, elle
                redessinait l'écran soixante fois par seconde pendant toute la carte, dix fois
                le coût du reste, et c'est la batterie des téléphones qui payait. */}
            <div
              className={`h-full w-full origin-left ${timeLeft <= 5 ? 'bg-red-500' : 'bg-amber-500'}`}
              style={{ transform: `scaleX(${timerPercent / 100})` }}
            />
          </div>
        )}

        {/* Bandeau du mode lecteur.
            Conditionné à l'existence d'un lecteur, et pas seulement au réglage :
            `readerPlayer` retombe sur le joueur actif quand personne ne peut lire,
            et le bandeau annonçait alors « Papa vous lit la carte à voix haute » à
            Papa lui-même — vu en partie solo. Le masquage de la carte prenait déjà
            cette précaution (`isCardMasked`), le bandeau l'avait oubliée. */}
        {isReaderMode && readerId !== null && !isAnswered && (
          <div className="flex shrink-0 items-center gap-1.5 border-b border-amber-500/30 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold leading-snug text-amber-900 dark:text-amber-200">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            {isReaderAway ? (
              <span className="min-w-0">
                <strong>{readerPlayer.name}</strong> a perdu la connexion. On l’attend quelques secondes, puis un autre joueur lira la carte.
              </span>
            ) : isIActivePlayer ? (
              <span className="min-w-0">
                <strong>{readerPlayer.name}</strong> vous lit la carte à voix haute.
              </span>
            ) : isIReader ? (
              <span className="min-w-0">
                <strong>Vous lisez</strong> la question et les options à <strong>{activePlayer.name}</strong>.
              </span>
            ) : (
              <span className="min-w-0">
                <strong>{readerPlayer.name}</strong> lit la carte à <strong>{activePlayer.name}</strong>.
              </span>
            )}
          </div>
        )}

        {/* Question & Options Area — the only scrolling region.
            `my-auto` on the inner block centres a short card in the space it has
            and resolves to zero as soon as the content overflows, so a long
            question scrolls from its very first line instead of being clipped. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 sm:py-4">
         <div className="my-auto space-y-3">

          {isCardMasked && isCardOnTable ? (
            <div className="space-y-1 py-2 text-center">
              <p className="text-xl font-black leading-tight text-slate-900 dark:text-white">
                {isIActivePlayer
                  ? isOpenFormat ? '🗣️ Répondez à voix haute' : 'Votre réponse ?'
                  : isHelper ? 'Que répondriez-vous ?' : `${activePlayer.name} réfléchit…`}
              </p>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isOpenFormat && isIActivePlayer && readerId !== null
                  ? `${questionPlace} ${readerPlayer.name} validera votre réponse.`
                  : questionPlace}
              </p>
            </div>
          ) : isCardMasked ? (
            <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-purple-400 bg-purple-50/80 p-3 dark:border-purple-800 dark:bg-purple-950/40">
              <span className="shrink-0 text-2xl">🎴</span>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-purple-950 dark:text-purple-100">
                  Carte masquée
                </h3>
                <p className="mt-0.5 text-xs font-semibold leading-snug text-purple-700 dark:text-purple-300">
                  Écoutez <strong>{readerPlayer.name}</strong> et répondez de vive voix
                  {isOpenFormat
                    ? ' ; le lecteur validera votre réponse.'
                    : ', puis touchez l’option choisie.'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-base font-bold leading-snug text-slate-900 dark:text-white sm:text-lg">
              {typeset(question.question)}
            </p>
          )}

          {onPredict && !isAnswered && (
            <PredictionPad
              answererName={activePlayer.name}
              myBet={predictions?.bets.find(bet => bet.playerId === currentUserId)?.willKnow ?? null}
              onPredict={onPredict}
              closesAt={predictionsCloseAt}
              isReadAloud={isReaderMode}
              streak={bonusesEnabled ? allPlayers.find(player => player.id === currentUserId)?.predictionStreak ?? 0 : undefined}
            />
          )}

          {/* Bonus armé : un rappel discret, l'inventaire vivant désormais dans
              un popup ouvert depuis le bas de la carte. */}
          {activeQuestionBonus && !isAnswered && (
            <div className="rounded-xl border border-pink-300/70 bg-pink-50/70 p-2 text-center text-sm font-black text-pink-900 dark:border-pink-800 dark:bg-pink-950/30 dark:text-pink-200">
              {activeQuestionBonus.type === 'camembert_joker'
                ? '🏅 Joker armé : une bonne réponse rapporte un emblème !'
                : activeQuestionBonus.type === 'help_friend'
                ? friendHelpText(activeQuestionBonus, question, allPlayers, { viewerId: isHelper ? currentUserId : undefined, hidesOption: isCardMasked && !showsAnswerPad })
                : activeQuestionBonus.type === 'other_card'
                ? '🔄 Autre carte : voici une nouvelle question.'
                : '🎯 50/50 utilisé : deux mauvaises réponses ont été éliminées.'}
            </div>
          )}

          {/* Hold-to-reveal: the reader checks the answer without exposing it to
              the table. Nothing is highlighted until the button is held. Sur une
              carte Vrai/Faux, ce premier dévoilement déverrouille aussi les deux
              choix, cachés jusque-là. */}
          {canHoldToReveal && solutionIndex !== null && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-50/70 p-2 dark:bg-emerald-950/30">
              <button
                type="button"
                aria-label="Maintenir pour afficher la réponse"
                aria-pressed={isSolutionHeld}
                onContextMenu={event => event.preventDefault()}
                onPointerDown={() => setIsSolutionHeld(true)}
                onPointerLeave={() => { setIsSolutionHeld(false); setHasRevealedOnce(true); }}
                onKeyDown={event => {
                  if (event.key === ' ' || event.key === 'Enter') setIsSolutionHeld(true);
                }}
                onKeyUp={() => { setIsSolutionHeld(false); setHasRevealedOnce(true); }}
                onBlur={() => setIsSolutionHeld(false)}
                className={`tap-target flex shrink-0 select-none touch-manipulation items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wide transition-colors ${
                  isSolutionHeld
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-emerald-500/50 bg-white text-emerald-700 dark:bg-slate-800 dark:text-emerald-300'
                }`}
                style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
              >
                {isSolutionHeld ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                Révéler
              </button>
              <p className="min-w-0 flex-1 leading-snug text-emerald-800 dark:text-emerald-200">
                {isSolutionHeld ? (
                  <span className="text-lg font-black">
                    {isBooleanFormat
                      ? question.options[solutionIndex]
                      : <>{LETTERS[solutionIndex]} — {question.options[solutionIndex]}</>}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold">
                    Réponse cachée. Maintenez le bouton pour voir la bonne réponse.
                  </span>
                )}
              </p>
            </div>
          )}

          {/* Carte ouverte : la réponse ne s'affiche que tant que le lecteur
              MAINTIENT le bouton. Un téléphone posé sur la table, un doigt qui
              glisse ou un passage en arrière-plan la re-cachent aussitôt (voir
              l'effet qui écoute pointerup/blur/visibilitychange). Comme sur une
              carte Vrai/Faux, les boutons Réussi / Raté ne se déverrouillent
              qu'une fois la réponse révélée une première fois. */}
          {isOpenFormat && !isAnswered && canJudgeOpen && (
            <div className="space-y-2.5 rounded-2xl border-2 border-emerald-500/50 bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Maintenir pour afficher la réponse"
                  aria-pressed={isSolutionHeld}
                  onContextMenu={event => event.preventDefault()}
                  onPointerDown={() => setIsSolutionHeld(true)}
                  onPointerLeave={() => { setIsSolutionHeld(false); setHasRevealedOnce(true); }}
                  onKeyDown={event => {
                    if (event.key === ' ' || event.key === 'Enter') setIsSolutionHeld(true);
                  }}
                  onKeyUp={() => { setIsSolutionHeld(false); setHasRevealedOnce(true); }}
                  onBlur={() => setIsSolutionHeld(false)}
                  className={`tap-target flex shrink-0 select-none touch-manipulation items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wide transition-colors ${
                    isSolutionHeld
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-emerald-500/50 bg-white text-emerald-700 dark:bg-slate-800 dark:text-emerald-300'
                  }`}
                  style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                >
                  {isSolutionHeld ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  Révéler
                </button>
                <p className="min-w-0 flex-1 leading-snug text-emerald-800 dark:text-emerald-200">
                  {isSolutionHeld ? (
                    <span className="text-lg font-black">{question.answer}</span>
                  ) : (
                    <span className="text-[11px] font-bold">
                      Réponse cachée. Maintenez pour la voir et afficher le jugement.
                    </span>
                  )}
                </p>
              </div>
              {hasRevealedOnce && (
                <>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    La réponse de {activePlayer.name} était-elle bonne ?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => { soundManager.playClick(); onSubmitAnswer(0); }}
                      className="tap-target flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-sm font-black text-white hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Réussi
                    </button>
                    <button
                      type="button"
                      onClick={() => { soundManager.playClick(); onSubmitAnswer(-1); }}
                      className="tap-target flex items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 text-sm font-black text-white hover:bg-red-500"
                    >
                      <XCircle className="h-4 w-4" /> Raté
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Filet de sécurité : une carte ouverte se juge par un lecteur, qui
              seul reçoit la réponse. Le serveur passe le rôle au joueur connecté
              suivant si le lecteur ne revient pas à temps (`absentPlayers.ts`). Mais s'il
              ne reste plus aucun autre joueur connecté, personne ne peut valider
              et, sans minuteur, la carte se bloquerait. Le joueur actif peut
              alors la passer (comptée manquée) au lieu de rester coincé. */}
          {isOpenFormat && !isAnswered && canAnswer && !canJudgeOpen && readerId === null && (
            <div className="space-y-2 rounded-2xl border-2 border-amber-400 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/40">
              <p className="text-xs font-semibold leading-snug text-amber-900 dark:text-amber-200">
                Aucun autre joueur connecté ne peut lire ni valider cette question ouverte.
              </p>
              <button
                type="button"
                onClick={() => { soundManager.playClick(); onSubmitAnswer(-1); }}
                className="tap-target w-full rounded-xl bg-amber-500 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-400"
              >
                Passer la question
              </button>
            </div>
          )}

          {/* Carte ouverte, après jugement : la réponse canonique pour tous. */}
          {isOpenFormat && isAnswered && (
            <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Réponse attendue
              </p>
              <p className="mt-0.5 text-base font-black text-slate-900 dark:text-white">
                {question.answer ?? '—'}
              </p>
            </div>
          )}

          {/* Option Choices Grid — QCM et Vrai/Faux. Les deux choix « Vrai » et
              « Faux » sont toujours visibles : ils ne dévoilent rien (toute
              carte V/F les propose) et le lecteur voit ainsi d'emblée le type de
              carte. Seule la BONNE réponse reste cachée derrière le maintien de
              « Révéler ». Masquée uniquement pour les cartes ouvertes. */}
          {showsAnswerPad && (isIActivePlayer || isHelper) && (
            <div className={`grid gap-2.5 ${isMcqFormat ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {question.options.map((option, idx) => {
                const isEliminated = hiddenOptionIndexes.includes(idx);
                const isSelected = (isHelper ? activeQuestionBonus?.advice : selectedIdx) === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isEliminated}
                    aria-pressed={isSelected}
                    aria-label={isEliminated ? `Réponse ${LETTERS[idx]} éliminée` : isMcqFormat ? `Réponse ${LETTERS[idx]} : ${option}` : option}
                    onClick={() => {
                      if (!isHelper) return handleOptionClick(idx);
                      soundManager.playClick();
                      onGiveAdvice?.(idx);
                    }}
                    className={`flex items-center rounded-3xl border-4 font-black transition-colors active:scale-[0.97] ${
                      isMcqFormat ? 'min-h-[clamp(4rem,11dvh,6rem)] gap-3 px-3 py-1.5 text-left text-lg leading-tight' : 'h-[clamp(5.5rem,19dvh,10rem)] justify-center text-3xl'
                    } ${
                      isEliminated
                        ? 'border-dashed border-slate-300 text-slate-300 line-through dark:border-slate-800 dark:text-slate-700'
                        : isSelected
                          ? 'border-amber-500 bg-amber-400 text-slate-950'
                          : 'border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                    }`}
                  >
                    {isMcqFormat ? (
                      <>
                        <span className="w-9 shrink-0 text-center text-4xl">{LETTERS[idx]}</span>
                        <span className="min-w-0 flex-1 break-words">{typeset(option)}</span>
                      </>
                    ) : option}
                  </button>
                );
              })}
            </div>
          )}

          {!isOpenFormat && !showsAnswerPad && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {question.options.map((opt, idx) => {
              const isEliminated = hiddenOptionIndexes.includes(idx) && !isAnswered;
              const isCorrect = idx === solutionIndex;
              const isChosen = lastAnswerResult?.selectedOption === idx;
              const isSelected = !isAnswered && selectedIdx === idx;
              // Au verdict, seules comptent la bonne réponse et celle du joueur : les autres
              // repoussaient le « Le saviez-vous ? » hors d'un petit téléphone.
              if (isAnswered && !isCorrect && !isChosen) return null;
              const isReaderHighlight = canHoldToReveal && isSolutionHeld && isCorrect;

              let btnStyle = 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-amber-500 hover:bg-amber-50/50';

              if (isAnswered) {
                if (isCorrect) {
                  btnStyle = 'bg-emerald-700 text-white border-emerald-500 font-black shadow-lg';
                } else if (isChosen) {
                  btnStyle = 'bg-red-600 text-white border-red-500 font-bold';
                } else {
                  btnStyle = 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 border-slate-200 dark:border-slate-800 opacity-50';
                }
              } else if (isReaderHighlight) {
                btnStyle = 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold';
              } else if (isSelected) {
                btnStyle = 'bg-amber-100 dark:bg-amber-950/50 border-amber-500 text-amber-950 dark:text-amber-100 font-bold ring-2 ring-amber-500/30';
              }

              if (isEliminated) {
                btnStyle = 'border-slate-200 bg-slate-100 text-slate-400 opacity-55 line-through dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
              }

              return (
                <button
                  key={idx}
                  disabled={isAnswered || !canAnswer || isEliminated}
                  onClick={() => handleOptionClick(idx)}
                  className={`flex items-center gap-2.5 rounded-xl border-2 p-2.5 text-left text-sm transition-colors ${btnStyle} ${
                    !isAnswered && canAnswer ? 'active:scale-[0.98]' : ''
                  }`}
                >
                  {isMcqFormat && (
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold shadow-inner ${
                      isAnswered && isCorrect
                        ? 'bg-white/20 text-white'
                        : isReaderHighlight
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}>
                      {LETTERS[idx]}
                    </span>
                  )}

                  <span className="min-w-0 flex-1 font-semibold leading-snug">
                    {isEliminated
                      ? `Réponse ${LETTERS[idx]} éliminée`
                      : isCardMasked && !isAnswered && isMcqFormat ? `Option ${LETTERS[idx]}` : typeset(opt)}
                  </span>

                  {isAnswered && isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />}
                  {isAnswered && isChosen && !isCorrect && <XCircle className="h-4 w-4 shrink-0 text-white" />}
                  {isSelected && !isReaderHighlight && <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-500" />}
                </button>
              );
            })}
          </div>
          )}

          {/* Explanation & Result Banner */}
          {lastAnswerResult && (
            <div className="space-y-2.5 border-t border-slate-200 pt-3 animate-fadeIn dark:border-slate-800">
              {/* Le verdict en toutes lettres : après une carte ouverte, rien ne disait
                  aux autres si la réponse avait été acceptée. */}
              <p className={`text-lg font-black ${
                lastAnswerResult.isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'
              }`}>
                {lastAnswerResult.isCorrect ? '✅ Bonne réponse !' : '❌ Raté !'}
                {lastAnswerResult.isRevised && <span className="text-sm font-bold"> · verdict corrigé</span>}
              </p>

              {predictions && <PredictionReveal bets={predictions.bets} players={allPlayers} isCorrect={lastAnswerResult.isCorrect} />}

              {/* Earned Wedge Celebration Banner */}
              {lastAnswerResult.earnedWedge && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 p-2.5 text-xs font-black text-slate-950 shadow-lg">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span className="min-w-0">
                      EMBLÈME GAGNÉ EN {CATEGORIES[lastAnswerResult.earnedWedge].name.toUpperCase()} ! 🎉
                    </span>
                  </span>
                  <PlayerWedgeBadge wedges={[lastAnswerResult.earnedWedge]} size={30} />
                </div>
              )}

              {/* Le saviez-vous ? */}
              {question.explanation && (
                <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-slate-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-slate-300">
                  <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-400">
                    <HelpCircle className="h-3.5 w-3.5 text-amber-500" /> Le saviez-vous ?
                  </div>
                  <p className="text-sm font-medium leading-relaxed">{typesetExplanation(question.explanation)}</p>
                </div>
              )}
            </div>
          )}
         </div>
        </div>

        {/* Bonus : un bouton pinné en bas ouvre le popup d'inventaire, au lieu
            d'afficher la liste en permanence sur la carte. Il disparaît une fois
            un bonus armé (un seul par question).

            Réservé à celui dont c'est le tour, et non à `canAnswer` : ce dernier
            inclut le lecteur, qui voyait donc l'inventaire de la personne qu'il
            interrogeait et pouvait dépenser son 50/50 à sa place. Un bonus est un
            choix tactique, il n'appartient qu'au joueur actif. En pass & play
            l'appareil est partagé, et c'est bien lui qui le tient. */}
        {bonusesEnabled && canUseBonus && !isAnswered && !activeQuestionBonus && hasUsableBonus && (
          <div className="shrink-0 border-t border-slate-200 bg-white/95 px-3 pt-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={() => { soundManager.playClick(); setBonusPickerOpen(true); }}
              className="tap-target flex w-full items-center justify-center gap-2 rounded-xl border-2 border-pink-300 bg-pink-50 py-2 text-sm font-black text-pink-700 hover:bg-pink-100 dark:border-pink-800 dark:bg-pink-950/40 dark:text-pink-300"
            >
              <Gift className="h-4 w-4" /> Utiliser un bonus
              <span className="rounded-full bg-pink-500 px-1.5 text-[11px] font-black text-white">
                {(isMcqFormat ? fiftyFiftyCount : 0) + (jokerUsable ? jokerCount : 0) + otherCardCount + friendCount}
              </span>
            </button>
          </div>
        )}

        {/* Action bar: pinned so the only thing left to do is always in reach.
            Sur une carte ouverte non encore jugée, le geste (révéler / réussi /
            raté) vit dans le corps : la barre ne réapparaît qu'après le verdict,
            pour passer au joueur suivant. */}
        {canAnswer && (!isOpenFormat || isAnswered || showsReadingDone) && (
          <div className="shrink-0 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur max-sm:pb-[max(0.625rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900/95">
            {isAnswered && onReviseVerdict && lastAnswerResult && (
              <button
                type="button"
                onClick={() => onReviseVerdict(!lastAnswerResult.isCorrect)}
                className="tap-target mb-2 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 py-2.5 text-sm font-black text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Undo2 className="h-4 w-4" />
                {lastAnswerResult.isCorrect ? 'Corriger : c’était raté' : 'Corriger : c’était bon'}
              </button>
            )}
            {isAnswered ? (
              <button
                onClick={() => {
                  soundManager.playClick();
                  onNextTurn();
                }}
                className="tap-target flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3 text-sm font-black text-white shadow-xl transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <span>
                  {lastAnswerResult?.earnedWedge
                    ? 'Emblème gagné ! Joueur suivant ➡️'
                    : lastAnswerResult?.isCorrect
                      ? 'Super ! Relancer le dé 🎲'
                      : 'Passer au Joueur Suivant ➡️'}
                </span>
                <ArrowRight className="h-4 w-4 stroke-[3]" />
              </button>
            ) : showsReadingDone ? (
              <button
                type="button"
                onClick={() => { soundManager.playClick(); onFinishReading?.(); }}
                className="tap-target flex w-full flex-col items-center rounded-2xl bg-amber-500 py-2 text-base font-black text-slate-950 shadow-lg hover:bg-amber-400"
              >
                J’ai fini de lire
                <span className="text-xs font-bold">Le chrono part tout seul dans {readingSeconds} s</span>
              </button>
            ) : (
              <>
                <div className="flex gap-2">
                {selectedIdx !== null && (
                  <button
                    type="button"
                    onClick={() => { soundManager.playClick(); setSelectedIdx(null); onSelectAnswer?.(-1); }}
                    className="tap-target shrink-0 rounded-2xl border-2 border-slate-300 px-4 text-sm font-black text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    Annuler
                  </button>
                )}
                <button
                  type="button"
                  disabled={selectedIdx === null}
                  onClick={handleConfirmAnswer}
                  className="tap-target w-full rounded-2xl bg-amber-500 py-3 text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {selectedIdx === null
                    ? isMyTurn ? 'Choisissez une réponse' : `Touchez la réponse de ${activePlayer.name}`
                    : isMcqFormat
                      ? `Valider la réponse ${LETTERS[selectedIdx]}`
                      : `Valider : ${question.options[selectedIdx]}`}
                </button>
                </div>
                <p className="mt-1.5 hidden text-center text-[11px] text-slate-500 sm:block dark:text-slate-400">
                  Vous pouvez changer de choix avant de valider.
                </p>
              </>
            )}
          </div>
        )}

        {onReact && (
          <div className="grid shrink-0 grid-cols-8 border-t border-slate-200 px-1 py-1.5 max-sm:pb-[max(0.375rem,env(safe-area-inset-bottom))] dark:border-slate-800">
            {REACTION_EMOJIS.map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(emoji)}
                aria-label={`Réagir avec ${emoji}`}
                className="flex h-12 items-center justify-center rounded-xl text-2xl transition-transform active:scale-90"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* Popup de la boîte surprise : le joueur actif lance la roue, qui
            s'arrête sur un bonus ou sur une case vide. Elle s'ouvre d'elle-même
            en arrivant sur une case Surprise et se ferme sur « Continuer ».

            Toute la table la voit : c'est le même quartier, le même départ et la
            même durée, puisque tout cela vient du serveur. Seul le joueur actif
            tient les deux boutons — lancer, puis continuer. Les autres écrans
            suivent, et se referment quand le minuteur démarre. */}
        {showWheelPopup && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
            <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl bg-white p-5 shadow-2xl dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-pink-700 dark:text-pink-300">
                <Gift className="h-3.5 w-3.5" /> Boîte surprise
              </div>
              <p className="-mt-1.5 text-center text-xs font-bold text-slate-600 dark:text-slate-300">
                {isMyTurn ? 'C’est votre roue' : `La roue de ${activePlayer.name}`}
              </p>
              <SurpriseWheelDisc spin={wheelSpin} />
              {wheelSpin.settled ? (
                <>
                  <p className="text-center text-base font-black text-slate-900 dark:text-white">
                    {bonusAwardedThisTurn
                      ? `🎉 Gagné : ${BONUS_LOOK[bonusAwardedThisTurn].label} !`
                      : '😅 Case vide — pas de bonus cette fois.'}
                  </p>
                  {isMyTurn ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.playClick();
                        setWheelDismissed(true);
                        // La roue est finie : on lance le minuteur pour toute la table.
                        onSurpriseWheelDone?.();
                      }}
                      className="tap-target w-full rounded-xl bg-slate-900 py-2.5 text-sm font-black text-white dark:bg-amber-500 dark:text-slate-950"
                    >
                      Continuer
                    </button>
                  ) : (
                    <p className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {activePlayer.name} enchaîne sur la question…
                    </p>
                  )}
                </>
              ) : isMyTurn ? (
                <button
                  type="button"
                  disabled={wheelSpin.spinning}
                  onClick={() => {
                    if (wheelSpin.spinning) return;
                    // On n'envoie qu'un geste : le serveur retient l'instant du
                    // lancer, et le quartier était décidé sur la case Surprise.
                    onSpinSurpriseWheel?.();
                  }}
                  className="tap-target w-full rounded-xl bg-pink-500 py-2.5 text-sm font-black text-white hover:bg-pink-400 disabled:opacity-60"
                >
                  {wheelSpin.spinning ? 'La roue tourne…' : 'Lancer la roue 🎡'}
                </button>
              ) : (
                <p className="text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                  {wheelSpin.spinning
                    ? 'La roue tourne…'
                    : `${activePlayer.name} va lancer la roue…`}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Popup de choix des bonus, ouvert depuis le bouton du bas. Le garde
            `canUseBonus` est répété ici : le bouton est déjà réservé au joueur
            actif, mais un popup resté ouvert au moment où la main change ne doit
            pas laisser dépenser le bonus de quelqu'un d'autre. */}
        {bonusPickerOpen && canUseBonus && (
          <div
            className="absolute inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center"
            onClick={() => setBonusPickerOpen(false)}
          >
            <div
              className="max-h-full w-full max-w-sm space-y-2 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900"
              onClick={event => event.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Utiliser un bonus</h3>
                <button
                  type="button"
                  aria-label="Fermer"
                  onClick={() => setBonusPickerOpen(false)}
                  className="tap-target rounded-lg px-2 text-lg font-black text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  ✕
                </button>
              </div>

              {isMcqFormat && fiftyFiftyCount > 0 && (
                <button
                  type="button"
                  onClick={() => { soundManager.playClick(); onUseBonus('fifty_fifty'); setBonusPickerOpen(false); }}
                  className="tap-target flex w-full items-center gap-3 rounded-xl border-2 border-pink-300 bg-pink-50 p-3 text-left hover:bg-pink-100 dark:border-pink-800 dark:bg-pink-950/40"
                >
                  <span className="text-2xl">🎯</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-black text-pink-900 dark:text-pink-100">50/50 × {fiftyFiftyCount}</span>
                    <span className="block text-[11px] font-semibold text-pink-700 dark:text-pink-300">Élimine deux mauvaises réponses</span>
                  </span>
                </button>
              )}

              {otherCardCount > 0 && (
                <button
                  type="button"
                  onClick={() => { soundManager.playClick(); onUseBonus('other_card'); setBonusPickerOpen(false); }}
                  className="tap-target flex w-full items-center gap-3 rounded-xl border-2 border-violet-300 bg-violet-50 p-3 text-left hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/40"
                >
                  <span className="text-2xl">🔄</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-black text-violet-900 dark:text-violet-100">Autre carte × {otherCardCount}</span>
                    <span className="block text-[11px] font-semibold text-violet-700 dark:text-violet-300">Change la question, dans la même catégorie</span>
                  </span>
                </button>
              )}

              {friendCount > 0 && (
                <FriendPicker
                  count={friendCount}
                  helpers={helpers}
                  onPick={helperId => { soundManager.playClick(); onUseBonus('help_friend', helperId); setBonusPickerOpen(false); }}
                />
              )}

              {jokerUsable && (
                <button
                  type="button"
                  onClick={() => { soundManager.playClick(); onUseBonus('camembert_joker'); setBonusPickerOpen(false); }}
                  className="tap-target flex w-full items-center gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-left hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40"
                >
                  <span className="text-2xl">🏅</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-black text-amber-900 dark:text-amber-100">Joker emblème × {jokerCount}</span>
                    <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">Une bonne réponse rapporte un emblème, où que vous soyez</span>
                  </span>
                </button>
              )}

              {/* Un joker en poche mais sans effet ici : on le dit, plutôt que de
                  le faire disparaître sans explication. */}
              {jokerCount > 0 && !jokerCanEarn && (
                <div className="flex w-full items-center gap-3 rounded-xl border-2 border-slate-200 bg-slate-50 p-3 text-left opacity-70 dark:border-slate-700 dark:bg-slate-800/60">
                  <span className="text-2xl grayscale">🏅</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-black text-slate-700 dark:text-slate-200">
                      Joker emblème × {jokerCount}
                    </span>
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {jokerBlocked === 'all_wedges'
                        ? 'Vous avez déjà tous vos emblèmes : il ne rapporterait rien.'
                        : jokerBlocked === 'wedge_tile'
                        ? 'Cette case donne déjà un emblème. Gardez-le pour une autre.'
                        : 'Vous avez déjà l’emblème de cette catégorie. Il servira sur une autre case.'}
                    </span>
                  </span>
                </div>
              )}

              {!hasUsableBonus && jokerCount === 0 && (
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Aucun bonus utilisable sur cette carte.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
