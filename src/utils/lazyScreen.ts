import { lazy } from 'react';

/**
 * Un écran chargé à la demande, qui survit à une mise en ligne et à une coupure.
 *
 * Chaque version du jeu a ses propres fichiers. Une page restée ouverte pendant une mise en
 * ligne réclamait les siens, disparus, et finissait sur l'écran d'erreur ; une coupure de
 * réseau à l'ouverture de la première carte aussi. Recharger suffit dans les deux cas — le
 * siège est gardé —, alors la page le fait seule.
 */
const RELOADED_AT_KEY = 'ddf_recharge';
/** Une page qui échoue encore juste après s'être rechargée a un autre problème. */
const MIN_BETWEEN_RELOADS_MS = 30_000;

export function mayReload(now: number, reloadedAt: string | null): boolean {
  const last = Number(reloadedAt);
  return !reloadedAt || !Number.isFinite(last) || now - last > MIN_BETWEEN_RELOADS_MS;
}

/** Recharge la page, réseau revenu. Ne rend jamais la main : l'écran d'attente reste affiché. */
async function reloadForMissingFile(error: unknown): Promise<never> {
  if (!navigator.onLine) await new Promise(resolve => window.addEventListener('online', resolve, { once: true }));
  let isAllowed = false;
  try {
    isAllowed = mayReload(Date.now(), sessionStorage.getItem(RELOADED_AT_KEY));
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
  } catch {
    // Sans mémoire, on tournerait peut-être en rond : l'écran d'erreur propose de recharger.
    isAllowed = false;
  }
  if (!isAllowed) throw error;
  window.location.reload();
  return new Promise<never>(() => {});
}

const waiting: Array<() => Promise<unknown>> = [];

// Le projet n'embarque pas `@types/react` : le type de l'écran se relit ici.
export function lazyScreen<Screen>(load: () => Promise<Screen>): Screen {
  waiting.push(load);
  return lazy(() => load().catch(reloadForMissingFile).then(screen => ({ default: screen }))) as Screen;
}

/** Va chercher d'avance, depuis le salon, les écrans de la partie. Un échec attend son tour. */
export function preloadScreens(): void {
  for (const load of waiting.splice(0)) void load().catch(() => {});
}
