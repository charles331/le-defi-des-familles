import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CATEGORIES } from '../data/categories';
import { CategoryId } from '../types';
import { EASE_OUT_SOFT, readableInk } from '../utils/motion';
import { soundManager } from '../utils/sound';
import { CATEGORY_ICONS } from './categoryIcons';

/**
 * Entré dans une ville, le joueur choisit la catégorie de sa question — donc l'emblème qu'il
 * vise. Seule une ville encore sans thème laisse choisir ; `cityChoices` décide de ce qui s'offre.
 */
export const CityChoice: React.FC<{
  categories: CategoryId[];
  /** Le pion doit être arrivé avant que l'écran ne le recouvre. */
  delayMs: number;
  onChoose: (categoryId: CategoryId) => void;
}> = ({ categories, delayMs, onChoose }) => {
  const [isReady, setIsReady] = useState(false);
  const [chosen, setChosen] = useState<CategoryId | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), delayMs);
    return () => clearTimeout(timer);
  }, []);
  // Une réponse du serveur perdue en route : le choix se rouvre au lieu de rester figé.
  useEffect(() => {
    if (!chosen) return;
    const timer = setTimeout(() => setChosen(null), 3000);
    return () => clearTimeout(timer);
  }, [chosen]);
  if (!isReady) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center overflow-y-auto bg-slate-950/70 p-3 sm:items-center" role="dialog" aria-label="Choix de la catégorie">
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
        className="w-full max-w-md space-y-3 rounded-3xl border-4 border-amber-400 bg-slate-900 p-4 text-center"
      >
        <div>
          <h2 className="text-2xl font-black text-white">Vous entrez en ville !</h2>
          <p className="mt-1 text-sm font-semibold text-slate-300">Quel emblème visez-vous ? Si vous répondez juste, la ville garde ce thème pour tout le monde.</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {categories.map(categoryId => {
            const { name, color } = CATEGORIES[categoryId];
            const ink = readableInk(color);
            const Icon = CATEGORY_ICONS[categoryId];
            return (
              <button
                key={categoryId}
                type="button"
                disabled={chosen !== null}
                onClick={() => {
                  soundManager.playClick();
                  setChosen(categoryId);
                  onChoose(categoryId);
                }}
                className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-white/40 p-2 text-sm font-black leading-tight transition-opacity active:scale-[0.98] ${
                  chosen && chosen !== categoryId ? 'opacity-40' : ''
                }`}
                style={{ backgroundColor: color, color: ink }}
              >
                <Icon size={30} color={ink} strokeWidth={2.4} />
                {name}
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
};
