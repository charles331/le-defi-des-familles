import React, { useState } from 'react';
import { BoardType, CategoryId, GameSettings, PawnStyle } from '../types';
import { CATEGORIES, DEFAULT_6_CATEGORIES } from '../data/categories';
import { DEFAULT_PAWN_STYLE } from '../config/gameSettings';
import { PawnStyleContext } from './pawnStyle';
import { PlayerWedgeBadge } from './PlayerWedgeBadge';
import { QuestionPawn } from './QuestionPawn';
import { BOARD_CATEGORY_COUNT, BOARD_PRESETS, resolveBoardCategories } from '../data/boards';
import { BoardPreview } from './BoardPreview';
import { isCardReadAloud } from '../server/turnRoles';
import { activeThemeKeys } from '../server/questionSelection';
import { LayoutGrid, Timer, Sparkles, Check, Wand2, RefreshCw, Gift } from 'lucide-react';
import { soundManager } from '../utils/sound';
import { QUESTION_TIMER_OPTIONS } from '../utils/questionTimer';
import {
  DEFAULT_GENERATED_PACK_COUNT,
  GENERATED_PACK_BUTTON_LABEL,
} from '../config/generatedPack';

interface BoardCustomizerProps {
  settings: GameSettings;
  isHost: boolean;
  generationToken?: string;
  onUpdateSettings: (newSettings: Partial<GameSettings>) => void;
  customPacks?: { name: string; questions?: any[]; questionCount?: number }[];
}

const PAWN_CHOICES: { style: PawnStyle; name: string }[] = [
  { style: 'question', name: 'Question d’or' },
  { style: 'camembert', name: 'Camembert' },
];
const PREVIEW_WEDGES: CategoryId[] = ['histoire', 'cinema', 'sciences'];

