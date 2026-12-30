import { GameSettings, GameState, Player } from '../types';
import { cardReaderId, isCardReadAloud } from './turnRoles';

/**
 * Le mode tablette : un écran posé au milieu de la table montre le plateau en
 * permanence, et chacun joue depuis son téléphone.
 *
 * L'appareil qui crée le salon en est l'organisateur, mais il n'occupe aucun
 * siège de joueur : il n'a ni pion, ni tour, ni camembert. Tout le reste du jeu
 * suppose qu'un membre du salon est un joueur ; plutôt que d'ajouter un faux
 * joueur à la table — que chaque règle devrait ensuite penser à sauter —, la
 * tablette reste hors de `gameState.players` et ne vit que dans les registres de
 * connexion du salon.
 */

type TabletSettings = Pick<GameSettings, 'isTabletMode'>;

/** Cette connexion est-elle l'écran posé au milieu de la table ? */
export function isTableScreenSocket(
  settings: TabletSettings,
  socketId: string,
  hostSocketId: string,
): boolean {
  return settings.isTabletMode === true && socketId === hostSocketId;
}

/**
 * La question reste-t-elle hors des téléphones, celui du lecteur excepté ?
 *
 * Devant une tablette, l'énoncé se lit au milieu de la table ou s'écoute : celui
 * qui répond ne le retrouve pas dans sa main, sans quoi il joue seul, les yeux
 * baissés. Demandé en partie par le propriétaire du projet.
 *
 * Encore faut-il que quelqu'un puisse la donner. Tablette éteinte et personne pour
 * lire, la carte revient sur les téléphones : mieux vaut un énoncé en trop qu'un
 * tour bloqué devant quatre lettres.
 */
export function isQuestionOffPhones(
  state: Pick<GameState, 'settings' | 'players' | 'activePlayerIndex' | 'phase' | 'readerId' | 'isTableScreenOnline'>,
): boolean {
  if (state.settings.isTabletMode !== true) return false;
  return state.isTableScreenOnline === true
    || (isCardReadAloud(state.settings) && cardReaderId(state) !== null);
}

/**
 * Le « siège » de la tablette, dans la forme que les registres de connexion
 * attendent. Il ne porte aucune donnée de partie : on peut donc le recréer à
 * chaque reconnexion, y compris après un redémarrage du serveur.
 */
export function createTableSeat(socketId: string): Player {
  return {
    id: socketId,
    name: 'Tablette',
    avatarId: 'robot',
    color: '#F59E0B',
    difficulty: 'adulte',
    wedges: [],
    currentTileId: 0,
    isHost: true,
    isReady: true,
    score: 0,
    correctAnswersCount: 0,
    totalAnswersCount: 0,
    isConnected: true,
  };
}

/**
 * Une partie sans plus aucun joueur n'existait pas avant ce mode : l'organisateur
 * jouait toujours, et son départ fermait le salon. La tablette, elle, reste seule
 * quand le dernier téléphone s'en va ; la table doit alors revenir au salon.
 */
export function isTableDeserted(state: Pick<GameState, 'players' | 'phase'>): boolean {
  return state.players.length === 0 && state.phase !== 'lobby';
}
