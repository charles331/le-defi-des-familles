import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Garde l'écran allumé tant que `active` est vrai.
 *
 * Personne ne touche une tablette posée au milieu de la table : elle s'éteindrait
 * au bout de quelques minutes, et le navigateur couperait la connexion de
 * l'organisateur avec elle. Le système lève le verrou dès que la page passe à
 * l'arrière-plan : on le redemande à chaque retour. Un navigateur qui ne connaît
 * pas cette fonction, ou une batterie faible, le refuse — la partie continue.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const wakeLock = (navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    }).wakeLock;
    if (!active || !wakeLock) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let pending = false;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || pending) return;
      pending = true;
      try {
        // Redemander libère d'abord l'ancien verrou : un seul est tenu à la fois.
        await sentinel?.release();
        sentinel = null;
        const next = await wakeLock.request('screen');
        if (cancelled) void next.release();
        else sentinel = next;
      } catch {
        // Refusé par le système : rien à faire de plus.
      } finally {
        pending = false;
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void sentinel?.release();
    };
  }, [active]);
}
