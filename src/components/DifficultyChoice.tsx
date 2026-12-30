import React from 'react';
import { DifficultyLevel } from '../types';
import { soundManager } from '../utils/sound';

const LEVELS: { id: DifficultyLevel; title: string; sub: string }[] = [
  { id: 'enfant', title: '🎈 Enfant', sub: '6 - 10 ans' },
  { id: 'ado', title: '🚀 Ado', sub: '11 - 15 ans' },
  { id: 'adulte', title: '🏆 Adulte', sub: '16 ans et +' },
];

/** Le niveau des questions, le même choix sur l'accueil et dans le profil. */
export const DifficultyChoice: React.FC<{
  difficulty: DifficultyLevel;
  onChange: (difficulty: DifficultyLevel) => void;
}> = ({ difficulty, onChange }) => (
  <div role="group" aria-label="Niveau des questions">
    <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
      Niveau des questions
    </p>
    <div className="grid grid-cols-3 gap-2">
      {LEVELS.map(level => (
        <button
          key={level.id}
          type="button"
          aria-pressed={difficulty === level.id}
          onClick={() => {
            soundManager.playClick();
            onChange(level.id);
          }}
          className={`rounded-xl border-2 px-2 py-2 text-left transition-all ${
            difficulty === level.id
              ? 'border-amber-500 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400'
          }`}
        >
          <span className="block text-sm font-bold">{level.title}</span>
          <span className="block text-[11px]">{level.sub}</span>
        </button>
      ))}
    </div>
  </div>
);
