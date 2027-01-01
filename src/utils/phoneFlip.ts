import { useEffect, useState } from 'react';

/**
 * Retourner le téléphone au-dessus de la tablette, comme un gobelet (ADR 0017).
 *
 * On ne suit qu'un vecteur : le haut du monde, vu du téléphone. Son troisième nombre dit
 * si l'écran regarde le plafond (1) ou la table (-1). Les angles bruts sautent quand le
 * téléphone passe la verticale, et l'accélération n'a pas le même signe sur iPhone et sur
 * Android ; ce vecteur n'a aucun des deux défauts.
 */
export type Up = readonly [x: number, y: number, z: number];

const RAD = Math.PI / 180;

export function upVector(beta: number, gamma: number): Up {
  const b = beta * RAD;
  const g = gamma * RAD;
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
}

const degreesBetween = (a: Up, b: Up) =>
  Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / RAD;

/** L'écran regarde franchement vers le bas : pas un téléphone tenu droit. */
const FACING_DOWN = -0.25;
/** Un téléphone qu'on tenait déjà penché ne se lance pas au premier frisson. */
const MIN_TURN_DEG = 60;
/** En deçà, on a seulement posé puis relevé le pouce. */
const STARTED_TURN_DEG = 30;
/** Des mesures trop rapprochées donnent des vitesses absurdes. */
const MIN_STEP_MS = 30;

/** Vitesses, en degrés par seconde, du geste le plus doux et du plus vif. */
const SLOW_TURN = 120;
const FAST_TURN = 700;

/** Le coin du dé regarde le centre du plateau dans cette direction. */
const TOWARDS_CENTER_DEG = -135;
const SIDE_SPREAD_DEG = 35;

export interface FlipPush {
  power: number;
  angle: number;
}

export interface FlipTracker {
  /** Ajoute une mesure ; rend vrai quand le téléphone vient d'être retourné. */
  add: (up: Up, timeMs: number) => boolean;
  /** Le geste est-il commencé, sans être allé au bout ? */
  hasStarted: () => boolean;
  push: () => FlipPush;
}

export function createFlipTracker(): FlipTracker {
  let start: Up | null = null;
  let last: { up: Up; time: number } | null = null;
  let topSpeed = 0;
  let side = 0;
  let turned = 0;

  return {
    add(up, timeMs) {
      start ??= up;
      last ??= { up, time: timeMs };
      const elapsed = timeMs - last.time;
      if (elapsed >= MIN_STEP_MS) {
        topSpeed = Math.max(topSpeed, (degreesBetween(last.up, up) / elapsed) * 1000);
        last = { up, time: timeMs };
      }
      const lean = up[0] - start[0];
      if (Math.abs(lean) > Math.abs(side)) side = Math.max(-1, Math.min(1, lean));
      turned = degreesBetween(start, up);
      return up[2] < FACING_DOWN && turned >= MIN_TURN_DEG;
    },
    hasStarted: () => turned >= STARTED_TURN_DEG,
    push: () => ({
      power: Math.round(Math.max(10, Math.min(100, ((topSpeed - SLOW_TURN) / (FAST_TURN - SLOW_TURN)) * 100))),
      // Versé vers la droite, le haut du monde part à gauche du téléphone : d'où le signe.
      angle: TOWARDS_CENTER_DEG - side * SIDE_SPREAD_DEG,
    }),
  };
}

/** Écoute l'orientation du téléphone ; rend de quoi arrêter. */
export function watchOrientation(onReading: (up: Up, timeMs: number) => void): () => void {
  const listener = (event: DeviceOrientationEvent) => {
    // Un ordinateur envoie une mesure vide.
    if (event.beta === null || event.gamma === null) return;
    onReading(upVector(event.beta, event.gamma), event.timeStamp);
  };
  window.addEventListener('deviceorientation', listener);
  return () => window.removeEventListener('deviceorientation', listener);
}

/**
 * `ask` : le navigateur veut un toucher avant de demander. `ready` : une vraie mesure est
 * arrivée. `none` : refusé, sans capteur, ou pas encore de réponse — on lance au doigt.
 */
export type FlipAccess = 'none' | 'ask' | 'ready';

/** Propre à Safari au départ, adopté par Chrome, qui répond aussi « prompt ». */
type PermissionGate = { requestPermission?: () => Promise<string> };

const permissionGate = (): PermissionGate | null =>
  typeof DeviceOrientationEvent === 'undefined' ? null : (DeviceOrientationEvent as unknown as PermissionGate);

/** Le temps qu'une mesure arrive d'elle-même, avant de déranger avec une question. */
const ASK_AFTER_MS = 600;

/** Retenu pour la page : le plateau se remonte à chaque carte, la question ne revient pas. */
let knownAccess: FlipAccess | null = null;

export function useFlipAccess(isWanted: boolean): { access: FlipAccess; request: () => void } {
  const [access, setAccess] = useState<FlipAccess>(knownAccess ?? 'none');
  const settle = (next: FlipAccess) => {
    knownAccess = next;
    setAccess(next);
  };

  // Seule une mesure prouve le capteur, quoi que dise l'autorisation. Une seule suffit :
  // on n'écoute plus ensuite que sous le pouce.
  useEffect(() => {
    if (!isWanted || access === 'ready') return;
    const stop = watchOrientation(() => {
      stop();
      settle('ready');
    });
    return stop;
  }, [isWanted, access]);

  useEffect(() => {
    const gate = permissionGate();
    // Un ordinateur sait demander, mais ne se retourne pas.
    if (!isWanted || knownAccess !== null || !gate?.requestPermission || !window.matchMedia('(pointer: coarse)').matches) return;
    let timer: number | undefined;
    let isCancelled = false;
    const ask = () => {
      if (isCancelled) return;
      timer = window.setTimeout(() => { if (knownAccess === null) settle('ask'); }, ASK_AFTER_MS);
    };
    // Sans toucher, la réponse est celle déjà connue ; sinon « prompt », ou une erreur.
    gate.requestPermission().then(answer => { if (answer === 'prompt') ask(); }, ask);
    return () => {
      isCancelled = true;
      window.clearTimeout(timer);
    };
  }, [isWanted]);

  return {
    access,
    // Accordée, la première mesure ouvre le gobelet ; refusée, il reste le dé du coin.
    request: () => {
      const close = () => { if (knownAccess !== 'ready') settle('none'); };
      const asked = permissionGate()?.requestPermission?.();
      if (asked) asked.then(close, close);
      else close();
    },
  };
}
