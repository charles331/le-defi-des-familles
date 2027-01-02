import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { io as connect, Socket as ClientSocket } from 'socket.io-client';
import { reviveStoredRoom } from '../roomStore';
import { GameSocketServer, Room, attachGameSocketServer } from '../src/server/gameSocketServer';
import { sanitizeSettings } from '../src/server/inputValidation';
import { isQuestionOffPhones } from '../src/server/tableScreen';
import type { Question } from '../src/types';

/**
 * Le mode tablette, éprouvé par de vrais clients : une tablette qui organise sans
 * jouer, et des téléphones qui jouent. Ce qui compte se passe entre les écrans —
 * qui peut agir, et qui reçoit la solution.
 */

let server: GameSocketServer;
let url = '';
const rooms = new Map<string, Room>();
const clients: ClientSocket[] = [];

before(async () => {
  const httpServer = createServer();
  server = attachGameSocketServer(httpServer, {
    rooms,
    persist: () => {},
    limits: { maxRoomsPerAddress: 1000, maxCodeFailuresPerAddress: 1000, maxConnectionsPerAddress: 1000 },
  });
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
});

after(async () => {
  for (const socket of clients) socket.disconnect();
  await server.close();
});

/** Un appareil, avec le dernier état que le serveur lui a envoyé. */
async function device() {
  const socket = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  clients.push(socket);
  const seen: { socket: ClientSocket; state: any; error?: string } = { socket, state: null };
  socket.on('game-state-update', state => { seen.state = state; });
  socket.on('room-joined', data => { seen.state = data.gameState; });
  socket.on('room-created', data => { seen.state = data.gameState; });
  socket.on('error-msg', message => { seen.error = message; });
  await new Promise<void>(resolve => socket.once('connect', () => resolve()));
  return seen;
}

function next<T = any>(socket: ClientSocket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`« ${event} » jamais reçu`)), 1500);
    socket.once(event, payload => { clearTimeout(timer); resolve(payload); });
  });
}

async function until(check: () => unknown, label: string) {
  for (let i = 0; i < 100; i += 1) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  assert.fail(label);
}

const settle = () => new Promise(resolve => setTimeout(resolve, 120));

async function table(names: string[], settings: Record<string, unknown> = {}) {
  const tablet = await device();
  const created = next(tablet.socket, 'room-created');
  tablet.socket.emit('create-room', { player: {}, settings: { isTabletMode: true, timerSeconds: 0, ...settings } });
  const { roomCode, sessionToken, player } = await created;
  const phones = [];
  for (const name of names) {
    const phone = await device();
    const joined = next(phone.socket, 'room-joined');
    phone.socket.emit('join-room', { roomCode, player: { name } });
    await joined;
    phone.socket.emit('toggle-ready', { roomCode });
    phones.push(phone);
  }
  await until(() => tablet.state.players.length === names.length
    && tablet.state.players.every((p: any) => p.isReady), 'tous prêts');
  return { tablet, phones, roomCode, room: rooms.get(roomCode)!, sessionToken, tabletId: player.id };
}

async function startedTable(names: string[], settings: Record<string, unknown> = {}) {
  const ctx = await table(names, settings);
  ctx.tablet.socket.emit('start-game', { roomCode: ctx.roomCode });
  if (names.length > 1) {
    await until(() => ctx.tablet.state.phase === 'first_player_roll', 'tirage');
    for (const phone of ctx.phones) phone.socket.emit('roll-first-player', { roomCode: ctx.roomCode });
  }
  await until(() => ctx.tablet.state.phase === 'rolling', 'premier tour');
  const active = () => ctx.phones.find(p => p.socket.id === ctx.room.gameState.players[ctx.room.gameState.activePlayerIndex].id)!;
  return { ...ctx, active };
}

