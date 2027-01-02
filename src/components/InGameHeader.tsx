import React, { useEffect, useState } from 'react';
import { BONUS_LOOK, BONUS_ROSTER } from '../server/bonuses';
import { GameState } from '../types';
import { soundManager } from '../utils/sound';
import { AVATARS } from '../data/avatars';
import { normalizeSeatName } from '../server/seats';
import { GAME_NAME } from '../config/brand';
import { useFullscreen } from '../utils/useFullscreen';
import { Volume2, VolumeX, Copy, Check, Users, HelpCircle, LogOut, Share2, Pause, Play, Menu, Maximize, Minimize } from 'lucide-react';

interface InGameHeaderProps {
  gameState: GameState;
  onLeaveGame: () => void;
  /** Met la partie en pause : le salon est alors conservé quatre heures. */
  onTogglePause?: () => void;
  /** Seul l'organisateur peut mettre la partie en pause. */
  isHost?: boolean;
  /** Identifiant du joueur sur cet appareil, pour afficher ses bonus. */
  currentUserId?: string;
  /** L'organisateur peut retirer un joueur, même en pleine partie. */
  onRemovePlayer?: (playerId: string) => void;
  /** L'organisateur réunit un doublon avec le siège qu'il aurait dû retrouver. */
  onMergePlayer?: (sourcePlayerId: string, targetPlayerId: string) => void;
  /**
   * Tablette : une rangée au bas de la colonne des scores au lieu d'un bandeau. Il
   * prenait 65 px sur toute la largeur, donc autant au côté du plateau.
   */
  isCompact?: boolean;
}

