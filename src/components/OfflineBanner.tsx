import React from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Au-dessus de tout, carte comprise : sans lui, le plateau avait l'air normal, et
 * le dé qu'on glissait ne répondait plus sans que rien ne dise pourquoi.
 */
export const OfflineBanner: React.FC<{ visible: boolean }> = ({ visible }) => (
  <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[80]">
    {visible && (
      <p className="flex items-center justify-center gap-2 bg-red-700 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-sm font-black text-white shadow-2xl">
        <WifiOff className="h-5 w-5 shrink-0" /> Connexion perdue, on se reconnecte…
      </p>
    )}
  </div>
);