/** Pose le pion devant une question, sans dépendre des cases Relancer ou Surprise. */
async function reachQuestion(ctx: Awaited<ReturnType<typeof startedTable>>) {
  for (let i = 0; i < 40 && ctx.room.gameState.phase !== 'question'; i += 1) {
    ctx.active().socket.emit('roll-dice', { roomCode: ctx.roomCode });
    await until(() => ctx.room.gameState.phase === 'moving', 'dé lancé');
    ctx.active().socket.emit('move-player', {
      roomCode: ctx.roomCode,
      destinationTileId: ctx.room.gameState.possibleMoves[0],
    });
    await until(() => ctx.room.gameState.phase !== 'moving', 'pion posé');
    if (ctx.room.gameState.phase === 'city') {
      ctx.active().socket.emit('choose-city-category', { roomCode: ctx.roomCode, categoryId: 'histoire' });
      await until(() => ctx.room.gameState.phase === 'question', 'catégorie choisie');
    }
    await settle();
  }
  assert.equal(ctx.room.gameState.phase, 'question');
}

test('la tablette organise le salon sans y occuper de place de joueur', async () => {
  const { tablet, phones } = await table(['Léa', 'Tom']);
  assert.deepEqual(tablet.state.players.map((p: any) => p.name), ['Léa', 'Tom']);
  assert.ok(tablet.state.players.every((p: any) => !p.isHost));
  assert.notEqual(tablet.state.players[0].color, tablet.state.players[1].color, 'deux pions distincts');
  assert.equal(tablet.state.isTableScreen, true);
  assert.equal(phones[0].state.isTableScreen, undefined, 'un téléphone n’est jamais l’écran de table');
});

test('une tablette sans aucun joueur ne lance rien', async () => {
  const { tablet, roomCode, room } = await table([]);
  tablet.socket.emit('start-game', { roomCode });
  await until(() => tablet.error, 'refus attendu');
  assert.equal(room.gameState.phase, 'lobby');
});

test('la tablette ne joue pour personne, même devant un joueur seul', async () => {
  const ctx = await startedTable(['Léa'], { enableBonuses: false });
  ctx.tablet.socket.emit('roll-dice', { roomCode: ctx.roomCode });
  await settle();
  assert.equal(ctx.room.gameState.phase, 'rolling', 'le dé ne part que du téléphone');

  await reachQuestion(ctx);
  ctx.tablet.socket.emit('submit-answer', { roomCode: ctx.roomCode, optionIndex: 0 });
  ctx.tablet.socket.emit('next-turn', { roomCode: ctx.roomCode });
  await settle();
  assert.equal(ctx.room.gameState.phase, 'question', 'la réponse ne vient que du téléphone');
});

test('la solution n’arrive sur la tablette qu’une fois la réponse donnée', async () => {
  for (const isReaderMode of [true, false]) {
    const ctx = await startedTable(['Léa', 'Tom'], { isReaderMode, enableBonuses: false });
    await reachQuestion(ctx);
    // Un QCM connu : le tirage peut servir une carte ouverte, que seul le lecteur juge.
    ctx.room.gameState.currentQuestion = {
      id: 'q', categoryId: 'histoire', difficulty: 'adulte', question: 'Laquelle ?',
      options: ['a', 'b', 'c', 'd'], correctAnswerIndex: 2, explanation: 'Parce que c.',
    } as Question;
    server.emitGameState(ctx.room);
    await until(() => ctx.tablet.state.currentQuestion?.id === 'q', 'carte reçue');

    const card = ctx.tablet.state.currentQuestion;
    assert.equal(card.question, 'Laquelle ?');
    assert.equal(card.options.length, 4);
    for (const secret of ['correctAnswerIndex', 'explanation', 'answer']) {
      assert.ok(!(secret in card), `« ${secret} » ne doit pas partir vers la tablette`);
    }

    ctx.active().socket.emit('submit-answer', { roomCode: ctx.roomCode, optionIndex: 1 });
    await until(() => ctx.tablet.state.phase === 'evaluating', 'réponse jugée');
    assert.equal(ctx.tablet.state.currentQuestion.correctAnswerIndex, 2);
  }
});

