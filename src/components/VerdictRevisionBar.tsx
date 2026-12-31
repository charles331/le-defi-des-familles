import React, { useEffect, useState } from 'react';
import { Undo2 } from 'lucide-react';

interface VerdictRevisionBarProps {
  revision: { playerName: string; isCorrect: boolean; remainingMs: number | null };
  onRevise: (isCorrect: boolean) => void;
}

/**
 * Chez le lecteur, une fois la carte refermée : quelqu'un a pu passer à la suite
 * avant qu'il ait vu l'erreur. Le délai vient du serveur en durée, pas en heure :
 * les horloges de deux téléphones ne s'accordent pas.
 */
export const VerdictRevisionBar: React.FC<VerdictRevisionBarProps> = ({ revision, onRevise }) => {
  const [deadline, setDeadline] = useState(() => Date.now() + (revision.remainingMs ?? 0));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setDeadline(Date.now() + (revision.remainingMs ?? 0));
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [revision.remainingMs]);

  const seconds = Math.ceil((deadline - now) / 1000);
  if (seconds <= 0) return null;

  return (
    <div className="fixed inset-x-0 top-0 z-[60] flex justify-center p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={() => onRevise(!revision.isCorrect)}
        className="flex min-h-14 w-full max-w-md items-center gap-3 rounded-2xl border-2 border-amber-400 bg-slate-950 px-4 py-2 text-left text-white shadow-2xl"
      >
        <Undo2 className="h-5 w-5 shrink-0 text-amber-300" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-slate-300">
            {revision.playerName} : {revision.isCorrect ? 'bonne réponse' : 'raté'}
          </span>
          <span className="block text-sm font-black">
            {revision.isCorrect ? 'Corriger : c’était raté' : 'Corriger : c’était bon'}
          </span>
        </span>
        <span className="shrink-0 text-sm font-black text-amber-300">{seconds} s</span>
      </button>
    </div>
  );
};
