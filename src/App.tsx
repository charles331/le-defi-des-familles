import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  BonusType,
  GameState,
  GameSettings,
  Player,
  EmojiReaction,
  CategoryId,
  SeatRequestView,
} from './types';
import { SeatRequestBanner, SeatRequestWaiting } from './components/SeatRequests';
import { buildBoard, resolveBoardCategories } from './data/boards';
import { cityChoices } from './server/gameEngine';
import { Lobby, RoomMode } from './components/Lobby';
import { toDeviceClock } from './utils/serverClock';
import { jokerBlock, hidePendingPrize } from './server/bonuses';
import { possibleHelpers } from './server/friendHelp';
import { canPredict, predictionsCloseAt, isOnlooker } from './server/predictions';
import { CityChoice } from './components/CityChoice';
import { TurnBackdrop } from './components/TurnBackdrop';
import { InGameHeader } from './components/InGameHeader';
import { LiveChat } from './components/LiveChat';
import { PawnStyleContext } from './components/pawnStyle';
import { DEFAULT_PAWN_STYLE } from './config/gameSettings';
import { LiveCameraStatusBar } from './components/LiveSpotlight';
import { LastQuestionRecap } from './components/LastQuestionRecap';
import { cardReaderId, isCardReadAloud } from './server/turnRoles';
import { soundManager } from './utils/sound';
import { VerdictRevisionBar } from './components/VerdictRevisionBar';
import { isQuestionOffPhones } from './server/tableScreen';
import { loadSeenQuestionIds, recordSeenQuestion } from './utils/seenQuestions';
import { OfflineBanner } from './components/OfflineBanner';
import { lazyScreen, preloadScreens } from './utils/lazyScreen';
import { useWakeLock } from './utils/wakeLock';
import { questionRevealDelayMs, usePrefersReducedMotion } from './utils/motion';

const VictoryModal = lazyScreen(() => import('./components/VictoryModal').then(module => module.VictoryModal));
const FirstPlayerDraw = lazyScreen(() => import('./components/FirstPlayerDraw').then(module => module.FirstPlayerDraw));
const LiveCameraProvider = React.lazy(() =>
  import('./components/LiveCameraOverlay').then(module => ({ default: module.LiveCameraProvider }))
);
const GameCanvasBoard = lazyScreen(() => import('./components/GameCanvasBoard').then(module => module.GameCanvasBoard));
const FinaleScreen = lazyScreen(() => import('./components/FinaleScreen').then(module => module.FinaleScreen));
const TableScreen = lazyScreen(() => import('./components/TableScreen').then(module => module.TableScreen));
const PredictionWheel = lazyScreen(() => import('./components/PredictionWheel').then(module => module.PredictionWheel));
const QuestionModal = lazyScreen(() => import('./components/QuestionModal').then(module => module.QuestionModal));