export const InGameHeader: React.FC<InGameHeaderProps> = ({
  gameState,
  onLeaveGame,
  onTogglePause,
  isHost = false,
  currentUserId,
  onRemovePlayer,
  onMergePlayer,
  isCompact = false,
}) => {
  const isPaused = gameState.isPaused === true;
  // Bonus conservés, affichés en permanence pour qu'un joueur sache toujours
  // qu'il en détient un (et puisse le sortir le moment venu). En pass & play,
  // l'appareil est partagé : on montre les bonus du joueur dont c'est le tour.
  const bonusesEnabled = gameState.settings.enableBonuses === true;
  const bonusHolder = gameState.settings.isLocalMode
    ? gameState.players[gameState.activePlayerIndex]
    : gameState.players.find(player => player.id === currentUserId);
  const myBonuses = BONUS_ROSTER.filter(type => (bonusHolder?.bonuses?.[type] ?? 0) > 0);
  const showBonusChip = bonusesEnabled && myBonuses.length > 0;
  const [isMuted, setIsMuted] = useState(soundManager.getMuted());
  const [copied, setCopied] = useState(false);
  const [showPlayersDrawer, setShowPlayersDrawer] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const fullscreen = useFullscreen();
  // Depuis la tablette, ce que le menu ouvre se lit aussi d'un bras de distance.
  const dialogScale = isCompact ? 'tablet-ui' : '';
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  // Retirer quelqu'un se confirme : le geste est irréversible et, si c'était son
  // tour, il rend la main au joueur suivant.
  const [playerToRemove, setPlayerToRemove] = useState<{ id: string; name: string } | null>(null);
  // Le siège déconnecté que l'organisateur veut rendre à quelqu'un. Le geste part
  // du siège, parce que c'est lui qu'on voit figé dans la liste avec ses
  // camemberts ; on choisit ensuite l'appareil qui le reprend.
  const [seatToHandBack, setSeatToHandBack] = useState<{ id: string; name: string; wedges: number } | null>(null);
  // Le même prénom d'abord : c'est presque toujours la bonne réponse, et l'erreur
  // ici coûterait les camemberts de quelqu'un.
  const returningPlayers = gameState.players
    .filter(player => player.isConnected && !player.id.startsWith('local_'))
    .sort((left, right) => (
      Number(normalizeSeatName(right.name) === normalizeSeatName(seatToHandBack?.name ?? ''))
      - Number(normalizeSeatName(left.name) === normalizeSeatName(seatToHandBack?.name ?? ''))
    ));

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setShowPlayersDrawer(false);
      setShowRules(false);
      setShowMenu(false);
      setShowLeaveConfirm(false);
      setPlayerToRemove(null);
      setSeatToHandBack(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, []);

  const handleToggleMute = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
  };

  const handleCopyInviteLink = () => {
    soundManager.playClick();
    const inviteUrl = `${window.location.origin}${window.location.pathname}?code=${gameState.roomCode}`;
    
    if (navigator.share) {
      navigator.share({
        title: GAME_NAME,
        text: `Rejoins notre partie avec le code ${gameState.roomCode} !`,
        url: inviteUrl
      }).catch(() => {
        navigator.clipboard.writeText(inviteUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } else {
      navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      {isPaused && (
        <div className={`w-full bg-sky-600 text-white text-center font-bold px-3 py-2 z-30 ${isCompact ? 'rounded-2xl text-base' : 'text-xs sm:text-sm'}`}>
          ⏸️ Partie en pause
          <span className="font-normal opacity-90">
            {isHost
              ? ' — reprenez quand vous voulez, le salon est gardé 4 heures.'
              : ' — l’organisateur reprendra la partie. Le salon est gardé 4 heures.'}
          </span>
        </div>
      )}
      {isCompact ? (
        <nav aria-label="Commandes de la partie" className="relative flex shrink-0 items-center gap-2">
          <button
            onClick={handleCopyInviteLink}
            className="flex h-14 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-1 font-mono text-[14px] tracking-tight font-bold text-amber-300"
            title="Copier le lien d'invitation avec le code"
          >
            <span className="truncate">{gameState.roomCode}</span>
            {copied ? <Check className="h-4 w-4 shrink-0 text-emerald-400" /> : <Share2 className="h-4 w-4 shrink-0" />}
          </button>
          {onTogglePause && gameState.phase !== 'game_over' && (
            <button
              onClick={() => { soundManager.playClick(); onTogglePause(); }}
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${isPaused ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-200'}`}
              title={isPaused ? 'Reprendre la partie' : 'Mettre en pause (le salon est gardé 4 h)'}
            >
              {isPaused ? <Play className="h-6 w-6" /> : <Pause className="h-6 w-6" />}
            </button>
          )}
          <button
            onClick={() => setShowMenu(open => !open)}
            aria-expanded={showMenu}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-slate-200"
            title="Menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          {showMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
              <div className="absolute bottom-16 right-0 z-50 w-72 space-y-1 rounded-3xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
                {[
                  ...(fullscreen.isSupported ? [{
                    label: fullscreen.isActive ? 'Quitter le plein écran' : 'Plein écran',
                    icon: fullscreen.isActive ? <Minimize className="h-6 w-6" /> : <Maximize className="h-6 w-6" />,
                    run: fullscreen.toggle,
                  }] : []),
                  { label: isMuted ? 'Activer le son' : 'Couper le son', icon: isMuted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />, run: handleToggleMute },
                  { label: `Joueurs (${gameState.players.length})`, icon: <Users className="h-6 w-6" />, run: () => setShowPlayersDrawer(true) },
                  { label: 'Règles du jeu', icon: <HelpCircle className="h-6 w-6" />, run: () => setShowRules(true) },
                  { label: 'Quitter la partie', icon: <LogOut className="h-6 w-6 text-red-400" />, run: () => setShowLeaveConfirm(true) },
                ].map(item => (
                  <button
                    key={item.label}
                    onClick={() => { setShowMenu(false); item.run(); }}
                    className="flex h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-lg font-bold text-slate-100 hover:bg-slate-800"
                  >
                    {item.icon} {item.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </nav>
      ) : (
      <header className="w-full bg-slate-900 border-b border-slate-800 px-3 py-2.5 flex items-center justify-between text-white z-20">
        {/* App Title & Room Code */}
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl max-[430px]:hidden bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center font-black text-lg shadow-md">
            🎯
          </div>
          <div>
            {/* En capitales par la feuille de style, et non dans le texte : le nom
                reste celui de la constante, et une recherche du nom le trouve. Écrit
                « TRIVIAL PURSUIT FAMILLE » en dur, il a survécu au renommage — la
                recherche était sensible à la casse. */}
            <h1 className="font-extrabold text-xs sm:text-sm leading-tight text-slate-100 uppercase max-[430px]:hidden">
              {GAME_NAME}
            </h1>
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 font-medium max-sm:hidden">Salon :</span>
              <button
                onClick={handleCopyInviteLink}
                className="max-sm:min-h-11 font-mono font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded-lg flex items-center gap-1 transition-colors"
                title="Copier le lien d'invitation avec le code"
              >
                {gameState.roomCode}
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Share2 className="w-3 h-3 text-amber-400" />}
              </button>
            </div>
          </div>
        </div>

        {/* Right Actions Toolbar */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          {/* Bonus détenus : rappel permanent, pour ne plus « oublier » un bonus
              gagné à la roue surprise. Cliquable seulement pendant sa question. */}
          {showBonusChip && (
            <div
              // Sur un téléphone, la liste sous le plateau les montre déjà : ici, ils
              // poussaient « Règles » et « Quitter » hors de l’écran.
              className="flex max-sm:hidden items-center gap-1 rounded-xl border border-pink-500/40 bg-pink-500/10 px-2 py-1.5 text-xs font-black text-pink-200"
              title="Vos bonus. 50/50, Joker, Autre carte et L’aide d’un ami : pendant votre question. Grand saut : une fois le dé posé."
            >
              {myBonuses.map(type => <span key={type}>{BONUS_LOOK[type].emoji} {bonusHolder?.bonuses?.[type]}</span>)}
            </div>
          )}

          {/* Mute Button */}
          <button
            onClick={handleToggleMute}
            className="flex h-11 w-10 items-center justify-center sm:w-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
          </button>

          {isHost && onTogglePause && gameState.phase !== 'game_over' && (
            <button
              onClick={() => { soundManager.playClick(); onTogglePause(); }}
              className={`flex h-11 w-10 items-center justify-center sm:w-11 rounded-xl transition-colors ${
                isPaused
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
              title={isPaused ? 'Reprendre la partie' : 'Mettre en pause (le salon est gardé 4 h)'}
            >
              {isPaused
                ? <Play className="w-4 h-4" />
                : <Pause className="w-4 h-4 text-sky-400" />}
            </button>
          )}

          {/* Players List Button */}
          <button
            onClick={() => setShowPlayersDrawer(true)}
            aria-label={`Joueurs (${gameState.players.length})`}
            className="h-11 px-2 sm:px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1 sm:gap-1.5"
          >
            <Users className="w-4 h-4 text-blue-400" />
            <span className="hidden sm:inline">Joueurs</span>
            <span className="bg-slate-700 px-1.5 py-0.2 rounded-full text-[10px]">
              {gameState.players.length}
            </span>
          </button>

          {/* Rules Button */}
          <button
            onClick={() => setShowRules(true)}
            className="flex h-11 w-10 items-center justify-center sm:w-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Règles du Jeu"
          >
            <HelpCircle className="w-4 h-4 text-emerald-400" />
          </button>

          {/* Leave Game Button */}
          <button
            onClick={() => setShowLeaveConfirm(true)}
            className="h-11 min-w-10 justify-center px-2.5 rounded-xl bg-red-950/80 hover:bg-red-900 border border-red-500/40 text-red-200 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
            title="Quitter la partie"
          >
            <LogOut className="w-4 h-4 text-red-400" />
            <span className="hidden sm:inline">Quitter</span>
          </button>
        </div>
      </header>
      )}

      {/* Confirmation Modal to Stop Game */}
      {showLeaveConfirm && (
        <div className={`fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 animate-fadeIn ${dialogScale}`}>
          <div className="my-auto bg-slate-900 border border-red-500/40 rounded-3xl p-6 max-w-md w-full text-white space-y-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/30 flex items-center justify-center text-red-400">
                <LogOut className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white">Quitter la partie ?</h3>
                <p className="text-xs text-slate-400">Confirmation de sortie</p>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {isHost
                ? 'Vous êtes l’organisateur : quitter ferme le salon et met fin à la partie pour tout le monde. Pour ne retirer qu’un joueur, utilisez le bouton « Retirer » dans la liste des joueurs.'
                : 'Voulez-vous quitter cette partie sur cet appareil ? La partie restera disponible pour les autres joueurs connectés.'}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowLeaveConfirm(false)}
                className="px-4 py-2.5 min-h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors"
              >
                Continuer à jouer
              </button>
              <button
                onClick={() => {
                  setShowLeaveConfirm(false);
                  onLeaveGame();
                }}
                className="px-4 py-2.5 min-h-11 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs shadow-lg transition-colors flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                Oui, quitter la partie
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Players Drawer Modal */}
      {showPlayersDrawer && (
        <div className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end animate-fadeIn ${dialogScale}`}>
          <div className="w-full max-w-sm overflow-y-auto bg-slate-900 h-full p-5 space-y-4 border-l border-slate-800 text-white flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-400" /> Joueurs connectés
                </h3>
                <button
                  onClick={() => setShowPlayersDrawer(false)}
                  aria-label="Fermer la liste des joueurs"
                  className="flex h-11 w-11 items-center justify-center text-slate-400 hover:text-white font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2.5">
                {gameState.players.map((p, idx) => {
                  const avatar = AVATARS.find(a => a.id === p.avatarId) || AVATARS[0];
                  const isActive = idx === gameState.activePlayerIndex;

                  return (
                    <div
                      key={p.id}
                      className={`p-3 rounded-2xl flex items-center justify-between border ${
                        isActive ? 'bg-slate-800 border-amber-500' : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div 
                          className="w-8 h-8 rounded-full flex items-center justify-center text-sm text-white"
                          style={{ backgroundColor: p.color }}
                        >
                          {avatar.emoji}
                        </div>
                        <div>
                          <div className="font-bold text-xs">{p.name} {p.isHost && '👑'}</div>
                          <div className="text-xs text-slate-400">
                            Difficulté : {p.difficulty} | Emblèmes : {Math.min(p.wedges.length, gameState.settings.wedgesToWin)}/{gameState.settings.wedgesToWin}
                            {!p.isConnected && ' · déconnecté'}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {/* Un siège déconnecté qui garde des camemberts appartient à
                            quelqu'un qui, faute de reconnexion, est peut-être revenu
                            en double : on propose de lui rendre sa place. */}
                        {isHost && onMergePlayer && !p.isConnected && !p.id.startsWith('local_')
                          && gameState.phase !== 'game_over'
                          && returningPlayers.length > 0 && (
                          <button
                            onClick={() => setSeatToHandBack({ id: p.id, name: p.name, wedges: p.wedges.length })}
                            className="min-h-11 rounded-lg border border-amber-500/40 bg-amber-950/60 px-2.5 py-1 text-xs font-bold text-amber-200 hover:bg-amber-900"
                            title={`Rendre cette place — et ses emblèmes — à ${p.name}, de retour sous un autre nom`}
                          >
                            Rendre sa place
                          </button>
                        )}

                        {/* L'organisateur ne peut pas se retirer lui-même ici :
                            son départ ferme le salon, ce qui passe par « Quitter ». */}
                        {isHost && onRemovePlayer && !p.isHost && gameState.phase !== 'game_over' && (
                          <button
                            onClick={() => setPlayerToRemove({ id: p.id, name: p.name })}
                            className="min-h-11 rounded-lg border border-red-500/40 bg-red-950/60 px-2.5 py-1 text-xs font-bold text-red-200 hover:bg-red-900"
                            title={`Retirer ${p.name} de la partie`}
                          >
                            Retirer
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              {/* Rejoindre en cours de partie fonctionne : le nouveau venu démarre
                  au centre du plateau et entre dans le tour de table. Encore
                  faut-il qu'on sache que c'est possible. */}
              <button
                onClick={handleCopyInviteLink}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 min-h-11 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
              >
                {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                Inviter quelqu’un maintenant
              </button>
              <p className="px-1 text-xs leading-snug text-slate-400">
                Un joueur peut rejoindre la partie en cours avec ce lien, une fois
                que vous l’avez accepté : il démarre au centre du plateau, sans
                emblème, et joue au tour suivant. Pendant la Dernière Manche, il regarde.
              </p>
              <button
                onClick={() => setShowPlayersDrawer(false)}
                className="w-full py-2.5 min-h-11 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-xs"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* À qui rendre un siège déconnecté, quand son occupant est revenu en double */}
      {seatToHandBack && (
        <div className={`fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 animate-fadeIn ${dialogScale}`}>
          <div className="my-auto w-full max-w-md space-y-4 rounded-3xl border border-amber-500/40 bg-slate-900 p-6 text-white shadow-2xl">
            <h3 className="text-lg font-black">
              Rendre la place de {seatToHandBack.name} à qui ?
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Si {seatToHandBack.name} a perdu le réseau et joue maintenant sous un autre
              nom, choisissez ici son nouvel appareil : il reprend cette place avec
              {seatToHandBack.wedges === 1 ? ' son emblème' : ` ses ${seatToHandBack.wedges} emblèmes`},{' '}
              son pion et son score. Sa nouvelle place, repartie de
              zéro, disparaît de la table.
            </p>
            <div className="space-y-2">
              {returningPlayers.map(candidate => {
                const avatar = AVATARS.find(a => a.id === candidate.avatarId) || AVATARS[0];
                return (
                  <button
                    key={candidate.id}
                    onClick={() => {
                      soundManager.playClick();
                      onMergePlayer?.(candidate.id, seatToHandBack.id);
                      setSeatToHandBack(null);
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800/60 p-3 text-left hover:border-amber-500 hover:bg-slate-800"
                  >
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-full text-sm text-white"
                      style={{ backgroundColor: candidate.color }}
                    >
                      {avatar.emoji}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        {candidate.name} {candidate.isHost && '👑'}
                        {normalizeSeatName(candidate.name) === normalizeSeatName(seatToHandBack.name) && (
                          <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-black text-amber-200">
                            même prénom
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        Difficulté : {candidate.difficulty} | Emblèmes : {Math.min(candidate.wedges.length, gameState.settings.wedgesToWin)}/{gameState.settings.wedgesToWin}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-end pt-1">
              <button
                onClick={() => setSeatToHandBack(null)}
                className="rounded-xl bg-slate-800 px-4 py-2.5 min-h-11 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation du retrait d'un joueur par l'organisateur */}
      {playerToRemove && (
        <div className={`fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 animate-fadeIn ${dialogScale}`}>
          <div className="my-auto w-full max-w-md space-y-5 rounded-3xl border border-red-500/40 bg-slate-900 p-6 text-white shadow-2xl">
            <h3 className="text-lg font-black">Retirer {playerToRemove.name} ?</h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Son pion et ses emblèmes disparaissent du plateau, et le tour de table
              se referme sur les joueurs restants. Si c’est actuellement son tour, la
              main passe au joueur suivant.
            </p>
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                onClick={() => setPlayerToRemove(null)}
                className="rounded-xl bg-slate-800 px-4 py-2.5 min-h-11 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Annuler
              </button>
              <button
                onClick={() => {
                  soundManager.playClick();
                  onRemovePlayer?.(playerToRemove.id);
                  setPlayerToRemove(null);
                }}
                className="rounded-xl bg-red-600 px-4 py-2.5 min-h-11 text-xs font-bold text-white hover:bg-red-500"
              >
                Retirer de la partie
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {showRules && (
        <div className={`fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 ${dialogScale}`}>
          <div className="my-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full text-white space-y-4">
            <h3 className="text-lg font-black text-amber-400 flex items-center gap-2">
              📜 Règles du jeu
            </h3>

            <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
              <p>
                1. 🥇 <strong>Le premier joueur est tiré au sort</strong> : chacun lance le dé une fois, le plus haut commence. À égalité,
                {gameState.settings.isLocalMode
                  ? ' le sort tranche.'
                  : ' le plus rapide l’emporte.'}
              </p>
              <p>2. 🎲 <strong>Lancez le dé</strong> à votre tour pour avancer sur le plateau.</p>
              <p>3. ❓ <strong>Répondez à la question</strong> de la case où vous atterrissez. Chaque joueur a une difficulté adaptée à son âge.</p>
              {gameState.settings.boardType === 'cities' ? (
                <p>4. ⭐ <strong>Gagnez un emblème par ville</strong> : arrivez pile dessus, répondez juste. Le premier qui gagne dans une ville choisit son thème ; il reste fixé pour tous. Votre tête s’affiche sur les villes où vous avez gagné.</p>
              ) : (
                <p>4. ⭐ <strong>Gagnez des emblèmes</strong> en répondant correctement sur une case au bord doré.</p>
              )}
              <p>5. 🔄 <strong>Rejouez</strong> si vous répondez correctement.</p>
              {gameState.settings.boardType === 'cities' ? (
                <p>6. 🏆 <strong>La Dernière Manche</strong> : le premier qui a ses {gameState.settings.wedgesToWin || 6} emblèmes la lance, avec quatre vies ; les autres en ont trois. Tout le monde répond en même temps, une erreur coûte une vie, le dernier debout gagne. Après six questions, le plus de vies l’emporte.</p>
              ) : (
                <p>6. 🏆 <strong>Victoire</strong> : rassemblez les emblèmes requis et rejoignez le centre pour la question finale.</p>
              )}
            </div>

            <button
              onClick={() => setShowRules(false)}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs"
            >
              J&apos;ai compris !
            </button>
          </div>
        </div>
      )}
    </>
  );
};
