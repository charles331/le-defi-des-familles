import { GameState } from '../types';

let offsetMs: number | null = null;

/**
 * Ramène les heures du serveur à celle de cet appareil.
 *
 * Chaque écran décompte seul à partir de l'instant de départ, or deux téléphones ne sont
 * jamais à la même heure : l'un, en avance de quarante secondes, fermait la carte au
 * bout de vingt et volait le reste à toute la table.
 *
 * L'écart ne bouge que s'il s'écarte d'une seconde : suivre la latence de chaque message
 * relancerait le décompte à chacun d'eux.
 */
export function toDeviceClock(state: GameState, now = Date.now()): GameState {
  if (typeof state.serverNow !== 'number') return state;
  const measured = now - state.serverNow;
  if (offsetMs === null || Math.abs(measured - offsetMs) > 1000) offsetMs = measured;
  return {
    ...state,
    questionStartTime: state.questionStartTime == null ? state.questionStartTime : state.questionStartTime + offsetMs,
    finale: state.finale && {
      ...state.finale,
      entries: state.finale.entries.map(entry => (
        entry.startedAt === null ? entry : { ...entry, startedAt: entry.startedAt + offsetMs! }
      )),
    },
    pausedAt: state.pausedAt == null ? state.pausedAt : state.pausedAt + offsetMs,
  };
}
