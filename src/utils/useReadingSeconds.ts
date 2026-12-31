import { useEffect, useState } from 'react';

/**
 * Secondes avant le départ automatique du chrono, `0` dès qu'il court.
 *
 * Le serveur pose le départ dans l'avenir le temps de la lecture (`readingTime.ts`) :
 * chaque écran en déduit seul qu'on lit encore, sans attendre de message.
 */
export function useReadingSeconds(startsAt: number | null | undefined, pausedAt: number | null = null): number {
  const [now, setNow] = useState(() => Date.now());
  const startsLater = typeof startsAt === 'number' && startsAt > now;

  useEffect(() => { setNow(Date.now()); }, [startsAt]);
  useEffect(() => {
    if (!startsLater || pausedAt !== null) return;
    const ticker = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(ticker);
  }, [startsLater, pausedAt]);

  return typeof startsAt === 'number' ? Math.max(0, Math.ceil((startsAt - (pausedAt ?? now)) / 1000)) : 0;
}