test('à la fin du temps, le choix touché compte même si le lecteur sonne le premier', async () => {
  const ctx = await startedTable(['Léa', 'Tom'], { isReaderMode: true, enableBonuses: false, timerSeconds: 60 });
  const deal = async (id: string) => {
    ctx.room.gameState.currentQuestion = {
      id, categoryId: 'histoire', difficulty: 'adulte', question: 'Laquelle ?',
      options: ['a', 'b', 'c', 'd'], correctAnswerIndex: 2, explanation: 'Parce que c.',
    } as Question;
    server.emitGameState(ctx.room);
    await until(() => ctx.tablet.state.currentQuestion?.id === id, 'carte reçue');
  };
  await reachQuestion(ctx);
  await deal('q1');
  const player = ctx.active();
  const reader = ctx.phones.find(phone => phone !== player)!;

  player.socket.emit('select-answer', { roomCode: ctx.roomCode, optionIndex: 2 });
  await settle();
  server.emitGameState(ctx.room);
  await settle();
  for (const screen of [ctx.tablet, reader]) {
    assert.ok(!('pendingAnswer' in screen.state), 'le choix en cours ne se voit de personne d’autre');
  }
  assert.equal(player.state.pendingAnswer.optionIndex, 2, 'le joueur le retrouve s’il recharge sa page');
  // Le lecteur touche une autre réponse puis l'annule : celle du joueur reste.
  reader.socket.emit('select-answer', { roomCode: ctx.roomCode, optionIndex: 1 });
  reader.socket.emit('select-answer', { roomCode: ctx.roomCode, optionIndex: -1 });
  // Et personne ne passe une carte sans verdict.
  player.socket.emit('next-turn', { roomCode: ctx.roomCode });
  await settle();
  assert.equal(ctx.room.gameState.phase, 'question');
  reader.socket.emit('submit-answer', { roomCode: ctx.roomCode, optionIndex: -1 });
  await until(() => ctx.tablet.state.phase === 'evaluating', 'temps écoulé');
  assert.equal(ctx.tablet.state.lastAnswerResult.isCorrect, true);

  // Un choix d'une autre carte, annulé, ou touché après l'échéance ne compte pas.
  const { answerAtTimeout } = await import('../src/server/answerRules');
  assert.equal(answerAtTimeout({ id: 'q2' }, { questionId: 'q1', optionIndex: 2 }), -1);
  assert.equal(answerAtTimeout({ id: 'q1' }, { questionId: 'q1', optionIndex: 2 }, [2]), -1);
  assert.equal(answerAtTimeout({ id: 'q1', format: 'open' }, { questionId: 'q1', optionIndex: 0 }), -1);
});

test('les spectateurs parient une seule fois, et la table ne voit que leur nom', async () => {
  const ctx = await startedTable(['Léa', 'Tom', 'Zoé'], { isReaderMode: true, enableBonuses: false });
  await reachQuestion(ctx);
  const player = ctx.active();
  const reader = ctx.phones.find(phone => phone.socket.id === ctx.room.gameState.readerId)!;
  const watcher = ctx.phones.find(phone => phone !== player && phone !== reader)!;
  const bet = (from: { socket: ClientSocket }, willKnow: unknown) => from.socket.emit('predict', { roomCode: ctx.roomCode, willKnow });

  for (const forbidden of [player, reader, ctx.tablet]) bet(forbidden, true);
  bet(watcher, 'oui');
  await settle();
  assert.equal(ctx.room.gameState.predictions ?? null, null);

  bet(watcher, true);
  await until(() => watcher.state.predictions?.bets[0]?.willKnow === true, 'pari posé');
  // Au-delà du délai entre deux paris : c'est bien la règle qui refuse, pas le débit.
  await new Promise(resolve => setTimeout(resolve, 300));
  bet(watcher, false);
  await settle();
  assert.equal(ctx.room.gameState.predictions?.bets[0]?.willKnow, true, 'un pari posé ne se change plus');
  for (const other of [player, reader, ctx.tablet]) {
    assert.deepEqual(other.state.predictions.bets, [{ playerId: watcher.socket.id }]);
  }
});

