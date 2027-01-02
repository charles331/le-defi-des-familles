import type { Server as HttpServer } from 'http';
import { AVATARS } from '../data/avatars';
import { randomBytes } from 'crypto';
import { Server, Socket } from 'socket.io';
import { QUESTIONS_DATABASE } from '../data/questions';
import { BOARD_CATEGORY_COUNT, buildBoard, resolveBoardCategories } from '../data/boards';
import { answerFinale, continueFinale, finaleDueAt, openFinaleCard, settleFinaleRound } from './finale';
import { ADVICE_MIN_INTERVAL_MS, giveAdvice, useHelpFriendBonus } from './friendHelp';
import { advanceTurn, calculateMoves, cityChoices, removePlayerFromGame, resetGameForNewRound, resolveAnswer, togglePauseState } from './gameEngine';
import {
  beginFirstPlayerDraw,
  pendingRollers,
  purgeFirstPlayerRoll,
  recordFirstPlayerRoll,
  settleFirstPlayerDraw,
  skipFirstPlayerDraw,
} from './firstPlayerDraw';
import { rollDie } from './diceThrow';
import { createGameStateView, isDesignatedReader } from './gameStateView';
import { useOtherCardBonus } from './otherCard';
import { PREDICTION_MIN_INTERVAL_MS, placePrediction } from './predictions';
import { answerAtTimeout, judgeAnswer } from './answerRules';
import { describeRecoveredSeat, mergeSeatInto, normalizeSeatName, transferSeatReferences } from './seats';
import { reviseVerdict, verdictRevisionFor } from './verdictRevision';
import { createTableSeat, isTableDeserted, isTableScreenSocket } from './tableScreen';
import {
  REFUSED_RECENTLY,
  recordRefusal,
  refusedUntil,
  SEAT_REQUEST_TTL_MS,
  SeatRequest,
  admitSeatRequest,
  decideArrival,
  describeSeatRequest,
  type SeatRefusals,
} from './seatRequests';
import {
  defaultSettings,
  isPlainObject,
  sanitizeAvatarId,
  sanitizeColor,
  sanitizeDifficulty,
  sanitizePlayerName,
  sanitizePlayerProfile,
  sanitizeSettings,
} from './inputValidation';
import { generateRoomCode, normalizeRoomCode } from './roomCodes';
import { FailureWindow, TokenBucket, clientAddress, isAllowedOrigin, safeTokenEquals } from './socketGuards';
import { REACTION_MIN_INTERVAL_MS, isReactionEmoji } from '../config/reactions';
import { cardReaderId, isCardReadAloud, READER_RECONNECT_GRACE_MS, resolveOnAirIds, resolveReaderId } from './turnRoles';
import { cardStartTime, finishReading } from './readingTime';
import { rememberSeenQuestions } from './seenQuestions';
import { ABSENT_TURN_GRACE_MS, handOverAbsentReader, skipAbsentActivePlayer } from './absentPlayers';
import { pickQuestionForPlayer } from './questionSelection';
import {
  BIG_LEAP_BONUS,
  HELP_FRIEND_BONUS,
  OTHER_CARD_BONUS,
  BONUS_ROSTER,
  awardSurpriseBonus,
  spinPredictionWheel,
  useBonus,
  useLeapBonus,
  wheelSlotFor,
} from './bonuses';
import {
  BonusType,
  GameState,
  Player,
  GameSettings,
  Question,
  CategoryId,
} from '../types';

/**
 * Le serveur de jeu en temps réel : salons, sièges et tours, sur socket.io.
 *
 * Il vivait au milieu de `server.ts`, qui démarrait tout à l'import — Express,
 * Vite, la lecture des parties sauvegardées. Impossible alors de l'éprouver sans
 * lancer l'application entière : les paquets malformés qui tuaient le processus
 * ne se testaient qu'à la main. Le voici instanciable sur n'importe quel serveur
 * HTTP, avec ses salons et sa persistance passés en paramètre.
 */

/**
 * Sans geste — appui simple, ou bouton de repli —, le dé part quand même vers le
 * plateau : en haut à gauche depuis son coin, la direction qu'aurait prise une
 * main qui le pousse en jeu.
 */
const DEFAULT_THROW_ANGLE = 225;
const PLAYER_COLORS = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316'];

// --- MULTIPLAYER ROOMS STORE ---
export interface Room {
  code: string;
  hostSocketId: string;
  generationToken: string;
  reconnectTokens: Map<string, string>;
  settings: GameSettings;
  gameState: GameState;
  sockets: Map<string, Player>; // socketId -> Player
  createdAt: number;
  lastActivityAt: number;
  emptySince: number | null;
  hostDisconnectedAt: number | null;
  /**
   * Clé d'adresse de celui qui a créé le salon (voir `clientAddress`), pour le
   * quota de salons par foyer. Absente d'un salon rechargé du disque.
   */
  creatorKey?: string;
  /** Demandes d’entrée en attente de l’organisateur ; jamais sauvegardées. */
  seatRequests?: SeatRequest[];
  /** Adresses éconduites par l’organisateur, et jusqu’à quand. */
  seatRefusals?: SeatRefusals;
}

/** Mélange de Fisher-Yates, partagé par le démarrage de partie et la reprise. */
export function shuffled<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const positiveDuration = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
const MAX_ROOMS = 250;
const MAX_PLAYERS_PER_ROOM = 12;
export const MAX_CUSTOM_PACKS_PER_ROOM = 3;
export const MAX_CUSTOM_QUESTIONS_PER_ROOM = 180;
// Dix minutes : après un redéploiement ou une coupure de réseau, il faut laisser
// à toute la famille le temps de revenir avant de fermer le salon.
const HOST_RECONNECT_GRACE_MS = positiveDuration(process.env.ROOM_HOST_GRACE_MS, 10 * 60 * 1000);
const EMPTY_ROOM_GRACE_MS = positiveDuration(process.env.ROOM_EMPTY_GRACE_MS, 10 * 60 * 1000);
// Partie en pause : le salon est conservé quatre heures, le temps d'un repas ou
// d'une soirée, tant que quelqu'un garde la page ouverte.
const PAUSED_ROOM_TTL_MS = positiveDuration(process.env.ROOM_PAUSED_TTL_MS, 4 * 60 * 60 * 1000);
// Mais une pause sans plus personne de connecté ne tient qu'une demi-heure. Les
// quatre heures valaient aussi pour un salon que plus aucun appareil ne
// regardait : créer des salons, les mettre en pause et fermer l'onglet suffisait
// à occuper durablement les deux cent cinquante places du serveur.
const PAUSED_EMPTY_ROOM_GRACE_MS = positiveDuration(process.env.ROOM_PAUSED_EMPTY_GRACE_MS, 30 * 60 * 1000);
const ROOM_IDLE_TTL_MS = positiveDuration(process.env.ROOM_IDLE_TTL_MS, 4 * 60 * 60 * 1000);
const ROOM_MAX_AGE_MS = positiveDuration(process.env.ROOM_MAX_AGE_MS, 12 * 60 * 60 * 1000);
const ROOM_SWEEP_INTERVAL_MS = positiveDuration(process.env.ROOM_SWEEP_INTERVAL_MS, 30 * 1000);

/**
 * Taille maximale d'un message reçu, en octets.
 *
 * Le défaut de socket.io est d'un mégaoctet : assez pour qu'un seul client
 * envoie des chaînes géantes, que le serveur recopiait dans l'état puis
 * renvoyait à chaque joueur du salon et resérialisait toutes les trois secondes.
 * Depuis que les packs générés ne transitent plus par le client, les plus gros
 * messages légitimes sont les descriptions de session WebRTC du direct : une
 * offre audio et vidéo pèse quelques kilo-octets, rarement plus de vingt. La
 * limite leur laisse une large marge (vérifié par `tests/inputValidation.test.ts`).
 */
export const MAX_SOCKET_PAYLOAD_BYTES = 64 * 1024;

/**
 * Les plafonds contre un client qui abuse. Réglables pour les tests, où tous
 * les clients partagent la même adresse.
 */
export interface SocketLimits {
  /** Salons actifs créés depuis une même adresse (un /64 en IPv6). */
  maxRoomsPerAddress: number;
  /** Codes de salon inexistants essayés par une connexion, par minute. */
  maxCodeFailuresPerSocket: number;
  /** Idem pour une adresse entière, qui peut ouvrir connexion sur connexion. */
  maxCodeFailuresPerAddress: number;
  /**
   * Débit d'événements par connexion : rafale tolérée, puis débit soutenu.
   * Un joueur humain envoie quelques événements par seconde au plus — la
   * saisie du prénom au clavier, lettre par lettre, est la plus rapide.
   */
  eventBurst: number;
  eventsPerSecond: number;
  /**
   * Les candidats ICE arrivent en salve à l'ouverture de chaque connexion
   * vidéo — une ou deux dizaines par pair, et un joueur à l'antenne en ouvre une
   * par spectateur, onze au plus : ils ont leur propre seau, plus large.
   */
  candidateBurst: number;
  candidatesPerSecond: number;
  /**
   * Connexions ouvertes en même temps depuis une même adresse. Les seaux
   * ci-dessus sont par connexion : sans ce plafond, ouvrir N connexions donnait
   * N fois le débit. Une maison ou une école derrière une même box reste
   * largement en dessous.
   */
  maxConnectionsPerAddress: number;
}

export const DEFAULT_SOCKET_LIMITS: SocketLimits = {
  maxRoomsPerAddress: 3,
  maxCodeFailuresPerSocket: 10,
  maxCodeFailuresPerAddress: 30,
  eventBurst: 40,
  eventsPerSecond: 20,
  candidateBurst: 300,
  candidatesPerSecond: 100,
  maxConnectionsPerAddress: 24,
};

const CODES_BLOCKED = 'Trop de codes de salon inconnus. Vérifiez le code et réessayez dans une minute.';

const CODE_FAILURE_WINDOW_MS = 60 * 1000;

export interface GameSocketServerOptions {
  /** Les salons, éventuellement rechargés du disque par l'appelant. */
  rooms: Map<string, Room>;
  /** Écrit l'état des salons ; sans effet dans les tests. */
  persist: () => void;
  limits?: Partial<SocketLimits>;
  /** Origines admises en plus de la page servie par ce serveur (`PUBLIC_ORIGIN`). */
  publicOrigins?: string[];
}

export interface GameSocketServer {
  io: Server;
  /** Envoie à chaque membre du salon sa vue de l'état (utilisé par la route de génération). */
  emitGameState(room: Room): void;
  /** Arrête le balayage des salons et ferme socket.io. */
  close(): Promise<void>;
}

