export type CategoryId = 
  | 'histoire'
  | 'geographie'
  | 'cinema'
  | 'sciences'
  | 'art'
  | 'sports'
  | 'popculture'
  | 'gastronomie';

export type DifficultyLevel = 'enfant' | 'ado' | 'adulte';

/**
 * Format d'une carte.
 * - `mcq` (défaut, implicite si absent) : quatre propositions, un index correct.
 * - `boolean` : deux propositions « Vrai » / « Faux ».
 * - `open` : aucune proposition ; la réponse (`answer`) est révélée puis jugée à
 *   voix haute. Le joueur qui répond soumet 0 (réussi) ou -1 (raté), si bien que
 *   l'évaluation serveur (`optionIndex === correctAnswerIndex`, avec un index
 *   correct fixé à 0) reste identique aux autres formats.
 */
export type QuestionFormat = 'mcq' | 'boolean' | 'open';

/**
 * Bonus conservables, gagnés sur les cases Surprise (boîte mystère).
 * - `fifty_fifty` : élimine deux mauvaises réponses (QCM uniquement).
 * - `camembert_joker` : une bonne réponse rapporte un camembert de la catégorie
 *   de la case, même hors d'une case camembert.
 * - `big_leap` : double le dé qui vient de tomber, et rouvre le choix de la
 *   destination. C'est le seul qui s'utilise **sur le plateau** et non sur la
 *   carte : les deux autres jouent sur ce qu'on répond, celui-ci sur là où l'on
 *   va — typiquement, atteindre la case camembert qu'on vise depuis trois tours.
 */
export type BonusType = 'fifty_fifty' | 'camembert_joker' | 'big_leap' | 'other_card' | 'help_friend';

export type PlayerBonuses = Partial<Record<BonusType, number>>;

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  color: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  iconName: string;
  description: string;
}

export interface Question {
  id: string;
  categoryId: CategoryId;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation?: string;
  difficulty: DifficultyLevel;
  themePack?: string;
  /** Absent = `mcq`, pour que les cartes historiques restent inchangées. */
  format?: QuestionFormat;
  /**
   * Réponse canonique des cartes `open`, révélée au moment du jugement. Comme la
   * solution des autres formats, elle est retirée de l'état public envoyé aux
   * joueurs qui ne doivent pas la voir.
   */
  answer?: string;
}

export interface AvatarOption {
  id: string;
  name: string;
  emoji: string;
  iconName: string;
  bgGradient: string;
}

export interface Player {
  id: string;
  name: string;
  avatarId: string;
  color: string;
  difficulty: DifficultyLevel;
  wedges: CategoryId[]; // Collected pie wedges
  currentTileId: number;
  /** Les villes où ce joueur a gagné son emblème : chacune ne rapporte qu'une fois (ADR 0019). */
  wonCities?: number[];
  isHost: boolean;
  isReady: boolean;
  score: number;
  correctAnswersCount: number;
  /** Bilan des pronostics de la partie : une mention à la fin, jamais des points. */
  predictionTally?: { right: number; total: number };
  /** Pronostics justes d'affilée, et tours de roue gagnés ainsi, pas encore joués (ADR 0016). */
  predictionStreak?: number;
  wheelSpins?: number;
  totalAnswersCount: number;
  isConnected: boolean;
  /**
   * Instant de la dernière coupure, tant que la place attend son retour. Le
   * serveur s'en sert pour laisser quelques secondes à un rechargement de page
   * avant de confier le rôle de lecteur à un autre, ou de passer le tour.
   */
  disconnectedAt?: number | null;
  /** Bonus gagnés et conservés jusqu'à ce que le joueur décide de les utiliser. */
  bonuses?: PlayerBonuses;
}

export type BoardType = 'cities' | 'wheel' | 'snake' | 'star';

export type TileType = 'category' | 'camembert' | 'reroll' | 'hub' | 'surprise' | 'city';

export interface BoardTile {
  id: number;
  type: TileType;
  categoryId?: CategoryId;
  label: string;
  x: number; // percentage 0-100 or relative SVG coordinate
  y: number;
  nextTileIds: number[];
  isCamembert?: boolean;
}

export interface BoardConfig {
  id: BoardType;
  name: string;
  description: string;
  tiles: BoardTile[];
  suggestedDuration: string;
  /** How the board is drawn: a radial wheel, a serpentine track, or the painted six cities. */
  layout?: 'radial' | 'grid' | 'cities';
}

