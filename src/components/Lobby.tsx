import React, { useState } from 'react';
import { GameState, GameSettings, Player, DifficultyLevel } from '../types';
import { AvatarPicker } from './AvatarPicker';
import { DifficultyChoice } from './DifficultyChoice';
import { QrCode } from './QrCode';
import { soundManager } from '../utils/sound';
import { AVATARS } from '../data/avatars';
import { BOARD_CATEGORY_COUNT, BOARD_PRESETS } from '../data/boards';
import { GAME_NAME, GAME_NAME_PARTS } from '../config/brand';
import {
  DEFAULT_PROFILE,
  loadStoredProfile,
  mergeStoredProfile,
  PROFILE_STORAGE_KEY,
  saveStoredProfile,
  StoredProfile,
} from '../utils/profileStorage';
import { 
  Users, Play, Plus, Copy, Check, Sparkles, Smartphone, Globe, Shield, 
  Crown, Wand2, LogOut, Trash2, SlidersHorizontal, ChevronDown, Tablet
} from 'lucide-react';

const BoardCustomizer = React.lazy(() =>
  import('./BoardCustomizer').then(module => ({ default: module.BoardCustomizer }))
);

const DIFFICULTY_LABEL: Record<DifficultyLevel, string> = {
  enfant: '🎈 Enfant',
  ado: '🚀 Ado',
  adulte: '🏆 Adulte',
};

/** Comment la table se joue, choisi à la création du salon. */
export type RoomMode = 'online' | 'local' | 'tablet';

interface LobbyProps {
  gameState: GameState | null;
  currentUserId: string;
  generationToken?: string;
  codeFromUrl?: string | null;
  onCreateRoom: (playerData: Partial<Player>, mode: RoomMode) => void;
  onJoinRoom: (roomCode: string, playerData: Partial<Player>) => void;
  onAddLocalPlayer: (playerData: Partial<Player>) => void;
  onRemoveLocalPlayer: (playerId: string) => void;
  onUpdatePlayer: (playerData: Partial<Player>) => void;
  onToggleReady: () => void;
  onUpdateSettings: (settings: Partial<GameSettings>) => void;
  onStartGame: () => void;
  onLeaveGame?: () => void;
  errorMessage?: string | null;
}