export function attachGameSocketServer(
  httpServer: HttpServer,
  { rooms, persist, limits: limitOverrides, publicOrigins = [] }: GameSocketServerOptions,
): GameSocketServer {
  const limits: SocketLimits = { ...DEFAULT_SOCKET_LIMITS, ...limitOverrides };
  const io = new Server(httpServer, {
    // Plus d'`origin: '*'` : seule la page du jeu, servie par ce serveur, et
    // les origines de `PUBLIC_ORIGIN` ouvrent une connexion depuis un
    // navigateur. `allowRequest` couvre aussi le WebSocket, que les en-têtes
    // CORS ne protègent pas.
    cors: publicOrigins.length > 0 ? { origin: publicOrigins, methods: ['GET', 'POST'] } : undefined,
    allowRequest: (req, callback) => {
      const allowed = isAllowedOrigin(
        req.headers.origin,
        [req.headers.host, req.headers['x-forwarded-host']],
        publicOrigins,
      );
      if (!allowed) console.warn(`[Socket] Origine refusée : ${String(req.headers.origin).slice(0, 200)}`);
      callback(null, allowed);
    },
    maxHttpBufferSize: MAX_SOCKET_PAYLOAD_BYTES,
  });

  const codeFailuresBySocket = new FailureWindow(limits.maxCodeFailuresPerSocket, CODE_FAILURE_WINDOW_MS);
  const codeFailuresByAddress = new FailureWindow(limits.maxCodeFailuresPerAddress, CODE_FAILURE_WINDOW_MS);

  /**
   * Le salon désigné par un code venu du réseau, quelle qu'en soit la forme.
   *
   * Seule l'action d'un membre compte comme activité : un appel refusé d'un
   * inconnu rafraîchissait l'horloge d'inactivité, et suffisait à garder en vie
   * indéfiniment un salon abandonné.
   */
  function getRoom(rawCode: unknown, actorId?: string): Room | undefined {
    const code = normalizeRoomCode(rawCode);
    if (!code) return undefined;
    const room = rooms.get(code);
    if (room && actorId && room.sockets.has(actorId)) room.lastActivityAt = Date.now();
    return room;
  }

  function emitGameState(room: Room): void {
    scheduleFinaleDeadline(room);
    for (const socketId of room.sockets.keys()) {
      io.to(socketId).emit(
        'game-state-update',
        gameStateFor(room, socketId),
      );
    }
  }

  function gameStateFor(room: Room, socketId: string) {
    return createGameStateView(room.gameState, socketId, room.hostSocketId, room.sockets.has(room.hostSocketId));
  }

  function closeRoom(code: string, reason: string): boolean {
    const room = rooms.get(code);
    if (!room) return false;

    refuseAllSeatRequests(room, 'Le salon a été fermé.');
    io.to(code).emit('room-closed', { reason });
    io.in(code).socketsLeave(code);
    room.sockets.clear();
    room.reconnectTokens.clear();
    room.gameState.players.length = 0;
    room.gameState.questionsPool.length = 0;
    room.gameState.usedQuestionIds.length = 0;
    room.gameState.customPacks = [];
    rooms.delete(code);
    // Écriture immédiate : une salle fermée ne doit pas réapparaître si le
    // serveur redémarre dans les secondes qui suivent.
    persist();
    console.log(`[Room] Salon supprimé: ${code} (${reason}). Salons actifs: ${rooms.size}`);
    return true;
  }

  /**
   * Rattache un siège existant à un nouvel appareil.
   *
   * Trois chemins mènent ici — la reconnexion par jeton, la reprise d'un siège
   * abandonné au prénom, la fusion d'un doublon par l'organisateur — et ils doivent
   * faire exactement la même chose : l'identifiant du joueur *est* son identifiant
   * de socket, donc tous les registres indexés dessus (sockets, jetons, siège de
   * l'organisateur, lancer d'ouverture) se déplacent en même temps. Un seul oubli
   * laisse un joueur présent à l'écran mais que le serveur n'autorise plus à agir.
   */
  function bindSeatToSocket(room: Room, seat: Player, previousSeatId: string, socket: Socket, sessionToken: string): void {
    seat.id = socket.id;
    seat.isConnected = true;
    seat.disconnectedAt = null;
    transferSeatReferences(room.gameState, previousSeatId, socket.id);

    room.sockets.delete(previousSeatId);
    room.sockets.set(socket.id, seat);
    room.reconnectTokens.delete(previousSeatId);
    room.reconnectTokens.set(socket.id, sessionToken);
    room.emptySince = null;
    room.lastActivityAt = Date.now();

    if (room.hostSocketId === previousSeatId) {
      room.hostSocketId = socket.id;
      room.hostDisconnectedAt = null;
      seat.isHost = true;
    }

    socket.join(room.code);
  }

  function removeSocketFromRoom(room: Room, socketId: string): void {
    room.sockets.delete(socketId);
    room.reconnectTokens.delete(socketId);
    // Même retrait que « remove-player » : un joueur actif qui part emporte sa
    // carte, au lieu de la laisser — solution comprise, s'il s'agissait de son
    // lecteur — au joueur qui prend sa place dans l'ordre de la table.
    if (removePlayerFromGame(room.gameState, socketId)) {
      // Un départ pendant le tirage retire le lancer du partant, et peut suffire à
      // départager ceux qui restent.
      purgeFirstPlayerRoll(room.gameState, socketId);
      settleFirstPlayerDraw(room.gameState);
      returnDesertedTableToLobby(room);
    }
  }

  /** Plus aucun joueur devant la tablette : la table revient au salon. */
  function returnDesertedTableToLobby(room: Room): void {
    if (!isTableDeserted(room.gameState)) return;
    resetGameForNewRound(room.gameState);
    room.gameState.phase = 'lobby';
  }

  function leaveAllRoomsForSocket(socketId: string, reason: string): void {
    for (const [code, room] of rooms.entries()) {
      if (!room.sockets.has(socketId)) continue;
      if (room.hostSocketId === socketId) {
        closeRoom(code, reason);
      } else {
        removeSocketFromRoom(room, socketId);
        room.emptySince = room.sockets.size === 0 ? Date.now() : null;
        emitGameState(room);
      }
    }
  }

  /**
   * Applique les règles des absents (`absentPlayers.ts`) : le lecteur parti trop
   * longtemps cède son rôle, le joueur actif parti trop longtemps son tour.
   */
  function settleAbsentPlayers(room: Room, now = Date.now()): void {
    if (!rooms.has(room.code) || room.gameState.isPaused) return;
    const readerChanged = handOverAbsentReader(room.gameState, now);
    const turnSkipped = skipAbsentActivePlayer(room.gameState, now);
    const finaleSettled = settleFinaleRound(room.gameState, now);
    if (!readerChanged && !turnSkipped && !finaleSettled) return;
    if (readerChanged) console.log(`[Room] ${room.code} : le lecteur absent cède son rôle.`);
    if (turnSkipped) console.log(`[Room] ${room.code} : le joueur actif absent passe son tour.`);
    emitGameState(room);
    persist();
  }

  /** Échéances des délais de retour, une par coupure. */
  const absenceTimers = new Set<ReturnType<typeof setTimeout>>();
  function scheduleAbsenceCheck(room: Room, delayMs: number): void {
    const timer = setTimeout(() => {
      absenceTimers.delete(timer);
      settleAbsentPlayers(room);
    }, delayMs + 50);
    timer.unref?.();
    absenceTimers.add(timer);
  }

  /** L'échéance de la question de finale en cours, une par salon. */
  const finaleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  function scheduleFinaleDeadline(room: Room): void {
    clearTimeout(finaleTimers.get(room.code));
    finaleTimers.delete(room.code);
    const dueAt = finaleDueAt(room.gameState);
    if (dueAt === null) return;
    const timer = setTimeout(() => settleAbsentPlayers(room), Math.max(0, dueAt - Date.now()) + 50);
    timer.unref?.();
    finaleTimers.set(room.code, timer);
  }

  const roomSweep = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      // Filet des échéances : après un redémarrage ou une pause, aucune minuterie
      // ne court, et c'est ce balayage qui finit par trancher.
      settleAbsentPlayers(room, now);
      // Une partie en pause échappe aux délais courts : ni l'absence de
      // l'organisateur ni un salon vide ne la ferment. Seule la fenêtre de pause
      // la limite, afin qu'un salon oublié ne reste pas indéfiniment ouvert —
      // et, quand plus aucun appareil n'est connecté, une demi-heure d'absence.
      if (room.gameState.isPaused) {
        const pausedSince = room.gameState.pausedAt ?? now;
        if (now - pausedSince >= PAUSED_ROOM_TTL_MS) {
          closeRoom(code, 'La partie est restée en pause trop longtemps.');
        } else if (room.sockets.size === 0 && room.emptySince && now - room.emptySince >= PAUSED_EMPTY_ROOM_GRACE_MS) {
          closeRoom(code, 'La partie en pause n’avait plus aucun joueur connecté.');
        }
        continue;
      }

      if (now - room.createdAt >= ROOM_MAX_AGE_MS) {
        closeRoom(code, 'Durée maximale du salon atteinte.');
      } else if (now - room.lastActivityAt >= ROOM_IDLE_TTL_MS) {
        closeRoom(code, 'Le salon a expiré après une longue période d’inactivité.');
      } else if (room.hostDisconnectedAt && now - room.hostDisconnectedAt >= HOST_RECONNECT_GRACE_MS) {
        closeRoom(code, 'L’organisateur a quitté le salon.');
      } else if (room.emptySince && now - room.emptySince >= EMPTY_ROOM_GRACE_MS) {
        closeRoom(code, 'Le salon est vide.');
      }
    }
  }, ROOM_SWEEP_INTERVAL_MS);
  roomSweep.unref();

  /**
   * Rend un siège abandonné à l'appareil qui revient : reprise automatique en
   * l'absence de l'organisateur, ou acceptée par lui. Ses camemberts, son pion
   * et son niveau appartiennent à la partie ; seul l'avatar peut changer.
   */
  function reclaimSeat(room: Room, seat: Player, socket: Socket, avatarId: string): void {
    const recoveredToken = randomBytes(32).toString('base64url');
    bindSeatToSocket(room, seat, seat.id, socket, recoveredToken);
    if (avatarId && !room.gameState.players.some(player => player !== seat && player.avatarId === avatarId)) {
      seat.avatarId = avatarId;
    }
    settleFirstPlayerDraw(room.gameState);

    socket.emit('room-joined', {
      roomCode: room.code,
      player: seat,
      gameState: gameStateFor(room, socket.id),
      sessionToken: recoveredToken,
    });
    room.gameState.lastTurnEventMessage = describeRecoveredSeat(seat.name, seat.wedges.length);
    emitGameState(room);
    persist();
    console.log(`[Room] ${seat.name} a retrouvé son siège dans ${room.code}`);
  }

  /** Assied un nouveau joueur, au centre du plateau et sans camembert. */
  function admitNewPlayer(
    room: Room,
    socket: Socket,
    profile: { name: string | null; avatarId: string; color: string; difficulty: Player['difficulty'] },
  ): void {
    // Tous les pions se regardent sur le même plateau, et l'écran prend la couleur et
    // l'avatar de celui qui joue : arrivée avec le profil par défaut, toute la table
    // était un lion rouge.
    const usedColors = new Set(room.gameState.players.map(player => player.color.toLowerCase()));
    const color = usedColors.has(profile.color.toLowerCase())
      ? PLAYER_COLORS.find(candidate => !usedColors.has(candidate.toLowerCase())) ?? profile.color
      : profile.color;
    const usedAvatars = new Set(room.gameState.players.map(player => player.avatarId));
    const avatarId = usedAvatars.has(profile.avatarId)
      ? AVATARS.find(candidate => !usedAvatars.has(candidate.id))?.id ?? profile.avatarId
      : profile.avatarId;
    const newPlayer: Player = {
      id: socket.id,
      name: profile.name ?? `Joueur ${room.gameState.players.length + 1}`,
      avatarId,
      color,
      difficulty: profile.difficulty,
      wedges: [],
      currentTileId: 0,
      isHost: false,
      // Admis en cours de partie, il n'a jamais vu le bouton « Prêt » : sans
      // cela, « Rejouer » restait refusé à toute la table.
      isReady: room.gameState.phase !== 'lobby',
      score: 0,
      correctAnswersCount: 0,
      totalAnswersCount: 0,
      isConnected: true,
      bonuses: {},
    };

    room.sockets.set(socket.id, newPlayer);
    const sessionToken = randomBytes(32).toString('base64url');
    room.reconnectTokens.set(socket.id, sessionToken);
    room.gameState.players.push(newPlayer);
    room.emptySince = null;
    room.lastActivityAt = Date.now();
    socket.join(room.code);

    socket.emit('room-joined', {
      roomCode: room.code,
      player: newPlayer,
      gameState: gameStateFor(room, socket.id),
      sessionToken,
    });
    emitGameState(room);
    console.log(`[Room] ${newPlayer.name} a rejoint le salon ${room.code}`);
  }

  // --- Demandes d'entrée soumises à l'organisateur (seatRequests.ts) ---
  // Elles ne sont pas sauvegardées : elles désignent des connexions, qu'un
  // redémarrage coupe de toute façon.
  const seatRequestTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function seatRequestsOf(room: Room): SeatRequest[] {
    if (!room.seatRequests) room.seatRequests = [];
    return room.seatRequests;
  }

  /** L'organisateur reçoit toujours la liste entière : rien à recoller côté client. */
  function emitSeatRequests(room: Room): void {
    io.to(room.hostSocketId).emit(
      'seat-requests',
      seatRequestsOf(room).map(request => describeSeatRequest(request, room.gameState)),
    );
  }

  /** Retire une demande ; avec `refusal`, le demandeur apprend pourquoi. */
  function dropSeatRequest(room: Room, requestId: string, refusal?: string): void {
    const requests = seatRequestsOf(room);
    const index = requests.findIndex(request => request.id === requestId);
    if (index < 0) return;
    const [request] = requests.splice(index, 1);
    clearTimeout(seatRequestTimers.get(request.id));
    seatRequestTimers.delete(request.id);
    if (refusal) io.to(request.socketId).emit('seat-request-refused', { message: refusal });
    emitSeatRequests(room);
  }

  function cancelSeatRequestsOf(socketId: string): void {
    for (const room of rooms.values()) {
      for (const request of [...(room.seatRequests ?? [])]) {
        if (request.socketId === socketId) dropSeatRequest(room, request.id);
      }
    }
  }

  function refuseAllSeatRequests(room: Room, refusal: string): void {
    for (const request of [...(room.seatRequests ?? [])]) dropSeatRequest(room, request.id, refusal);
  }

  // Socket.IO Connection Handler
  const connectionsByAddress = new Map<string, number>();
  io.use((socket, next) => {
    const address = clientAddress(socket.handshake.address, socket.handshake.headers['x-forwarded-for']);
    const open = connectionsByAddress.get(address) ?? 0;
    if (open >= limits.maxConnectionsPerAddress) {
      console.warn(`[Socket] Connexion refusée : ${address} en a déjà ${open} ouvertes.`);
      return next(new Error('Trop de connexions depuis votre réseau.'));
    }
    connectionsByAddress.set(address, open + 1);
    socket.on('disconnect', () => {
      const left = (connectionsByAddress.get(address) ?? 1) - 1;
      if (left > 0) connectionsByAddress.set(address, left);
      else connectionsByAddress.delete(address);
    });
    next();
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[Socket] Connexion: ${socket.id}`);
    const addressOfClient = clientAddress(socket.handshake.address, socket.handshake.headers['x-forwarded-for']);

    // Débit par connexion. Un événement au-delà du seau est ignoré, sans
    // réponse : un client légitime n'y arrive jamais, et lui répondre
    // nourrirait le flot qu'on veut tarir. Un client qui insiste est déconnecté.
    const startedAt = Date.now();
    const events = new TokenBucket(limits.eventBurst, limits.eventsPerSecond, startedAt);
    const candidates = new TokenBucket(limits.candidateBurst, limits.candidatesPerSecond, startedAt);
    const floods = new FailureWindow(limits.eventBurst * 5, CODE_FAILURE_WINDOW_MS);
    socket.use(([event], nextEvent) => {
      const now = Date.now();
      const bucket = event === 'webrtc-candidate' ? candidates : events;
      if (bucket.take(now)) return nextEvent();
      if (floods.record(socket.id, now)) {
        console.warn(`[Socket] ${socket.id} déconnecté : trop d'événements.`);
        socket.disconnect(true);
      }
    });

    /**
     * Un code de salon qui n'existe pas. Au-delà de dix par minute pour une
     * connexion — ou trente pour une adresse, qui peut se reconnecter en boucle —,
     * ce n'est plus une faute de frappe : c'est quelqu'un qui essaie les codes un
     * par un. Il est prévenu, puis déconnecté.
     *
     * Renvoie vrai si la connexion a été coupée.
     */
    function recordUnknownRoomCode(): boolean {
      const now = Date.now();
      const socketBlocked = codeFailuresBySocket.record(socket.id, now);
      const addressBlocked = codeFailuresByAddress.record(addressOfClient, now);
      if (!socketBlocked && !addressBlocked) return false;
      console.warn(`[Socket] ${socket.id} (${addressOfClient}) déconnecté : trop de codes de salon inexistants.`);
      socket.emit('error-msg', CODES_BLOCKED);
      socket.disconnect(true);
      return true;
    }

    /**
     * Une adresse déjà bloquée ne peut plus rien essayer, même depuis une
     * connexion neuve. Elle est prévenue sans qu'un échec de plus soit compté :
     * chaque rechargement de page prolongeait sinon le blocage d'une minute, et
     * la déconnexion forcée coupait la reconnexion automatique d'un joueur
     * légitime de la même maison.
     */
    function isAddressBlocked(): boolean {
      return codeFailuresByAddress.isBlocked(addressOfClient, Date.now());
    }

    /**
     * Enregistre un handler d'événement client, derrière deux garde-fous.
     *
     * Un message sans objet — `emit('create-room')` tout court, ou `null` — ne
     * parvient jamais au handler. Et une exception levée dedans est journalisée
     * au lieu de remonter : socket.io appelle les handlers hors de toute pile
     * protégée, si bien qu'un seul `TypeError` sur un champ manquant tuait le
     * processus, et toutes les parties en cours avec lui. L'audit l'a obtenu
     * d'une ligne, sans même rejoindre de salon.
     *
     * Les types annoncés par les handlers ne sont qu'une promesse du client :
     * chaque champ dont la forme compte est revérifié dans le handler.
     */
    function on<T extends object>(event: string, handler: (data: T) => void): void {
      socket.on(event, (data: unknown) => {
        if (!isPlainObject(data)) return;
        try {
          handler(data as T);
        } catch (error) {
          console.error(`[Socket] « ${event} » a échoué pour ${socket.id} :`, error);
        }
      });
    }

    // Create Private Room
    on('create-room', (data: { player?: unknown; settings?: unknown }) => {
      leaveAllRoomsForSocket(socket.id, 'L’organisateur a créé un nouveau salon.');
      if (rooms.size >= MAX_ROOMS) {
        return socket.emit('error-msg', 'Trop de salons sont actifs. Réessayez dans quelques minutes.');
      }
      // Trois salons ouverts par foyer : de quoi recommencer une partie ratée,
      // pas de quoi occuper à soi seul les places du serveur.
      const roomsFromAddress = [...rooms.values()].filter(room => room.creatorKey === addressOfClient).length;
      if (roomsFromAddress >= limits.maxRoomsPerAddress) {
        return socket.emit('error-msg', 'Vous avez déjà plusieurs salons ouverts. Fermez-en un avant d’en créer un autre.');
      }

      const roomCode = generateRoomCode(code => rooms.has(code));
      const requestedSettings = sanitizeSettings(data.settings);
      const isLocal = requestedSettings.isLocalMode === true;
      const isTablet = requestedSettings.isTabletMode === true;
      const profile = sanitizePlayerProfile(data.player, { avatarId: 'lion', color: '#EF4444', difficulty: 'adulte' });

      const hostPlayer: Player = isTablet ? createTableSeat(socket.id) : {
        id: socket.id,
        name: profile.name ?? 'Hôte Famille',
        avatarId: profile.avatarId,
        color: profile.color,
        difficulty: profile.difficulty,
        wedges: [],
        currentTileId: 0,
        isHost: true,
        isReady: isLocal,
        score: 0,
        correctAnswersCount: 0,
        totalAnswersCount: 0,
        isConnected: true,
        bonuses: {},
      };

      // Mêmes règles qu'`update-settings` : ce chemin les contournait, et une
      // sélection de catégories inventée entrait dans le salon dès sa création.
      const initialSettings: GameSettings = {
        ...defaultSettings(roomCode, isLocal),
        ...requestedSettings,
        roomCode,
        // Un salon neuf n'a encore aucun pack : aucun thème ne peut y être actif.
        customThemePackNames: undefined,
      };

      const initialGameState: GameState = {
        roomCode,
        phase: 'lobby',
        settings: initialSettings,
        // La tablette organise sans jouer : la table attend ses joueurs.
        players: isTablet ? [] : [hostPlayer],
        activePlayerIndex: 0,
        diceValue: null,
        diceThrow: null,
        possibleMoves: [],
        selectedTileId: null,
        currentQuestion: null,
        questionStartTime: null,
        lastAnswerResult: null,
        winnerId: null,
        questionsPool: [...QUESTIONS_DATABASE],
        usedQuestionIds: [],
        bonusAwardedThisTurn: null,
        activeQuestionBonus: null,
      };

      const now = Date.now();
      const room: Room = {
        code: roomCode,
        hostSocketId: socket.id,
        generationToken: randomBytes(32).toString('base64url'),
        reconnectTokens: new Map([[socket.id, randomBytes(32).toString('base64url')]]),
        settings: initialSettings,
        gameState: initialGameState,
        sockets: new Map([[socket.id, hostPlayer]]),
        createdAt: now,
        lastActivityAt: now,
        emptySince: null,
        hostDisconnectedAt: null,
        creatorKey: addressOfClient,
      };

      rooms.set(roomCode, room);
      socket.join(roomCode);

      socket.emit('room-created', {
        roomCode,
        player: hostPlayer,
        gameState: gameStateFor(room, socket.id),
        generationToken: room.generationToken,
        sessionToken: room.reconnectTokens.get(socket.id),
      });
      console.log(`[Room] Salon créé: ${roomCode} par ${hostPlayer.name}`);
    });

    // Reconnect Existing Session (on page refresh or disconnect recovery)
    on('reconnect-session', (data: { roomCode: string; playerId: string; sessionToken?: string }) => {
      if (isAddressBlocked()) return void socket.emit('error-msg', CODES_BLOCKED);
      const code = normalizeRoomCode(data.roomCode) ?? '';
      const room = getRoom(code, socket.id);

      if (!room) {
        if (recordUnknownRoomCode()) return;
        return socket.emit('reconnect-failed', { message: 'Salon expiré ou introuvable.' });
      }

      // La tablette n'a pas de siège à retrouver dans la partie : son jeton
      // d'organisateur suffit, et se vérifie comme celui d'un joueur.
      const player = isTableScreenSocket(room.settings, data.playerId, room.hostSocketId)
        ? createTableSeat(data.playerId)
        : room.gameState.players.find(p => p.id === data.playerId);
      const expectedSessionToken = room.reconnectTokens.get(data.playerId);
      if (!player || !expectedSessionToken || !safeTokenEquals(data.sessionToken, expectedSessionToken)) {
        return socket.emit('reconnect-failed', { message: 'Joueur non trouvé dans ce salon.' });
      }
      // Une connexion ne tient qu'un siège : déjà assise ici sous un autre
      // joueur, elle n'en prend pas un second.
      if (room.sockets.has(socket.id) && socket.id !== player.id) return;
      // Déjà assise sur ce siège, la connexion n'a qu'à recevoir l'état : la
      // faire quitter ses salons d'abord fermait celui de l'organisateur.
      if (socket.id === player.id && room.sockets.has(socket.id)) {
        return socket.emit('room-joined', {
          roomCode: code,
          player,
          gameState: gameStateFor(room, socket.id),
          generationToken: player.isHost ? room.generationToken : undefined,
          sessionToken: expectedSessionToken,
        });
      }

      // Une connexion ne siège que dans un salon à la fois.
      cancelSeatRequestsOf(socket.id);
      leaveAllRoomsForSocket(socket.id, 'L’organisateur a rejoint un autre salon.');

      // Le lancer du tirage suit le joueur : il n'a pas à relancer après un
      // simple rafraîchissement de page.
      bindSeatToSocket(room, player, player.id, socket, expectedSessionToken);

      socket.emit('room-joined', {
        roomCode: code,
        player,
        gameState: gameStateFor(room, socket.id),
        generationToken: player.isHost ? room.generationToken : undefined,
        sessionToken: expectedSessionToken,
      });
      if (player.isHost) emitSeatRequests(room);
      emitGameState(room);
      console.log(`[Room] ${player.name} s'est reconnecté avec succès à ${code}`);
    });

    // Join Room
    on('join-room', (data: { roomCode: unknown; player?: unknown }) => {
      if (isAddressBlocked()) return void socket.emit('error-msg', CODES_BLOCKED);
      const code = normalizeRoomCode(data.roomCode) ?? '';
      const room = getRoom(code, socket.id);

      if (!room) {
        if (recordUnknownRoomCode()) return;
        return socket.emit('error-msg', 'Salon introuvable. Vérifiez le code du salon.');
      }
      // Rejoindre deux fois créait un second joueur au même identifiant de
      // socket — douze, en insistant — que plus rien ne départageait.
      if (room.sockets.has(socket.id)) {
        return socket.emit('error-msg', 'Vous êtes déjà à cette table.');
      }
      const profile = sanitizePlayerProfile(data.player, { avatarId: 'fox', color: '#3B82F6', difficulty: 'adulte' });
      // Refusée par l'organisateur il y a peu, la personne ne revient pas
      // aussitôt — ni par une demande, ni par la reprise automatique qui
      // s'ouvrirait si l'organisateur perdait le réseau entre-temps.
      const refusal = refusedUntil(room.seatRefusals, addressOfClient, profile.name ?? '');
      if ((refusal ?? 0) > Date.now()) {
        return socket.emit('error-msg', REFUSED_RECENTLY);
      }
      // Pour une reprise, l'avatar ne change que s'il a vraiment été choisi.
      const chosenAvatar = sanitizeAvatarId(isPlainObject(data.player) ? data.player.avatarId : undefined, '');
      // Une nouvelle demande remplace la précédente, où qu'elle attende.
      cancelSeatRequestsOf(socket.id);

      // Quelqu'un qui revient avec son prénom reprend son siège au lieu d'en créer
      // un second. C'est le filet du jeton de session, qui ne survit pas au
      // changement de navigateur : sans lui, une coupure de réseau se soldait par un
      // doublon — un « Christelle » déconnecté avec quatre camemberts, un autre à
      // zéro — que rien ne permettait de réunir. Mais un prénom ne prouve rien :
      // quand l'organisateur est là, c'est lui qui reconnaît la personne
      // (`decideArrival`, dans seatRequests.ts).
      const decision = decideArrival(room.gameState, profile.name, {
        hostSeatId: room.hostSocketId,
        hostConnected: room.sockets.has(room.hostSocketId),
      });

      if (decision.kind === 'refuse') {
        return socket.emit('error-msg', decision.message);
      }
      if ((decision.kind === 'join' || decision.kind === 'ask-join')
        && room.gameState.players.length >= MAX_PLAYERS_PER_ROOM) {
        return socket.emit('error-msg', 'Ce salon a atteint sa limite de joueurs.');
      }

      if (decision.kind === 'reclaim') {
        leaveAllRoomsForSocket(socket.id, 'L’organisateur a rejoint un autre salon.');
        reclaimSeat(room, decision.seat, socket, chosenAvatar);
        return;
      }
      if (decision.kind === 'join') {
        leaveAllRoomsForSocket(socket.id, 'L’organisateur a rejoint un autre salon.');
        admitNewPlayer(room, socket, profile);
        return;
      }

      const requests = seatRequestsOf(room);
      const admission = admitSeatRequest(
        requests,
        { socketId: socket.id, addressKey: addressOfClient },
        refusal,
        Date.now(),
      );
      if ('message' in admission) return socket.emit('error-msg', admission.message);
      const request: SeatRequest = {
        id: randomBytes(9).toString('base64url'),
        socketId: socket.id,
        addressKey: addressOfClient,
        kind: decision.kind === 'ask-reclaim' ? 'reclaim' : 'join',
        seatId: decision.kind === 'ask-reclaim' ? decision.seat.id : null,
        name: decision.kind === 'ask-reclaim'
          ? decision.seat.name
          : profile.name ?? `Joueur ${room.gameState.players.length + 1}`,
        avatarId: chosenAvatar || profile.avatarId,
        color: profile.color,
        difficulty: profile.difficulty,
        createdAt: Date.now(),
      };
      requests.push(request);
      const timer = setTimeout(() => {
        dropSeatRequest(room, request.id, 'L’organisateur n’a pas répondu. Réessayez quand il sera disponible.');
      }, SEAT_REQUEST_TTL_MS);
      timer.unref();
      seatRequestTimers.set(request.id, timer);

      socket.emit('seat-request-pending', { roomCode: room.code, name: request.name, kind: request.kind });
      emitSeatRequests(room);
      console.log(`[Room] ${request.name} demande à ${request.kind === 'reclaim' ? 'reprendre sa place' : 'rejoindre la partie'} dans ${room.code}`);
    });

    // L'organisateur accepte ou refuse une demande d'entrée.
    on('answer-seat-request', (data: { roomCode: string; requestId: unknown; accept: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;
      const request = seatRequestsOf(room).find(candidate => candidate.id === data.requestId);
      if (!request) return;
      dropSeatRequest(room, request.id);

      if (data.accept !== true) {
        // Le refus vaut surtout pour ce prénom, un peu pour l'adresse
        // (`recordRefusal`, dans seatRequests.ts).
        if (!room.seatRefusals) room.seatRefusals = new Map();
        recordRefusal(room.seatRefusals, request.addressKey, request.name, Date.now());
      }
      const requester = io.sockets.sockets.get(request.socketId);
      if (!requester || room.sockets.has(requester.id)) return;
      if (data.accept !== true) {
        requester.emit('seat-request-refused', { message: 'L’organisateur n’a pas accepté votre demande.' });
        return;
      }

      if (request.kind === 'reclaim') {
        // Le siège peut avoir été repris entre-temps, par son jeton ou par une
        // fusion : on ne le rend jamais à deux personnes.
        const seat = room.gameState.players.find(player => player.id === request.seatId);
        if (!seat || seat.isConnected || seat.isHost) {
          requester.emit('seat-request-refused', { message: 'Cette place a été reprise entre-temps.' });
          return;
        }
        leaveAllRoomsForSocket(requester.id, 'L’organisateur a rejoint un autre salon.');
        reclaimSeat(room, seat, requester, request.avatarId);
        return;
      }

      if (room.gameState.players.length >= MAX_PLAYERS_PER_ROOM) {
        requester.emit('seat-request-refused', { message: 'Ce salon a atteint sa limite de joueurs.' });
        return;
      }
      const recheck = decideArrival(room.gameState, request.name, { hostSeatId: room.hostSocketId, hostConnected: true });
      if (recheck.kind === 'refuse') {
        requester.emit('seat-request-refused', { message: recheck.message });
        return;
      }
      leaveAllRoomsForSocket(requester.id, 'L’organisateur a rejoint un autre salon.');
      admitNewPlayer(room, requester, request);
    });

    // Le demandeur renonce à attendre.
    on('cancel-seat-request', () => {
      cancelSeatRequestsOf(socket.id);
    });

    // Local Pass & Play Add Player
    on('add-local-player', (data: { roomCode: string; player?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id || !room.settings.isLocalMode) return;
      if (room.gameState.players.length >= MAX_PLAYERS_PER_ROOM) {
        return socket.emit('error-msg', 'Ce salon a atteint sa limite de joueurs.');
      }

      const usedColors = new Set(room.gameState.players.map(player => player.color.toLowerCase()));
      // Couleur « vide » en repli : seule une couleur réellement demandée, et
      // valide, peut l'emporter sur la première couleur libre de la palette.
      const profile = sanitizePlayerProfile(data.player, { avatarId: 'robot', color: '', difficulty: 'enfant' });
      const requestedColor = profile.color.toLowerCase();
      const availableColor = PLAYER_COLORS.find(color => !usedColors.has(color.toLowerCase())) || profile.color || '#10B981';

      const newPlayer: Player = {
        id: `local_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        name: profile.name ?? `Joueur ${room.gameState.players.length + 1}`,
        avatarId: profile.avatarId,
        color: requestedColor && !usedColors.has(requestedColor) ? profile.color : availableColor,
        difficulty: profile.difficulty,
        wedges: [],
        currentTileId: 0,
        isHost: false,
        isReady: true,
        score: 0,
        correctAnswersCount: 0,
        totalAnswersCount: 0,
        isConnected: true,
        bonuses: {},
      };

      room.gameState.players.push(newPlayer);
      emitGameState(room);
    });

    /**
     * L'organisateur retire un joueur, y compris en pleine partie.
     *
     * Il n'existait aucun moyen de le faire : seul le départ volontaire
     * (`leave-room`) sortait quelqu'un d'une partie lancée, et `remove-local-player`
     * est bloqué hors du lobby. Une famille où un enfant va se coucher restait donc
     * avec un pion inerte qui prenait son tour à chaque passage.
     *
     * L'organisateur ne peut pas se retirer lui-même par ce chemin : partir ferme le
     * salon pour tout le monde, ce qui est une autre décision et passe par
     * « Quitter ».
     */
    on('remove-player', (data: { roomCode: string; playerId: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;
      if (!data.playerId || data.playerId === room.hostSocketId) return;

      const player = room.gameState.players.find(candidate => candidate.id === data.playerId);
      if (!player) return;
      const removedName = player.name;

      if (!removePlayerFromGame(room.gameState, data.playerId)) return;

      // Le siège d'un joueur en ligne libère aussi son socket et son jeton : sans
      // cela il se reconnecterait dans un salon qui ne l'attend plus.
      if (!data.playerId.startsWith('local_')) {
        room.sockets.delete(data.playerId);
        room.reconnectTokens.delete(data.playerId);
        io.to(data.playerId).emit('room-left');
        io.sockets.sockets.get(data.playerId)?.leave(room.code);
      }

      room.gameState.lastTurnEventMessage = `${removedName} a quitté la partie.`;
      returnDesertedTableToLobby(room);
      emitGameState(room);
      persist();
      console.log(`[Room] ${removedName} retiré du salon ${room.code} par l'organisateur`);
    });

    /**
     * L'organisateur réunit un doublon avec le siège qu'il aurait dû retrouver.
     *
     * La reprise automatique par prénom couvre le cas courant, mais pas celui où la
     * personne est revenue sous un autre nom, ni les parties déjà abîmées. Il fallait
     * une réparation manuelle : jusqu'ici, un doublon était définitif et les
     * camemberts du siège d'origine étaient perdus pour la partie.
     *
     * C'est le siège d'origine qui l'emporte — il porte la partie déjà jouée — et
     * l'appareil du doublon qui en reprend les commandes.
     */
    on('merge-player', (data: { roomCode: string; sourcePlayerId: string; targetPlayerId: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;

      const seat = room.gameState.players.find(player => player.id === data.targetPlayerId);
      const duplicate = room.gameState.players.find(player => player.id === data.sourcePlayerId);
      if (!seat || !duplicate) return;
      if (duplicate.id.startsWith('local_') || seat.id.startsWith('local_')) return;
      // L'appareil du doublon reprend le siège : il doit être là pour le
      // tenir. Fusionner un doublon déconnecté inscrivait dans le salon un
      // socket fantôme, que plus personne ne pouvait faire jouer.
      if (!room.sockets.has(data.sourcePlayerId) || !io.sockets.sockets.has(data.sourcePlayerId)) return;

      const duplicateName = duplicate.name;
      const merged = mergeSeatInto(room.gameState, data.sourcePlayerId, data.targetPlayerId);
      if (!merged) return;

      // Le doublon a disparu de la table, mais son appareil reste en ligne : c'est
      // désormais lui qui tient le siège d'origine, donc ses registres suivent.
      const token = room.reconnectTokens.get(data.sourcePlayerId) ?? randomBytes(32).toString('base64url');
      room.sockets.delete(merged.previousSeatId);
      room.sockets.set(data.sourcePlayerId, merged.seat);
      room.reconnectTokens.delete(merged.previousSeatId);
      room.reconnectTokens.set(data.sourcePlayerId, token);
      if (room.hostSocketId === merged.previousSeatId) {
        room.hostSocketId = data.sourcePlayerId;
        room.hostDisconnectedAt = null;
        merged.seat.isHost = true;
      }
      settleFirstPlayerDraw(room.gameState);

      // L'appareil fusionné doit apprendre son nouvel identifiant de joueur, sinon
      // il continue de se croire le doublon et le serveur refuse ses actions.
      io.to(data.sourcePlayerId).emit('room-joined', {
        roomCode: room.code,
        player: merged.seat,
        gameState: gameStateFor(room, data.sourcePlayerId),
        generationToken: merged.seat.isHost ? room.generationToken : undefined,
        sessionToken: token,
      });

      room.gameState.lastTurnEventMessage = describeRecoveredSeat(merged.seat.name, merged.seat.wedges.length);
      emitGameState(room);
      persist();
      console.log(`[Room] Fusion dans ${room.code} : ${duplicateName} rendu à son siège d'origine`);
    });

    on('remove-local-player', (data: { roomCode: string; playerId: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id || !room.settings.isLocalMode || room.gameState.phase !== 'lobby') return;
      if (typeof data.playerId !== 'string' || !data.playerId.startsWith('local_')) return;

      room.gameState.players = room.gameState.players.filter(player => player.id !== data.playerId);
      emitGameState(room);
    });

    on('toggle-ready', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'lobby' || room.settings.isLocalMode) return;

      const player = room.gameState.players.find(p => p.id === socket.id);
      if (!player) return;

      player.isReady = !player.isReady;
      emitGameState(room);
    });

    // Update Settings (Host only)
    on('update-settings', (data: { roomCode: string; settings: Partial<GameSettings> }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;

      // Les réglages ne se modifient que dans le salon. Sans ce garde, un client
      // resté sur un vieil écran pouvait changer le nombre de camemberts ou la durée
      // du chrono au milieu d'une partie déjà commencée.
      if (room.gameState.phase !== 'lobby') return;

      // Et ils se valident, au lieu d'être fusionnés tels quels. C'était l'entrée la
      // plus permissive du serveur : un `wedgesToWin` de 99 rendait la partie
      // ingagnable, un `timerSeconds` négatif cassait le décompte, et une catégorie
      // inconnue faisait planter le rendu du plateau. Rien de tout cela n'est
      // atteignable depuis l'interface — c'est précisément pourquoi personne ne s'en
      // apercevrait.
      // Le mode tablette se décide à la création : l'activer ensuite laisserait
      // l'organisateur assis à la table, le couper y laisserait la tablette sans
      // siège. Écarté avant la validation, qui couperait sinon le mode local.
      // Celui-ci n'a pas davantage de sens devant une tablette.
      const requested: unknown = isPlainObject(data.settings)
        ? { ...data.settings, isTabletMode: undefined }
        : data.settings;
      const changes = sanitizeSettings(requested);
      if (room.settings.isTabletMode) delete changes.isLocalMode;
      room.settings = { ...room.settings, ...changes };
      room.gameState.settings = room.settings;

      emitGameState(room);
    });

    // Update Player Profile (Avatar, Color, Name, Difficulty)
    on('update-player', (data: { roomCode: string; player?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !isPlainObject(data.player)) return;
      const update = data.player;

      const requestedPlayer = room.gameState.players.find(pl => pl.id === update.id);
      const canEditRequestedLocalPlayer = room.hostSocketId === socket.id && requestedPlayer?.id.startsWith('local_');
      const p = room.gameState.players.find(pl => pl.id === socket.id) || (canEditRequestedLocalPlayer ? requestedPlayer : undefined);
      if (!p) return;

      // En partie, seul l'avatar se change encore. Le niveau choisit les cartes
      // et le prénom identifie le siège — c'est par lui qu'on le reprend après
      // une coupure : les changer en cours de route, c'était se donner des
      // cartes enfant à quatre camemberts de la victoire, ou prendre le prénom
      // d'un absent pour qu'on lui rende sa place.
      const inLobby = room.gameState.phase === 'lobby';
      p.avatarId = sanitizeAvatarId(update.avatarId, p.avatarId);
      if (inLobby) {
        p.color = sanitizeColor(update.color, p.color);
        p.difficulty = sanitizeDifficulty(update.difficulty, p.difficulty);
        if (typeof update.name === 'string') {
          // Un champ vidé pendant la saisie reste vide : « Joueur N » le
          // remplacera au lancement.
          const name = sanitizePlayerName(update.name) ?? '';
          const taken = name !== '' && room.gameState.players.some(other => (
            other !== p && normalizeSeatName(other.name) === normalizeSeatName(name)
          ));
          if (taken) {
            socket.emit('error-msg', 'Ce prénom est déjà pris à cette table.');
          } else {
            p.name = name;
          }
        }
      }

      emitGameState(room);
    });

    // Plus d'événement `add-custom-pack` : un pack généré est rangé dans le salon
    // par la route /api/generate-pack elle-même, le client ne fournit plus de
    // questions (voir addGeneratedPackToRoom dans server.ts).

    /**
     * Retour au salon depuis l'écran de victoire.
     *
     * Le bouton était câblé sur `leave-room`, si bien que l'organisateur qui venait
     * de gagner fermait le salon pour toute la table : « l'organisateur a fermé le
     * salon ». Ce n'est pas la même intention — on veut revenir régler la partie et
     * en relancer une, pas s'en aller.
     */
    on('return-to-lobby', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.gameState.phase === 'lobby') return;

      resetGameForNewRound(room.gameState);
      room.gameState.phase = 'lobby';
      emitGameState(room);
      persist();
      console.log(`[Room] ${room.code} revient au salon`);
    });

    // Start Game
    on('start-game', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;
      // Un double appui sur « Rejouer » effacerait les lancers du tirage, ou la partie.
      if (room.gameState.phase !== 'lobby' && room.gameState.phase !== 'game_over') return;

      if (!room.gameState.players.some(player => player.isConnected)) {
        return socket.emit('error-msg', 'Il faut au moins 1 joueur connecté pour commencer.');
      }

      if (!room.settings.isLocalMode) {
        const connectedPlayers = room.gameState.players.filter(player => player.isConnected);
        if (connectedPlayers.some(player => !player.isReady)) {
          return socket.emit('error-msg', 'Tous les joueurs connectés doivent être prêts avant de commencer.');
        }
      }

      // Exactement six catégories, ni plus ni moins : la roue a six branches et le
      // camembert six parts (ADR 0007). Le refus se fait ici et pas seulement dans
      // l'interface, parce que c'est le serveur qui construit le plateau — et parce
      // qu'un salon repris du disque peut porter une sélection d'une version d'avant.
      if (room.settings.selectedCategories?.length !== BOARD_CATEGORY_COUNT) {
        return socket.emit(
          'error-msg',
          `Choisissez exactement ${BOARD_CATEGORY_COUNT} catégories pour le plateau.`,
        );
      }

      // Ensure all players have a non-empty name when game starts
      room.gameState.players.forEach((player, idx) => {
        if (!player.name || !player.name.trim()) {
          player.name = `Joueur ${idx + 1}`;
        }
      });

      // Une nouvelle manche repart de zéro : camemberts, pions, scores et bonus.
      // Sans cela, « Rejouer » après une victoire redonnait la main au vainqueur
      // avec tous ses camemberts déjà en poche.
      resetGameForNewRound(room.gameState);

      // Les catégories du plateau se figent ici, au lancement, et plus jamais après :
      // l'hôte peut encore toucher aux réglages du salon, mais une partie en cours ne
      // doit pas voir ses cases changer de catégorie sous elle. Après la remise à zéro,
      // pour qu'un futur nettoyage de manche ne les efface pas.
      room.gameState.boardCategories = resolveBoardCategories(room.settings.selectedCategories);

      // Collect all custom questions from custom packs added to the room
      const customQuestions: Question[] = [];
      if (room.gameState.customPacks) {
        room.gameState.customPacks.forEach((pack) => {
          customQuestions.push(...pack.questions);
        });
      }

      // Shuffle questions pool on game start (custom pack questions included first)
      room.gameState.questionsPool = shuffled([...customQuestions, ...QUESTIONS_DATABASE]);

      // Le premier joueur n'est plus l'organisateur d'office : tout le monde
      // lance le dé une fois et le meilleur lancer ouvre la partie. Une partie
      // solo n'a évidemment rien à départager.
      if (room.gameState.players.length === 1) {
        skipFirstPlayerDraw(room.gameState);
      } else {
        beginFirstPlayerDraw(room.gameState, Date.now());
      }

      emitGameState(room);
      persist();
    });

    /**
     * Qui lance, et pour qui.
     *
     * En ligne, chacun lance pour lui-même. En pass & play, l'appareil est unique :
     * l'organisateur lance pour chaque joueur à son tour, dans l'ordre de la table.
     */
    function resolveFirstPlayerRoller(room: Room, socketId: string, requestedId?: string): Player | null {
      const pending = pendingRollers(room.gameState);
      if (pending.length === 0) return null;

      const roller = room.settings.isLocalMode
        ? room.hostSocketId === socketId ? pending[0] : null
        : pending.find(player => player.id === socketId) ?? null;

      // Le client annonce pour qui il croit lancer. S'il se trompe — parce que la
      // partie a avancé entre-temps, ou parce qu'il vise quelqu'un d'autre — mieux
      // vaut refuser que d'attribuer le lancer au voisin.
      if (!roller || (requestedId && requestedId !== roller.id)) return null;
      return roller;
    }

    // Tirage du premier joueur : un seul lancer par joueur.
    on('roll-first-player', (data: { roomCode: string; playerId?: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'first_player_roll') return;
      if (isPaused(room)) return;

      const roller = resolveFirstPlayerRoller(room, socket.id, data.playerId);
      if (!roller) return;

      const dice = Math.floor(Math.random() * 6) + 1;
      if (!recordFirstPlayerRoll(room.gameState, roller.id, dice, Date.now())) return;

      settleFirstPlayerDraw(room.gameState);
      emitGameState(room);
      persist();
    });

    /**
     * Départage sans attendre les joueurs manquants. Réservée à l'organisateur,
     * cette sortie de secours évite qu'un joueur parti chercher un verre bloque
     * indéfiniment le lancement de la partie.
     */
    on('end-first-player-roll', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.gameState.phase !== 'first_player_roll') return;

      if (!settleFirstPlayerDraw(room.gameState, { force: true })) {
        return socket.emit('error-msg', 'Il faut au moins un lancer pour désigner le premier joueur.');
      }

      emitGameState(room);
      persist();
    });

    // Helper to check if a socket is authorized to take action for the active player
    function isPlayerAllowedToAct(room: any, socketId: string): boolean {
      const activePlayer = room.gameState.players[room.gameState.activePlayerIndex];
      if (!activePlayer) return false;

      // Direct online player turn
      if (activePlayer.id === socketId) return true;

      // Local pass-and-play player, room host, or single-player room host
      // La tablette organise mais ne joue pour personne, même devant un joueur seul.
      if (room.hostSocketId === socketId && !room.settings.isTabletMode) {
        if (room.settings.isLocalMode || activePlayer.id.startsWith('local_') || room.gameState.players.length === 1) {
          return true;
        }
      }

      return false;
    }

    function isPlayerAllowedToAnswer(room: Room, socketId: string): boolean {
      if (isPlayerAllowedToAct(room, socketId)) return true;
      if (!isCardReadAloud(room.settings)) return false;

      return cardReaderId(room.gameState) === socketId;
    }

    /**
     * Bascule la pause. Réservée à l'organisateur.
     *
     * À la reprise, `questionStartTime` est décalé de la durée de la pause : le
     * minuteur repart là où il s'était arrêté au lieu d'avoir expiré entre-temps.
     */
    on('toggle-pause', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.gameState.phase === 'lobby' || room.gameState.phase === 'game_over') return;

      const wasPaused = room.gameState.isPaused === true;
      togglePauseState(room.gameState, Date.now());
      console.log(`[Room] Partie ${wasPaused ? 'reprise' : 'mise en pause'}: ${room.code}`);

      emitGameState(room);
      persist();
    });

    /** Pendant la pause, aucune action de jeu n'est acceptée. */
    function isPaused(room: Room): boolean {
      return room.gameState.isPaused === true;
    }

    // Roll Dice
    on('roll-dice', (data: {
      roomCode: string;
      power?: number | null;
      /** Angle du geste, en degrés : il donne la direction du dé sur le plateau. */
      angle?: number | null;
    }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'rolling') return;
      if (isPaused(room)) return;

      if (!isPlayerAllowedToAct(room, socket.id)) {
        console.warn(`[Roll Rejected] Socket ${socket.id} is not active player ${room.gameState.players[room.gameState.activePlayerIndex]?.id}`);
        return;
      }

      // Le serveur tire la face, et lui seul : le client n'envoie qu'un geste,
      // jamais une face. Le geste ne pèse pas sur le résultat — il dessine le vol,
      // juste en dessous.
      const dice = rollDie();
      room.gameState.diceValue = dice;

      // Le parcours du dé sur le plateau se déduit de la poussée et d'une graine
      // tirée ici : tous les écrans rejouent alors le même vol. Les deux nombres
      // qui viennent du réseau sont bornés — l'angle tourne, la puissance non.
      const power = typeof data?.power === 'number' && Number.isFinite(data.power)
        ? Math.max(0, Math.min(100, data.power))
        : 0;
      const angle = typeof data?.angle === 'number' && Number.isFinite(data.angle)
        ? ((data.angle % 360) + 360) % 360
        : DEFAULT_THROW_ANGLE;
      room.gameState.diceThrow = {
        power,
        angle,
        seed: Math.floor(Math.random() * 0x7fffffff) + 1,
      };
      room.gameState.phase = 'moving';
      room.gameState.answerUndo = null;
      room.gameState.lastTurnEventMessage = null;
      room.gameState.bonusAwardedThisTurn = null;
      room.gameState.surpriseSpinThisTurn = false;
      room.gameState.surpriseWheel = null;
      room.gameState.predictionWheel = null;
      room.gameState.activeQuestionBonus = null;
      room.gameState.bigLeapThisTurn = null;

      const activePlayer = room.gameState.players[room.gameState.activePlayerIndex];
      const board = buildBoard(room.settings.boardType, room.gameState.boardCategories);

      // Calculate possible movement destination tile IDs
      const currentTile = board.tiles.find(t => t.id === activePlayer.currentTileId) || board.tiles[0];
      const possibleMoves = calculateMoves(currentTile.id, dice, board);

      // Compute possible destination tiles; movement will be executed via 'move-player'
      room.gameState.possibleMoves = possibleMoves;

      emitGameState(room);
    });

    // Move Token to Tile
    on('move-player', (data: { roomCode: string; destinationTileId: number }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'moving') return;
      if (isPaused(room)) return;

      if (!isPlayerAllowedToAct(room, socket.id)) {
        console.warn(`[Move Rejected] Socket ${socket.id} not allowed to move for player`);
        return;
      }

      // La destination est l'une des cases calculées par le serveur, ou rien :
      // une case hors liste était redirigée vers la première, et une liste vide
      // laissait passer n'importe quelle case du plateau.
      if (!room.gameState.possibleMoves.includes(data.destinationTileId)) {
        console.warn(`[Move Rejected] Case ${String(data.destinationTileId).slice(0, 20)} hors des déplacements possibles`);
        return;
      }

      // La case se vérifie avant d'y poser le pion : sans destination calculée,
      // la valeur du client était recopiée telle quelle, et un pion pouvait
      // finir sur une case qui n'existe pas — ou sur un objet.
      const board = buildBoard(room.settings.boardType, room.gameState.boardCategories);
      const tile = board.tiles.find(t => t.id === data.destinationTileId);
      if (!tile) return;

      const activePlayer = room.gameState.players[room.gameState.activePlayerIndex];
      activePlayer.currentTileId = tile.id;
      room.gameState.selectedTileId = tile.id;

      if (tile.type === 'reroll') {
        // Re-roll tile: player gets another roll!
        room.gameState.phase = 'rolling';
        room.gameState.diceValue = null;
        // La poussée précédente ne décrit plus rien : sans cet oubli, le dé restait
        // affiché à son point de chute au milieu du plateau, puis le nouveau lancer
        // le faisait repartir de son coin — il sautait d'un endroit à l'autre.
        room.gameState.diceThrow = null;
        room.gameState.possibleMoves = [];
        // Le Grand saut décrivait le déplacement qu'on vient d'annuler : la case
        // Relancer renvoie au lancer, donc le compte de pas ne veut plus rien dire.
        room.gameState.bigLeapThisTurn = null;
        room.gameState.lastTurnEventMessage = `🎲 ${activePlayer.name} a atterri sur une case Relancer le dé ! Rejouez tout de suite.`;
        emitGameState(room);
        return;
      }

      // Une ville libre laisse choisir ; une ville au thème fixé, ou un seul choix possible,
      // donne sa carte sans rien demander.
      const choices = cityChoices(room.gameState, tile, activePlayer);
      if (choices.length === 1) {
        room.gameState.cityCategory = choices[0];
        dealCard(room, choices[0]);
        return;
      }
      if (choices.length > 1) {
        room.gameState.phase = 'city';
        room.gameState.lastQuestionRecap = null;
        emitGameState(room);
        persist();
        return;
      }

      if (tile.type === 'surprise') {
        awardSurpriseBonus(room.gameState);
        // Le résultat (bonus ou case vide) est révélé par la roue côté client ; le
        // journal reste volontairement muet pour ne pas divulgâcher le tirage.
        if (room.gameState.surpriseSpinThisTurn) {
          room.gameState.lastTurnEventMessage = `🎡 Boîte surprise : ${activePlayer.name} fait tourner la roue !`;
        }
      }

      // Pick question according to tile category or player's difficulty
      const validCategories = room.settings.selectedCategories && room.settings.selectedCategories.length > 0 
        ? room.settings.selectedCategories 
        : ['histoire', 'geographie', 'cinema', 'sciences', 'art', 'sports', 'popculture', 'gastronomie'];

      const categoryId = tile.categoryId || room.gameState.cityThemes?.[tile.id] || validCategories[Math.floor(Math.random() * validCategories.length)];
      dealCard(room, categoryId as CategoryId);
    });

    /** Tire la carte du joueur actif et l'ouvre pour toute la table. */
    function dealCard(room: Room, categoryId: CategoryId): void {
      const activePlayer = room.gameState.players[room.gameState.activePlayerIndex];
      room.gameState.currentQuestion = pickQuestionForPlayer(room.gameState, categoryId, activePlayer.difficulty);
      // Paris et choix nomment leur carte, mais la même peut revenir une fois la banque
      // épuisée : ceux de la première fois compteraient double.
      room.gameState.predictions = null;
      room.gameState.pendingAnswer = null;
      room.gameState.formerReaderIds = [];
      // Le rappel de la carte précédente s'effface ici, et pas au changement de
      // tour : c'est précisément l'intervalle pendant lequel la table doit pouvoir
      // finir de lire le « Le saviez-vous ? ».
      room.gameState.lastQuestionRecap = null;
      room.gameState.phase = 'question';
      // Le lecteur est fixé pour toute la carte : une coupure ne doit pas faire
      // passer la solution à un autre joueur (`absentPlayers.ts`).
      room.gameState.readerId = resolveReaderId(room.gameState.players, room.gameState.activePlayerIndex);
      // Sur une case Surprise, le minuteur ne démarre pas tout de suite : la roue
      // doit d'abord tourner. On laisse `questionStartTime` en attente (null) et
      // c'est le joueur actif qui lance le décompte en fermant la roue, via
      // « start-question-timer ». Sinon le temps défilait pour toute la table
      // pendant l'animation de la roue.
      room.gameState.questionStartTime = room.gameState.surpriseSpinThisTurn
        ? null
        : cardStartTime(room.gameState, Date.now());

      emitGameState(room);
      persist();
    }

    // Arrivé dans une ville : la catégorie de la question, et donc l'emblème à gagner.
    on('choose-city-category', (data: { roomCode: string; categoryId: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'city' || isPaused(room)) return;
      if (!isPlayerAllowedToAct(room, socket.id)) return;
      const player = room.gameState.players[room.gameState.activePlayerIndex];
      const tile = buildBoard(room.settings.boardType, room.gameState.boardCategories).tiles
        .find(candidate => candidate.id === player.currentTileId);
      const categoryId = cityChoices(room.gameState, tile, player).find(candidate => candidate === data.categoryId);
      if (!categoryId) return;
      room.gameState.cityCategory = categoryId;
      dealCard(room, categoryId);
    });

    // La Dernière Manche. Le client n'envoie qu'un choix ; vies, verdict et gagnant se
    // décident ici, et l'échéance aussi (`finale.ts`).
    on('finale-continue', (data: { roomCode: string; round?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id) || isPaused(room)) return;
      // Deux personnes touchent le bouton ensemble : la seconde parlait de la question d'avant.
      if (data.round !== room.gameState.finale?.round) return;
      if (!continueFinale(room.gameState, Date.now())) return;
      emitGameState(room);
      persist();
    });

    on('finale-open-card', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id) || isPaused(room)) return;
      if (!openFinaleCard(room.gameState, socket.id, room.hostSocketId, Date.now())) return;
      emitGameState(room);
      persist();
    });

    on('finale-answer', (data: { roomCode: string; round?: unknown; playerId?: unknown; optionIndex?: unknown; isFinal?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id) || isPaused(room)) return;
      const { round, playerId, optionIndex } = data;
      if (!Number.isInteger(round) || typeof playerId !== 'string') return;
      if (!Number.isInteger(optionIndex) || (optionIndex as number) < 0 || (optionIndex as number) > 3) return;
      const isFinal = data.isFinal === true;
      if (!answerFinale(room.gameState, socket.id, room.hostSocketId, {
        round: round as number, playerId, optionIndex: optionIndex as number, isFinal,
      }, Date.now())) return;
      // Un choix pas encore validé ne regarde personne : rien à renvoyer.
      if (!isFinal) return;
      emitGameState(room);
      persist();
    });

    // Lancement de la roue surprise. Le client n'envoie qu'un **geste** — un appui,
    // sans résultat —, comme pour le dé : c'est le serveur qui retient l'instant du
    // lancer, et le quartier d'arrivée était déjà décidé en arrivant sur la case.
    // Toute la table voit alors la même roue tourner et s'arrêter au même endroit.
    on('spin-surprise-wheel', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || isPaused(room)) return;
      if (room.gameState.phase !== 'question') return;
      if (!isPlayerAllowedToAct(room, socket.id)) return;
      if (!room.gameState.surpriseSpinThisTurn) return;
      const wheel = room.gameState.surpriseWheel;
      if (wheel?.startedAt != null) return; // déjà lancée

      // Un salon repris du disque peut avoir été enregistré avant que la roue ne
      // soit décrite dans l'état : sans ce repli, son quartier manquerait et
      // personne ne pourrait plus la lancer — la table resterait bloquée devant.
      const slot = wheel?.slot ?? wheelSlotFor(room.gameState.bonusAwardedThisTurn ?? null);
      room.gameState.surpriseWheel = { slot, startedAt: Date.now() };
      emitGameState(room);
      persist();
    });

    // La roue gagnée en pronostics, avant le dé. Un geste, sans résultat : le serveur tire.
    on('spin-prediction-wheel', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !isPlayerAllowedToAct(room, socket.id)) return;
      if (!spinPredictionWheel(room.gameState, Date.now())) return;
      emitGameState(room);
      persist();
    });

    // Refermée par le joueur actif, pour toute la table.
    on('close-prediction-wheel', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || isPaused(room) || !isPlayerAllowedToAct(room, socket.id)) return;
      if (room.gameState.phase !== 'rolling' || !room.gameState.predictionWheel) return;
      room.gameState.predictionWheel = null;
      emitGameState(room);
      persist();
    });

    // Fin de la roue surprise : le joueur actif démarre le minuteur pour toute la
    // table, une fois la roue arrêtée et le bonus révélé. Idempotent et réservé au
    // joueur actif — c'est lui qui donne le rythme, les autres écrans referment leur
    // roue en voyant le minuteur démarrer.
    on('start-question-timer', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || isPaused(room)) return;
      if (room.gameState.phase !== 'question') return;
      if (!isPlayerAllowedToAct(room, socket.id)) return;
      if (!room.gameState.surpriseSpinThisTurn) return;
      if (room.gameState.questionStartTime != null) return; // déjà lancé

      room.gameState.questionStartTime = cardStartTime(room.gameState, Date.now());
      emitGameState(room);
      persist();
    });

    // « J'ai fini de lire » : le chrono, posé dans l'avenir, part maintenant.
    on('finish-reading', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      if (!finishReading(room.gameState, socket.id, Date.now())) return;
      emitGameState(room);
      persist();
    });

    // Use a stored question bonus. The server chooses the eliminated answers so
    // the correct answer never needs to be sent to the answering player's client.
    on('use-bonus', (data: { roomCode: string; bonusType: string; helperId?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || isPaused(room)) return;
      if (!BONUS_ROSTER.includes(data.bonusType as BonusType)) return;
      // `isPlayerAllowedToAct` et non `isPlayerAllowedToAnswer` : le lecteur a le
      // droit de trancher une réponse à voix haute, mais pas de dépenser un bonus
      // qui n'est pas le sien. `useBonus` prélève sur le joueur actif, si bien que
      // le lecteur consommait le 50/50 de la personne qu'il interrogeait — signalé
      // en partie : « quand c'était à ma femme de jouer, j'avais la possibilité
      // d'activer son bonus à sa place ». Un bonus est un choix tactique, il
      // n'appartient qu'à celui dont c'est le tour.
      if (!isPlayerAllowedToAct(room, socket.id)) return;

      // Le Grand saut est le seul bonus qui agit sur le plateau et non sur la
      // carte : il lui faut le plateau de la partie, et sa propre phase.
      if (data.bonusType === BIG_LEAP_BONUS) {
        const board = buildBoard(room.settings.boardType, room.gameState.boardCategories);
        // Le saut s'annonce dans le sélecteur de destination, qui est déjà à
        // l'écran de tout le monde en phase `moving` : pas de message de tour, qui
        // ne s'affiche qu'en phase de lancer et arriverait donc trop tard.
        if (!useLeapBonus(room.gameState, board)) return;
      } else if (data.bonusType === OTHER_CARD_BONUS) {
        if (!useOtherCardBonus(room.gameState, Date.now())) return;
      } else if (data.bonusType === HELP_FRIEND_BONUS) {
        if (!useHelpFriendBonus(room.gameState, data.helperId, Date.now())) return;
      } else if (!useBonus(room.gameState, data.bonusType as BonusType)) {
        return;
      }

      emitGameState(room);
      persist();
    });

    // Le conseil de l'ami appelé (`friendHelp.ts`) : il montre une réponse, il ne la donne pas.
    on('give-advice', (data: { roomCode: string; optionIndex: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      const now = Date.now();
      if (now - lastAdviceAt < ADVICE_MIN_INTERVAL_MS) return;
      if (!giveAdvice(room.gameState, socket.id, data.optionIndex)) return;
      lastAdviceAt = now;
      emitGameState(room);
    });

    // Submit Question Answer
    // La réponse touchée, avant « Valider ». Rien n'est renvoyé aux écrans : elle ne sert
    // qu'à la fin du temps (`answerAtTimeout`). -1 l'annule.
    on('select-answer', (data: { roomCode: string; optionIndex: number }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'question' || !room.gameState.currentQuestion) return;
      if (isPaused(room) || !isPlayerAllowedToAnswer(room, socket.id)) return;
      if (!Number.isInteger(data.optionIndex) || data.optionIndex < -1 || data.optionIndex > 3) return;

      const verdict = judgeAnswer({
        question: room.gameState.currentQuestion,
        optionIndex: data.optionIndex,
        isReader: isDesignatedReader(room.gameState, socket.id, room.hostSocketId),
        settings: room.settings,
        questionStartTime: room.gameState.questionStartTime,
        now: Date.now(),
      });
      // Trop tard, un choix ne remplace plus celui qui était là à l'échéance.
      if ('reason' in verdict || verdict.late) return;
      // Le lecteur peut noter une réponse dite à voix haute, mais ni remplacer ni effacer
      // celle que le joueur a touchée lui-même : elle reste affichée chez lui, et compterait
      // « raté » à la fin du temps sans que personne comprenne.
      const isFromPlayer = isPlayerAllowedToAct(room, socket.id);
      const questionId = room.gameState.currentQuestion.id;
      const pending = room.gameState.pendingAnswer;
      if (!isFromPlayer && pending?.questionId === questionId && pending.isFromPlayer !== false) return;
      room.gameState.pendingAnswer = data.optionIndex === -1
        ? null
        : { questionId, optionIndex: data.optionIndex, isFromPlayer };
    });

    on('submit-answer', (data: { roomCode: string; optionIndex: number; questionId?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase !== 'question' || !room.gameState.currentQuestion) return;
      if (isPaused(room)) return;
      if (!isPlayerAllowedToAnswer(room, socket.id)) return;
      if (!Number.isInteger(data.optionIndex) || data.optionIndex < -1 || data.optionIndex > 3) return;
      if (room.gameState.activeQuestionBonus?.hiddenOptionIndexes.includes(data.optionIndex)) return;
      // « Autre carte » jouée à l'instant : ce verdict jugeait la précédente.
      if (data.questionId !== undefined && data.questionId !== room.gameState.currentQuestion.id) return;

      // Carte ouverte jugée par le lecteur seul, minuteur appliqué ici et non
      // plus seulement dans le navigateur (answerRules.ts).
      const verdict = judgeAnswer({
        question: room.gameState.currentQuestion,
        optionIndex: data.optionIndex,
        isReader: isDesignatedReader(room.gameState, socket.id, room.hostSocketId),
        settings: room.settings,
        questionStartTime: room.gameState.questionStartTime,
        now: Date.now(),
      });
      if ('reason' in verdict) {
        console.warn(`[Answer Rejected] ${socket.id} dans ${room.code} : ${verdict.reason}`);
        return;
      }

      const board = buildBoard(room.settings.boardType, room.gameState.boardCategories);
      const optionIndex = verdict.optionIndex === -1
        ? answerAtTimeout(
          room.gameState.currentQuestion,
          room.gameState.pendingAnswer,
          room.gameState.activeQuestionBonus?.hiddenOptionIndexes,
        )
        : verdict.optionIndex;
      room.gameState.pendingAnswer = null;
      resolveAnswer(room.gameState, room.settings, board, optionIndex);
      emitGameState(room);
    });

    // Un pronostic : aucun effet sur la partie, seulement « saura » ou « saura pas ».
    on('predict', (data: { roomCode: string; willKnow: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      if (typeof data.willKnow !== 'boolean') return;
      // Chaque pari se renvoie à toute la table : on ne laisse pas un doigt nerveux,
      // ou un client bricolé, la noyer.
      const now = Date.now();
      if (now - lastPredictionAt < PREDICTION_MIN_INTERVAL_MS) return;
      if (!placePrediction(room.gameState, socket.id, data.willKnow, now)) return;
      lastPredictionAt = now;
      emitGameState(room);
    });

    // Le lecteur revient sur son verdict (`verdictRevision.ts`). Le client ne dit que
    // « bonne » ou « ratée » : score, camembert et tour sont recalculés ici.
    on('revise-verdict', (data: { roomCode: string; isCorrect: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id) || isPaused(room)) return;
      if (typeof data.isCorrect !== 'boolean') return;
      const now = Date.now();
      if (!verdictRevisionFor(room.gameState, socket.id, room.hostSocketId, now)) return;

      const board = buildBoard(room.settings.boardType, room.gameState.boardCategories);
      if (!reviseVerdict(room.gameState, room.settings, board, data.isCorrect, now)) return;
      emitGameState(room);
      persist();
    });

    // Next Turn or Extra Turn
    on('next-turn', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || room.gameState.phase === 'game_over') return;
      if (isPaused(room)) return;

      // Seulement après le verdict : en pleine question, le tour passait sans réponse et les
      // paris étaient perdus. Un joueur absent a son propre chemin (`absentPlayers.ts`).
      if (room.gameState.phase !== 'evaluating') {
        console.warn(`[NextTurn Rejected] Cannot trigger next-turn from phase "${room.gameState.phase}"`);
        return;
      }
      if (!isPlayerAllowedToAnswer(room, socket.id)) return;

      advanceTurn(room.gameState);
      emitGameState(room);
    });

    // Send Emoji Reaction
    //
    // Relayée à tout le salon, la réaction ne vient que d'un membre, n'est qu'un
    // des emojis que l'interface propose, et pas plus d'une par seconde. Sans
    // ces trois gardes, n'importe qui connaissant le code pouvait envoyer un
    // objet à la place de l'emoji et faire planter le rendu de toute la table.
    let lastReactionAt = 0;
    let lastPredictionAt = 0;
    let lastAdviceAt = 0;
    on('send-emoji', (data: { roomCode: string; emoji: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      if (!isReactionEmoji(data.emoji)) return;
      const now = Date.now();
      if (now - lastReactionAt < REACTION_MIN_INTERVAL_MS) return;
      lastReactionAt = now;

      const player = room.gameState.players.find(p => p.id === socket.id);
      io.to(room.code).emit('emoji-received', {
        id: `${Date.now()}_${Math.random()}`,
        playerId: socket.id,
        playerName: player?.name || 'Joueur',
        emoji: data.emoji,
        timestamp: Date.now()
      });
    });

    // WebRTC Signaling for the live reader/answerer duo.
    //
    // Two players are on air during a question: the answerer and their reader.
    // Each of them publishes to every other room member, so the duo see and hear
    // each other and the remaining players follow along. Only a publisher may
    // offer, which keeps the handshake free of glare: a connection is therefore
    // fully identified by its publisher, carried in `publisherId`.
    const isOnAir = (room: Room, socketId: string) =>
      room.settings.enableLiveCamera === true
      && room.gameState.phase === 'question'
      && resolveOnAirIds(room.gameState.players, room.gameState.activePlayerIndex, cardReaderId(room.gameState))
        .includes(socketId);

    on('webrtc-broadcaster-ready', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !isOnAir(room, socket.id)) return;

      socket.to(room.code).emit('webrtc-broadcaster-ready', {
        senderPlayerId: socket.id
      });
    });

    on('webrtc-viewer-ready', (data: { roomCode: string; targetPlayerId: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      if (!isOnAir(room, data.targetPlayerId)) return;
      // A publisher never subscribes to itself, and asking for one's own stream
      // would make it open a peer connection to its own socket.
      if (data.targetPlayerId === socket.id) return;

      io.to(data.targetPlayerId).emit('webrtc-viewer-ready', {
        senderPlayerId: socket.id
      });
    });

    on('webrtc-offer', (data: { roomCode: string; targetPlayerId: string; offer: any }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !isOnAir(room, socket.id)) return;
      if (!room.sockets.has(data.targetPlayerId)) return;

      io.to(data.targetPlayerId).emit('webrtc-offer', {
        senderPlayerId: socket.id,
        offer: data.offer
      });
    });

    on('webrtc-answer', (data: { roomCode: string; targetPlayerId: string; answer: any }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      if (!isOnAir(room, data.targetPlayerId)) return;

      io.to(data.targetPlayerId).emit('webrtc-answer', {
        senderPlayerId: socket.id,
        answer: data.answer
      });
    });

    on('webrtc-candidate', (data: {
      roomCode: string;
      targetPlayerId: string;
      publisherId: string;
      candidate: any;
    }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;
      if (!room.sockets.has(data.targetPlayerId)) return;
      // The candidate must belong to a live connection, and both ends must be part
      // of it: without this, any room member could inject candidates into a
      // stranger's session.
      if (!isOnAir(room, data.publisherId)) return;
      if (data.publisherId !== socket.id && data.publisherId !== data.targetPlayerId) return;

      io.to(data.targetPlayerId).emit('webrtc-candidate', {
        senderPlayerId: socket.id,
        publisherId: data.publisherId,
        candidate: data.candidate
      });
    });

    on('webrtc-stop', (data: { roomCode: string }) => {
      const room = getRoom(data.roomCode, socket.id);
      // Any room member may announce that their own stream stopped: a sender can
      // only ever speak about itself here. Requiring the broadcaster role would
      // reject the notice sent at the end of a turn, since the phase has already
      // left `question` by then — which left every viewer holding a dead peer
      // connection until ICE eventually timed out.
      if (!room || !room.sockets.has(socket.id)) return;

      socket.to(room.code).emit('webrtc-stopped', {
        senderPlayerId: socket.id
      });
    });

    // Les cartes que cet appareil a vues lors de parties précédentes. Une seule
    // fois par connexion : le message pèse jusqu'à une trentaine de kilo-octets,
    // et le renvoyer en boucle ne servirait qu'à charger le serveur.
    let sharedSeenQuestions = false;
    on('share-seen-questions', (data: { roomCode: string; questionIds?: unknown }) => {
      const room = getRoom(data.roomCode, socket.id);
      if (!room || !room.sockets.has(socket.id) || sharedSeenQuestions) return;
      sharedSeenQuestions = true;
      if (rememberSeenQuestions(room.gameState, data.questionIds) > 0) persist();
    });

    on('leave-room', (data: { roomCode: string }) => {
      const code = normalizeRoomCode(data.roomCode) ?? '';
      const room = getRoom(code, socket.id);
      if (!room || !room.sockets.has(socket.id)) return;

      if (room.hostSocketId === socket.id) {
        closeRoom(code, 'L’organisateur a fermé le salon.');
        return;
      }

      removeSocketFromRoom(room, socket.id);
      socket.leave(code);
      socket.emit('room-left');
      room.emptySince = room.sockets.size === 0 ? Date.now() : null;
      emitGameState(room);
    });

    // Disconnect
    socket.on('disconnect', () => {
      console.log(`[Socket] Déconnexion: ${socket.id}`);
      cancelSeatRequestsOf(socket.id);
      for (const room of rooms.values()) {
        if (room.sockets.has(socket.id)) {
          room.sockets.delete(socket.id);
          const p = room.gameState.players.find(pl => pl.id === socket.id);
          if (p) {
            p.isConnected = false;
            p.disconnectedAt = Date.now();
            // Le lecteur et le joueur actif ont chacun un délai pour revenir.
            scheduleAbsenceCheck(room, READER_RECONNECT_GRACE_MS);
            scheduleAbsenceCheck(room, ABSENT_TURN_GRACE_MS);
            // On n'attend plus le lancer d'un absent : si les présents ont tous
            // lancé, le tirage se tranche tout de suite.
            settleFirstPlayerDraw(room.gameState);
          }

          if (room.hostSocketId === socket.id) {
            room.hostDisconnectedAt = Date.now();
            // Plus personne pour répondre aux demandes : qu'ils réessaient, la
            // reprise d'une place redevient automatique en son absence.
            refuseAllSeatRequests(room, 'L’organisateur vient de perdre la connexion. Réessayez dans un instant.');
          }
          room.emptySince = room.sockets.size === 0 ? Date.now() : null;

          emitGameState(room);
        }
      }
    });
  });
  return {
    io,
    emitGameState,
    close: () => new Promise<void>((resolve) => {
      clearInterval(roomSweep);
      for (const timer of absenceTimers) clearTimeout(timer);
      for (const timer of finaleTimers.values()) clearTimeout(timer);
      for (const timer of seatRequestTimers.values()) clearTimeout(timer);
      io.close(() => resolve());
    }),
  };
}