test('le chrono attend que le lecteur ait fini de lire', async () => {
  const ctx = await startedTable(['Léa', 'Tom', 'Zoé'], { isReaderMode: true, enableBonuses: false, timerSeconds: 30 });
  await reachQuestion(ctx);
  assert.ok(ctx.room.gameState.questionStartTime! > Date.now() + 10_000, 'départ posé dans l’avenir');
  const reader = ctx.phones.find(phone => phone.socket.id === ctx.room.gameState.readerId)!;
  for (const other of [ctx.tablet, ...ctx.phones.filter(phone => phone !== reader)]) other.socket.emit('finish-reading', { roomCode: ctx.roomCode });
  await settle();
  assert.ok(ctx.room.gameState.questionStartTime! > Date.now() + 10_000, 'personne d’autre ne le lance');
  reader.socket.emit('finish-reading', { roomCode: ctx.roomCode });
  await until(() => ctx.tablet.state.questionStartTime <= Date.now(), 'chrono lancé');
});

test('chacun arrive avec son propre avatar, même sans avoir touché à son profil', async () => {
  const { tablet } = await table(['Léa', 'Tom', 'Zoé']);
  assert.equal(new Set(tablet.state.players.map((p: any) => p.avatarId)).size, 3);
});

test('la tablette rechargée retrouve l’organisation avec son jeton, et lui seul', async () => {
  const { tablet, roomCode, sessionToken, tabletId, room } = await table(['Léa']);
  tablet.socket.disconnect();
  await until(() => room.hostDisconnectedAt !== null, 'coupure vue');

  const intruder = await device();
  const refused = next(intruder.socket, 'reconnect-failed');
  intruder.socket.emit('reconnect-session', { roomCode, playerId: tabletId, sessionToken: 'faux' });
  await refused;

  const back = await device();
  const joined = next(back.socket, 'room-joined');
  back.socket.emit('reconnect-session', { roomCode, playerId: tabletId, sessionToken });
  const data = await joined;
  assert.equal(data.gameState.isTableScreen, true);
  assert.ok(data.generationToken, 'elle reste l’organisatrice');
  assert.equal(room.hostSocketId, back.socket.id);
  assert.deepEqual(room.gameState.players.map(p => p.name), ['Léa'], 'aucun joueur n’apparaît');
});

test('le mode ne se change pas après coup, et exclut le mode local', async () => {
  const { tablet, roomCode, room } = await table(['Léa']);
  tablet.socket.emit('update-settings', { roomCode, settings: { isTabletMode: false, isLocalMode: true, wedgesToWin: 4 } });
  await until(() => room.settings.wedgesToWin === 4, 'réglage pris');
  assert.equal(room.settings.isTabletMode, true);
  assert.equal(room.settings.isLocalMode, false);

  const host = await device();
  const created = next(host.socket, 'room-created');
  host.socket.emit('create-room', { player: { name: 'Charles' }, settings: {} });
  const other = rooms.get((await created).roomCode)!;
  host.socket.emit('update-settings', { roomCode: other.code, settings: { isTabletMode: true, wedgesToWin: 4 } });
  await until(() => other.settings.wedgesToWin === 4, 'réglage pris');
  assert.ok(!other.settings.isTabletMode, 'un organisateur assis reste un joueur');

  const local = await device();
  const localCreated = next(local.socket, 'room-created');
  local.socket.emit('create-room', { player: { name: 'Mamie' }, settings: { isLocalMode: true } });
  const localRoom = rooms.get((await localCreated).roomCode)!;
  local.socket.emit('update-settings', { roomCode: localRoom.code, settings: { isTabletMode: true, wedgesToWin: 4 } });
  await until(() => localRoom.settings.wedgesToWin === 4, 'réglage pris');
  assert.equal(localRoom.settings.isLocalMode, true, 'le mode local n’est pas coupé au passage');

  assert.equal(sanitizeSettings({ isTabletMode: true, isLocalMode: true }).isLocalMode, false);
});

