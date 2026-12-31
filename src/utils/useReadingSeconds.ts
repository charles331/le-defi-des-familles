import { useEffect, useState } from 'react';

/**
 * Secondes avant le départ automatique du chrono, `0` dès qu'il court.
 *
 * Le serveur pose le départ dans l'avenir le temps de la lecture (`readingTime.ts`) :
 * chaque écran en déduit seul qu'on lit encore, sans attendre de message.
 */
export function useReadingSeconds(startsAt: number | null | undefined, pausedAt: number | null = null): number {
  const read = () => (typeof startsAt === 'number'
    ? Math.max(0, Math.ceil((startsAt - (pausedAt ?? Date.now())) / 1000))
    : 0);
  // On regarde souvent, pour être à l'heure ; l'écran, lui, ne se refait qu'au changement.
  const [, setShown] = useState(read);

  useEffect(() => {
    if (pausedAt !== null || read() === 0) return;
    const ticker = setInterval(() => {
      const left = read();
      setShown(left);
      if (left === 0) clearInterval(ticker);
    }, 250);
    return () => clearInterval(ticker);
  }, [startsAt, pausedAt]);

  return read();
}
