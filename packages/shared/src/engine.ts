import { createDeck, getDeckProfile, shuffleCards } from './deck.js';
import { ORGAN_COLOR_LABELS } from './labels.js';
import {
  canPlayOrgan,
  canTransplantOrgans,
  canVaccineTargetOrgan,
  canVirusTargetOrgan,
  getOrganStatus,
  hasPlayerWon,
  validateEpidemicTransfers,
} from './rules.js';
import {
  HAND_SIZE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type ActionLogEntry,
  type Card,
  type ClientGameState,
  type EngineResult,
  type GameState,
  type PlayCardPayload,
  type PlayerState,
} from './types.js';

const MAX_LOG_ENTRIES = 40;

let logCounter = 0;

function makeLog(
  actorId: string | null,
  type: ActionLogEntry['type'],
  message: string
): ActionLogEntry {
  logCounter += 1;
  return {
    id: `log-${Date.now()}-${logCounter}`,
    timestamp: Date.now(),
    actorId,
    type,
    message,
  };
}

function appendLog(log: ActionLogEntry[], entry: ActionLogEntry): ActionLogEntry[] {
  const next = [...log, entry];
  return next.length > MAX_LOG_ENTRIES ? next.slice(next.length - MAX_LOG_ENTRIES) : next;
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      hand: [...p.hand],
      body: p.body.map((s) => ({
        organ: { ...s.organ },
        viruses: s.viruses.map((v) => ({ ...v })),
        vaccines: s.vaccines.map((va) => ({ ...va })),
      })),
    })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    deckProfile: { ...state.deckProfile, therapies: { ...state.deckProfile.therapies } },
    log: [...state.log],
  };
}

export function createGame(
  participants: readonly { id: string; nickname: string }[],
  rng: () => number = Math.random
): GameState {
  if (participants.length < MIN_PLAYERS || participants.length > MAX_PLAYERS) {
    throw new Error(`Gra obsługuje od ${MIN_PLAYERS} do ${MAX_PLAYERS} graczy.`);
  }

  const deckProfile = getDeckProfile(participants.length);
  const drawPile = shuffleCards(createDeck(participants.length), rng);

  const players: PlayerState[] = participants.map((p) => {
    const hand = drawPile.splice(0, HAND_SIZE);
    return {
      id: p.id,
      nickname: p.nickname,
      hand,
      body: [],
      connected: true,
    };
  });

  return {
    phase: 'playing',
    players,
    currentPlayerIndex: 0,
    drawPile,
    discardPile: [],
    winnerId: null,
    turnNumber: 1,
    deckProfile,
    log: [
      makeLog(
        null,
        'game_start',
        `Rozpoczęto partię (${participants.length} graczy, talia ${deckProfile.totalCards} kart). Zaczyna ${players[0].nickname}.`
      ),
    ],
  };
}

/**
 * Draws up to `count` cards from the top of drawPile.
 * If drawPile has fewer than `count` cards and discardPile is non-empty,
 * shuffles discardPile and places it UNDER any remaining unused cards in drawPile.
 */
export function drawCards(
  state: GameState,
  count: number,
  rng: () => number = Math.random
): { drawn: Card[]; state: GameState } {
  const next = cloneState(state);
  if (count <= 0) {
    return { drawn: [], state: next };
  }

  if (next.drawPile.length < count && next.discardPile.length > 0) {
    const reshuffled = shuffleCards(next.discardPile, rng);
    // Remaining unused cards stay on top (index 0..), reshuffled discard goes UNDER them
    next.drawPile = [...next.drawPile, ...reshuffled];
    next.discardPile = [];
    next.log = appendLog(
      next.log,
      makeLog(
        null,
        'deck_reshuffle',
        'Stos kart odrzuconych został przetasowany i dołożony pod spód talii.'
      )
    );
  }

  const drawn = next.drawPile.splice(0, count);
  return { drawn, state: next };
}

function refillPlayerHand(
  state: GameState,
  playerIndex: number,
  rng: () => number
): GameState {
  const needed = Math.max(0, HAND_SIZE - state.players[playerIndex].hand.length);
  if (needed === 0) return state;

  const { drawn, state: afterDraw } = drawCards(state, needed, rng);
  afterDraw.players[playerIndex].hand.push(...drawn);
  return afterDraw;
}