test('la table désertée par ses joueurs revient au salon au lieu de planter', async () => {
  const byLeaving = await startedTable(['Léa']);
  byLeaving.phones[0].socket.emit('leave-room', { roomCode: byLeaving.roomCode });
  await until(() => byLeaving.tablet.state.phase === 'lobby', 'retour au salon');
  assert.equal(byLeaving.tablet.state.players.length, 0);

  const byRemoval = await startedTable(['Tom']);
  byRemoval.tablet.socket.emit('remove-player', { roomCode: byRemoval.roomCode, playerId: byRemoval.phones[0].socket.id });
  await until(() => byRemoval.tablet.state.phase === 'lobby', 'retour au salon');
});

test('le mode survit à une sauvegarde relue du disque', async () => {
  const { room, sessionToken, tabletId } = await table(['Léa']);
  const stored = JSON.parse(JSON.stringify({
    ...room,
    sockets: undefined,
    reconnectTokens: Object.fromEntries(room.reconnectTokens),
    gameState: { ...room.gameState, questionsPool: undefined },
  }));
  const revived = reviveStoredRoom(stored, [], values => values, Date.now());
  assert.ok(revived && revived !== 'expired');
  assert.equal(revived.settings.isTabletMode, true);
  assert.equal(revived.hostSocketId, tabletId);
  assert.equal(revived.reconnectTokens.get(tabletId), sessionToken);
});

test('la question quitte les téléphones, sauf s’il ne reste personne pour la donner', async () => {
  const ctx = await startedTable(['Léa', 'Tom'], { isReaderMode: true, enableBonuses: false });
  await reachQuestion(ctx);
  await until(() => ctx.active().state.phase === 'question', 'carte reçue');
  assert.equal(ctx.active().state.isTableScreenOnline, true);
  assert.equal(isQuestionOffPhones(ctx.active().state), true);

  ctx.tablet.socket.disconnect();
  await until(() => ctx.active().state.isTableScreenOnline === false, 'tablette perdue');
  assert.equal(isQuestionOffPhones(ctx.active().state), true, 'le lecteur la lit encore');

  const alone = { ...ctx.active().state, settings: { ...ctx.active().state.settings, isReaderMode: false, enableLiveCamera: false } };
  assert.equal(isQuestionOffPhones(alone), false, 'sans tablette ni lecteur, elle revient');
});

test('seul le lecteur corrige le verdict, et toute la table le voit', async () => {
  const ctx = await startedTable(['Léa', 'Tom'], { isReaderMode: true, enableBonuses: false });
  await reachQuestion(ctx);
  const player = ctx.active();
  const reader = ctx.phones.find(phone => phone !== player)!;
  player.socket.emit('submit-answer', { roomCode: ctx.roomCode, optionIndex: -1 });
  await until(() => ctx.room.gameState.phase === 'evaluating', 'verdict');

  for (const cheat of [player, ctx.tablet]) cheat.socket.emit('revise-verdict', { roomCode: ctx.roomCode, isCorrect: true });
  reader.socket.emit('revise-verdict', { roomCode: ctx.roomCode, isCorrect: 'oui' });
  await settle();
  assert.equal(ctx.room.gameState.lastAnswerResult?.isCorrect, false);

  player.socket.emit('next-turn', { roomCode: ctx.roomCode });
  await until(() => reader.state.phase === 'rolling' && reader.state.verdictRevision, 'recours offert après la carte');
  reader.socket.emit('revise-verdict', { roomCode: ctx.roomCode, isCorrect: true });
  await until(() => ctx.tablet.state.lastAnswerResult?.isRevised, 'verdict corrigé sur la tablette');
  assert.equal(ctx.active(), player, 'le tour est revenu');

  player.socket.emit('next-turn', { roomCode: ctx.roomCode });
  await until(() => ctx.room.gameState.phase === 'rolling', 'suite');
  ctx.active().socket.emit('roll-dice', { roomCode: ctx.roomCode });
  await until(() => ctx.room.gameState.phase === 'moving', 'dé lancé');
  reader.socket.emit('revise-verdict', { roomCode: ctx.roomCode, isCorrect: false });
  await settle();
  assert.equal(ctx.room.gameState.phase, 'moving', 'le dé relancé clôt le recours');
});

