import { GameState, Player } from '../types';
import { purgeFirstPlayerRoll, transferFirstPlayerRoll } from './firstPlayerDraw';
import { removePlayerFromGame } from './gameEngine';

/**
 * Le siège d'un joueur, et comment le lui rendre après une coupure.
 *
 * L'identité d'un joueur, ici, *est* son identifiant de socket. Une coupure de
 * réseau en donne un nouveau, et la seule passerelle entre l'ancien et le
 * nouveau est le jeton de session rangé dans le `localStorage` du navigateur
 * (voir `reconnect-session`). Ce jeton est un bon mécanisme, mais il est lié à un
 * navigateur : rouvrir le lien d'invitation depuis une autre application — le
 * navigateur intégré d'une messagerie, par exemple — ou depuis un onglet privé
 * arrive dans une page qui ne sait rien de la partie en cours.
 *
 * Il ne restait alors qu'une porte : `join-room`, qui créait un joueur neuf. Une
 * partie réelle s'est terminée avec deux « Christelle » — l'ancienne déconnectée
 * avec ses quatre camemberts, la nouvelle à zéro — sans aucun moyen de les
 * réunir. D'où les deux fonctions ci-dessous : reconnaître un siège abandonné
 * pour y ramener son occupant, et fusionner un doublon déjà créé.
 */

/**
 * Deux prénoms désignent la même personne s'ils ne diffèrent que par la casse,
 * les accents ou les espaces : au clavier d'un téléphone, « christelle » et
 * « Christelle » sont la même personne qui revient.
 */
export function normalizeSeatName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Le bandeau annonce à la table ce que la personne récupère. Une partie qui vient
 * de commencer n'a pas de camembert à annoncer : « et ses 0 camembert » se lit mal
 * et inquiète pour rien.
 */
export function describeRecoveredSeat(name: string, wedgeCount: number): string {
  if (wedgeCount === 0) return `${name} a retrouvé sa place.`;
  if (wedgeCount === 1) return `${name} a retrouvé sa place et son emblème.`;
  return `${name} a retrouvé sa place et ses ${wedgeCount} emblèmes.`;
}

/**
 * Le siège laissé vacant par quelqu'un qui portait ce prénom, s'il n'y a pas
 * d'ambiguïté.
 *
 * Deux sièges déconnectés au même prénom ne se départagent pas tout seuls : on
 * préfère alors laisser l'organisateur trancher plutôt que de deviner et de
 * donner les camemberts de l'un à l'autre. Les joueurs du pass & play sont
 * exclus : ils partagent l'appareil de l'organisateur et ne se reconnectent pas.
 *
 * Le siège de l'organisateur l'est aussi : il ne se reprend qu'avec son jeton
 * de session. Le reprendre au prénom, c'était devenir organisateur — et recevoir
 * le jeton de génération des packs — en connaissant seulement le code du salon
 * et un prénom (audit de sécurité, novembre 2026). Voir `seatRequests.ts`.
 */
export function findAbandonedSeat(state: GameState, name: string): Player | null {
  const wanted = normalizeSeatName(typeof name === 'string' ? name : '');
  if (!wanted) return null;

  const matches = state.players.filter(player => (
    !player.isConnected
    && !player.isHost
    && !player.id.startsWith('local_')
    && normalizeSeatName(player.name) === wanted
  ));

  return matches.length === 1 ? matches[0] : null;
}

/**
 * Fait suivre à un siège tout ce que l'état de la partie range sous son identifiant.
 *
 * Une seule liste pour tous les chemins de retour : un Joker camembert armé restait au
 * nom de l'ancien socket, et la bonne réponse donnée après une coupure ne rapportait
 * pas son camembert.
 */
export function transferSeatReferences(state: GameState, previousId: string, nextId: string): void {
  if (previousId === nextId) return;
  transferFirstPlayerRoll(state, previousId, nextId);
  // Le lecteur de la carte revenu à temps la retrouve sous sa nouvelle connexion.
  if (state.readerId === previousId) state.readerId = nextId;
  if (state.winnerId === previousId) state.winnerId = nextId;
  if (state.predictions) {
    // Un doublon fusionné a pu parier des deux côtés : une carte, un pari.
    const alreadyBet = state.predictions.bets.some(bet => bet.playerId === nextId);
    state.predictions.bets = state.predictions.bets
      .filter(bet => !(alreadyBet && bet.playerId === previousId))
      .map(bet => (bet.playerId === previousId ? { ...bet, playerId: nextId } : bet));
  }
  state.formerReaderIds = state.formerReaderIds?.map(id => (id === previousId ? nextId : id));
  if (state.finale) {
    if (state.finale.triggeredBy === previousId) state.finale.triggeredBy = nextId;
    if (state.finale.winnerId === previousId) state.finale.winnerId = nextId;
    for (const entry of state.finale.entries) if (entry.playerId === previousId) entry.playerId = nextId;
  }
  const undo = state.answerUndo;
  if (undo?.readerId === previousId) undo.readerId = nextId;
  for (const holder of [state.activeQuestionBonus, state.lastAnswerResult, undo, undo?.activeQuestionBonus]) {
    if (holder?.playerId === previousId) holder.playerId = nextId;
  }
  for (const bonus of [state.activeQuestionBonus, undo?.activeQuestionBonus]) {
    if (bonus?.helperId === previousId) bonus.helperId = nextId;
  }
}

/**
 * Fusionne un doublon dans le siège qu'il aurait dû retrouver : l'appareil du
 * doublon reprend le siège d'origine — camemberts, pion, score, statistiques —
 * et le doublon disparaît de la table.
 *
 * C'est bien le siège d'origine qu'on garde, pas le nouveau : c'est lui qui
 * porte la partie déjà jouée. Le doublon n'apporte que son socket.
 *
 * Renvoie l'identifiant que portait le siège avant la fusion (utile à l'appelant
 * pour ses propres registres), ou `null` si la fusion n'a pas lieu d'être.
 */
export function mergeSeatInto(
  state: GameState,
  /** Le doublon connecté, dont on ne garde que l'appareil. */
  sourceId: string,
  /** Le siège déconnecté à rendre à la vie. */
  targetId: string,
): { seat: Player; previousSeatId: string } | null {
  if (!sourceId || !targetId || sourceId === targetId) return null;

  const source = state.players.find(player => player.id === sourceId);
  const seat = state.players.find(player => player.id === targetId);
  if (!source || !seat || seat.isConnected) return null;

  // Le lancer d'ouverture ne doit pas se retrouver compté deux fois : si le siège
  // d'origine a déjà lancé, c'est son lancer qui fait foi et celui du doublon
  // s'efface. Sinon le lancer du doublon reste attaché à son socket, donc au
  // siège fusionné, et vaut pour la personne — elle n'a pas à relancer.
  const seatAlreadyRolled = state.firstPlayerDraw?.rolls.some(roll => roll.playerId === targetId) ?? false;
  if (seatAlreadyRolled) purgeFirstPlayerRoll(state, sourceId);

  // Le retrait précède la réaffectation de l'identifiant : sinon les deux joueurs
  // porteraient un instant le même id et la recherche tomberait sur le mauvais.
  if (!removePlayerFromGame(state, sourceId)) return null;

  seat.id = sourceId;
  seat.isConnected = true;
  transferSeatReferences(state, targetId, sourceId);

  return { seat, previousSeatId: targetId };
}