export const BoardCustomizer: React.FC<BoardCustomizerProps> = ({
  settings,
  isHost,
  generationToken,
  onUpdateSettings,
  customPacks = []
}) => {
  const [refusedCategory, setRefusedCategory] = useState<CategoryId | null>(null);
  const [customThemeInput, setCustomThemeInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genSuccess, setGenSuccess] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const previewCategories = resolveBoardCategories(settings.selectedCategories);

  const MAX_GENERATIONS = 3;
  const currentGenerationsCount = customPacks.length;
  const isLimitReached = currentGenerationsCount >= MAX_GENERATIONS;

  const allCategoryKeys = Object.keys(CATEGORIES) as CategoryId[];

  // Turning the duo on implies the card is read out loud, so the two controls
  // must not contradict each other in the lobby.
  const isReadAloud = isCardReadAloud(settings);
  const selectedCount = settings.selectedCategories.length;
  const selectionComplete = selectedCount === BOARD_CATEGORY_COUNT;

  /**
   * Une partie se joue avec **exactement** six catégories : la roue a six branches,
   * le camembert six parts, et le porte-camemberts six emplacements (ADR 0007).
   *
   * On peut donc descendre en dessous de six le temps de composer sa sélection —
   * le compteur passe à l'orange et le bouton « commencer » se bloque —, mais jamais
   * monter au-delà. L'ancien code faisait autrement : dépasser six retirait en
   * silence la dernière catégorie ajoutée (`current.pop()`), si bien qu'on cochait
   * une catégorie et qu'une autre disparaissait sans un mot.
   */
  const handleCategoryToggle = (catId: CategoryId) => {
    if (!settings.selectedCategories.includes(catId) && selectionComplete) {
      // Un bouton désactivé ne répond pas au doigt, et son infobulle n'existe qu'à la
      // souris : sur la tablette, la catégorie semblait simplement cassée.
      setRefusedCategory(catId);
      return;
    }
    setRefusedCategory(null);
    const current = [...settings.selectedCategories];
    if (current.includes(catId)) {
      soundManager.playClick();
      onUpdateSettings({ selectedCategories: current.filter(c => c !== catId) });
      return;
    }
    soundManager.playClick();
    onUpdateSettings({ selectedCategories: [...current, catId] });
  };

  const handleGenerateAiPack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customThemeInput.trim() || isGenerating || isLimitReached) return;

    setIsGenerating(true);
    setGenError(null);
    setGenSuccess(null);
    soundManager.playClick();

    try {
      const res = await fetch('/api/generate-pack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Room-Code': settings.roomCode,
          'X-Host-Token': generationToken ?? '',
        },
        body: JSON.stringify({
          themeName: customThemeInput.trim(),
          count: DEFAULT_GENERATED_PACK_COUNT,
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Impossible de générer le thème.');
      }

      // Le serveur range lui-même le pack dans le salon et l'active, en plus des
      // autres : les cartes ne transitent plus par ce navigateur, qui ne reçoit
      // que leur nombre. Le nouvel état du salon arrive par la socket.
      const count = typeof data.count === 'number' ? data.count : 0;
      const examined = typeof data.examined === 'number' ? data.examined : count;
      setGenSuccess(
        `Thème "${data.themeName}" créé : ${count} questions retenues`
          + ` sur ${examined} générées (les non conformes sont écartées).`
      );
      setCustomThemeInput('');
    } catch (err: any) {
      setGenError(err.message || 'Erreur de génération');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-lg border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Board Preset Type */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <LayoutGrid className="w-5 h-5 text-amber-500" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Type & Disposition du Plateau
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(Object.keys(BOARD_PRESETS) as BoardType[]).map((bType) => {
            const preset = BOARD_PRESETS[bType];
            const isSelected = settings.boardType === bType;

            return (
              <button
                key={bType}
                type="button"
                disabled={!isHost}
                onClick={() => {
                  soundManager.playClick();
                  onUpdateSettings({ boardType: bType });
                }}
                className={`relative flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition-all ${
                  isSelected 
                    ? 'border-amber-500 bg-amber-500/10 shadow-sm' 
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100'
                } ${!isHost ? 'opacity-80 cursor-not-allowed' : ''}`}
              >
                <BoardPreview type={bType} categories={previewCategories} />
                <div className="font-bold text-slate-900 dark:text-white text-sm mb-1">{preset.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">{preset.description}</div>
                <div className="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                  ⏱️ {preset.suggestedDuration}
                </div>
                {isSelected && (
                  <div className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow-md">
                    <Check className="h-4 w-4 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Selection */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Catégories du Plateau ({selectedCount}/{BOARD_CATEGORY_COUNT})
          </h3>
          <span className={`text-xs font-bold ${
            selectionComplete ? 'text-slate-500 dark:text-slate-400' : 'text-amber-600 dark:text-amber-400'
          }`}>
            {!isHost
              ? 'Sélection de l’organisateur'
              : selectionComplete
                ? 'Retirez-en une pour en changer'
                : `Il en manque ${BOARD_CATEGORY_COUNT - selectedCount}`}
          </span>
        </div>

        {refusedCategory && selectionComplete && (
          <p role="status" className="mb-2 rounded-xl bg-amber-100 px-3 py-2.5 text-sm font-bold text-amber-950">
            Le plateau a déjà ses {BOARD_CATEGORY_COUNT} catégories. Touchez d’abord celle à enlever, puis {CATEGORIES[refusedCategory].name}.
          </p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {allCategoryKeys.map((catId) => {
            const cat = CATEGORIES[catId];
            const isSelected = settings.selectedCategories.includes(catId);

            return (
              <button
                key={catId}
                type="button"
                disabled={!isHost}
                aria-pressed={isSelected}
                onClick={() => handleCategoryToggle(catId)}
                className={`flex min-h-12 items-center gap-2.5 p-2.5 rounded-xl border-2 text-left transition-all ${
                  isSelected 
                    ? 'border-transparent shadow-md' 
                    : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/40 opacity-70'
                }`}
                style={{
                  backgroundColor: isSelected ? `${cat.color}15` : undefined,
                  borderColor: isSelected ? cat.color : undefined
                }}
              >
                <div 
                  className="w-4 h-4 rounded-full flex-shrink-0" 
                  style={{ backgroundColor: cat.color }} 
                />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  {cat.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Timer & Limits & Reader Mode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Timer className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Chronomètre par Question
            </span>
          </div>
          <div className="flex gap-2">
            {QUESTION_TIMER_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={!isHost}
                onClick={() => {
                  soundManager.playClick();
                  onUpdateSettings({ timerSeconds: sec });
                }}
                className={`flex-1 min-h-12 py-2 rounded-xl font-bold text-sm border-2 transition-all ${
                  settings.timerSeconds === sec 
                    ? 'border-amber-500 bg-amber-500 text-white' 
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {sec === 0 ? 'Sans limite' : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Nombre d’emblèmes pour gagner
            </span>
          </div>
          <div className="flex gap-2">
            {[4, 6].map((num) => (
              <button
                key={num}
                type="button"
                disabled={!isHost}
                onClick={() => {
                  soundManager.playClick();
                  onUpdateSettings({ wedgesToWin: num });
                }}
                className={`flex-1 min-h-12 py-2 rounded-xl font-bold text-sm border-2 transition-all ${
                  settings.wedgesToWin === num 
                    ? 'border-amber-500 bg-amber-500 text-white' 
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {num} emblèmes
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Le pion de toute la table */}
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Pion de la partie
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {PAWN_CHOICES.map(({ style, name }) => {
            const isSelected = (settings.pawnStyle ?? DEFAULT_PAWN_STYLE) === style;
            return (
              <button
                key={style}
                type="button"
                disabled={!isHost}
                aria-pressed={isSelected}
                onClick={() => {
                  soundManager.playClick();
                  onUpdateSettings({ pawnStyle: style });
                }}
                className={`flex min-h-12 flex-col items-center gap-1.5 rounded-xl border-2 p-2 text-sm font-bold transition-all ${
                  isSelected
                    ? 'border-amber-500 bg-amber-500 text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <span className="flex h-28 w-full items-center justify-center rounded-lg bg-slate-950">
                  {style === 'question' ? (
                    <span className="relative h-28 w-28">
                      <QuestionPawn color="#EF4444" avatarId="lion" wedges={PREVIEW_WEDGES} categories={DEFAULT_6_CATEGORIES} />
                    </span>
                  ) : (
                    <PawnStyleContext.Provider value={{ style, target: 6 }}>
                      <PlayerWedgeBadge wedges={PREVIEW_WEDGES} size={76} categories={DEFAULT_6_CATEGORIES} />
                    </PawnStyleContext.Provider>
                  )}
                </span>
                {name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional bonuses variant */}
      <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-pink-300 bg-pink-50/80 p-4 dark:border-pink-800 dark:bg-pink-950/30 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-pink-950 dark:text-pink-200 sm:text-sm">
            <Gift className="h-4 w-4" /> Mode Bonus
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {settings.enableBonuses ? (
              <span className="font-semibold text-pink-700 dark:text-pink-300">
                Les cases Surprise sont des boîtes mystère : elles offrent au hasard un 50/50 (éliminer deux mauvaises réponses), un Joker emblème (une bonne réponse rapporte un emblème, même hors des cases dorées), un Grand saut (avancer du double du dé), une Autre carte (changer de question) ou L’aide d’un ami (un autre joueur vous conseille). Et cinq pronostics justes d’affilée font gagner un tour de roue. Chaque joueur conserve ses bonus et les utilise quand il veut.
              </span>
            ) : (
              <span>
                Désactivé par défaut : les cases Surprise restent des cases de question normales.
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          disabled={!isHost}
          onClick={() => {
            soundManager.playClick();
            onUpdateSettings({ enableBonuses: !settings.enableBonuses });
          }}
          className={`flex shrink-0 items-center gap-1.5 min-h-12 rounded-xl px-4 py-2.5 text-sm font-black transition-all ${
            settings.enableBonuses
              ? 'bg-pink-500 text-white shadow-md ring-2 ring-pink-400/50'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {settings.enableBonuses ? 'BONUS ACTIVÉS 🎁' : 'DÉSACTIVÉ 🔒'}
        </button>
      </div>

      {/* Reader Mode (Maître du jeu / Lecteur de carte) */}
      <div className="p-4 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-amber-200 flex items-center gap-1.5">
            <span>📖</span> Mode Lecteur de Carte (Masquer au joueur actif)
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isReadAloud ? (
              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                🎴 <strong>Mode Lecteur Actif :</strong> le joueur juste avant celui qui répond lit la carte à voix haute et voit la bonne réponse. L&apos;écran du joueur interrogé est masqué.
              </span>
            ) : (
              <span className="text-slate-600 dark:text-slate-400">
                📱 <strong>Mode Direct :</strong> Chaque joueur voit la question et les 4 choix directement sur son écran.
              </span>
            )}
          </p>
          {settings.enableLiveCamera && (
            <p className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
              Activé automatiquement par le duo caméra : c&apos;est le lecteur qui parle.
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={!isHost || settings.enableLiveCamera === true}
          onClick={() => {
            soundManager.playClick();
            onUpdateSettings({ isReaderMode: !settings.isReaderMode });
          }}
          className={`min-h-12 px-4 py-2.5 rounded-xl font-black text-sm transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-70 ${
            isReadAloud
              ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400/50'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
          }`}
        >
          {isReadAloud ? 'MODE LECTEUR 🎴' : 'MODE DIRECT 📱'}
        </button>
      </div>

      {/* Live Camera & Mic Spotlight Option */}
      <div className="p-4 bg-purple-50/80 dark:bg-purple-950/30 border border-purple-300 dark:border-purple-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="font-extrabold text-xs sm:text-sm text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
            <span>🎥</span> Duo Caméra & Micro (Lecteur ↔ Joueur interrogé)
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {settings.enableLiveCamera ? (
              <span className="text-purple-700 dark:text-purple-300 font-semibold">
                📹 <strong>Direct Activé :</strong> à chaque question, le joueur interrogé et son lecteur ouvrent caméra et micro dans les deux sens : ils se voient et s&apos;entendent. Les autres suivent la scène. Chacun donne son accord une fois pour la partie et peut couper à tout moment.
              </span>
            ) : (
              <span className="text-slate-600 dark:text-slate-400">
                🔒 <strong>Caméra Désactivée (Par défaut) :</strong> Pas de transmission vidéo/audio pendant le quiz.
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={!isHost}
          onClick={() => {
            soundManager.playClick();
            onUpdateSettings({ enableLiveCamera: !settings.enableLiveCamera });
          }}
          className={`min-h-12 px-4 py-2.5 rounded-xl font-black text-sm transition-all flex items-center gap-1.5 shrink-0 ${
            settings.enableLiveCamera
              ? 'bg-purple-600 text-white shadow-md ring-2 ring-purple-400/50'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
          }`}
        >
          {settings.enableLiveCamera ? 'CAMÉRA ACTIVÉE 📹' : 'DÉSACTIVÉE 🔒'}
        </button>
      </div>

      {/* AI Dynamic Theme Pack Generator */}
      <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-purple-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Générateur IA de Thème Personnalisé
            </h3>
          </div>
          <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full ${
            isLimitReached 
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300' 
              : 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300'
          }`}>
            Générations : {currentGenerationsCount}/{MAX_GENERATIONS}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          L&apos;IA génère un pack de {DEFAULT_GENERATED_PACK_COUNT} questions sur mesure par thème (jusqu&apos;à 3 thèmes par salon), soumis aux mêmes règles éditoriales que la banque officielle.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Les thèmes activés sortent <strong>environ une carte sur trois, au rythme du hasard</strong> — jamais plus d&apos;une sur deux, et toujours assez tôt dans la partie — et seulement quand la carte correspond à la catégorie de la case et au niveau du joueur. Le reste du temps, la banque officielle garde la main. Vous pouvez activer plusieurs thèmes à la fois : ils se partagent cette part.
        </p>

        {/* List of Created Custom Theme Packs & Selection */}
        {customPacks.length > 0 && (
          <div className="p-3 bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/50 rounded-xl space-y-2">
            <div className="text-xs font-bold text-purple-900 dark:text-purple-200 flex items-center justify-between">
              <span>✨ Thèmes IA Disponibles dans le Salon :</span>
              {activeThemeKeys(settings).size > 0 && (
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => {
                    soundManager.playClick();
                    onUpdateSettings({ customThemePackNames: [], customThemePackName: undefined });
                  }}
                  className="text-[11px] underline text-purple-600 dark:text-purple-400 font-semibold hover:text-purple-800"
                >
                  Tout désactiver
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {customPacks.map((pack) => {
                const activeKeys = activeThemeKeys(settings);
                const packKey = pack.name.toLowerCase().trim();
                const isActive = activeKeys.has(packKey);

                return (
                  <button
                    key={pack.name}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      soundManager.playClick();
                      const currentNames = [
                        ...(settings.customThemePackNames ?? []),
                        ...(settings.customThemePackName ? [settings.customThemePackName] : []),
                      ];
                      const nextNames = isActive
                        ? currentNames.filter((name) => name.toLowerCase().trim() !== packKey)
                        : [...new Set([...currentNames, pack.name])];
                      onUpdateSettings({
                        customThemePackNames: nextNames,
                        customThemePackName: undefined,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border ${
                      isActive
                        ? 'bg-purple-600 text-white border-purple-600 shadow-md scale-105'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-300'
                    }`}
                  >
                    <span>{isActive ? '⚡' : '📌'}</span>
                    <span>{pack.name}</span>
                    <span className="opacity-75 text-[10px]">
                      ({pack.questionCount ?? pack.questions?.length ?? 0} q.)
                    </span>
                    {isActive && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Generator Form */}
        {!isLimitReached ? (
          <form onSubmit={handleGenerateAiPack} className="flex gap-2">
            <input
              type="text"
              value={customThemeInput}
              onChange={(e) => setCustomThemeInput(e.target.value)}
              disabled={!isHost || isGenerating}
              placeholder="Ex: Harry Potter, Astérix, Star Wars, Pokémon, Cuisine..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-purple-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!isHost || isGenerating || !customThemeInput.trim()}
              className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Génération...
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5" />
                  {GENERATED_PACK_BUTTON_LABEL}
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 font-semibold">
            ✋ Limite atteinte (3 thèmes IA max par salon). Vous pouvez sélectionner vos thèmes générés ci-dessus pour la partie !
          </div>
        )}

        {genSuccess && (
          <div className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 p-2 rounded-lg">
            {genSuccess}
          </div>
        )}
        {genError && (
          <div className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 p-2 rounded-lg">
            {genError}
          </div>
        )}
      </div>
    </div>
  );
};
