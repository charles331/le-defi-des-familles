import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BONUS_LOOK, BONUS_ROSTER } from '../server/bonuses';
import { isOpenCity } from '../server/gameEngine';
import { PREDICTION_STREAK_GOAL } from '../server/predictions';
import { GameState, BoardTile, BonusType, CategoryId, BoardConfig } from '../types';
import { buildBoard, resolveBoardCategories, resolveTilePath } from '../data/boards';
import { CitiesView, placeCitiesTiles } from '../data/citiesBoard';
import { CITIES_ART } from '../data/citiesLayout';
import { CitiesTiles, CITY_COLOR } from './CitiesTiles';
import { CATEGORIES } from '../data/categories';
import { AVATARS } from '../data/avatars';
import { PlayerWedgeBadge } from './PlayerWedgeBadge';
import { CATEGORY_ICONS } from './categoryIcons';
import { PawnStyleContext } from './pawnStyle';
import { PlayerPawn3D } from './PlayerPawn3D';
import { Dice3D } from './Dice3D';
import {
  Dices,
  Crown,
  Landmark,
  Globe,
  Film,
  Microscope,
  Palette,
  Music,
  Utensils,
  Star,
  RefreshCw,
  Gift,
  Trophy,
  Maximize2,
  Minimize2,
  MoveRight
} from 'lucide-react';
import { soundManager } from '../utils/sound';
import { useFlipAccess } from '../utils/phoneFlip';
import { knowsThrow, rememberThrow } from '../utils/throwTips';
import { PourDie } from './PourDie';
import { DICE_REST, DiceTable, describeFlight, flightToPixels } from '../server/diceThrow';
import { isCardReadAloud } from '../server/turnRoles';
import { EASE_OUT_SOFT, readableInk, useMediaQuery, usePrefersReducedMotion, withAlpha } from '../utils/motion';

interface GameCanvasBoardProps {
  gameState: GameState;
  currentUserId: string;
  /** Reçoit la poussée du geste, ou `null` pour un lancer au hasard. */
  onRollDice: (push: { power: number; angle: number } | null) => void;
  onSelectTile: (tileId: number) => void;
  /** Dépense un bonus jouable depuis le plateau — aujourd'hui le Grand saut. */
  onUseBonus: (bonusType: BonusType) => void;
  /**
   * Écran posé au milieu de la table : le plateau seul, sans commande. Les
   * bandeaux et la liste des joueurs vivent à côté (`TableScreen.tsx`).
   */
  isTableScreen?: boolean;
  /** Vrai tant que le dé n'a pas livré son résultat : rien autour ne doit le devancer. */
  onRevealChange?: (isRevealing: boolean) => void;
}

/**
 * Les six catégories du plateau ne sont plus une constante de ce fichier : elles
 * viennent de la partie. Elles peignent trois choses qui doivent s'accorder — les
 * secteurs colorés du fond, les parts du médaillon central et la légende — et le
 * moindre écart entre elles et les cases se voit immédiatement.
 */

/**
 * Les couches du plateau, dans l'ordre où elles se recouvrent.
 *
 * Un pion calcule son `zIndex` d'après sa position sur le plateau — de 20 à 180
 * quand il se déplace — pour que celui du bas passe devant celui du haut. Tout ce
 * qui doit couvrir les pions doit donc dépasser 180, et **un `z-index` absent ne
 * suffit pas** : dans un même contexte d'empilement, un élément sans `z-index`
 * perd contre un élément qui en a un, quel que soit l'ordre du DOM. C'est ce qui
 * laissait un pion passer par-dessus l'écran « passez l'appareil » — signalé en
 * partie, capture à l'appui — et par-dessus l'assombrissement du lancer.
 */
const BOARD_LAYER = {
  /** Le dé passe devant les pions : c'est lui qu'on suit quand il roule. */
  dice: 200,
  /** Assombrissements et annonces, au-dessus de tout le plateau. */
  overlay: 300,
  /** Les écrans qui prennent la main sur le tour. */
  gate: 400,
} as const;

/** Le dé des six villes attend dans le pré du bas, entre deux villes : ni case ni étoile dessous. */
const CITIES_DICE_REST: Record<CitiesView, { x: number; y: number }> = {
  portrait: { x: 500, y: 926 },
  paysage: { x: 325, y: 906 },
};

const SPECIAL_TILES = {
  // Ni bleu, ni glacier : ces teintes-là sont des catégories.
  reroll: { color: '#94A3B8', label: 'Re-lance', icon: RefreshCw },
  surprise: { color: '#EC4899', label: 'Surprise', icon: Gift },
  hub: { color: '#F59E0B', label: 'Centre', icon: Star }
} as const;

function tileColor(tile: BoardTile): string {
  if (tile.type === 'reroll') return SPECIAL_TILES.reroll.color;
  if (tile.type === 'surprise') return SPECIAL_TILES.surprise.color;
  if (tile.type === 'hub') return SPECIAL_TILES.hub.color;
  if (tile.type === 'city') return CITY_COLOR;
  return tile.categoryId ? CATEGORIES[tile.categoryId].color : '#475569';
}

function tileIconOf(tile: BoardTile) {
  if (tile.type === 'reroll') return SPECIAL_TILES.reroll.icon;
  if (tile.type === 'surprise') return SPECIAL_TILES.surprise.icon;
  if (tile.type === 'hub') return SPECIAL_TILES.hub.icon;
  return tile.categoryId ? CATEGORY_ICONS[tile.categoryId] : Star;
}

function tileShortLabel(tile: BoardTile): string {
  if (tile.type === 'hub') return 'Centre · Victoire';
  if (tile.type === 'reroll') return 'Re-lance';
  if (tile.type === 'surprise') return 'Surprise';
  if (tile.type === 'city') return 'Une ville';
  const category = tile.categoryId ? CATEGORIES[tile.categoryId].name : tile.label;
  return tile.type === 'camembert' || tile.isCamembert ? `Q.G. ${category}` : category;
}

/** Vector glyph placed at the centre of a tile, with contrast-aware ink. */
const TileGlyph: React.FC<{ tile: BoardTile; size: number; ink: string }> = ({ tile, size, ink }) => {
  const Icon = tileIconOf(tile);
  return (
    <g transform={`translate(${-size / 2}, ${-size / 2})`}>
      <Icon size={size} color={ink} strokeWidth={2.3} />
    </g>
  );
};

/** Rounded polyline through a list of points, used for tracks and previews. */
function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/**
 * Frames a set of board points inside the viewport.
 * Returned translation is expressed in percentages of the board box, and
 * clamped so zooming never reveals empty space around the board.
 */
function computeCamera(
  points: { x: number; y: number }[],
  enabled: boolean,
  maxScale: number
): { scale: number; x: string; y: string } {
  if (!enabled || points.length === 0) return { scale: 1, x: '0%', y: '0%' };

  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const padding = 170;
  const span = Math.max(maxX - minX, maxY - minY) + padding * 2;
  const scale = Math.max(1, Math.min(maxScale, 1000 / span));

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const limit = (scale - 1) * 50;
  const clamp = (value: number) => Math.max(-limit, Math.min(limit, value));

  return {
    scale,
    x: `${clamp((-scale * (centerX - 500)) / 10)}%`,
    y: `${clamp((-scale * (centerY - 500)) / 10)}%`
  };
}