export default function App() {
  const reducedMotion = usePrefersReducedMotion();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  // Au salon, on a le temps : plus rien à télécharger quand la première carte s'ouvre.
  const isInRoom = gameState !== null;
  useEffect(() => { if (isInRoom) preloadScreens(); }, [isInRoom]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [emojiEvent, setEmojiEvent] = useState<EmojiReaction | null>(null);
  const [showQuestionModal, setShowQuestionModal] = useState<boolean>(false);
  const [generationToken, setGenerationToken] = useState<string>('');
  // Demandes d'entrée : celles que l'organisateur doit trancher, et celle que
  // cet appareil attend (voir src/server/seatRequests.ts).
  const [seatRequests, setSeatRequests] = useState<SeatRequestView[]>([]);
  const [pendingSeatRequest, setPendingSeatRequest] = useState<{ roomCode: string; name: string; kind: 'reclaim' | 'join' } | null>(null);
  // Le verdict du tirage d'ouverture reste affiché après la bascule en « rolling »,
  // le temps que la table voie qui commence et pourquoi.
  const [showDrawResult, setShowDrawResult] = useState<boolean>(false);
  const lastRevisionRef = useRef<number>(0);
  const wasDrawingRef = useRef<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  // La tablette du milieu de table organise sans jouer ; le serveur le dit.
  const isTableScreen = gameState?.isTableScreen === true;
  useWakeLock(isTableScreen);

  // Hold the question card back until the 3D pawn has actually hopped onto the
  // destination tile. The delay tracks the dice value, since a 6 takes longer
  // to walk than a 1 (see questionRevealDelayMs).
  useEffect(() => {
    if (gameState?.phase === 'question' && gameState?.currentQuestion) {
      const timer = setTimeout(() => {
        setShowQuestionModal(true);
        // Dans une ville, le pion était déjà arrivé quand la catégorie s'est choisie.
      }, gameState.cityCategory ? 250 : questionRevealDelayMs(gameState?.diceValue ?? null, reducedMotion));
      return () => clearTimeout(timer);
    } else {
      setShowQuestionModal(false);
    }
  }, [gameState?.phase, gameState?.currentQuestion?.id, gameState?.diceValue, reducedMotion]);

  // Une carte affichée sur cet écran est une carte vue : l'appareil s'en souvient
  // pour les parties suivantes (`utils/seenQuestions.ts`).
  const shownQuestionId = showQuestionModal ? gameState?.currentQuestion?.id : undefined;
  useEffect(() => {
    if (shownQuestionId) recordSeenQuestion(shownQuestionId);
  }, [shownQuestionId]);

  // Le tirage bascule en « rolling » dès qu'il est tranché : on garde l'écran du
  // tirage quelques secondes de plus pour annoncer le vainqueur, sauf si la page
  // a été rechargée après coup — auquel cas il n'y a plus rien à annoncer.
  useEffect(() => {
    if (gameState?.phase === 'first_player_roll') {
      wasDrawingRef.current = true;
      setShowDrawResult(false);
      return;
    }

    if (wasDrawingRef.current && gameState?.firstPlayerDraw?.winnerId) {
      setShowDrawResult(true);
    }
    wasDrawingRef.current = false;
    // Le dé parti, la tablette ne revient plus au tirage : un premier tour bouclé en moins
    // de sept secondes l'y ramenait, par-dessus le plateau.
    if (isTableScreen && gameState?.phase !== 'rolling') setShowDrawResult(false);
  }, [gameState?.phase, gameState?.firstPlayerDraw?.winnerId, isTableScreen]);

  // Le délai vit dans son propre effet : attaché à la phase, un premier joueur qui
  // lançait le dé dans les sept secondes annulait la minuterie, et l'écran du
  // tirage restait là jusqu'à ce qu'on le ferme à la main.
  useEffect(() => {
    if (!showDrawResult) return;
    const timer = setTimeout(() => setShowDrawResult(false), 7000);
    return () => clearTimeout(timer);
  }, [showDrawResult]);

  // Extract URL parameter for join link
  const urlParams = new URLSearchParams(window.location.search);
  const codeFromUrl = urlParams.get('code');

  // Save session to localStorage and update browser URL
  const persistSession = (roomCode: string, playerId: string, sessionToken?: string) => {
    try {
      localStorage.setItem('tp_fam_session', JSON.stringify({ roomCode, playerId, sessionToken }));
      window.history.replaceState(null, '', `?code=${roomCode}`);
    } catch (err) {
      console.error('Failed to persist session:', err);
    }
  };

  // Clear session from localStorage and reset browser URL
  const clearSession = () => {
    localStorage.removeItem('tp_fam_session');
    window.history.replaceState(null, '', window.location.pathname);
  };

  // Une seconde de grâce : une coupure plus courte se rétablit sans que personne
  // ait besoin de l'apprendre.
  useEffect(() => {
    if (!socket) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleDisconnect = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIsOffline(true), 1000);
    };
    const handleConnect = () => {
      clearTimeout(timer);
      setIsOffline(false);
    };
    socket.on('disconnect', handleDisconnect);
    socket.on('connect', handleConnect);
    return () => {
      clearTimeout(timer);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect', handleConnect);
    };
  }, [socket]);

  // Initialize Socket.IO connection
  useEffect(() => {
    const newSocket = io(window.location.origin);

    newSocket.on('connect', () => {
      console.log('Connected to socket server:', newSocket.id);
      setCurrentUserId(newSocket.id || '');

      // Attempt session recovery on socket connect / reconnect
      const rawSession = localStorage.getItem('tp_fam_session');
      if (rawSession) {
        try {
          const session = JSON.parse(rawSession);
          if (session?.roomCode && session?.playerId) {
            setCurrentUserId(session.playerId);
            newSocket.emit('reconnect-session', session);
          }
        } catch (err) {
          localStorage.removeItem('tp_fam_session');
        }
      }
    });

    // Les cartes vues lors des parties précédentes sur cet appareil : le salon
    // sert d'abord celles que personne autour de la table n'a encore vues.
    const shareSeenQuestions = (roomCode: string) => {
      const questionIds = loadSeenQuestionIds();
      if (questionIds.length > 0) newSocket.emit('share-seen-questions', { roomCode, questionIds });
    };

    newSocket.on('room-created', (data: { roomCode: string; player: Player; gameState: GameState; generationToken?: string; sessionToken?: string }) => {
      setGameState(toDeviceClock(data.gameState));
      setGenerationToken(data.generationToken ?? '');
      if (data.player?.id) setCurrentUserId(data.player.id);
      setErrorMessage(null);
      persistSession(data.roomCode, data.player.id, data.sessionToken);
      shareSeenQuestions(data.roomCode);
    });

    newSocket.on('room-joined', (data: { roomCode: string; player: Player; gameState: GameState; generationToken?: string; sessionToken?: string }) => {
      setPendingSeatRequest(null);
      setGameState(toDeviceClock(data.gameState));
      setGenerationToken(data.generationToken ?? '');
      if (data.player?.id) setCurrentUserId(data.player.id);
      setErrorMessage(null);
      persistSession(data.roomCode, data.player.id, data.sessionToken);
      shareSeenQuestions(data.roomCode);
    });

    newSocket.on('game-state-update', (updatedState: GameState) => {
      setGameState(toDeviceClock(updatedState));
      const rawSession = localStorage.getItem('tp_fam_session');
      if (rawSession) {
        try {
          const session = JSON.parse(rawSession);
          if (session?.playerId) setCurrentUserId(session.playerId);
        } catch (e) {}
      }
      if (updatedState && updatedState.roomCode) {
        window.history.replaceState(null, '', `?code=${updatedState.roomCode}`);
      }
    });

    newSocket.on('reconnect-failed', () => {
      clearSession();
      setGameState(null);
      setGenerationToken('');
    });

    newSocket.on('room-closed', (data?: { reason?: string }) => {
      clearSession();
      setGameState(null);
      setGenerationToken('');
      setSeatRequests([]);
      setCurrentUserId(newSocket.id || '');
      setShowQuestionModal(false);
      setEmojiEvent(null);
      setErrorMessage(data?.reason || 'Le salon a été fermé.');
    });

    newSocket.on('room-left', () => {
      clearSession();
      setGameState(null);
      setGenerationToken('');
      setSeatRequests([]);
      setCurrentUserId(newSocket.id || '');
      setShowQuestionModal(false);
      setEmojiEvent(null);
      setErrorMessage(null);
    });

    newSocket.on('seat-requests', (requests: SeatRequestView[]) => {
      setSeatRequests(Array.isArray(requests) ? requests : []);
    });

    newSocket.on('seat-request-pending', (pending: { roomCode: string; name: string; kind: 'reclaim' | 'join' }) => {
      setErrorMessage(null);
      setPendingSeatRequest(pending);
    });

    newSocket.on('seat-request-refused', (data?: { message?: string }) => {
      setPendingSeatRequest(null);
      setErrorMessage(data?.message || 'L’organisateur n’a pas accepté votre demande.');
    });

    // Une connexion perdue emporte la demande avec elle, côté serveur.
    newSocket.on('disconnect', () => {
      setPendingSeatRequest(null);
      setSeatRequests([]);
    });

    newSocket.on('emoji-received', (emojiData: EmojiReaction) => {
      setEmojiEvent(emojiData);
    });

    newSocket.on('error-msg', (msg: string) => {
      setErrorMessage(msg);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // Handlers
  const handleCreateRoom = (playerData: Partial<Player>, mode: RoomMode) => {
    if (socket) {
      socket.emit('create-room', {
        player: playerData,
        settings: { isLocalMode: mode === 'local', isTabletMode: mode === 'tablet' }
      });
    }
  };

  const handleJoinRoom = (roomCode: string, playerData: Partial<Player>) => {
    if (socket) {
      socket.emit('join-room', { roomCode, player: playerData });
    }
  };

  const handleAddLocalPlayer = (playerData: Partial<Player>) => {
    if (socket && gameState) {
      socket.emit('add-local-player', { roomCode: gameState.roomCode, player: playerData });
    }
  };

  const handleRemoveLocalPlayer = (playerId: string) => {
    if (socket && gameState) {
      socket.emit('remove-local-player', { roomCode: gameState.roomCode, playerId });
    }
  };

  const handleUpdatePlayer = (playerData: Partial<Player>) => {
    if (socket && gameState) {
      socket.emit('update-player', { roomCode: gameState.roomCode, player: playerData });
    }
  };

  const handleToggleReady = () => {
    if (socket && gameState) {
      socket.emit('toggle-ready', { roomCode: gameState.roomCode });
    }
  };

  const handleUpdateSettings = (newSettings: Partial<GameSettings>) => {
    if (socket && gameState) {
      socket.emit('update-settings', { roomCode: gameState.roomCode, settings: newSettings });
    }
  };

  const handleStartGame = () => {
    if (socket && gameState) {
      socket.emit('start-game', { roomCode: gameState.roomCode });
    }
  };

  const handleRollFirstPlayer = React.useCallback((playerId?: string) => {
    if (socket && gameState) {
      socket.emit('roll-first-player', { roomCode: gameState.roomCode, playerId });
    }
  }, [socket, gameState?.roomCode]);

  const handleEndFirstPlayerDraw = React.useCallback(() => {
    if (socket && gameState) {
      socket.emit('end-first-player-roll', { roomCode: gameState.roomCode });
    }
  }, [socket, gameState?.roomCode]);

  // La poussée du geste part avec le lancer : elle dessine le vol du dé — sa
  // puissance la distance et les rebonds, son angle la direction sur le plateau.
  // Elle ne touche pas à la face, que le serveur tire seul. `null` pour un appui
  // simple : le dé part quand même, sans poussée.
  const handleRollDice = React.useCallback((push: { power: number; angle: number } | null) => {
    if (socket && gameState) {
      socket.emit('roll-dice', {
        roomCode: gameState.roomCode,
        power: push?.power ?? null,
        angle: push?.angle ?? null,
      });
    }
  }, [socket, gameState?.roomCode]);

  const handleSelectTile = React.useCallback((tileId: number) => {
    if (socket && gameState) {
      socket.emit('move-player', { roomCode: gameState.roomCode, destinationTileId: tileId });
    }
  }, [socket, gameState?.roomCode]);

  const handleChooseCityCategory = (categoryId: CategoryId) => {
    if (socket && gameState) {
      socket.emit('choose-city-category', { roomCode: gameState.roomCode, categoryId });
    }
  };

  const handleFinaleContinue = (round: number) => {
    if (socket && gameState) socket.emit('finale-continue', { roomCode: gameState.roomCode, round });
  };

  const handleFinaleOpenCard = () => {
    if (socket && gameState) socket.emit('finale-open-card', { roomCode: gameState.roomCode });
  };

  const handleFinaleAnswer = (answer: { round: number; playerId: string; optionIndex: number; isFinal: boolean }) => {
    if (socket && gameState) socket.emit('finale-answer', { roomCode: gameState.roomCode, ...answer });
  };

  const handleSubmitAnswer = (optionIndex: number) => {
    if (socket && gameState) {
      socket.emit('submit-answer', { roomCode: gameState.roomCode, optionIndex, questionId: gameState.currentQuestion?.id });
    }
  };

  const handleSelectAnswer = (optionIndex: number) => {
    if (socket && gameState) {
      socket.emit('select-answer', { roomCode: gameState.roomCode, optionIndex });
    }
  };

  const handleFinishReading = () => {
    if (socket && gameState) {
      socket.emit('finish-reading', { roomCode: gameState.roomCode });
    }
  };

  const handleGiveAdvice = (optionIndex: number) => {
    if (socket && gameState) {
      socket.emit('give-advice', { roomCode: gameState.roomCode, optionIndex });
    }
  };

  const handlePredict = (willKnow: boolean) => {
    if (socket && gameState) {
      socket.emit('predict', { roomCode: gameState.roomCode, willKnow });
    }
  };

  const handleReviseVerdict = (isCorrect: boolean) => {
    // Le bouton propose l'inverse du verdict affiché : un double appui corrigeait, puis
    // annulait la correction. Le verrou vit ici, car la carte se remonte entre les deux.
    if (Date.now() - lastRevisionRef.current < 1500) return;
    if (socket && gameState) {
      lastRevisionRef.current = Date.now();
      soundManager.playClick();
      socket.emit('revise-verdict', { roomCode: gameState.roomCode, isCorrect });
    }
  };

  const handleUseBonus = (bonusType: BonusType, helperId?: string) => {
    if (socket && gameState) {
      socket.emit('use-bonus', { roomCode: gameState.roomCode, bonusType, helperId });
    }
  };

  const handleNextTurn = () => {
    if (socket && gameState) {
      socket.emit('next-turn', { roomCode: gameState.roomCode });
    }
  };

  // Revenir au salon n'est pas quitter : la table reste, les réglages restent, et
  // l'organisateur peut relancer. Le bouton pointait sur `leave-room`, qui fermait
  // le salon pour tout le monde quand c'était l'organisateur qui venait de gagner.
  const handleReturnToLobby = () => {
    if (socket && gameState) {
      socket.emit('return-to-lobby', { roomCode: gameState.roomCode });
    }
  };

  const handleRemovePlayer = (playerId: string) => {
    if (socket && gameState) {
      socket.emit('remove-player', { roomCode: gameState.roomCode, playerId });
    }
  };

  /** Réunit un doublon né d'une reconnexion ratée avec son siège d'origine. */
  const handleMergePlayer = (sourcePlayerId: string, targetPlayerId: string) => {
    if (socket && gameState) {
      socket.emit('merge-player', { roomCode: gameState.roomCode, sourcePlayerId, targetPlayerId });
    }
  };

  const handleSurpriseWheelDone = () => {
    if (socket && gameState) {
      socket.emit('start-question-timer', { roomCode: gameState.roomCode });
    }
  };

  /** Le geste, pas le résultat : le serveur retient l'instant du lancer pour tous. */
  const handleSpinSurpriseWheel = () => {
    if (socket && gameState) {
      socket.emit('spin-surprise-wheel', { roomCode: gameState.roomCode });
    }
  };

  const handleSpinPredictionWheel = () => {
    if (socket && gameState) {
      socket.emit('spin-prediction-wheel', { roomCode: gameState.roomCode });
    }
  };

  const handleClosePredictionWheel = () => {
    if (socket && gameState) {
      socket.emit('close-prediction-wheel', { roomCode: gameState.roomCode });
    }
  };

  const handleTogglePause = () => {
    if (socket && gameState) {
      socket.emit('toggle-pause', { roomCode: gameState.roomCode });
    }
  };

  const handleSendEmoji = (emoji: string) => {
    if (socket && gameState) {
      socket.emit('send-emoji', { roomCode: gameState.roomCode, emoji });
    }
  };

  const handleLeaveGame = () => {
    if (socket && gameState) {
      socket.emit('leave-room', { roomCode: gameState.roomCode });
    }
    clearSession();
    setGameState(null);
    setGenerationToken('');
    setCurrentUserId(socket?.id || '');
    setErrorMessage(null);
    setEmojiEvent(null);
    setShowQuestionModal(false);
    setSeatRequests([]);
  };

  const handleAnswerSeatRequest = (requestId: string, accept: boolean) => {
    if (socket && gameState) {
      socket.emit('answer-seat-request', { roomCode: gameState.roomCode, requestId, accept });
    }
    // Retirée tout de suite à l'écran ; la liste du serveur suit.
    setSeatRequests(requests => requests.filter(request => request.id !== requestId));
  };

  const handleCancelSeatRequest = () => {
    socket?.emit('cancel-seat-request', {});
    setPendingSeatRequest(null);
  };

  // Au-dessus de tous les écrans : une demande peut arriver au salon comme en
  // pleine partie, et l'attente commence avant d'avoir un état de partie.
  const seatRequestLayer = (
    <div className={isTableScreen ? 'tablet-ui absolute' : 'absolute'}>
      <SeatRequestBanner requests={seatRequests} onAnswer={handleAnswerSeatRequest} />
      <SeatRequestWaiting pending={pendingSeatRequest} onCancel={handleCancelSeatRequest} />
      <OfflineBanner visible={isOffline} />
    </div>
  );

  // Render Lobby if not in active game or in lobby phase
  if (!gameState || gameState.phase === 'lobby') {
    return (
      <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950">
        {seatRequestLayer}
        <Lobby
          gameState={gameState}
          currentUserId={currentUserId}
          generationToken={generationToken}
          codeFromUrl={codeFromUrl}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onAddLocalPlayer={handleAddLocalPlayer}
          onRemoveLocalPlayer={handleRemoveLocalPlayer}
          onUpdatePlayer={handleUpdatePlayer}
          onToggleReady={handleToggleReady}
          onUpdateSettings={handleUpdateSettings}
          onStartGame={handleStartGame}
          onLeaveGame={handleLeaveGame}
          errorMessage={errorMessage}
        />
      </div>
    );
  }

  const isHostPlayer = isTableScreen || (gameState.players.find(player => player.id === currentUserId)?.isHost ?? false);

  // Tirage du premier joueur : plateau et questions n'ont rien à faire à l'écran
  // tant que la table ne sait pas qui ouvre la partie.
  // Personne ne touche la tablette : elle revient au plateau dès que le dé part.
  const showsDrawVerdict = showDrawResult && !(isTableScreen && gameState.phase !== 'rolling');
  if (gameState.phase === 'first_player_roll' || showsDrawVerdict) {
    const drawHeader = (
      <InGameHeader
        gameState={gameState}
        onLeaveGame={handleLeaveGame}
        onTogglePause={handleTogglePause}
        isHost={isHostPlayer}
        isCompact={isTableScreen}
      />
    );
    return (
      <div className={`${isTableScreen ? 'h-dvh overflow-hidden' : 'min-h-dvh'} isolate bg-slate-950 text-slate-100 flex flex-col`}>
        {seatRequestLayer}
        {!isTableScreen && drawHeader}
        <React.Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center text-sm font-bold text-slate-300">
              Préparation du tirage…
            </div>
          }
        >
          <FirstPlayerDraw
            gameState={gameState}
            currentUserId={currentUserId}
            isHost={isHostPlayer}
            onRollFirstPlayer={handleRollFirstPlayer}
            onEndDraw={handleEndFirstPlayerDraw}
            onContinue={() => setShowDrawResult(false)}
            isTableScreen={isTableScreen}
          />
        </React.Suspense>
        {/* Sur la tablette, les commandes gardent leur place du bas, comme en jeu. */}
        {isTableScreen && <div className="p-2 pt-0">{drawHeader}</div>}
      </div>
    );
  }

  const activePlayer = gameState.players[gameState.activePlayerIndex] || gameState.players[0];

  const shownState = hidePendingPrize(gameState);
  const pawnStyle = {
    style: gameState.settings.pawnStyle ?? DEFAULT_PAWN_STYLE,
    target: gameState.settings.wedgesToWin || 6,
  };

  // La Dernière Manche prend tout l'écran, sur la tablette comme dans chaque main.
  if (gameState.phase === 'finale' && gameState.finale) {
    const finaleHeader = (
      <InGameHeader
        gameState={gameState}
        onLeaveGame={handleLeaveGame}
        onTogglePause={handleTogglePause}
        isHost={isHostPlayer}
        currentUserId={currentUserId}
        onRemovePlayer={handleRemovePlayer}
        onMergePlayer={handleMergePlayer}
        isCompact={isTableScreen}
      />
    );
    return (
      <PawnStyleContext.Provider value={pawnStyle}>
      <div className={`isolate flex flex-col bg-slate-950 text-slate-100 select-none ${isTableScreen ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
        <TurnBackdrop player={gameState.players.find(player => player.id === gameState.finale?.triggeredBy) ?? activePlayer} />
        {seatRequestLayer}
        {!isTableScreen && finaleHeader}
        <React.Suspense
          fallback={<div className="flex flex-1 items-center justify-center text-sm font-bold text-slate-300">La Dernière Manche arrive…</div>}
        >
          <FinaleScreen
            gameState={gameState}
            currentUserId={currentUserId}
            isHost={isHostPlayer}
            onContinue={handleFinaleContinue}
            onOpenCard={handleFinaleOpenCard}
            onAnswer={handleFinaleAnswer}
          />
        </React.Suspense>
        {isTableScreen && <div className="p-2 pt-0">{finaleHeader}</div>}
        <LiveChat onSendEmoji={isTableScreen ? undefined : handleSendEmoji} emojiEvent={emojiEvent} isOverCard isSeenFromAfar={isTableScreen} />
      </div>
      </PawnStyleContext.Provider>
    );
  }

  // Le plateau ne quitte jamais cet écran : ni la carte ni l'attente du pion ne le
  // recouvrent, et aucune commande de jeu n'y est montée.
  if (isTableScreen) {
    return (
      <PawnStyleContext.Provider value={pawnStyle}>
      <div className="isolate flex h-dvh flex-col overflow-hidden bg-slate-950 text-slate-100 select-none">
        <TurnBackdrop player={activePlayer} />
        {seatRequestLayer}
        <React.Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center text-sm font-bold text-slate-300">
              Préparation du plateau…
            </div>
          }
        >
          <TableScreen
            gameState={gameState}
            isCardVisible={showQuestionModal}
            menu={(
              <InGameHeader
                gameState={gameState}
                onLeaveGame={handleLeaveGame}
                onTogglePause={handleTogglePause}
                isHost
                onRemovePlayer={handleRemovePlayer}
                onMergePlayer={handleMergePlayer}
                isCompact
              />
            )}
          />
          {gameState.phase === 'game_over' && (
            <VictoryModal
              gameState={gameState}
              onPlayAgain={handleStartGame}
              onReturnToLobby={handleReturnToLobby}
              isHost
            />
          )}
        </React.Suspense>
        <LiveChat emojiEvent={emojiEvent} isOverCard isSeenFromAfar />
      </div>
      </PawnStyleContext.Provider>
    );
  }

  const isMyTurn = activePlayer?.id === currentUserId || gameState.settings.isLocalMode || (activePlayer?.id?.startsWith('local_') ?? false);
  // Once a full-screen card covers the board there is no reason to keep its
  // SVG filters, Motion animations and pawn effects mounted underneath it.
  // Keep it visible only during the short pawn-arrival delay before the card.
  const isBoardCovered =
    showQuestionModal || gameState.phase === 'evaluating' || gameState.phase === 'game_over';
  // The live camera implies the card is read out loud: opening the reader's
  // microphone only makes sense for a card the answerer cannot see.
  const readAloud = isCardReadAloud(gameState.settings);

  const gameContent = (
    <PawnStyleContext.Provider value={pawnStyle}>
    <div className="isolate min-h-dvh bg-slate-950 text-slate-100 flex flex-col justify-between select-none">
      <TurnBackdrop player={activePlayer} />
      {seatRequestLayer}
      {/* Top Header Controls */}
      <InGameHeader
        gameState={shownState}
        onLeaveGame={handleLeaveGame}
        onTogglePause={handleTogglePause}
        isHost={isHostPlayer}
        currentUserId={currentUserId}
        onRemovePlayer={handleRemovePlayer}
        onMergePlayer={handleMergePlayer}
      />

      {/* Main Game Stage */}
      {/* Le bouton de réactions flotte en bas à droite : il ne faut plus réserver
          que sa hauteur, et non celle de la palette entière comme avant. */}
      <main className="flex-1 w-full max-w-5xl mx-auto p-2 sm:p-4 pb-14 sm:pb-16 flex flex-col justify-center">
        <LiveCameraStatusBar />
        {!isBoardCovered && (
          <React.Suspense
            fallback={
              <div className="flex min-h-64 items-center justify-center rounded-3xl border border-slate-800 bg-slate-900 text-sm font-bold text-slate-300">
                Préparation du plateau…
              </div>
            }
          >
            <GameCanvasBoard
              gameState={shownState}
              currentUserId={currentUserId}
              onRollDice={handleRollDice}
              onSelectTile={handleSelectTile}
              onUseBonus={handleUseBonus}
            />
          </React.Suspense>
        )}
        {/* Le rappel de la carte précédente vit sous le plateau : il survit au
            « Passer au joueur suivant » et ne disparaît qu'au tirage de la carte
            suivante. C'est le seul moment où la table peut finir de lire le « Le
            saviez-vous ? » sans bloquer celui qui veut avancer. Au-dessus du
            plateau, il repoussait le dé et les pions vers le bas de l'écran à
            chaque changement de tour. */}
        {!isBoardCovered && gameState.lastQuestionRecap && (
          <LastQuestionRecap recap={gameState.lastQuestionRecap} />
        )}
      </main>

      {gameState.phase === 'city' && isMyTurn && !gameState.isPaused && activePlayer && (
        <CityChoice
          key={activePlayer.id}
          categories={cityChoices(
            gameState,
            buildBoard(gameState.settings.boardType, gameState.boardCategories).tiles.find(tile => tile.id === activePlayer.currentTileId),
            activePlayer,
          )}
          delayMs={questionRevealDelayMs(gameState.diceValue, reducedMotion)}
          onChoose={handleChooseCityCategory}
        />
      )}

      {/* Live Question Modal */}
      {showQuestionModal && gameState.phase === 'question' && gameState.currentQuestion && (
        <React.Suspense fallback={<div className="fixed inset-0 z-50 bg-slate-950" />}>
          <QuestionModal
            // « Autre carte » change la question en cours de route : tout repart à neuf.
            key={gameState.currentQuestion.id}
            question={gameState.currentQuestion}
            activePlayer={shownState.players[gameState.activePlayerIndex] ?? activePlayer}
            initialChoice={gameState.pendingAnswer?.optionIndex ?? null}
            pausedAt={gameState.pausedAt ?? null}
            timerSeconds={gameState.settings.timerSeconds}
            questionStartTime={gameState.questionStartTime}
            lastAnswerResult={gameState.lastAnswerResult}
            isMyTurn={isMyTurn}
            isReaderMode={readAloud}
            isLocalMode={gameState.settings.isLocalMode}
            isCardOnTable={isQuestionOffPhones(gameState)}
            isTableScreenOffline={gameState.isTableScreenOnline === false}
            isPaused={gameState.isPaused === true}
            onResume={isHostPlayer ? handleTogglePause : undefined}
            allPlayers={gameState.players}
            readerId={cardReaderId(gameState)}
            currentUserId={currentUserId}
            onSubmitAnswer={handleSubmitAnswer}
            onSelectAnswer={handleSelectAnswer}
            predictions={gameState.predictions}
            predictionsCloseAt={predictionsCloseAt(gameState)}
            onPredict={canPredict(gameState, currentUserId) ? handlePredict : undefined}
            onFinishReading={handleFinishReading}
            onReact={isOnlooker(gameState, currentUserId) ? handleSendEmoji : undefined}
            onUseBonus={handleUseBonus}
            helpers={possibleHelpers(gameState)}
            onGiveAdvice={handleGiveAdvice}
            onNextTurn={handleNextTurn}
            onSurpriseWheelDone={handleSurpriseWheelDone}
            onSpinSurpriseWheel={handleSpinSurpriseWheel}
            jokerBlocked={jokerBlock(gameState)}
            bonusesEnabled={gameState.settings.enableBonuses === true}
            bonusAwardedThisTurn={gameState.bonusAwardedThisTurn}
            surpriseSpinThisTurn={gameState.surpriseSpinThisTurn}
            surpriseWheel={gameState.surpriseWheel}
            activeQuestionBonus={gameState.activeQuestionBonus}
          />
        </React.Suspense>
      )}

      {/* Evaluating Stage Modal (when question is answered but waiting to click next) */}
      {gameState.phase === 'evaluating' && gameState.currentQuestion && (
        <React.Suspense fallback={<div className="fixed inset-0 z-50 bg-slate-950" />}>
          <QuestionModal
            question={gameState.currentQuestion}
            activePlayer={activePlayer}
            timerSeconds={0}
            questionStartTime={null}
            onReviseVerdict={gameState.verdictRevision ? handleReviseVerdict : undefined}
            lastAnswerResult={gameState.lastAnswerResult}
            isMyTurn={isMyTurn}
            isReaderMode={readAloud}
            isLocalMode={gameState.settings.isLocalMode}
            isCardOnTable={isQuestionOffPhones(gameState)}
            isTableScreenOffline={gameState.isTableScreenOnline === false}
            isPaused={gameState.isPaused === true}
            onResume={isHostPlayer ? handleTogglePause : undefined}
            allPlayers={gameState.players}
            readerId={cardReaderId(gameState)}
            currentUserId={currentUserId}
            onSubmitAnswer={handleSubmitAnswer}
            onSelectAnswer={handleSelectAnswer}
            predictions={gameState.predictions}
            predictionsCloseAt={predictionsCloseAt(gameState)}
            onPredict={canPredict(gameState, currentUserId) ? handlePredict : undefined}
            onFinishReading={handleFinishReading}
            onReact={isOnlooker(gameState, currentUserId) ? handleSendEmoji : undefined}
            onUseBonus={handleUseBonus}
            onNextTurn={handleNextTurn}
            onSurpriseWheelDone={handleSurpriseWheelDone}
            onSpinSurpriseWheel={handleSpinSurpriseWheel}
            jokerBlocked={jokerBlock(gameState)}
            bonusesEnabled={gameState.settings.enableBonuses === true}
            bonusAwardedThisTurn={gameState.bonusAwardedThisTurn}
            surpriseSpinThisTurn={gameState.surpriseSpinThisTurn}
            surpriseWheel={gameState.surpriseWheel}
            activeQuestionBonus={gameState.activeQuestionBonus}
          />
        </React.Suspense>
      )}

      {/* Le tour de roue gagné en pronostics, avant le dé. */}
      {gameState.phase === 'rolling' && gameState.settings.enableBonuses && !gameState.isPaused
        && (gameState.predictionWheel || (isMyTurn && (activePlayer?.wheelSpins ?? 0) > 0)) && (
        <React.Suspense fallback={null}>
          <PredictionWheel
            gameState={gameState}
            isMyTurn={isMyTurn}
            onSpin={handleSpinPredictionWheel}
            onClose={handleClosePredictionWheel}
          />
        </React.Suspense>
      )}

      {/* Victory Celebration Modal */}
      {gameState.phase === 'game_over' && (
        <React.Suspense fallback={null}>
          <VictoryModal
            gameState={gameState}
            onPlayAgain={handleStartGame}
            onReturnToLobby={handleReturnToLobby}
            isHost={isHostPlayer}
          />
        </React.Suspense>
      )}

      {/* La carte est refermée, le verdict se corrige encore quelques secondes. */}
      {!gameState.isPaused && gameState.verdictRevision && typeof gameState.verdictRevision.remainingMs === 'number' && (
        <VerdictRevisionBar
          key={`${gameState.verdictRevision.playerName}_${gameState.phase}`}
          revision={gameState.verdictRevision}
          onRevise={handleReviseVerdict}
        />
      )}

      {/* Live Reactions Emoji Toolbar & Overlay */}
      <LiveChat
        onSendEmoji={handleSendEmoji}
        emojiEvent={emojiEvent}
        // Celui qui cherche et celui qui lit restent au calme jusqu'au verdict.
        isOverCard={gameState.phase === 'evaluating' || (gameState.phase === 'question' && isOnlooker(gameState, currentUserId))}
      />
    </div>
    </PawnStyleContext.Provider>
  );

  // Camera/WebRTC code is a sizeable optional feature. The normal game never
  // downloads or parses it while live camera is disabled (the default).
  if (!gameState.settings.enableLiveCamera) return gameContent;

  return (
    <React.Suspense fallback={gameContent}>
      <LiveCameraProvider socket={socket} gameState={gameState} currentUserId={currentUserId}>
        {gameContent}
      </LiveCameraProvider>
    </React.Suspense>
  );
}