function findWinner(state: GameState, priorityPlayerId: string): PlayerState | null {
  const actor = state.players.find((p) => p.id === priorityPlayerId);
  if (actor && hasPlayerWon(actor)) return actor;

  for (const player of state.players) {
    if (player.id !== priorityPlayerId && hasPlayerWon(player)) {
      return player;
    }
  }
  return null;
}

function finalizeTurn(
  state: GameState,
  actorId: string,
  rng: () => number,
  fromLatexGlove = false
): GameState {
  const actorIndex = state.players.findIndex((p) => p.id === actorId);
  let next = refillPlayerHand(state, actorIndex, rng);

  const winner = findWinner(next, actorId);
  if (winner) {
    next.phase = 'finished';
    next.winnerId = winner.id;
    next.log = appendLog(
      next.log,
      makeLog(winner.id, 'win', `${winner.nickname} skompletował(a) 4 zdrowe organy i wygrywa grę!`)
    );
    return next;
  }

  const totalPlayers = next.players.length;
  let nextIdx = (actorIndex + 1) % totalPlayers;

  if (fromLatexGlove) {
    // Each other player goes straight to Phase 2 (draw 3 cards) on their turn and passes
    let steps = 0;
    while (steps < totalPlayers && next.players[nextIdx].hand.length === 0) {
      next = refillPlayerHand(next, nextIdx, rng);
      nextIdx = (nextIdx + 1) % totalPlayers;
      steps += 1;
    }
  }

  next.currentPlayerIndex = nextIdx;
  next.turnNumber += 1;
  return next;
}