/** Static artwork of the board: felt, sectors, rails and central medallion. */
const BoardBackdrop: React.FC<{ config: BoardConfig; categories: CategoryId[] }> = ({ config, categories }) => {
  if (config.layout === 'grid') {
    const ordered = [...config.tiles].sort((a, b) => a.id - b.id);
    return (
      <g>
        <rect x="18" y="18" width="964" height="964" rx="72" fill="url(#boardFelt)" stroke="#1E293B" strokeWidth="6" />
        <rect x="46" y="46" width="908" height="908" rx="56" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.07" />
        <path
          d={smoothPath(ordered)}
          fill="none"
          stroke="#0B1220"
          strokeWidth="76"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={smoothPath(ordered)}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="72"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.06"
        />
      </g>
    );
  }

  return (
    <g>
      {/* Felt surface */}
      <circle cx="500" cy="500" r="492" fill="url(#boardFelt)" />
      <circle cx="500" cy="500" r="492" fill="none" stroke="#1E293B" strokeWidth="8" />
      <circle cx="500" cy="500" r="474" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.08" />

      {/* Six 60° category sectors: each branch of the wheel gets its own
          coloured region, which is what makes the board readable at a glance
          once it is scaled down to a phone screen. */}
      {categories.map((categoryId, index) => {
        const color = CATEGORIES[categoryId].color;
        const start = ((index * 60 - 30) - 90) * (Math.PI / 180);
        const end = ((index * 60 + 30) - 90) * (Math.PI / 180);
        const inner = 112;
        const outer = 470;
        const d = [
          `M ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
          `L ${500 + outer * Math.cos(start)} ${500 + outer * Math.sin(start)}`,
          `A ${outer} ${outer} 0 0 1 ${500 + outer * Math.cos(end)} ${500 + outer * Math.sin(end)}`,
          `L ${500 + inner * Math.cos(end)} ${500 + inner * Math.sin(end)}`,
          `A ${inner} ${inner} 0 0 0 ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
          'Z'
        ].join(' ');

        return (
          <g key={`sector_${categoryId}`}>
            <path d={d} fill={color} opacity={index % 2 === 0 ? 0.16 : 0.11} />
            <path
              d={`M ${500 + 466 * Math.cos(start)} ${500 + 466 * Math.sin(start)} A 466 466 0 0 1 ${
                500 + 466 * Math.cos(end)
              } ${500 + 466 * Math.sin(end)}`}
              fill="none"
              stroke={color}
              strokeWidth="14"
              strokeLinecap="butt"
              opacity="0.85"
            />
          </g>
        );
      })}

      {/* Spoke tracks */}
      {categories.map((_, index) => {
        const rad = (index * 60 - 90) * (Math.PI / 180);
        return (
          <line
            key={`spoke_track_${index}`}
            x1={500 + 105 * Math.cos(rad)}
            y1={500 + 105 * Math.sin(rad)}
            x2={500 + 384 * Math.cos(rad)}
            y2={500 + 384 * Math.sin(rad)}
            stroke="#0B1220"
            strokeWidth="72"
            strokeLinecap="round"
            opacity="0.92"
          />
        );
      })}

      {/* Outer ring track */}
      <circle cx="500" cy="500" r="380" fill="none" stroke="#0B1220" strokeWidth="76" opacity="0.92" />
      <circle cx="500" cy="500" r="418" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.12" />
      <circle cx="500" cy="500" r="342" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.12" />

      {/* Central hub: wedge ring + gold medallion */}
      <g>
        {categories.map((categoryId, index) => {
          const outer = 104;
          const inner = 62;
          const start = (index * 60 - 90) * (Math.PI / 180);
          const end = ((index + 1) * 60 - 90) * (Math.PI / 180);
          const d = [
            `M ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
            `L ${500 + outer * Math.cos(start)} ${500 + outer * Math.sin(start)}`,
            `A ${outer} ${outer} 0 0 1 ${500 + outer * Math.cos(end)} ${500 + outer * Math.sin(end)}`,
            `L ${500 + inner * Math.cos(end)} ${500 + inner * Math.sin(end)}`,
            `A ${inner} ${inner} 0 0 0 ${500 + inner * Math.cos(start)} ${500 + inner * Math.sin(start)}`,
            'Z'
          ].join(' ');
          return <path key={`hub_slice_${categoryId}`} d={d} fill={CATEGORIES[categoryId].color} opacity="0.95" />;
        })}
        <circle cx="500" cy="500" r="104" fill="none" stroke="#0B1220" strokeWidth="4" />
        <circle cx="500" cy="500" r="60" fill="url(#hubGold)" stroke="#0B1220" strokeWidth="4" />
        <circle cx="500" cy="500" r="48" fill="#0B1220" opacity="0.92" />
        <text x="500" y="494" textAnchor="middle" fontSize="26">
          🏆
        </text>
        <text x="500" y="520" textAnchor="middle" fill="#FDE047" fontSize="13" fontWeight="900" letterSpacing="1.5">
          CENTRE
        </text>
      </g>
    </g>
  );
};

/** Le socle d'une case camembert : un secteur doré, de la case au bord du plateau. */
function qgPadPath(tile: { x: number; y: number }): string {
  const angle = Math.atan2(tile.y - 500, tile.x - 500);
  const half = (8.6 * Math.PI) / 180;
  const at = (r: number, a: number) => `${500 + r * Math.cos(a)} ${500 + r * Math.sin(a)}`;
  return `M ${at(384, angle - half)} L ${at(466, angle - half)} A 466 466 0 0 1 ${at(466, angle + half)} L ${at(384, angle + half)} Z`;
}

/** Vers l'extérieur sur la roue, où la place est libre ; en coin sur la grille. */
function qgBadgeSpot(tile: { x: number; y: number }, radius: number, isGrid: boolean) {
  if (isGrid) return { x: tile.x + radius * 0.72, y: tile.y + radius * 0.72 };
  const angle = Math.atan2(tile.y - 500, tile.x - 500);
  return { x: 500 + 446 * Math.cos(angle), y: 500 + 446 * Math.sin(angle) };
}

/**
 * Ce que rapporte une case au bord doré. Avec le camembert, la part remplie du porte-camemberts ;
 * avec le « ? », une étoile : l'emblème à gagner est déjà dessiné, en grand, sur la case.
 */
const PrizeBadge: React.FC<{ x: number; y: number; color: string }> = ({ x, y, color }) => {
  const { style } = useContext(PawnStyleContext);
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle r="22" fill="#050B18" stroke="#FFFFFF" strokeWidth="3" />
      {style === 'question' ? (
        <path d="M0 -15L4.4 -5.5L14.5 -4.6L6.9 2.2L9.2 12.2L0 6.9L-9.2 12.2L-6.9 2.2L-14.5 -4.6L-4.4 -5.5Z" fill="#FDE047" />
      ) : (
        <>
          <path d="M 0 0 L 0 -17 A 17 17 0 0 1 14.7 8.5 Z" fill={color} stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
          <path d="M 0 0 L 14.7 8.5 M 0 0 L -14.7 8.5 M 0 0 L -14.7 -8.5 M 0 0 L 0 17" stroke="#64748B" strokeWidth="2" />
        </>
      )}
    </g>
  );
};

const GameCanvasBoardComponent: React.FC<GameCanvasBoardProps> = ({
  gameState,
  currentUserId,
  onRollDice,
  onSelectTile,
  onUseBonus,
  isTableScreen = false,
  onRevealChange
}) => {
  const [isRollingLocally, setIsRollingLocally] = useState(false);
  const [showingResultPause, setShowingResultPause] = useState<number | null>(null);
  const [showTurnIntro, setShowTurnIntro] = useState(true);
  const [hasRequestedRoll, setHasRequestedRoll] = useState(false);
  const [previewTileId, setPreviewTileId] = useState<number | null>(null);
  const [boardPx, setBoardPx] = useState(0);

  const prevDiceValRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<GameState['phase'] | null>(null);
  const prevActiveIndexRef = useRef<number | null>(null);
  const resultPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollGuardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boardBoxRef = useRef<HTMLDivElement | null>(null);

  const reducedMotion = usePrefersReducedMotion();
  const isCompact = !useMediaQuery('(min-width: 640px)');
  const [autoFocus, setAutoFocus] = useState(true);

  // Sync userId from localStorage fallback if missing
  const storedSessionStr = typeof window !== 'undefined' ? localStorage.getItem('tp_fam_session') : null;
  const storedPlayerId = storedSessionStr
    ? (function () {
        try {
          return JSON.parse(storedSessionStr)?.playerId;
        } catch (e) {
          return null;
        }
      })()
    : null;
  const effectiveUserId = currentUserId || storedPlayerId;

  const activePlayer = gameState.players[gameState.activePlayerIndex] || gameState.players[0];
  // Devant un joueur seul, « un seul joueur » voulait dire « c'est moi » : pas pour
  // la tablette, qui ne joue jamais.
  const isMyTurn = !isTableScreen && (
    activePlayer?.id === effectiveUserId || gameState.settings.isLocalMode === true || gameState.players.length === 1
  );
  // Le plateau se dérive des catégories que la partie a figées, exactement comme le
  // serveur les dérive de son côté : c'est la condition pour que tous les écrans
  // voient les mêmes cases. Il ne se lisait pas du tout dans les réglages avant —
  // signalé en partie, « les catégories de base restent sur le plateau ».
  const boardCategories = useMemo(
    () => resolveBoardCategories(gameState.boardCategories),
    [gameState.boardCategories?.join('|')],
  );
  const boardConfig = useMemo(
    () => buildBoard(gameState.settings.boardType, boardCategories),
    [gameState.settings.boardType, boardCategories],
  );
  const isRadial = boardConfig.layout === 'radial';
  const isCities = boardConfig.layout === 'cities';
  // Debout sur un téléphone, couché sur la tablette et l'ordinateur : même plateau, deux dessins.
  const isWide = useMediaQuery(isTableScreen ? '(orientation: landscape)' : '(min-width: 900px)');
  const view: CitiesView = isWide ? 'paysage' : 'portrait';
  const ratio = isCities ? CITIES_ART.views[view].ratio : 1;
  const tiles = useMemo(
    () => (isCities ? placeCitiesTiles(boardConfig.tiles, view) : boardConfig.tiles),
    [boardConfig, isCities, view],
  );
  const diceTable = useMemo<DiceTable>(
    () => ({ rest: isCities ? CITIES_DICE_REST[view] : DICE_REST, ratio }),
    [isCities, view, ratio],
  );

  /**
   * Le dé roule encore, ou son résultat s'affiche en grand au centre.
   *
   * Le serveur envoie la valeur **avec** le passage en phase `moving` : sans
   * précaution, tout ce qui découle du résultat apparaît dès le premier tour de
   * culbute — les cases d'arrivée cerclées de jaune et numérotées, l'assombrissement
   * des autres cases, le zoom de la caméra sur le trajet, la valeur dans le
   * bandeau du haut. Le dé annonce alors un résultat que le plateau a déjà donné.
   */
  const isRevealingRoll = isRollingLocally || showingResultPause !== null;
  useLayoutEffect(() => { onRevealChange?.(isRevealingRoll); }, [isRevealingRoll, onRevealChange]);

  // On ne choisit sa destination qu'une fois le dé posé. Tout ce qui trahit le
  // résultat sur le plateau descend de ce booléen : le verrouiller ici suffit.
  const isChoosing = gameState.phase === 'moving' && !isRevealingRoll;
  const possibleDestinationTiles = gameState.possibleMoves
    .map(tileId => tiles.find(tile => tile.id === tileId))
    .filter((tile): tile is BoardTile => Boolean(tile));

  // Le Grand saut : le seul bonus qui se dépense sur le plateau. Il ne s'offre
  // qu'une fois le dé posé — proposé pendant la culbute, il annoncerait le
  // résultat avant le dé (`isChoosing` porte déjà cette garde). Le compte de pas
  // vient du serveur, jamais d'un doublement calculé ici : les écrans doivent
  // proposer exactement les mêmes destinations.
  const leapSteps = gameState.bigLeapThisTurn ?? null;
  const canOfferLeap = Boolean(
    isChoosing
    && isMyTurn
    && gameState.settings.enableBonuses
    && leapSteps === null
    && (activePlayer?.bonuses?.big_leap ?? 0) > 0,
  );

  const originTile = tiles.find(tile => tile.id === activePlayer?.currentTileId) || tiles[0];

  const destinationLabel = (tile: BoardTile) => {
    if (tile.type === 'hub') return 'Centre du plateau (Victoire)';
    if (tile.type === 'reroll') return 'Case Re-lance (Rejouer)';
    if (tile.type === 'surprise') return 'Case Surprise';
    if (tile.type === 'city') return 'Une ville';
    const category = tile.categoryId ? CATEGORIES[tile.categoryId]?.name : null;
    return `${category || tile.label}${tile.type === 'camembert' || tile.isCamembert ? ' · 🏆 Q.G. Emblème' : ''}`;
  };

  // ------------------------------------------------------------- measurements
  useEffect(() => {
    const element = boardBoxRef.current;
    if (!element) return;

    // clientWidth (not the bounding rect) matches the inner box the pawn layer
    // and the SVG are stretched to, so pawn coordinates stay pixel-aligned with
    // the tiles even though the stage has a border.
    const update = () => setBoardPx(element.clientWidth);
    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // ------------------------------------------------------------- turn plumbing
  // Reset roll guard state whenever phase returns to rolling or player turn switches
  useEffect(() => {
    const cameFromPhase = prevPhaseRef.current;
    const playerChanged = prevActiveIndexRef.current !== gameState.activePlayerIndex;
    prevPhaseRef.current = gameState.phase;
    prevActiveIndexRef.current = gameState.activePlayerIndex;

    setPreviewTileId(null);
    if (rollGuardTimerRef.current) {
      clearTimeout(rollGuardTimerRef.current);
      rollGuardTimerRef.current = null;
    }
    if (gameState.phase === 'rolling') {
      // L'écran « passez l'appareil » n'a de sens que si l'appareil doit
      // changer de mains : nouveau joueur, ou retour de l'appareil après une
      // carte lue à voix haute par le voisin (mode lecteur). Une case
      // Re-lance ou une bonne réponse sans lecteur gardent le même joueur et
      // le même appareil : le lui redemander serait une interruption.
      setShowTurnIntro(
        playerChanged
        || cameFromPhase === null
        || cameFromPhase === 'first_player_roll'
        || (cameFromPhase === 'evaluating' && isCardReadAloud(gameState.settings))
      );
      // This must be React state rather than a ref: a correct answer can return
      // to "rolling" without changing the active player, and refs do not render
      // the newly enabled die/button on their own.
      setHasRequestedRoll(false);
      setIsRollingLocally(false);
      setShowingResultPause(null);
      prevDiceValRef.current = null;
    } else if (gameState.phase !== 'moving') {
      // La case peut être choisie avant la fin de la culbute rejouée par un écran
      // qui vient d'arriver : ses minuteries sont annulées, et le plateau restait
      // assombri pendant toute la carte. Invisible sur un téléphone, où la carte
      // recouvre le plateau ; pas sur la tablette.
      setIsRollingLocally(false);
      setShowingResultPause(null);
    }
  }, [gameState.phase, gameState.activePlayerIndex]);

  // Handle dice roll result arriving from server cleanly.
  //
  // `useLayoutEffect` et non `useEffect` : la valeur du dé arrive avec la phase
  // `moving`, donc la trame rendue avant cet effet contient déjà le résultat —
  // badge du bandeau, cases d'arrivée, assombrissement. Avec un effet normal,
  // cette trame est peinte : mesuré au banc, le « 5 » restait lisible cent
  // cinquante millisecondes avant que le dé ne l'annonce. Un effet de mise en
  // page s'exécute avant la peinture, et le rendu qu'il déclenche la remplace.
  useLayoutEffect(() => {
    if (
      gameState.diceValue !== null &&
      gameState.diceValue !== prevDiceValRef.current &&
      gameState.phase === 'moving'
    ) {
      prevDiceValRef.current = gameState.diceValue;
      const resultVal = gameState.diceValue;
      const vol = flightRef.current;

      // La culbute dure le temps du vol : un dé encore en l'air quand le résultat
      // s'affiche, ou posé bien avant, se voit immédiatement.
      setIsRollingLocally(true);

      // Un choc par rebond, comme le pion fait un pas par case traversée : c'est
      // ce qui donne au dé son poids sans un mot à l'écran.
      const bounceTimers = (vol?.bounces ?? []).map((instant, index) =>
        setTimeout(() => soundManager.playTick(), Math.max(0, index === 0 ? instant - 40 : instant))
      );

      const tumbleTimer = setTimeout(() => {
        setIsRollingLocally(false);
        setShowingResultPause(resultVal);

        resultPauseTimerRef.current = setTimeout(() => {
          setShowingResultPause(null);
          resultPauseTimerRef.current = null;
        }, 1100);
      }, vol?.durationMs ?? 850);

      return () => {
        clearTimeout(tumbleTimer);
        bounceTimers.forEach(clearTimeout);
        if (resultPauseTimerRef.current) {
          clearTimeout(resultPauseTimerRef.current);
          resultPauseTimerRef.current = null;
        }
      };
    }
  }, [gameState.diceValue, gameState.phase]);

  useEffect(
    () => () => {
      if (resultPauseTimerRef.current) clearTimeout(resultPauseTimerRef.current);
      if (rollGuardTimerRef.current) clearTimeout(rollGuardTimerRef.current);
    },
    []
  );

  const handleRollClick = (push: { power: number; angle: number } | null, isFlip = false) => {
    if (!isMyTurn || gameState.phase !== 'rolling' || gameState.isPaused || hasRequestedRoll) return;

    if (activePlayer) rememberThrow(isFlip ? 'flip' : 'swipe', activePlayer.name);

    setHasRequestedRoll(true);
    // Pas de culbute locale avant la réponse : le parcours vient du serveur, et
    // le dé partirait sur place le temps de l'aller-retour.
    onRollDice(push);

    // Filet de sécurité si le serveur ne répond pas : plus long que le vol le
    // plus lent, sinon il couperait une culbute en cours.
    rollGuardTimerRef.current = setTimeout(() => {
      setHasRequestedRoll(false);
      setIsRollingLocally(false);
      rollGuardTimerRef.current = null;
    }, 2500);
  };

  const handleChooseTile = (tileId: number) => {
    if (!isMyTurn || !isChoosing) return;
    soundManager.playClick();
    setPreviewTileId(null);
    onSelectTile(tileId);
  };

  // --------------------------------------------------------------- move preview
  //
  // La case survolée se vérifie contre les destinations du moment plutôt que de
  // s'effacer sur événement : le Grand saut renouvelle le choix **sans** changer
  // ni de phase ni de joueur, les deux seuls signaux qui remettaient l'aperçu à
  // zéro. La caméra serait restée braquée sur une case qu'on ne peut plus
  // atteindre. Dérivé, l'aperçu ne peut pas être en retard sur l'état.
  const validPreviewId =
    previewTileId !== null && gameState.possibleMoves.includes(previewTileId) ? previewTileId : null;
  const previewTargetId =
    validPreviewId ?? (possibleDestinationTiles.length === 1 ? possibleDestinationTiles[0].id : null);

  // ------------------------------------------------------------------- camera
  const focusPoints = useMemo(() => {
    if (!originTile) return [];
    // Highlighting one destination zooms onto that single trip, which is what
    // makes "where would I land?" readable on a phone.
    if (isChoosing && validPreviewId !== null) {
      const target = tiles.find(tile => tile.id === validPreviewId);
      if (target) return [originTile, target];
    }
    if (isChoosing && possibleDestinationTiles.length > 0) {
      return [originTile, ...possibleDestinationTiles];
    }
    return [originTile];
  }, [originTile, isChoosing, validPreviewId, gameState.possibleMoves.join(','), gameState.phase]);

  // Pendant toute la phase de lancer, la caméra lâche prise. Zoomée à 1,45 sur le
  // pion, elle sortait du cadre le coin où le dé attend — impossible de le
  // saisir — puis la moitié de son parcours. Le zoom garde tout son sens au
  // moment du choix de la destination, qui est la question qu'il aide à lire.
  const cameraEnabled =
    autoFocus
    && !isTableScreen
    && isCompact
    && isRadial
    && !(gameState.phase === 'rolling' || isRevealingRoll);
  // Sur la tablette, le plateau rogne son bord de feutrine : au-delà de l'anneau de
  // couleur, il n'y a rien à lire, et chaque pixel compte vu d'un mètre.
  const camera = isTableScreen && isRadial
    ? { scale: 1.055, x: '0%', y: '0%' }
    : computeCamera(focusPoints, cameraEnabled, isChoosing ? 1.7 : 1.45);
  // Les cases y sont aussi plus larges, jusqu'à se toucher presque : leur écart
  // est de 95 sur la roue. La grille, plus serrée, garde les siennes.
  const hasWideTiles = isTableScreen && isRadial;
  // La taille des choses suit le petit côté du plateau : sur la roue, les deux se valent.
  const scalePx = ratio > 1 ? boardPx / ratio : boardPx;
  const unit = ratio > 1 ? 1 / ratio : 1;
  const isOpen = (tile: BoardTile) => isOpenCity(tile, activePlayer?.wonCities);
  const markerRadius = (tile: BoardTile) => unit * (tile.type === 'city' ? 78 : 50);
  const tileRadius = (isQg: boolean) => (hasWideTiles ? (isQg ? 50 : 38) : isQg ? (boardConfig.layout === 'grid' ? 44 : 48) : 33);

  // ---------------------------------------------------------------- le dé
  // Exactement l'échelle des pions (`basePawn`) : c'est la condition pour qu'on
  // ne voie aucune différence de traitement entre le dé et eux.
  const diePx = Math.max(30, Math.min(isTableScreen ? 90 : 68, scalePx * 0.1));
  const dieBoxPx = diePx * 1.6;
  // Mais un cube de la taille d'un pion écrase le plateau une fois posé au
  // milieu d'eux : « quand il descend sur le plateau, j'aimerais qu'il soit plus
  // petit et qu'il soit au maximum la même taille que le pion d'un joueur ».
  // Au repos on garde la taille du doigt — c'est là qu'on le saisit.
  //
  // La borne se mesure, elle ne se devine pas : la perspective grossit les faces
  // proches et `faceBleed` déborde de quelques dixièmes, si bien qu'un cube de
  // 43 px de côté occupe 47,4 × 52,5 px à l'écran — plus large que le disque d'un
  // pion (`discD = size * 0.9`, soit 38,7 px), ce qui est exactement le reproche.
  // Les deux rapports sont stables à toute échelle : 1,106 et 1,221 fois le côté.
  // Le dé posé doit tenir dans l'empreinte d'un pion, donc 0,9 / 1,221 ≈ 0,74 —
  // vérifié au banc, 35,1 × 38,9 px de dé posé contre 43 × 57,6 px de pion.
  const DIE_BOARD_SCALE = 0.74;

  // Le parcours ne dépend que de la poussée et de la graine retenues par le
  // serveur : tous les écrans le recalculent à l'identique.
  //
  // Il ne vaut que pour le lancer en cours. Dès qu'un nouveau lancer est attendu
  // — phase `rolling` —, le dé doit être revenu dans son coin, même si le serveur
  // a oublié d'effacer la poussée : sinon il reste posé là où il était tombé et
  // saute dans son coin au lancer suivant. C'est ce qui se voyait sur une case
  // Relancer.
  const flight = useMemo(() => {
    if (!gameState.diceThrow || boardPx <= 0 || gameState.phase === 'rolling') return null;
    const { power, angle, seed } = gameState.diceThrow;
    return flightToPixels(describeFlight(power, angle, seed, diceTable), boardPx, diePx, boardPx / ratio);
  }, [
    gameState.diceThrow?.seed,
    gameState.diceThrow?.power,
    gameState.diceThrow?.angle,
    gameState.phase,
    boardPx,
    diePx,
    diceTable,
  ]);

  // L'effet qui ouvre la culbute a besoin de sa durée sans dépendre du parcours :
  // la valeur et la poussée arrivent dans le même envoi du serveur.
  const flightRef = useRef<ReturnType<typeof flightToPixels> | null>(null);
  flightRef.current = flight;

  const previewPath = useMemo(() => {
    if (!isChoosing || !originTile || previewTargetId === null) return null;
    const path = resolveTilePath(tiles, originTile.id, previewTargetId, gameState.diceValue);
    return path.length > 1 ? path : null;
  }, [isChoosing, originTile?.id, previewTargetId, gameState.diceValue, tiles]);

  // ---------------------------------------------------------------- pawn stacks
  const pawnStacks = useMemo(() => {
    const stacks = new Map<number, string[]>();
    gameState.players.forEach(player => {
      const ids = stacks.get(player.currentTileId) || [];
      ids.push(player.id);
      stacks.set(player.currentTileId, ids);
    });
    return stacks;
  }, [gameState.players]);

  // The dock shows exactly one thing at a time. Deriving a single mode keeps
  // AnimatePresence in charge of one child and avoids the die and the
  // destination list fighting over the same slot while the die still tumbles.
  const dockMode: 'roll' | 'move' | 'question' | 'idle' =
    gameState.phase === 'rolling' || isRollingLocally || showingResultPause !== null
      ? 'roll'
      : isChoosing
      ? 'move'
      : gameState.phase === 'question' || gameState.phase === 'evaluating'
      ? 'question'
      : 'idle';

  // `showTurnIntro` reste vrai tant que personne n'a cliqué sur « C'est parti »,
  // et ce bouton n'existe qu'en mode local : en ligne, le drapeau ne redescend
  // jamais. Ce qui recouvre réellement le plateau, c'est donc cette combinaison
  // — et rien d'autre ne doit s'en servir pour se cacher.
  const showPassDeviceScreen =
    showTurnIntro && gameState.settings.isLocalMode && gameState.phase === 'rolling' && isMyTurn;

  // Devant la tablette, le téléphone devient le gobelet. Le dé du coin reste là : il sert
  // à qui préfère son doigt, ou dont le téléphone refuse le capteur.
  const canPour = gameState.settings.isTabletMode === true && isMyTurn
    && gameState.phase === 'rolling' && gameState.isPaused !== true;
  const flip = useFlipAccess(canPour);
  const isPouring = canPour && flip.access !== 'none';
  // Le geste s'explique à chacun jusqu'à ce qu'il l'ait réussi une fois, puis plus jamais.
  const activeName = activePlayer?.name ?? '';
  const canThrow = isMyTurn && gameState.phase === 'rolling' && gameState.isPaused !== true;
  const needsFlipTip = useMemo(() => canThrow && !knowsThrow('flip', activeName), [canThrow, activeName]);
  const needsSwipeTip = useMemo(() => canThrow && !knowsThrow('swipe', activeName), [canThrow, activeName]);

  const phaseHint = () => {
    // Tant que le dé n'est pas posé, on ne parle pas encore de destination :
    // l'annoncer laissait entendre que le résultat était connu.
    if (isRollingLocally) return 'Le dé roule…';
    if (showingResultPause !== null) return `Le dé s’arrête sur ${showingResultPause}`;
    if (gameState.phase === 'rolling') return isMyTurn ? 'Lancez le dé pour avancer' : 'En attente du lancer…';
    if (gameState.phase === 'moving') return isMyTurn ? 'Choisissez votre case d’arrivée' : 'Choix de la destination…';
    if (gameState.phase === 'city') return isMyTurn ? 'Choisissez votre catégorie' : 'Choix de la catégorie…';
    if (gameState.phase === 'question') return 'Question en cours';
    if (gameState.phase === 'evaluating') return 'Résultat de la réponse';
    return '';
  };

  return (
    <section className={`relative flex w-full flex-col items-center gap-3 overflow-hidden ${
      isTableScreen ? 'rounded-[28px]' : 'rounded-3xl sm:p-2'
    }`}>
      {/* Pas de fond ici : c'est la couleur du joueur (`TurnBackdrop`) qu'on voit autour
          du plateau. Tout texte se pose donc sur un panneau sombre. */}
      <p className="sr-only" aria-live="polite">
        Tour de {activePlayer?.name}. {phaseHint()}.
      </p>

      {/* ------------------------------------------------------------ status bar */}
      {!isTableScreen && (
      <header className="z-10 flex w-full items-center justify-between gap-2 rounded-3xl bg-slate-950/85 p-1.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <motion.div
            key={activePlayer?.id}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.32, ease: EASE_OUT_SOFT }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-400/80 text-2xl shadow-lg"
            style={{ backgroundColor: activePlayer?.color || '#3B82F6' }}
          >
            {AVATARS.find(a => a.id === activePlayer?.avatarId)?.emoji || '🦁'}
          </motion.div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-400 sm:text-sm">
              <Crown className="h-4 w-4 shrink-0" />
              <span className="truncate">{activePlayer?.name}</span>
              {isMyTurn && !gameState.settings.isLocalMode && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                  VOUS
                </span>
              )}
            </div>
            <div className="truncate text-[11px] font-medium text-slate-300 sm:text-xs">{phaseHint()}</div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <AnimatePresence>
            {/* Pas pendant la culbute : ce badge donnait la réponse avant le dé.
                Il paraît avec le flash du résultat, qui l'annonce déjà. */}
            {gameState.diceValue !== null && !isRollingLocally && (
              <motion.div
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.7, opacity: 0 }}
                transition={{ duration: 0.28, ease: EASE_OUT_SOFT }}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300 bg-gradient-to-br from-amber-400 to-orange-500 text-xl font-black text-slate-950 shadow-lg"
                title={`Résultat du dé : ${gameState.diceValue}`}
              >
                {gameState.diceValue}
              </motion.div>
            )}
          </AnimatePresence>

          {isCompact && isRadial && (
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                setAutoFocus(value => !value);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 transition-colors active:bg-slate-800"
              aria-pressed={autoFocus}
              title={autoFocus ? 'Voir tout le plateau' : 'Zoom automatique sur votre pion'}
            >
              {autoFocus ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}
        </div>
      </header>
      )}

      {/* ------------------------------------------------------------- act dock */}
      {/* Au-dessus du plateau, et non en dessous : sur un téléphone, le dé et les
          choix de destination se retrouvaient sous la ligne de flottaison, et il
          fallait faire défiler pour jouer son tour. */}
      {/* Le bandeau ne s'affiche plus que s'il a quelque chose à montrer : au
          moment du lancer, tout se passe sur le plateau, et la page est d'autant
          plus courte. */}
      {!isTableScreen && (dockMode === 'move' || dockMode === 'question') && (
      <div className="z-10 flex min-h-[92px] w-full items-center justify-center rounded-3xl border border-slate-800 bg-slate-900 p-3 shadow-xl">
        <AnimatePresence mode="wait" initial={false}>
          {/* Choose a destination */}
          {dockMode === 'move' && (
            <motion.div
              key="dock-move"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
              transition={{ duration: 0.24, ease: EASE_OUT_SOFT }}
              className="w-full space-y-2"
            >
              <p className="text-center text-xs font-black uppercase tracking-wide text-amber-400">
                {isMyTurn ? 'Où déplacer votre pion ?' : `${activePlayer?.name} choisit sa destination`}
                {possibleDestinationTiles.length > 2 && (
                  <span className="ml-1.5 font-bold normal-case text-slate-400">
                    {possibleDestinationTiles.length} choix · faites défiler
                  </span>
                )}
              </p>

              {/* Le Grand saut. Le bouton n'appartient qu'au joueur actif, mais
                  son résultat s'affiche sur tous les écrans : sans cela, les
                  autres verraient le pion partir deux fois plus loin sans
                  comprendre pourquoi. */}
              {canOfferLeap && (
                <button
                  type="button"
                  onClick={() => { soundManager.playClick(); onUseBonus('big_leap'); }}
                  className="tap-target flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sky-400/70 bg-sky-950/70 px-3 py-2 text-xs font-black text-sky-200 transition-all active:scale-[0.98]"
                >
                  <span aria-hidden="true">🦘</span>
                  Le grand saut : avancez de {(gameState.diceValue ?? 0) * 2} cases
                  <span className="rounded-full bg-sky-400/20 px-1.5 py-0.5 text-[10px] text-sky-100">
                    × {activePlayer?.bonuses?.big_leap}
                  </span>
                </button>
              )}

              {leapSteps !== null && (
                <p className="text-center text-xs font-black text-sky-300">
                  🦘 Le grand saut ! {isMyTurn ? 'Vous avancez' : `${activePlayer?.name} avance`} de {leapSteps} cases.
                </p>
              )}

              <div className="no-scrollbar stagger-children flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible">
                {possibleDestinationTiles.map((tile, index) => {
                  const color = tileColor(tile);
                  const Icon = tileIconOf(tile);
                  const isPreview = previewTargetId === tile.id;

                  return (
                    <button
                      key={`destination_chip_${tile.id}`}
                      type="button"
                      disabled={!isMyTurn}
                      onClick={() => handleChooseTile(tile.id)}
                      onPointerEnter={event => {
                        if (event.pointerType === 'mouse') setPreviewTileId(tile.id);
                      }}
                      onPointerLeave={event => {
                        if (event.pointerType !== 'mouse') return;
                        setPreviewTileId(current => (current === tile.id ? null : current));
                      }}
                      onFocus={() => setPreviewTileId(tile.id)}
                      onBlur={() => setPreviewTileId(current => (current === tile.id ? null : current))}
                      className={`tap-target flex min-w-[62%] shrink-0 snap-start items-center gap-2 rounded-2xl border-2 bg-slate-800/90 px-2.5 py-2.5 text-left transition-all active:scale-[0.98] disabled:opacity-50 sm:min-w-0 sm:gap-2.5 sm:px-3 ${
                        isPreview ? 'bg-slate-700 shadow-lg ring-2 ring-amber-400/70' : ''
                      }`}
                      style={{ borderColor: color }}
                      aria-label={`Destination ${index + 1} : ${destinationLabel(tile)}`}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black"
                        style={{ backgroundColor: '#FDE047', color: '#0B1120' }}
                      >
                        {index + 1}
                      </span>
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: color }}
                      >
                        <Icon size={17} color={readableInk(color)} strokeWidth={2.4} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-white sm:text-sm">
                          {tileShortLabel(tile)}
                        </span>
                        {(tile.type === 'camembert' || tile.isCamembert) && (
                          <span className="block text-[10px] font-bold text-amber-300">⭐ Gagnez un emblème</span>
                        )}
                        {tile.type === 'reroll' && (
                          <span className="block text-[10px] font-bold text-cyan-300">Rejouez aussitôt</span>
                        )}
                        {tile.type === 'city' && (
                          <span className="block text-[10px] font-bold text-amber-300">
                            {isOpen(tile) ? '⭐ Gagnez un emblème au choix' : 'Votre fanion y flotte déjà'}
                          </span>
                        )}
                        {tile.type === 'hub' && (
                          <span className="block text-[10px] font-bold text-amber-300">Question finale</span>
                        )}
                      </span>
                      <MoveRight className="h-4 w-4 shrink-0 text-amber-400" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Question in progress */}
          {dockMode === 'question' && (
            <motion.div
              key="dock-question"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
              transition={{ duration: 0.24, ease: EASE_OUT_SOFT }}
              className="flex items-center justify-center gap-3 py-3"
            >
              <span className="flex h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="text-sm font-bold text-slate-300">
                {activePlayer?.name} répond à la question…
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}

      {/* ---------------------------------------------------------- board stage */}
      <div
        ref={boardBoxRef}
        className={`relative z-10 w-full overflow-hidden ${isCities ? '' : 'rounded-[28px]'} ${isTableScreen || isCities ? '' : 'max-w-[680px]'}`}
        style={{
          aspectRatio: ratio,
          // Debout, le plateau tient dans l'écran : le dé attend tout en bas.
          ...(isCities && !isTableScreen
            ? { maxWidth: `max(300px, calc((100dvh - ${isWide ? 250 : 180}px) * ${ratio}))` }
            : {}),
        }}
      >
        <motion.div
          className="absolute inset-0 origin-center"
          animate={camera}
          transition={{ duration: reducedMotion ? 0 : 0.7, ease: EASE_OUT_SOFT }}
        >
          <svg
            viewBox={`0 0 1000 ${1000 / ratio}`}
            className="absolute inset-0 h-full w-full"
            // Grossi, le bord de feutrine sortait du cadre et se coupait à plat.
            style={isTableScreen && isRadial ? { clipPath: 'circle(47.3%)' } : undefined}
            role="presentation"
          >
            <defs>
              <radialGradient id="boardFelt" cx="48%" cy="38%" r="72%">
                <stop offset="0%" stopColor="#1B2A4A" />
                <stop offset="58%" stopColor="#101C33" />
                <stop offset="100%" stopColor="#060B16" />
              </radialGradient>

              <linearGradient id="hubGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="48%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#92400E" />
              </linearGradient>

              <marker
                id="pathArrow"
                viewBox="0 0 10 10"
                refX="6"
                refY="5"
                markerWidth="4.5"
                markerHeight="4.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#FDE047" />
              </marker>
            </defs>

            {/* Le décor vit dans le même dessin que les cases : leur couleur s'y mélange à la pierre. */}
            {isCities && (
              <image href={`${CITIES_ART.folder}/fond-${view}.webp`} width={1000} height={1000 / ratio} preserveAspectRatio="none" />
            )}
            {!isCities && <BoardBackdrop config={boardConfig} categories={boardCategories} />}

            {/* Glow bed of the previewed trajectory, under the tiles */}
            {previewPath && (
              <path
                d={smoothPath(previewPath)}
                fill="none"
                stroke={withAlpha(tileColor(previewPath[previewPath.length - 1]), 0.55)}
                strokeWidth={30 * unit}
                strokeLinecap="round"
              />
            )}

            {/* ------------------------------------------------------ board tiles */}
            {isCities && (
              <CitiesTiles
                tiles={tiles}
                side={CITIES_ART.views[view].tile * 1000 * unit}
                players={gameState.players}
                lit={isChoosing ? gameState.possibleMoves : null}
              />
            )}
            {!isCities && tiles.map(tile => {
              if (tile.type === 'hub' && isRadial) return null;

              const isCamembert = tile.type === 'camembert' || tile.isCamembert;
              const radius = tileRadius(Boolean(isCamembert));
              const color = tileColor(tile);
              const ink = readableInk(color);
              const isDestination = isChoosing && gameState.possibleMoves.includes(tile.id);
              const isDimmed = isChoosing && !isDestination && tile.id !== originTile?.id;

              return (
                <g key={`tile_${tile.id}`} opacity={isDimmed ? 0.55 : 1} className="transition-opacity duration-300">
                  <g>
                    {/* Une case camembert se repère de loin : un socle doré plein qui
                        rejoint le bord du plateau, et non plus un fin pointillé que
                        rien ne distinguait d'un décor. Tout est fixe, pour ne pas
                        redessiner le plateau sans cesse sur un téléphone. */}
                    {isCamembert && isRadial && (
                      <path d={qgPadPath(tile)} fill="#FACC15" stroke="#050B18" strokeWidth="4" strokeLinejoin="round" />
                    )}
                    {isCamembert && <circle cx={tile.x} cy={tile.y} r={radius + 7} fill="#FACC15" stroke="#050B18" strokeWidth="3" />}

                    <circle cx={tile.x} cy={tile.y} r={radius} fill={color} />
                    {/* Bevel: light catches the top of every tile */}
                    <circle
                      cx={tile.x}
                      cy={tile.y - radius * 0.16}
                      r={radius * 0.82}
                      fill="#FFFFFF"
                      opacity="0.14"
                    />
                    <circle
                      cx={tile.x}
                      cy={tile.y}
                      r={radius}
                      fill="none"
                      stroke="#050B18"
                      strokeWidth={isCamembert ? 5 : 4}
                    />
                    <circle
                      cx={tile.x}
                      cy={tile.y}
                      r={radius - 4}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      opacity="0.3"
                    />
                  </g>

                  <g transform={`translate(${tile.x}, ${tile.y})`}>
                    <TileGlyph tile={tile} size={radius * (isCamembert ? 1.05 : 1.15)} ink={ink} />
                  </g>

                  {isCamembert && (
                    <PrizeBadge {...qgBadgeSpot(tile, radius, boardConfig.layout === 'grid')} color={color} />
                  )}
                </g>
              );
            })}

            {/* Animated trajectory on top of the tiles: the pawn will hop along
                exactly these tiles once the destination is confirmed. */}
            {previewPath && (
              <g>
                <path
                  d={smoothPath(previewPath)}
                  fill="none"
                  stroke="#0B1120"
                  strokeWidth={13 * unit}
                  strokeLinecap="round"
                  opacity="0.55"
                />
                <path
                  d={smoothPath(previewPath)}
                  fill="none"
                  stroke="#FDE047"
                  strokeWidth={9 * unit}
                  strokeLinecap="round"
                  strokeDasharray={`${14 * unit} ${16 * unit}`}
                  markerEnd="url(#pathArrow)"
                />
                {previewPath.slice(1, -1).map((tile, index) => (
                  <circle
                    key={`preview_step_${tile.id}_${index}`}
                    cx={tile.x}
                    cy={tile.y}
                    r={10 * unit}
                    fill="#FDE047"
                    stroke="#0B1120"
                    strokeWidth="3"
                  />
                ))}
              </g>
            )}

            {/* ------------------------------------------- destination markers */}
            {isChoosing &&
              possibleDestinationTiles.map((tile, index) => {
                const color = tileColor(tile);
                const isPreview = previewTargetId === tile.id;
                const radius = isCities ? markerRadius(tile) : tile.type === 'hub' ? 60 : tileRadius(Boolean(tile.type === 'camembert' || tile.isCamembert));

                return (
                  <g
                    key={`destination_marker_${tile.id}`}
                    className={isMyTurn ? 'cursor-pointer' : undefined}
                    onClick={() => handleChooseTile(tile.id)}
                    // Hover preview is mouse-only: on touch, pointerenter fires
                    // on tap and the resulting camera move would slide the tile
                    // out from under the finger before the tap completes.
                    onPointerEnter={event => {
                      if (event.pointerType === 'mouse') setPreviewTileId(tile.id);
                    }}
                    onPointerLeave={event => {
                      if (event.pointerType !== 'mouse') return;
                      setPreviewTileId(current => (current === tile.id ? null : current));
                    }}
                  >
                    {/* Generous invisible tap target */}
                    <circle cx={tile.x} cy={tile.y} r={radius + (isCities ? 8 * unit : 26)} fill="transparent" />

                    {isCities ? (
                      <ellipse
                        cx={tile.x}
                        cy={tile.y}
                        rx={radius + 6 * unit}
                        ry={(radius + 6 * unit) * 0.84}
                        fill={withAlpha('#FDE047', isPreview ? 0.35 : 0.12)}
                        stroke="#FDE047"
                        strokeWidth={(isPreview ? 11 : 8) * unit}
                      />
                    ) : (
                    <circle
                      cx={tile.x}
                      cy={tile.y}
                      r={radius + 12}
                      fill={withAlpha(color, isPreview ? 0.3 : 0.14)}
                      stroke="#FDE047"
                      strokeWidth={isPreview ? 7 : 4}
                      style={{ transformOrigin: `${tile.x}px ${tile.y}px` }}
                    />
                    )}

                    {/* Numbered badge matching the chips in the dock */}
                    <g transform={isCities ? `translate(${tile.x + radius * 0.82}, ${tile.y - radius * 0.72}) scale(${unit * 1.15})` : `translate(${tile.x}, ${tile.y - radius - 30})`}>
                      <circle r="20" fill="#FDE047" stroke="#050B18" strokeWidth="3.5" />
                      <text y="7" textAnchor="middle" fontSize="22" fontWeight="900" fill="#0B1120">
                        {index + 1}
                      </text>
                    </g>
                  </g>
                );
              })}
          </svg>

          {/* -------------------------------------------------------- 3D pawns */}
          <div className="pointer-events-none absolute inset-0">
            {boardPx > 0 &&
              gameState.players.map((player, index) => {
                const stack = pawnStacks.get(player.currentTileId) || [player.id];
                const positionInStack = Math.max(0, stack.indexOf(player.id));
                // Au-delà de trois, deux rangs de pions réduits : une rangée de six
                // recouvrait les cases à choisir au premier tour.
                const isCrowded = stack.length > 3;
                const firstRow = isCrowded ? Math.ceil(stack.length / 2) : stack.length;
                const isSecondRow = positionInStack >= firstRow;
                const rowLength = isSecondRow ? stack.length - firstRow : firstRow;
                const column = isSecondRow ? positionInStack - firstRow : positionInStack;
                const fanOffset = column - (rowLength - 1) / 2;

                return (
                  <PlayerPawn3D
                    key={`pawn_${player.id}`}
                    player={player}
                    wedgeOrder={boardCategories}
                    tiles={tiles}
                    boardPx={boardPx}
                    scalePx={scalePx}
                    isActive={index === gameState.activePlayerIndex}
                    isSelf={player.id === effectiveUserId}
                    diceValue={gameState.diceValue}
                    fanOffset={fanOffset}
                    stackIndex={positionInStack}
                    crowdedRow={isCrowded ? (isSecondRow ? 1 : 0) : null}
                    croppedTop={hasWideTiles ? 0.03 : 0.005}
                    isFaded={gameState.phase === 'moving' && !isRevealingRoll && index !== gameState.activePlayerIndex}
                    reducedMotion={reducedMotion}
                  />
                );
              })}
          </div>

          {/* ------------------------------------------------------------- le dé */}
          {/* Le dé vit dans le repère du plateau, comme les pions : même échelle,
              mêmes coordonnées, même ombre de contact, et il voyage sous la même
              transformation de caméra. Il était auparavant posé dans un cadre
              accroché au coin de l'écran — « je veux pas d'encadré autour du dé,
              il est présent à droite » — et il sautait sur place, ce qui le
              rendait étranger au plateau qu'il est censé parcourir.

              Le même dé, au même endroit, sur tous les écrans : le parcours se
              déduit de la poussée et de la graine que le serveur a retenues. */}
          {boardPx > 0 && dockMode === 'roll' && !showPassDeviceScreen && (
            <div
              className="absolute"
              style={{
                left: (diceTable.rest.x / 1000) * boardPx - dieBoxPx / 2,
                top: (diceTable.rest.y / 1000) * (boardPx / ratio) - (dieBoxPx + 16) / 2,
                width: dieBoxPx,
                zIndex: BOARD_LAYER.dice,
              }}
            >
              <Dice3D
                value={gameState.diceValue}
                isRolling={isRollingLocally}
                // Le dé des spectateurs se regarde : ni geste, ni bouton.
                onRollRequest={isMyTurn ? handleRollClick : undefined}
                disabled={!isMyTurn || hasRequestedRoll}
                size={diePx}
                compact
                hideTriggerButton
                flight={flight}
                boardScale={DIE_BOARD_SCALE}
              />
              {/* Une ligne de texte, sans cadre : elle dit comment on lance, et
                  s'effface dès que le dé part. La face du dé et le flash au
                  centre disent le reste. */}
              {!isRollingLocally && !hasRequestedRoll && showingResultPause === null && (
                <span
                  className={`pointer-events-none absolute bottom-0.5 right-2 whitespace-nowrap text-right font-black leading-none text-amber-300 ${isTableScreen ? 'text-base' : 'text-xs'}`}
                  // Contour net : le texte est posé à même la couleur du joueur, jaune comprise.
                  style={{ textShadow: '1px 1px 0 #020617, -1px 1px 0 #020617, 1px -1px 0 #020617, -1px -1px 0 #020617, 0 1px 5px #020617' }}
                >
                  {!isMyTurn ? activePlayer?.name : !needsSwipeTip ? 'À vous !' : isPouring ? 'ou glissez' : 'Glissez le dé'}
                </span>
              )}
            </div>
          )}
        </motion.div>

        {isPouring && !hasRequestedRoll && !isRollingLocally && (
          <div className="absolute inset-0 pointer-events-none [&>*]:pointer-events-auto" style={{ zIndex: BOARD_LAYER.overlay }}>
            <PourDie access={flip.access} onRequestAccess={flip.request} onThrow={handleRollClick} isFirstTime={needsFlipTip} />
          </div>
        )}

        {needsSwipeTip && !isPouring && dockMode === 'roll' && !showPassDeviceScreen && !hasRequestedRoll && !isRollingLocally && (
          /* En retard d'une seconde : le capteur a le temps de répondre, et de proposer l'autre geste. */
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1, duration: 0.3 }}
            className={`pointer-events-none absolute max-w-[55%] ${
              !isCities ? 'bottom-[3%] right-[30%]' : isWide ? 'bottom-[4%] left-[39%]' : 'inset-x-0 bottom-[13%] mx-auto w-fit text-center'
            } rounded-2xl border border-amber-400 bg-slate-950/95 px-3 py-2 text-sm font-bold leading-tight text-amber-300`}
            style={{ zIndex: BOARD_LAYER.overlay }}
          >
            Posez le doigt sur le dé, glissez vers le centre et lâchez{'\u00a0'}{!isCities ? '👉' : isWide ? '👈' : '👇'}
          </motion.p>
        )}

        {/* --------------------------------------------------- board overlays */}
        {/* Dim while the die tumbles, without hiding the board */}
        <AnimatePresence>
          {isRollingLocally && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="pointer-events-none absolute inset-0 bg-slate-950/45"
              style={{
                zIndex: BOARD_LAYER.overlay,
                // Le plateau des villes n'est pas un rectangle plein : l'ombre en suit la découpe.
                ...(isCities ? { maskImage: `url(${CITIES_ART.folder}/fond-${view}.webp)`, maskSize: '100% 100%' } : {}),
              }}
            />
          )}
        </AnimatePresence>

        {/* Dice result flash */}
        <AnimatePresence>
          {showingResultPause !== null && (
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.25, opacity: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT_SOFT }}
              style={{ zIndex: BOARD_LAYER.overlay }}
              className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center"
            >
              <div className="flex items-center gap-3 rounded-3xl border border-amber-400/70 bg-slate-950/90 px-5 py-3 shadow-2xl">
                <Dices className="h-6 w-6 text-amber-400" />
                <span className={`font-bold text-slate-200 ${isTableScreen ? 'text-2xl' : 'text-sm'}`}>
                  {/* Le flash s'affiche sur tous les appareils : « vous » n'est
                      juste que sur celui du joueur qui a lancé. */}
                  {isMyTurn ? 'Vous avancez de' : `${activePlayer?.name} avance de`}{' '}
                  <strong className={`font-black text-amber-300 ${isTableScreen ? 'text-6xl' : 'text-3xl'}`}>{showingResultPause}</strong>
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Message de fin de tour (« Bonne réponse, vous rejouez ! ») */}
        <AnimatePresence>
          {dockMode === 'roll' && showingResultPause === null && gameState.lastTurnEventMessage && (
            <motion.div
              key="board-turn-message"
              // Il s'efface seul : posé sur le plateau, il cachait la case du haut et le
              // pion du joueur jusqu'au lancer.
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 1, 0] }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ duration: 5, times: [0, 0.05, 0.92, 1] }}
              style={{ zIndex: BOARD_LAYER.overlay }}
              className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-center px-2"
            >
              <div className={`rounded-xl border border-amber-500/60 bg-amber-950/90 px-3 py-1.5 text-center font-black text-amber-300 shadow-lg backdrop-blur-sm ${isTableScreen ? 'text-lg' : 'text-xs'}`}>
                {gameState.lastTurnEventMessage}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pass-the-device screen (local mode) */}
        <AnimatePresence>
          {showPassDeviceScreen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              style={{ zIndex: BOARD_LAYER.gate }}
              className="absolute inset-0 flex items-center justify-center bg-slate-950/95 p-5"
            >
              <motion.div
                initial={{ scale: 0.9, y: 16, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: EASE_OUT_SOFT }}
                className="max-w-sm space-y-5 text-center"
              >
                <div
                  className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/30 text-5xl shadow-2xl"
                  style={{ backgroundColor: activePlayer?.color }}
                >
                  {AVATARS.find(a => a.id === activePlayer?.avatarId)?.emoji || '🦁'}
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-amber-400 sm:text-sm">
                    Nouveau tour (Mode Local)
                  </p>
                  <h2 className="text-3xl font-black text-white sm:text-4xl">Au tour de {activePlayer?.name}</h2>
                  <p className="mt-2 text-sm text-slate-300">Passez-lui l’appareil avant de continuer.</p>
                </div>
                <button
                  onClick={() => {
                    soundManager.playClick();
                    setShowTurnIntro(false);
                  }}
                  className="tap-target w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-4 text-lg font-black text-slate-950 shadow-xl transition-transform hover:from-amber-400 hover:to-orange-400 active:scale-[0.98]"
                >
                  J’ai l’appareil, commencer !
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!isTableScreen && (
      <>
      {/* --------------------------------------------------------- players rail */}
      <div className="no-scrollbar z-10 flex w-full snap-x gap-2 overflow-x-auto sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
        {gameState.players.map((player, index) => {
          const isActive = index === gameState.activePlayerIndex;
          const avatar = AVATARS.find(a => a.id === player.avatarId) || AVATARS[0];
          const target = gameState.settings.wedgesToWin || 6;

          return (
            <motion.div
              key={player.id}
              className={`flex min-w-[58%] shrink-0 snap-start items-center justify-between gap-2 rounded-2xl border p-2.5 transition-all sm:min-w-0 ${
                isActive
                  ? 'border-amber-500 bg-slate-800 shadow-lg ring-2 ring-amber-500/40'
                  : 'border-slate-800 bg-slate-900'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-base shadow-inner"
                  style={{ backgroundColor: player.color }}
                >
                  {avatar.emoji}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-200">
                    {player.name}
                    {player.id === effectiveUserId && <span className="text-amber-400"> · vous</span>}
                  </div>
                  <div className="text-[10px] font-medium text-slate-400">
                    {Math.min(player.wedges.length, target)}/{target} emblèmes
                    {gameState.settings.enableBonuses && BONUS_ROSTER.filter(type => (player.bonuses?.[type] ?? 0) > 0).map(type => (
                      <span key={type} className="ml-1.5 font-bold" style={{ color: BONUS_LOOK[type].color }}>
                        · {BONUS_LOOK[type].emoji} {BONUS_LOOK[type].short} × {player.bonuses?.[type]}
                      </span>
                    ))}
                    {gameState.settings.enableBonuses && (player.predictionStreak ?? 0) > 0 && (
                      <span className="ml-1.5 font-bold text-indigo-300">· 🔮 {player.predictionStreak}/{PREDICTION_STREAK_GOAL}</span>
                    )}
                  </div>
                </div>
              </div>

              <PlayerWedgeBadge wedges={player.wedges} size={34} categories={boardCategories} />
            </motion.div>
          );
        })}
      </div>

      {/* --------------------------------------------------------------- legend */}
      <div className="no-scrollbar z-10 flex w-full items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px] font-bold">
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-yellow-400/70 bg-slate-900 px-2 py-1">
          <svg viewBox="-24 -24 48 48" className="h-5 w-5" aria-hidden="true">
            <PrizeBadge x={0} y={0} color="#EF4444" />
          </svg>
          <span className="whitespace-nowrap text-yellow-300">{isCities ? 'Ville' : 'Bord doré'} : emblème à gagner</span>
        </div>
        {boardCategories.map(categoryId => {
          const category = CATEGORIES[categoryId];
          const Icon = CATEGORY_ICONS[categoryId];
          return (
            <div
              key={`legend_${categoryId}`}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2 py-1"
            >
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full"
                style={{ backgroundColor: category.color }}
              >
                <Icon size={10} color={readableInk(category.color)} strokeWidth={3} />
              </span>
              <span className="whitespace-nowrap text-slate-300">{category.name}</span>
            </div>
          );
        })}
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2 py-1">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500">
            <RefreshCw size={10} color="#0B1120" strokeWidth={3} />
          </span>
          <span className="whitespace-nowrap text-slate-300">Re-lance</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2 py-1">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-pink-500">
            <Gift size={10} color="#FFFFFF" strokeWidth={3} />
          </span>
          <span className="whitespace-nowrap text-slate-300">Surprise</span>
        </div>
      </div>
      </>
      )}
    </section>
  );
};

// Emoji reactions and other page-level UI state should not rebuild this large
// SVG tree when neither the game state nor the board callbacks changed.
export const GameCanvasBoard = React.memo(GameCanvasBoardComponent);