export const Lobby: React.FC<LobbyProps> = ({
  gameState,
  currentUserId,
  generationToken,
  codeFromUrl,
  onCreateRoom,
  onJoinRoom,
  onAddLocalPlayer,
  onRemoveLocalPlayer,
  onUpdatePlayer,
  onToggleReady,
  onUpdateSettings,
  onStartGame,
  onLeaveGame,
  errorMessage
}) => {
  const [tab, setTab] = useState<'welcome' | 'create' | 'join'>(codeFromUrl ? 'join' : 'welcome');
  const [joinCodeInput, setJoinCodeInput] = useState(codeFromUrl ? codeFromUrl.toUpperCase() : '');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showLeaveLobbyModal, setShowLeaveLobbyModal] = useState(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  // Dans le salon aussi, les réglages détaillés du profil restent facultatifs
  // et repliés par défaut afin de laisser la priorité aux joueurs et au lancement.
  const [showLobbyProfile, setShowLobbyProfile] = useState(false);
  // Sur l'accueil, la personnalisation d'avatar est repliée par défaut : elle
  // n'est pas nécessaire pour comprendre l'écran ni pour se lancer.
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  // Un profil est-il déjà mémorisé sur cet appareil ? Conditionne le lien « oublier ».
  const [hasSavedProfile, setHasSavedProfile] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(PROFILE_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  });

  // Profil pré-rempli avec le dernier utilisé sur cet appareil (vide au premier passage).
  const [playerName, setPlayerName] = useState(() => loadStoredProfile().name);
  const [avatarId, setAvatarId] = useState(() => loadStoredProfile().avatarId);
  const [color, setColor] = useState(() => loadStoredProfile().color);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(() => loadStoredProfile().difficulty);

  // Local Pass & Play Add Player Form State
  const [showAddLocalModal, setShowAddLocalModal] = useState(false);
  const [localName, setLocalName] = useState('');
  const [localAvatar, setLocalAvatar] = useState('owl');
  const [localColor, setLocalColor] = useState('#3B82F6');
  const [localDifficulty, setLocalDifficulty] = useState<DifficultyLevel>('enfant');

  // La tablette du milieu organise sans jouer : aucun joueur n'est « moi » ici.
  const isTableScreen = gameState?.isTableScreen === true;
  const me = isTableScreen
    ? undefined
    : gameState?.players.find(p => p.id === currentUserId) || gameState?.players[0];
  const isHost = isTableScreen || me?.isHost || false;
  const connectedPlayers = gameState?.players.filter(p => p.isConnected) || [];
  const readyCount = connectedPlayers.filter(p => p.isReady).length;
  const everyoneReady = connectedPlayers.length > 0 && readyCount === connectedPlayers.length;
  const lobbyAvatar = AVATARS.find(a => a.id === me?.avatarId) || AVATARS[0];
  // Le plateau se construit sur exactement six catégories : tant que la sélection
  // n'y est pas, le serveur refuserait de lancer, autant le dire sur le bouton.
  const categoriesReady =
    (gameState?.settings.selectedCategories?.length ?? 0) === BOARD_CATEGORY_COUNT;

  const handleCreateOnline = (isLocal = false) => {
    soundManager.playClick();
    saveStoredProfile({ name: playerName, avatarId, color, difficulty });
    setHasSavedProfile(true);
    onCreateRoom({ name: playerName, avatarId, color, difficulty }, isLocal ? 'local' : 'online');
  };

  // Pas de prénom ni de profil : la tablette n'est le joueur de personne.
  const handleCreateTablet = () => {
    soundManager.playClick();
    onCreateRoom({}, 'tablet');
  };

  const handleJoinSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!joinCodeInput.trim()) return;
    soundManager.playClick();
    saveStoredProfile({ name: playerName, avatarId, color, difficulty });
    setHasSavedProfile(true);
    onJoinRoom(joinCodeInput.trim(), { name: playerName, avatarId, color, difficulty });
  };

  // Efface le profil retenu localement : le champ repart vide, comme au tout premier passage.
  const handleForgetProfile = () => {
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // Stockage indisponible : rien à effacer.
    }
    setPlayerName('');
    setAvatarId(DEFAULT_PROFILE.avatarId);
    setColor(DEFAULT_PROFILE.color);
    setDifficulty(DEFAULT_PROFILE.difficulty);
    setHasSavedProfile(false);
  };

  const handleAddLocalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localName.trim()) return;
    soundManager.playClick();
    onAddLocalPlayer({
      name: localName.trim(),
      avatarId: localAvatar,
      color: localColor,
      difficulty: localDifficulty
    });
    setLocalName('');
    setShowAddLocalModal(false);
  };

  const handlePrimaryProfileUpdate = (updated: Partial<StoredProfile>) => {
    const currentProfile: StoredProfile = {
      name: me?.name ?? playerName,
      avatarId: me?.avatarId ?? avatarId,
      color: me?.color ?? color,
      difficulty: me?.difficulty ?? difficulty,
    };
    const nextProfile = mergeStoredProfile(currentProfile, updated);

    setPlayerName(nextProfile.name);
    setAvatarId(nextProfile.avatarId);
    setColor(nextProfile.color);
    setDifficulty(nextProfile.difficulty);
    saveStoredProfile(nextProfile);
    setHasSavedProfile(true);
    onUpdatePlayer(updated);
  };

  const inviteUrl = `${window.location.origin}${window.location.pathname}?code=${gameState?.roomCode ?? ''}`;
  const missingPlayers = connectedPlayers.filter(p => !p.isReady).map(p => p.name);

  const handleCopyInviteLink = () => {
    soundManager.playClick();
    const url = inviteUrl;
    if (navigator.share) {
      navigator.share({
        title: `${GAME_NAME} : rejoins notre partie !`,
        text: `Clique sur le lien pour rejoindre directement notre salon privé avec le code ${gameState?.roomCode}`,
        url
      }).catch(() => {
        navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      });
    } else {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  // If already in a lobby room session
  if (gameState && gameState.phase === 'lobby') {
    return (
      <div className={isTableScreen
        ? `tablet-ui grid w-full items-start gap-4 p-3 animate-fadeIn ${showAdvancedSettings ? '' : 'landscape:grid-cols-2'}`
        : 'w-full max-w-4xl mx-auto p-3 sm:p-6 space-y-6 animate-fadeIn'}>
        
        {/* Room Header Banner */}
        <div className={`bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-2 border-amber-500/40 rounded-3xl shadow-2xl text-white flex items-center justify-between gap-4 ${isTableScreen ? `px-4 py-3 ${showAdvancedSettings ? '' : 'landscape:col-span-2'}` : 'p-5 sm:p-6 flex-col md:flex-row'}`}>
          <div className="space-y-1 text-center md:text-left">
            {!isTableScreen && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 font-extrabold text-xs">
              <Sparkles className="w-4 h-4" /> SALON PRIVÉ FAMILIAL
            </div>
            )}
            <h2 className={isTableScreen ? 'text-xl font-black' : 'text-2xl sm:text-3xl font-black'}>
              {isTableScreen
                ? 'Le plateau est prêt'
                : <>Code du salon : <span className="text-amber-400 font-mono tracking-wider">{gameState.roomCode}</span></>}
            </h2>
            <p className="text-xs text-slate-300">
              {gameState.settings.isLocalMode ? '🎮 Mode local — passez l’appareil à chaque tour' : gameState.settings.isTabletMode ? '📺 Mode tablette — le plateau au milieu, chacun joue sur son téléphone' : '🌐 Mode en ligne — un appareil par joueur'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!gameState.settings.isLocalMode && (
              <button
                onClick={handleCopyInviteLink}
                className="min-h-11 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-2xl flex items-center gap-2 shadow-lg transition-all"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedLink ? 'Lien Copié !' : 'Partager le Lien / Code'}
              </button>
            )}

            {onLeaveGame && (
              <button
                onClick={() => setShowLeaveLobbyModal(true)}
                className="min-h-11 px-4 py-2.5 bg-red-950/80 hover:bg-red-900 border border-red-500/40 text-red-200 font-bold text-xs rounded-2xl flex items-center gap-2 shadow-lg transition-all"
                title="Quitter ce salon"
              >
                <LogOut className="w-4 h-4 text-red-400" />
                Quitter le Salon
              </button>
            )}
          </div>
        </div>

        {/* Leave Lobby Confirmation Modal */}
        {showLeaveLobbyModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 animate-fadeIn">
            <div className="my-auto bg-slate-900 border border-red-500/40 rounded-3xl p-6 max-w-md w-full text-white space-y-5 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/30 flex items-center justify-center text-red-400">
                  <LogOut className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Quitter le salon ?</h3>
                  <p className="text-xs text-slate-400">Retour au menu principal</p>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                Voulez-vous vraiment quitter ce salon et revenir au menu principal ?
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowLeaveLobbyModal(false)}
                  className="min-h-11 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors"
                >
                  Rester dans le salon
                </button>
                <button
                  onClick={() => {
                    setShowLeaveLobbyModal(false);
                    if (onLeaveGame) onLeaveGame();
                  }}
                  className="min-h-11 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs shadow-lg transition-colors flex items-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  Oui, quitter le salon
                </button>
              </div>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-red-500/20 border border-red-500 text-red-200 text-xs font-bold rounded-2xl text-center">
            {errorMessage}
          </div>
        )}

        {/* Les réglages prennent toute la largeur, à la place du QR code. */}
        {isTableScreen && !showAdvancedSettings && (
          <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border-2 border-amber-500/40 bg-slate-900 p-5 text-center text-white portrait:sm:flex-row">
            <QrCode
              value={inviteUrl}
              label="QR code pour rejoindre le salon"
              className="h-44 w-44 shrink-0 rounded-2xl"
            />
            <div>
              <p className="text-2xl font-black">Scannez avec votre téléphone</p>
              <p className="mt-3 text-base font-bold text-slate-300">
                ou ouvrez <strong className="text-white">{window.location.host}</strong>, touchez « Rejoindre » et tapez
              </p>
              <p className="my-2 whitespace-nowrap font-mono text-4xl font-black tracking-wider text-amber-400">
                {gameState.roomCode}
              </p>
              <p className="text-sm font-semibold text-slate-400">
                Cette tablette montre le plateau et ne joue pas. Posez-la au milieu de la table.
              </p>
            </div>
          </div>
        )}

        <div className={isTableScreen ? 'flex flex-col gap-4' : 'grid grid-cols-1 md:grid-cols-2 gap-6'}>
          
          {/* Players List & Avatar Profile Section */}
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-lg border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <Users className="w-5 h-5 text-amber-500" /> Joueurs dans le salon ({gameState.players.length})
                </h3>

                {gameState.settings.isLocalMode && (
                  <button
                    onClick={() => setShowAddLocalModal(true)}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs rounded-xl flex items-center gap-1 shadow-md"
                  >
                    <Plus className="w-4 h-4" /> Ajouter Joueur
                  </button>
                )}
              </div>

              {/* Player Cards */}
              <div className={isTableScreen ? 'grid gap-2 portrait:grid-cols-2' : 'space-y-2.5 overflow-y-auto p-1 custom-scrollbar max-h-64'}>
                {gameState.players.length === 0 && (
                  <p className="py-6 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
                    Personne pour l’instant : les joueurs apparaîtront ici.
                  </p>
                )}
                {gameState.players.map((p) => {
                  const avatar = AVATARS.find(a => a.id === p.avatarId) || AVATARS[0];
                  const isMe = p.id === currentUserId;

                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                        isMe ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-10 h-10 rounded-full flex items-center justify-center text-xl text-white shadow"
                          style={{ backgroundColor: p.color }}
                        >
                          {avatar.emoji}
                        </div>
                        <div>
                          <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                            {p.name} {p.isHost && <Crown className="w-4 h-4 text-amber-500" />}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Niveau : {p.difficulty.toUpperCase()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          !p.isConnected
                            ? 'text-slate-500 bg-slate-200 dark:bg-slate-800'
                            : p.isReady
                              ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950'
                              : 'text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950'
                        }`}>
                          {!p.isConnected ? 'Déconnecté' : p.isReady ? 'Prêt' : 'En attente'}
                        </div>
                        {gameState.settings.isLocalMode && isHost && p.id.startsWith('local_') && (
                          <button
                            type="button"
                            onClick={() => onRemoveLocalPlayer(p.id)}
                            className="p-2 rounded-xl text-red-500 hover:text-white hover:bg-red-500 transition-colors"
                            aria-label={`Supprimer ${p.name}`}
                            title={`Supprimer ${p.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Profil compact : mêmes principes que sur l'écran d'accueil. */}
            {!isTableScreen && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowLobbyProfile(value => !value)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left"
                aria-expanded={showLobbyProfile}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl shadow-inner"
                    style={{ backgroundColor: me?.color || color }}
                  >
                    {lobbyAvatar.emoji}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-black text-slate-900 dark:text-white truncate">
                      {me?.name || playerName || 'Mon profil'}
                    </span>
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {DIFFICULTY_LABEL[me?.difficulty || difficulty]} · Personnaliser mon profil
                    </span>
                  </span>
                </span>
                <ChevronDown className={`w-5 h-5 shrink-0 text-slate-400 transition-transform ${showLobbyProfile ? 'rotate-180' : ''}`} />
              </button>

              {showLobbyProfile && (
                <div className="border-t border-slate-200 dark:border-slate-800">
                  <AvatarPicker
                    embedded
                    playerName={me?.name !== undefined ? me.name : playerName}
                    avatarId={me?.avatarId || avatarId}
                    selectedColor={me?.color || color}
                    difficulty={me?.difficulty || difficulty}
                    onUpdate={handlePrimaryProfileUpdate}
                  />
                </div>
              )}
            </div>
            )}

            {!gameState.settings.isLocalMode && !isTableScreen && (
              <button
                onClick={() => {
                  soundManager.playClick();
                  onToggleReady();
                }}
                className={`w-full py-3 rounded-2xl font-black text-sm transition-all ${
                  me?.isReady
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {me?.isReady ? '✓ Je suis prêt — modifier' : 'Je suis prêt'}
              </button>
            )}
          </div>

          {/* Sur la tablette, « Démarrer » vient en premier : il sortait de l'écran. */}
          <div className={isTableScreen ? 'order-first flex flex-col-reverse gap-4' : 'space-y-5'}>
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvancedSettings(value => !value)}
                className="w-full p-4 flex items-center justify-between text-left"
                aria-expanded={showAdvancedSettings}
              >
                <div>
                  <div className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <SlidersHorizontal className="w-5 h-5 text-amber-500" />
                    Personnaliser la partie
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {BOARD_PRESETS[gameState.settings.boardType].name} · {gameState.settings.timerSeconds === 0 ? 'sans chrono' : `${gameState.settings.timerSeconds}s`} · {gameState.settings.wedgesToWin} camemberts{gameState.settings.enableBonuses ? ' · bonus activés' : ''}
                  </p>
                </div>
                <ChevronDown className={`w-5 h-5 text-slate-500 transition-transform ${showAdvancedSettings ? 'rotate-180' : ''}`} />
              </button>
              {showAdvancedSettings && (
                <div className="border-t border-slate-200 dark:border-slate-800">
                  <React.Suspense
                    fallback={<div className="p-5 text-center text-xs font-bold text-slate-500">Chargement des réglages…</div>}
                  >
                    <BoardCustomizer
                      settings={gameState.settings}
                      isHost={isHost}
                      generationToken={generationToken}
                      onUpdateSettings={onUpdateSettings}
                      customPacks={gameState.customPacks}
                    />
                  </React.Suspense>
                </div>
              )}
            </div>

            {/* Big Launch Game Button */}
            {isHost ? (
              <div className="space-y-2">
                <div className="text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                  {gameState.settings.isLocalMode
                    ? `${gameState.players.length} joueur${gameState.players.length > 1 ? 's' : ''} local${gameState.players.length > 1 ? 'aux' : ''}`
                    : `${readyCount}/${connectedPlayers.length} joueurs prêts`}
                  {!gameState.settings.isLocalMode && missingPlayers.length > 0 && (
                    <span className="block text-sm text-amber-500">
                      On attend {missingPlayers.slice(0, 3).join(', ')}
                      {missingPlayers.length > 3 ? ` et ${missingPlayers.length - 3} autre${missingPlayers.length > 4 ? 's' : ''}` : ''}
                    </span>
                  )}
                </div>
                <button
                  disabled={(!gameState.settings.isLocalMode && !everyoneReady) || !categoriesReady}
                  onClick={() => {
                    soundManager.playClick();
                    onStartGame();
                  }}
                  className={`w-full py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-lg rounded-3xl flex items-center justify-center gap-3 shadow-2xl active:scale-100 transition-all disabled:opacity-40 disabled:grayscale disabled:cursor-not-allowed ${isTableScreen ? '' : 'scale-105'}`}
                >
                  <Play className="w-6 h-6 fill-slate-950 stroke-none" />
                  {!categoriesReady
                    ? `CHOISISSEZ ${BOARD_CATEGORY_COUNT} CATÉGORIES`
                    : !gameState.settings.isLocalMode && !everyoneReady
                      ? 'EN ATTENTE DES JOUEURS'
                      : 'DÉMARRER LA PARTIE'}
                </button>
                {gameState.players.length > 1 && (
                  <p className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    🎲 Le premier joueur sera tiré au sort : un lancer de dé chacun, le plus haut commence.
                  </p>
                )}
              </div>
            ) : (
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-2xl text-center text-slate-600 dark:text-slate-300 font-semibold text-sm">
                ⏳ En attente que l’organisateur lance la partie…
              </div>
            )}
          </div>
        </div>

        {/* Modal to add local player on pass & play */}
        {showAddLocalModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4">
            <form onSubmit={handleAddLocalSubmit} className="my-auto bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
              <h3 className="font-black text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-amber-500" /> Ajouter un Joueur Local
              </h3>

              <AvatarPicker
                playerName={localName}
                avatarId={localAvatar}
                selectedColor={localColor}
                difficulty={localDifficulty}
                onUpdate={(up) => {
                  if (up.name !== undefined) setLocalName(up.name);
                  if (up.avatarId) setLocalAvatar(up.avatarId);
                  if (up.color) setLocalColor(up.color);
                  if (up.difficulty) setLocalDifficulty(up.difficulty);
                }}
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddLocalModal(false)}
                  className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-2xl text-xs"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={!localName.trim()}
                  className="flex-1 py-3 bg-amber-500 text-slate-950 font-black rounded-2xl text-xs shadow-lg disabled:opacity-50"
                >
                  Ajouter au Salon
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Welcome Screen (Mode Selection & Room Join)
  const welcomeAvatar = AVATARS.find(a => a.id === avatarId) || AVATARS[0];
  const isJoining = tab === 'join';

  return (
    <div className="tablet-home w-full max-w-md mx-auto p-4 sm:p-6 space-y-5 animate-fadeIn">

      {/* Hero compact : le nom du jeu et sa promesse tiennent au-dessus de la ligne de flottaison.

          Ces deux textes sont les seuls du jeu posés directement sur la page, et
          non dans une carte. La page est sombre en toutes circonstances — aucune
          variante claire —, donc ils n'ont pas à en prévoir une : ils portaient
          `text-slate-900` et `text-slate-600`, choisis pour un fond blanc qui
          n'arrive jamais. Sur un téléphone réglé en mode clair, le titre tombait
          à 1,13:1 contre le fond, autant dire invisible, et le sous-titre à
          2,66:1 — mesuré au banc, contre 20,16:1 et 7,66:1 en mode sombre. */}
      <div className="text-center space-y-2">
        <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-tr from-amber-400 via-orange-500 to-pink-500 flex items-center justify-center text-3xl shadow-xl ring-4 ring-amber-300/40">
          🎯
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
          {GAME_NAME_PARTS.lead} <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-500">{GAME_NAME_PARTS.accent}</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 font-medium">
          Le quiz de culture générale à jouer en famille, sur un ou plusieurs appareils.
        </p>
      </div>

      {errorMessage && (
        <div className="p-3 bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-300 text-xs font-bold rounded-2xl text-center">
          {errorMessage}
        </div>
      )}

      {/* Sur une tablette, ce choix-là passe devant : il était le dernier de la liste. */}
      {!isJoining && (
        <button
          onClick={handleCreateTablet}
          className="tablet-only w-full items-center justify-center gap-3 rounded-3xl border-2 border-amber-500 bg-slate-900 px-4 py-4 text-left text-white"
        >
          <Tablet className="h-8 w-8 shrink-0 text-amber-400" />
          <span>
            <span className="block text-base font-black">Cette tablette sert de plateau</span>
            <span className="block text-sm font-semibold text-slate-300">Chacun joue sur son téléphone</span>
          </span>
        </button>
      )}

      {/* Carte d'action : onglet, prénom et bouton principal tiennent ensemble sans scroll */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">

        {/* Choix créer / rejoindre */}
        <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl">
          <button
            onClick={() => setTab('create')}
            className={`flex-1 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
              !isJoining
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Crown className="w-4 h-4" /> Créer un salon
          </button>
          <button
            onClick={() => setTab('join')}
            className={`flex-1 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
              isJoining
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Globe className="w-4 h-4" /> Rejoindre
          </button>
        </div>

        {codeFromUrl && isJoining && (
          <div className="p-3 bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border-2 border-amber-500/60 text-amber-950 dark:text-amber-200 text-xs font-bold rounded-2xl flex items-center gap-2.5 shadow-lg">
            <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
            <span>🎉 Invitation au salon <strong>{codeFromUrl.toUpperCase()}</strong> — entrez votre prénom et rejoignez !</span>
          </div>
        )}

        {/* Prénom : le seul champ requis pour se lancer */}
        <div>
          <label htmlFor="lobby-name" className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Votre prénom
          </label>
          <input
            id="lobby-name"
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Ex : Papa, Mamie, Thomas…"
            maxLength={18}
            className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500 text-base"
          />
          {/* Mention discrète : le profil ne quitte pas l'appareil, et on peut l'oublier.
              Discrète, pas illisible : les deux teintes étaient inversées — la plus
              sombre servait au fond sombre — et la mention tombait à 2,63:1 sur la
              carte blanche. Un texte de dix pixels demande 4,5:1. */}
          <p className="mt-1 flex items-center justify-between gap-2 px-1 text-[10px] leading-tight text-slate-500 dark:text-slate-400">
            <span>🔒 Retenu sur cet appareil, et montré seulement à votre table.</span>
            {hasSavedProfile && (
              <button
                type="button"
                onClick={handleForgetProfile}
                className="shrink-0 font-semibold underline decoration-dotted underline-offset-2 hover:text-slate-600 dark:hover:text-slate-300"
              >
                Oublier
              </button>
            )}
          </p>
        </div>

        {/* Code du salon, seulement pour rejoindre */}
        {isJoining && (
          <div>
            <label htmlFor="lobby-code" className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Code du salon
            </label>
            <input
              id="lobby-code"
              autoComplete="off"
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="FAM-XXXXXX"
              maxLength={16}
              className="w-full px-4 py-3 rounded-2xl border-2 border-amber-500/60 bg-amber-500/5 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-black text-xl text-center tracking-widest focus:outline-none focus:border-amber-500 shadow-inner"
            />
          </div>
        )}

        {/* Le niveau ne se cache pas : replié avec l'avatar, « facultatif », il
            laissait un enfant de six ans entrer avec des questions d'adulte. */}
        <DifficultyChoice difficulty={difficulty} onChange={setDifficulty} />

        {/* Avatar et couleur : repliés, car facultatifs pour démarrer (modifiables ensuite dans le salon) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowProfileSetup(value => !value)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left"
            aria-expanded={showProfileSetup}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg shadow-inner"
                style={{ backgroundColor: color }}
              >
                {welcomeAvatar.emoji}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">Personnaliser mon avatar</span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {welcomeAvatar.name.split(' ')[0]} · facultatif
                </span>
              </span>
            </span>
            <ChevronDown className={`w-5 h-5 shrink-0 text-slate-400 transition-transform ${showProfileSetup ? 'rotate-180' : ''}`} />
          </button>
          {showProfileSetup && (
            <div className="border-t border-slate-200 dark:border-slate-800">
              <AvatarPicker
                embedded
                showName={false}
                showDifficulty={false}
                playerName={playerName}
                avatarId={avatarId}
                selectedColor={color}
                difficulty={difficulty}
                onUpdate={(up) => {
                  if (up.name !== undefined) setPlayerName(up.name);
                  if (up.avatarId) setAvatarId(up.avatarId);
                  if (up.color) setColor(up.color);
                  if (up.difficulty) setDifficulty(up.difficulty);
                }}
              />
            </div>
          )}
        </div>

        {/* Action principale */}
        {isJoining ? (
          <button
            type="button"
            onClick={() => handleJoinSubmit()}
            disabled={!joinCodeInput.trim() || !playerName.trim()}
            className="w-full py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-base rounded-2xl flex items-center justify-center gap-2 shadow-xl active:scale-[0.99] transition-all disabled:opacity-50"
          >
            🚀 Rejoindre {joinCodeInput.trim() ? `le salon ${joinCodeInput.trim()}` : 'le salon'}
          </button>
        ) : (
          <div className="space-y-2.5">
            <button
              onClick={() => handleCreateOnline(false)}
              disabled={!playerName.trim()}
              className="w-full py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-xl active:scale-[0.99] transition-all disabled:opacity-50"
            >
              <Globe className="w-5 h-5" />
              Jouer en ligne — chacun son téléphone
            </button>
            <button
              onClick={() => handleCreateOnline(true)}
              disabled={!playerName.trim()}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs rounded-2xl flex items-center justify-center gap-2 border border-slate-700 transition-all disabled:opacity-50"
            >
              <Smartphone className="w-4 h-4 text-amber-400" />
              Jouer sur un seul appareil (mode local)
            </button>
            <button
              onClick={handleCreateTablet}
              className="tablet-never w-full py-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs rounded-2xl flex items-center justify-center gap-2 border border-slate-700 transition-all"
            >
              <Tablet className="w-4 h-4 text-amber-400" />
              Cette tablette sert de plateau (chacun son téléphone)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