/** L'objet que chacun remplit : le « ? » d'or, ou le camembert d'origine. */
export type PawnStyle = 'question' | 'camembert';

export interface GameSettings {
  roomCode: string;
  boardType: BoardType;
  selectedCategories: CategoryId[];
  timerSeconds: number; // 30, 60, 90, or 0 (no timer)
  wedgesToWin: number; // default 6
  /** @deprecated Ancien filtre à thème unique, encore lu en secours. */
  customThemePackName?: string;
  /** Thèmes IA actifs pendant la partie : leurs cartes sortent régulièrement. */
  customThemePackNames?: string[];
  isLocalMode?: boolean; // pass & play on single device
  /**
   * Un écran sans joueur, posé au milieu de la table, organise la partie et montre
   * le plateau ; chacun joue sur son téléphone (`src/server/tableScreen.ts`). Fixé
   * à la création du salon.
   */
  isTabletMode?: boolean;
  isReaderMode?: boolean; // Card Reader Mode: another player reads the card out loud
  enableLiveCamera?: boolean; // Live camera & mic spotlight during question turn
  /** Variante facultative : les cases Surprise donnent des bonus à conserver. */
  enableBonuses?: boolean;
  /** Le pion de toute la table, choisi par l'organisateur. */
  pawnStyle?: PawnStyle;
}

export interface ActiveQuestionBonus {
  type: BonusType;
  playerId: string;
  hiddenOptionIndexes: number[];
  /** « L'aide d'un ami » : qui conseille, et l'option qu'il propose (ADR 0020). */
  helperId?: string;
  advice?: number | null;
}

export type GamePhase =
  | 'lobby'
  | 'first_player_roll'
  | 'rolling'
  | 'moving'
  /** Arrivé dans une ville : le joueur choisit la catégorie de sa question. */
  | 'city'
  | 'question'
  | 'evaluating'
  | 'turn_end'
  | 'finale'
  | 'game_over';

/** Le lancer unique d'un joueur dans le tirage qui désigne le premier à jouer. */
export interface FirstPlayerRoll {
  playerId: string;
  value: number;
  /**
   * Temps de réaction depuis l'ouverture du tirage. Il départage les égalités
   * en ligne, où tout le monde lance en même temps. En pass & play, où l'on se
   * passe l'appareil, il ne mesure rien d'utile : il n'y est ni affiché ni
   * utilisé.
   */
  elapsedMs: number;
  /** Tirage au sort, qui départage les égalités en pass & play. */
  tieBreaker: number;
  /** Ordre d'arrivée au serveur, dernier recours de départage. */
  order: number;
}

/**
 * Tirage au sort d'ouverture : chaque joueur lance le dé une seule fois et le
 * plus haut ouvre la partie. Les égalités se départagent à la vitesse en ligne,
 * au hasard en pass & play.
 */
export interface FirstPlayerDraw {
  /** Ouverture du tirage : origine des temps de réaction. */
  startedAt: number;
  rolls: FirstPlayerRoll[];
  /** Renseigné une fois le tirage tranché. */
  winnerId: string | null;
}

/** Une place dans la Dernière Manche. */
export interface FinaleEntry {
  playerId: string;
  /** Vies restantes ; à zéro, on encourage les autres. */
  lives: number;
  /** Vies au départ : quatre pour qui a lancé la finale, trois pour les autres. */
  maxLives: number;
  /** Départ de son chrono. `null` : l'appareil doit encore passer dans ses mains. */
  startedAt: number | null;
  /** Sa question, à son niveau. Ne quitte le serveur que pour son appareil, puis au verdict. */
  question?: Question | null;
  /** La réponse touchée ; elle compte à la fin du temps même sans « Valider ». */
  choice?: number | null;
  hasAnswered: boolean;
  /** Verdict de la question en cours, au moment de la révélation. */
  isCorrect?: boolean | null;
  /** Hors course, mais repêché : tous les derniers étaient tombés ensemble. */
  isSaved?: boolean;
}

/** La Dernière Manche (ADR 0019) : toute la famille répond en même temps. */
export interface Finale {
  step: 'intro' | 'question' | 'reveal';
  triggeredBy: string;
  round: number;
  categoryId: CategoryId;
  entries: FinaleEntry[];
  /** Secondes laissées à chacun. */
  seconds: number;
  revealedAt?: number | null;
  /** Connu dès la dernière révélation, annoncé à l'écran suivant. */
  winnerId?: string | null;
}