test('en ville, seul le joueur actif choisit, et seulement un emblème qui lui manque', async () => {
  const ctx = await startedTable(['Léa', 'Tom']);
  const player = ctx.active();
  const other = ctx.phones.find(phone => phone !== player)!;
  const state = ctx.room.gameState;
  state.players[state.activePlayerIndex].wedges = ['histoire'];
  player.socket.emit('roll-dice', { roomCode: ctx.roomCode });
  await until(() => state.phase === 'moving', 'dé lancé');
  state.possibleMoves = [31];
  player.socket.emit('move-player', { roomCode: ctx.roomCode, destinationTileId: 31 });
  await until(() => ctx.tablet.state.phase === 'city', 'arrivé en ville');

  other.socket.emit('choose-city-category', { roomCode: ctx.roomCode, categoryId: 'art' });
  ctx.tablet.socket.emit('choose-city-category', { roomCode: ctx.roomCode, categoryId: 'art' });
  for (const categoryId of ['histoire', 'popculture', '__proto__', null, 7]) {
    player.socket.emit('choose-city-category', { roomCode: ctx.roomCode, categoryId });
  }
  await settle();
  assert.equal(state.phase, 'city');
  player.socket.emit('choose-city-category', { roomCode: ctx.roomCode, categoryId: 'art' });
  await until(() => state.phase === 'question', 'carte tirée');
  assert.equal(state.currentQuestion!.categoryId, 'art');
});

test('la Dernière Manche se joue à tous jusqu’au podium, et chaque téléphone ne voit que sa question', async () => {
  const ctx = await startedTable(['Léa', 'Tom']);
  const state = ctx.room.gameState;
  const winner = ctx.active();
  await reachQuestion(ctx);
  state.players.find(player => player.id === winner.socket.id)!.wedges = ['histoire', 'geographie', 'cinema', 'sciences', 'art', 'sports'];
  ctx.active().socket.emit('submit-answer', { roomCode: ctx.roomCode, optionIndex: -1 });
  await until(() => state.phase === 'evaluating', 'verdict');
  ctx.active().socket.emit('next-turn', { roomCode: ctx.roomCode });
  await until(() => ctx.tablet.state.phase === 'finale', 'finale ouverte');

  for (let round = 0; round < 10 && state.phase === 'finale'; round += 1) {
    if (state.finale!.step === 'reveal') state.finale!.revealedAt = 0;
    // Les deux téléphones appuient ensemble : une seule question doit s'ouvrir.
    const asked = state.finale!.round;
    for (const phone of ctx.phones) phone.socket.emit('finale-continue', { roomCode: ctx.roomCode, round: asked });
    await until(() => state.phase === 'game_over' || state.finale!.step === 'question', 'question');
    if (state.phase !== 'finale') break;
    assert.equal(state.finale!.round, asked + 1);
    await settle();
    for (const phone of ctx.phones) {
      const seen = phone.state.finale.entries.filter((entry: any) => entry.question);
      assert.deepEqual(seen.map((entry: any) => entry.playerId), [phone.socket.id]);
      assert.equal(seen[0].question.correctAnswerIndex, undefined);
    }
    assert.ok(ctx.tablet.state.finale.entries.every((entry: any) => !entry.question));
    for (const phone of ctx.phones) {
      const entry = state.finale!.entries.find(candidate => candidate.playerId === phone.socket.id)!;
      const right = entry.question!.correctAnswerIndex;
      phone.socket.emit('finale-answer', {
        roomCode: ctx.roomCode, round: state.finale!.round, playerId: phone.socket.id,
        optionIndex: phone === winner ? right : (right + 1) % 4, isFinal: true,
      });
    }
    await until(() => state.finale!.step === 'reveal', 'verdicts');
  }
  assert.equal(state.phase, 'game_over');
  assert.equal(state.winnerId, winner.socket.id);
});