export function playCard(
  state: GameState,
  actorId: string,
  payload: PlayCardPayload,
  rng: () => number = Math.random
): EngineResult {
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Partia jest już zakończona.' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== actorId) {
    return { ok: false, error: 'Teraz nie jest Twoja tura.' };
  }

  const cardIdx = currentPlayer.hand.findIndex((c) => c.id === payload.cardId);
  if (cardIdx === -1) {
    return { ok: false, error: 'Nie masz tej karty na ręce.' };
  }

  const card = currentPlayer.hand[cardIdx];
  const next = cloneState(state);
  const actor = next.players[next.currentPlayerIndex];

  if (payload.kind === 'organ') {
    if (card.kind !== 'organ') {
      return { ok: false, error: 'Wybrana karta nie jest organem.' };
    }
    if (!canPlayOrgan(actor, card)) {
      return { ok: false, error: 'Masz już taki organ w swoim ciele.' };
    }
    actor.hand.splice(cardIdx, 1);
    actor.body.push({ organ: card, viruses: [], vaccines: [] });
    next.log = appendLog(
      next.log,
      makeLog(
        actor.id,
        'play_organ',
        `${actor.nickname} zagrał(a) organ: ${ORGAN_COLOR_LABELS[card.color]}.`
      )
    );
    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  if (payload.kind === 'virus') {
    if (card.kind !== 'virus') {
      return { ok: false, error: 'Wybrana karta nie jest wirusem.' };
    }
    const targetPlayer = next.players.find((p) => p.id === payload.targetPlayerId);
    if (!targetPlayer) return { ok: false, error: 'Nie znaleziono docelowego gracza.' };

    const slotIdx = targetPlayer.body.findIndex((s) => s.organ.id === payload.targetOrganId);
    if (slotIdx === -1) return { ok: false, error: 'Nie znaleziono docelowego organu.' };

    const slot = targetPlayer.body[slotIdx];
    if (!canVirusTargetOrgan(card, slot)) {
      return { ok: false, error: 'Nie możesz zagrać tego wirusa na wybrany organ.' };
    }

    actor.hand.splice(cardIdx, 1);
    const status = getOrganStatus(slot);

    if (status === 'vaccinated') {
      const removedVaccine = slot.vaccines.pop()!;
      next.discardPile.push(removedVaccine, card);
      next.log = appendLog(
        next.log,
        makeLog(
          actor.id,
          'destroy_vaccine',
          `${actor.nickname} zniszczył(a) szczepionkę na organie (${ORGAN_COLOR_LABELS[slot.organ.color]}) gracza ${targetPlayer.nickname}.`
        )
      );
    } else if (status === 'infected') {
      const [removedSlot] = targetPlayer.body.splice(slotIdx, 1);
      next.discardPile.push(removedSlot.organ, ...removedSlot.viruses, card);
      next.log = appendLog(
        next.log,
        makeLog(
          actor.id,
          'destroy_organ',
          `${actor.nickname} zniszczył(a) organ (${ORGAN_COLOR_LABELS[removedSlot.organ.color]}) gracza ${targetPlayer.nickname}!`
        )
      );
    } else {
      slot.viruses.push(card);
      next.log = appendLog(
        next.log,
        makeLog(
          actor.id,
          'infect',
          `${actor.nickname} zaraził(a) organ (${ORGAN_COLOR_LABELS[slot.organ.color]}) gracza ${targetPlayer.nickname}.`
        )
      );
    }

    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  if (payload.kind === 'vaccine') {
    if (card.kind !== 'vaccine') {
      return { ok: false, error: 'Wybrana karta nie jest szczepionką.' };
    }
    const targetPlayer = next.players.find((p) => p.id === payload.targetPlayerId);
    if (!targetPlayer) return { ok: false, error: 'Nie znaleziono docelowego gracza.' };

    const slot = targetPlayer.body.find((s) => s.organ.id === payload.targetOrganId);
    if (!slot) return { ok: false, error: 'Nie znaleziono docelowego organu.' };

    if (!canVaccineTargetOrgan(card, slot)) {
      return { ok: false, error: 'Nie możesz zagrać tej szczepionki na wybrany organ.' };
    }

    actor.hand.splice(cardIdx, 1);
    const status = getOrganStatus(slot);

    if (status === 'infected') {
      const removedVirus = slot.viruses.pop()!;
      next.discardPile.push(removedVirus, card);
      next.log = appendLog(
        next.log,
        makeLog(
          actor.id,
          'cure',
          `${actor.nickname} wyleczył(a) organ (${ORGAN_COLOR_LABELS[slot.organ.color]}) gracza ${targetPlayer.nickname}.`
        )
      );
    } else if (status === 'vaccinated') {
      slot.vaccines.push(card);
      next.log = appendLog(
        next.log,
        makeLog(
          actor.id,
          'immunize',
          `${actor.nickname} uodpornił(a) organ (${ORGAN_COLOR_LABELS[slot.organ.color]}) gracza ${targetPlayer.nickname}!`
        )
      );
    } else {
      slot.vaccines.push(card);
      next.log = appendLog(
        next.log,
        makeLog(
          actor.id,
          'vaccinate',
          `${actor.nickname} zaszczepił(a) organ (${ORGAN_COLOR_LABELS[slot.organ.color]}) gracza ${targetPlayer.nickname}.`
        )
      );
    }

    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  // Therapy cards
  if (card.kind !== 'therapy') {
    return { ok: false, error: 'Wybrana karta nie jest terapią.' };
  }

  if (payload.kind === 'transplant') {
    if (card.therapy !== 'transplant') {
      return { ok: false, error: 'Wybrana karta to nie Podmianka.' };
    }
    const playerA = next.players.find((p) => p.id === payload.playerAId);
    const playerB = next.players.find((p) => p.id === payload.playerBId);
    if (!playerA || !playerB) return { ok: false, error: 'Nie znaleziono graczy do podmianki.' };

    const idxA = playerA.body.findIndex((s) => s.organ.id === payload.organAId);
    const idxB = playerB.body.findIndex((s) => s.organ.id === payload.organBId);
    if (idxA === -1 || idxB === -1) return { ok: false, error: 'Nie znaleziono organów do zamiany.' };

    const slotA = playerA.body[idxA];
    const slotB = playerB.body[idxB];
    if (!canTransplantOrgans(playerA, slotA, playerB, slotB)) {
      return { ok: false, error: 'Ta zamiana organów jest niedozwolona.' };
    }

    actor.hand.splice(cardIdx, 1);
    next.discardPile.push(card);
    playerA.body[idxA] = slotB;
    playerB.body[idxB] = slotA;

    next.log = appendLog(
      next.log,
      makeLog(
        actor.id,
        'transplant',
        `${actor.nickname} zagrał(a) Podmiankę: zamieniono ${ORGAN_COLOR_LABELS[slotA.organ.color]} (${playerA.nickname}) z ${ORGAN_COLOR_LABELS[slotB.organ.color]} (${playerB.nickname}).`
      )
    );
    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  if (payload.kind === 'organ_thief') {
    if (card.therapy !== 'organ_thief') {
      return { ok: false, error: 'Wybrana karta to nie Czarny rynek.' };
    }
    if (payload.targetPlayerId === actor.id) {
      return { ok: false, error: 'Nie możesz przejąć własnego organu.' };
    }
    const targetPlayer = next.players.find((p) => p.id === payload.targetPlayerId);
    if (!targetPlayer) return { ok: false, error: 'Nie znaleziono docelowego gracza.' };

    const slotIdx = targetPlayer.body.findIndex((s) => s.organ.id === payload.targetOrganId);
    if (slotIdx === -1) return { ok: false, error: 'Nie znaleziono wybranego organu.' };

    const slot = targetPlayer.body[slotIdx];
    if (getOrganStatus(slot) === 'immunized') {
      return { ok: false, error: 'Nie można przejąć uodpornionego organu.' };
    }
    if (!canPlayOrgan(actor, slot.organ)) {
      return { ok: false, error: 'Masz już organ w tym kolorze.' };
    }

    actor.hand.splice(cardIdx, 1);
    next.discardPile.push(card);
    const [stolen] = targetPlayer.body.splice(slotIdx, 1);
    actor.body.push(stolen);

    next.log = appendLog(
      next.log,
      makeLog(
        actor.id,
        'organ_thief',
        `${actor.nickname} użył(a) Czarnego rynku i przejął/przejęła organ (${ORGAN_COLOR_LABELS[stolen.organ.color]}) gracza ${targetPlayer.nickname}!`
      )
    );
    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  if (payload.kind === 'epidemic') {
    if (card.therapy !== 'epidemic') {
      return { ok: false, error: 'Wybrana karta to nie Apsik!.' };
    }
    const validation = validateEpidemicTransfers(next.players, actor.id, payload.transfers);
    if (!validation.ok) return validation;

    actor.hand.splice(cardIdx, 1);
    next.discardPile.push(card);

    for (const tr of payload.transfers) {
      const srcSlot = actor.body.find((s) => s.organ.id === tr.sourceOrganId)!;
      const targetPlayer = next.players.find((p) => p.id === tr.targetPlayerId)!;
      const targetSlot = targetPlayer.body.find((s) => s.organ.id === tr.targetOrganId)!;
      const movedVirus = srcSlot.viruses.pop()!;
      targetSlot.viruses.push(movedVirus);
    }

    next.log = appendLog(
      next.log,
      makeLog(
        actor.id,
        'epidemic',
        `${actor.nickname} zagrał(a) Apsik! i przerzucił(a) ${payload.transfers.length} wirus(y) na organy przeciwników!`
      )
    );
    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  if (payload.kind === 'latex_glove') {
    if (card.therapy !== 'latex_glove') {
      return { ok: false, error: 'Wybrana karta to nie Dezynfekcja.' };
    }
    actor.hand.splice(cardIdx, 1);
    next.discardPile.push(card);

    for (const p of next.players) {
      if (p.id === actor.id) continue;
      next.discardPile.push(...p.hand);
      p.hand = [];
    }

    next.log = appendLog(
      next.log,
      makeLog(
        actor.id,
        'latex_glove',
        `${actor.nickname} użył(a) Dezynfekcji! Pozostali odrzucili ręce, dobrali po 3 karty w swoich turach — kolej wraca do ${actor.nickname}.`
      )
    );
    return { ok: true, state: finalizeTurn(next, actor.id, rng, true) };
  }

  if (payload.kind === 'medical_error') {
    if (card.therapy !== 'medical_error') {
      return { ok: false, error: 'Wybrana karta to nie Pomylona kartoteka.' };
    }
    if (payload.targetPlayerId === actor.id) {
      return { ok: false, error: 'Musisz wybrać innego gracza do wymiany ciała.' };
    }
    const targetPlayer = next.players.find((p) => p.id === payload.targetPlayerId);
    if (!targetPlayer) return { ok: false, error: 'Nie znaleziono docelowego gracza.' };

    actor.hand.splice(cardIdx, 1);
    next.discardPile.push(card);

    const tempBody = actor.body;
    actor.body = targetPlayer.body;
    targetPlayer.body = tempBody;

    next.log = appendLog(
      next.log,
      makeLog(
        actor.id,
        'medical_error',
        `${actor.nickname} zagrał(a) Pomyloną kartotekę i zamienił(a) całe swoje ciało z graczem ${targetPlayer.nickname}!`
      )
    );
    return { ok: true, state: finalizeTurn(next, actor.id, rng) };
  }

  return { ok: false, error: 'Nieznana akcja zagrania karty.' };
}

export function discardCards(
  state: GameState,
  actorId: string,
  cardIds: readonly string[],
  rng: () => number = Math.random,
  isTimeoutAuto = false
): EngineResult {
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Partia jest już zakończona.' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== actorId) {
    return { ok: false, error: 'Teraz nie jest Twoja tura.' };
  }

  if (cardIds.length === 0) {
    return { ok: false, error: 'Musisz odrzucić co najmniej 1 kartę.' };
  }

  const uniqueIds = new Set(cardIds);
  if (uniqueIds.size !== cardIds.length) {
    return { ok: false, error: 'Lista kart do odrzucenia zawiera duplikaty.' };
  }

  for (const id of cardIds) {
    if (!currentPlayer.hand.some((c) => c.id === id)) {
      return { ok: false, error: 'Nie możesz odrzucić karty, której nie masz na ręce.' };
    }
  }

  const next = cloneState(state);
  const actor = next.players[next.currentPlayerIndex];

  const remaining: Card[] = [];
  const discarded: Card[] = [];
  for (const card of actor.hand) {
    if (uniqueIds.has(card.id)) {
      discarded.push(card);
    } else {
      remaining.push(card);
    }
  }

  actor.hand = remaining;
  next.discardPile.push(...discarded);

  const count = discarded.length;
  const word = count === 1 ? 'kartę' : 'karty';
  next.log = appendLog(
    next.log,
    makeLog(
      actor.id,
      isTimeoutAuto ? 'auto_discard' : 'discard',
      isTimeoutAuto
        ? `Czas minął — ${actor.nickname} automatycznie odrzucił(a) ${count} ${word}.`
        : `${actor.nickname} odrzucił(a) ${count} ${word} i dobrał(a) nowe.`
    )
  );

  return { ok: true, state: finalizeTurn(next, actor.id, rng) };
}

export function removePlayerFromGame(state: GameState, playerId: string): GameState {
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return state;

  const next = cloneState(state);
  const [removed] = next.players.splice(idx, 1);

  // Return all of removed player's hand & body cards to discardPile
  next.discardPile.push(...removed.hand);
  for (const slot of removed.body) {
    next.discardPile.push(slot.organ, ...slot.viruses, ...slot.vaccines);
  }

  next.log = appendLog(
    next.log,
    makeLog(
      removed.id,
      'player_removed',
      `${removed.nickname} został(a) usunięty/a z gry — jego/jej karty wróciły na stos odrzuconych.`
    )
  );

  if (next.players.length === 1 && next.phase === 'playing') {
    next.currentPlayerIndex = 0;
    next.phase = 'finished';
    next.winnerId = next.players[0].id;
    next.log = appendLog(
      next.log,
      makeLog(
        next.players[0].id,
        'win',
        `${next.players[0].nickname} pozostaje jedynym graczem i wygrywa partię!`
      )
    );
    return next;
  }

  if (next.players.length === 0) {
    next.phase = 'finished';
    next.winnerId = null;
    next.currentPlayerIndex = 0;
    return next;
  }

  if (idx < next.currentPlayerIndex) {
    next.currentPlayerIndex -= 1;
  } else if (next.currentPlayerIndex >= next.players.length) {
    next.currentPlayerIndex = 0;
  }

  return next;
}

export function sanitizeGameStateForPlayer(
  state: GameState,
  viewerPlayerId: string
): ClientGameState {
  const viewer = state.players.find((p) => p.id === viewerPlayerId);
  return {
    phase: state.phase,
    myPlayerId: viewerPlayerId,
    myHand: viewer ? [...viewer.hand] : [],
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      handCount: p.hand.length,
      body: p.body.map((s) => ({
        organ: { ...s.organ },
        viruses: s.viruses.map((v) => ({ ...v })),
        vaccines: s.vaccines.map((va) => ({ ...va })),
      })),
      connected: p.connected,
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    drawPileCount: state.drawPile.length,
    discardPileCount: state.discardPile.length,
    topDiscard: state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null,
    winnerId: state.winnerId,
    turnNumber: state.turnNumber,
    deckProfile: state.deckProfile,
    log: state.log,
  };
}