export interface GameState {
  /**
   * Les six catégories du plateau, figées au lancement de la partie.
   *
   * Le plateau se dérive d'elles, sur le serveur comme sur chaque écran. Elles
   * vivent dans l'état de la partie et non dans les réglages, parce qu'un réglage
   * se modifie encore dans le salon : une partie en cours ne doit pas voir ses
   * cases changer de couleur sous elle. Absentes, on retombe sur les six par
   * défaut (`resolveBoardCategories`).
   */
  boardCategories?: CategoryId[];
  roomCode: string;
  phase: GamePhase;
  /**
   * Vrai dans la seule vue envoyée à la tablette du mode tablette. Posé par le
   * serveur à chaque envoi (`gameStateView.ts`), jamais rangé dans la partie : un
   * écran qui le déduirait de son identifiant se tromperait le temps d'une
   * reconnexion, où le téléphone d'un joueur n'est encore dans aucune liste.
   */
  isTableScreen?: boolean;
  /**
   * Mode tablette : l'écran du milieu est-il connecté ? Posé lui aussi à l'envoi.
   * Les téléphones s'en servent pour savoir si la question se lit ailleurs que
   * chez eux (`isQuestionOffPhones`).
   */
  isTableScreenOnline?: boolean;
  /**
   * Le lecteur de la carte en cours, fixé quand elle est tirée (`turnRoles.ts`).
   * Absent hors d'une carte : le rôle se déduit alors de l'ordre de la table.
   */
  readerId?: string | null;
  /** Ceux qui ont lu cette carte puis perdu le rôle : ils ont vu la solution. */
  formerReaderIds?: string[];
  settings: GameSettings;
  players: Player[];
  activePlayerIndex: number;
  diceValue: number | null;
  /**
   * La poussée qui a lancé le dé, telle que le serveur l'a retenue : puissance
   * et angle du geste, plus la graine du hasard. Tous les écrans en déduisent le
   * même parcours sur le plateau — sans elle, chacun inventerait le sien.
   */
  diceThrow: { power: number; angle: number; seed: number } | null;
  possibleMoves: number[]; // tile IDs player can move to after roll
  selectedTileId: number | null;
  /** La catégorie choisie en entrant dans une ville, pour la carte en cours. */
  cityCategory?: CategoryId | null;
  /** Le thème de chaque ville, fixé pour toute la table par le premier qui y gagne (ADR 0019). */
  cityThemes?: Record<number, CategoryId>;
  finale?: Finale | null;
  currentQuestion: Question | null;
  questionStartTime: number | null;
  lastAnswerResult: {
    playerId: string;
    isCorrect: boolean;
    selectedOption: number;
    earnedWedge: CategoryId | null;
    /** Le lecteur est revenu sur son verdict (`verdictRevision.ts`). */
    isRevised?: boolean;
  } | null;
  /**
   * De quoi rejouer le dernier verdict si le lecteur le corrige. Ne quitte jamais le
   * serveur, ni la mémoire : il ne vaut que quelques secondes.
   */
  answerUndo?: {
    playerId: string;
    readerId: string | null;
    isCorrect: boolean;
    question: Question;
    activeQuestionBonus: ActiveQuestionBonus | null;
    before: Pick<Player, 'wedges' | 'wonCities' | 'score' | 'totalAnswersCount' | 'correctAnswersCount'>;
    cityCategory: CategoryId | null;
    cityThemes: Record<number, CategoryId>;
    /** Fin du délai, posée quand la carte se referme. */
    closesAt: number | null;
  } | null;
  /**
   * La réponse touchée, pas encore validée : c'est elle qui compte si le temps s'écoule.
   * Seul le joueur qui l'a touchée la reçoit, pour la retrouver s'il recharge sa page
   * (`gameStateView.ts`). `isFromPlayer` : touchée par lui, et non notée par le lecteur. Elle nomme sa carte, donc ne déborde pas sur la suivante.
   */
  pendingAnswer?: { questionId: string; optionIndex: number; isFromPlayer?: boolean } | null;
  /**
   * Les pronostics de ceux qui regardent (`predictions.ts`). `willKnow` manque dans la vue
   * des autres tant que la réponse n'est pas donnée.
   */
  predictions?: {
    questionId: string;
    /** `before` : la série d'avant le verdict, pour qu'une correction la rende. Reste au serveur. */
    bets: { playerId: string; willKnow?: boolean; before?: Pick<Player, 'predictionStreak' | 'wheelSpins'> }[];
  } | null;
  /** Le tour de roue des pronostics en cours, avant le dé : quartier, lot et instant du lancer. */
  predictionWheel?: { slot: number; startedAt: number; awarded: BonusType | null } | null;
  /** L'heure du serveur à l'envoi, pour que chaque appareil s'y cale (`serverClock.ts`). */
  serverNow?: number;
  /** Vue du seul lecteur : le verdict qu'il peut encore corriger. */
  verdictRevision?: { playerName: string; isCorrect: boolean; remainingMs: number | null };
  winnerId: string | null;
  /** Tirage d'ouverture, absent tant que la partie n'a pas été lancée. */
  firstPlayerDraw?: FirstPlayerDraw | null;
  questionsPool: Question[];
  usedQuestionIds: string[];
  /**
   * Cartes vues par les appareils de la table lors de parties précédentes, à
   * servir en dernier (`src/server/seenQuestions.ts`). Réservé au serveur.
   */
  seenQuestionIds?: string[];
  customPacks?: { name: string; questions: Question[] }[];
  lastTurnEventMessage?: string | null;
  /** Bonus gagné en arrivant sur la case de ce tour, affiché avec la question. */
  /** Résultat de la roue surprise : le bonus gagné, ou `null` si case vide. */
  bonusAwardedThisTurn?: BonusType | null;
  /**
   * Vrai quand le joueur a atterri sur une case Surprise ce tour-ci : la roue
   * doit alors tourner, même si elle finit sur une case vide (le résultat est
   * dans `bonusAwardedThisTurn`, `null` valant « rien gagné »).
   */
  surpriseSpinThisTurn?: boolean;
  /**
   * Nombre de cases ouvertes par le Grand saut à ce tour, ou `null`/absent s'il
   * n'a pas été utilisé. C'est le double du dé, et c'est aussi ce que le plateau
   * annonce : le dé garde sa face, seul le nombre de pas change.
   *
   * État serveur, et non local : le bonus s'utilise en phase `moving`, que tous
   * les écrans regardent, et le choix des destinations doit être le même partout.
   */
  bigLeapThisTurn?: number | null;
  /**
   * La roue surprise du tour, telle que tous les écrans doivent la voir tourner.
   *
   * Le quartier d'arrivée et l'instant du lancer sont retenus par le serveur,
   * exactement comme la poussée du dé : sans cela chaque client tirait son propre
   * quartier au hasard, et la roue ne s'arrêtait pas au même endroit d'un écran à
   * l'autre. `startedAt` à `null` veut dire qu'elle attend son lancement.
   */
  surpriseWheel?: { slot: number; startedAt: number | null } | null;
  /** Effet déjà appliqué à la question en cours. */
  activeQuestionBonus?: ActiveQuestionBonus | null;
  /**
   * Résumé de la carte qui vient d'être jouée, conservé jusqu'à ce que la
   * suivante soit tirée.
   *
   * Le « Le saviez-vous ? » n'existait que dans le modal de question : dès que
   * quelqu'un passait au joueur suivant, il disparaissait de tous les écrans à la
   * fois. À trois joueurs, celui qui n'avait ni répondu ni lu n'avait pas le temps
   * de le lire. Le rappel n'expose que des données d'une carte déjà tranchée : il
   * ne divulgue donc rien.
   */
  lastQuestionRecap?: {
    categoryId: CategoryId;
    question: string;
    answer: string;
    explanation?: string;
    /** Qui répondait, pour situer le rappel dans le tour de table. */
    playerName: string;
    isCorrect: boolean;
  } | null;
  /** Partie mise en pause par l'organisateur : le salon est gardé plus longtemps. */
  isPaused?: boolean;
  /** Instant de la mise en pause, qui sert à décaler le minuteur à la reprise. */
  pausedAt?: number | null;
}

/**
 * Une demande d'entrée soumise à l'organisateur (`src/server/seatRequests.ts`) :
 * quelqu'un qui reprend une place au prénom, ou qui arrive en cours de partie.
 */
export interface SeatRequestView {
  id: string;
  kind: 'reclaim' | 'join';
  name: string;
  avatarId: string;
  color: string;
  /** Camemberts du siège repris, pour que l'organisateur sache ce qu'il rend. */
  wedgeCount: number;
}

export interface EmojiReaction {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
  timestamp: number;
}

export interface GameLog {
  id: string;
  text: string;
  type: 'info' | 'success' | 'warning' | 'turn';
  timestamp: number;
}
