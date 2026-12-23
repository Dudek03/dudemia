import { describe, it, expect } from 'vitest';
import {
  createGame,
  drawCards,
  playCard,
  discardCards,
  removePlayerFromGame,
  sanitizeGameStateForPlayer,
} from './engine.js';
import type {
  Card,
  GameState,
  OrganCard,
  OrganColor,
  OrganSlot,
  TherapyCard,
  TherapyType,
  VaccineCard,
  VirusCard,
} from './types.js';

const organ = (id: string, color: OrganColor): OrganCard => ({ id, kind: 'organ', color });
const virus = (id: string, color: OrganColor): VirusCard => ({ id, kind: 'virus', color });
const vaccine = (id: string, color: OrganColor): VaccineCard => ({ id, kind: 'vaccine', color });
const therapy = (id: string, type: TherapyType): TherapyCard => ({ id, kind: 'therapy', therapy: type });

const slot = (
  o: OrganCard,
  opts: { viruses?: VirusCard[]; vaccines?: VaccineCard[] } = {}
): OrganSlot => ({
  organ: o,
  viruses: opts.viruses ?? [],
  vaccines: opts.vaccines ?? [],
});

function makeState(overrides: Partial<GameState> = {}): GameState {
  const base = createGame(
    [
      { id: 'p1', nickname: 'Ala' },
      { id: 'p2', nickname: 'Bartek' },
      { id: 'p3', nickname: 'Celina' },
    ],
    () => 0.5
  );
  return {
    ...base,
    players: base.players.map((p) => ({ ...p, hand: [], body: [] })),
    drawPile: [
      organ('draw-1', 'red'),
      organ('draw-2', 'green'),
      organ('draw-3', 'blue'),
      organ('draw-4', 'yellow'),
      vaccine('draw-5', 'red'),
      vaccine('draw-6', 'green'),
      vaccine('draw-7', 'blue'),
      vaccine('draw-8', 'yellow'),
    ],
    discardPile: [],
    currentPlayerIndex: 0,
    ...overrides,
  };
}

describe('createGame', () => {
  it('deals 3 cards to each player and scales deck by player count', () => {
    const state = createGame([
      { id: 'p1', nickname: 'Ala' },
      { id: 'p2', nickname: 'Bartek' },
    ]);
    expect(state.phase).toBe('playing');
    expect(state.players).toHaveLength(2);
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.players[1].hand).toHaveLength(3);
    expect(state.drawPile).toHaveLength(68 - 6);
    expect(state.discardPile).toHaveLength(0);
    expect(state.deckProfile.tier).toBe('standard');

    const state8 = createGame(
      Array.from({ length: 8 }, (_, i) => ({ id: `p${i + 1}`, nickname: `G${i + 1}` }))
    );
    expect(state8.deckProfile.tier).toBe('extended');
    expect(state8.drawPile).toHaveLength(99 - 8 * 3);
  });

  it('throws if fewer than 2 or more than 10 players', () => {
    expect(() => createGame([{ id: 'p1', nickname: 'Solo' }])).toThrow();
    expect(() =>
      createGame(Array.from({ length: 11 }, (_, i) => ({ id: `p${i}`, nickname: `P${i}` })))
    ).toThrow();
  });
});

describe('drawCards (user-specified reshuffle rule)', () => {
  it('draws from top of drawPile, and when insufficient, shuffles discardPile and places it UNDER remaining unused drawPile cards', () => {
    const unusedCard = organ('unused-top', 'red');
    const disc1 = virus('disc-1', 'green');
    const disc2 = vaccine('disc-2', 'blue');
    const disc3 = organ('disc-3', 'yellow');

    const state = makeState({
      drawPile: [unusedCard],
      discardPile: [disc1, disc2, disc3],
    });

    const { drawn, state: next } = drawCards(state, 3, () => 0.1);
    // First drawn card MUST be the remaining unused card from drawPile!
    expect(drawn[0].id).toBe('unused-top');
    expect(drawn).toHaveLength(3);
    expect(next.discardPile).toHaveLength(0);
    expect(next.drawPile).toHaveLength(1);
    expect(next.log.some((e) => e.type === 'deck_reshuffle')).toBe(true);
  });

  it('stops gracefully if both drawPile and discardPile are exhausted', () => {
    const state = makeState({
      drawPile: [organ('only-one', 'red')],
      discardPile: [],
    });
    const { drawn, state: next } = drawCards(state, 3);
    expect(drawn).toHaveLength(1);
    expect(next.drawPile).toHaveLength(0);
  });
});

describe('playCard — Organ', () => {
  it('places organ in player body, refills hand to 3, and advances turn', () => {
    const o1 = organ('h-red', 'red');
    const state = makeState();
    state.players[0].hand = [o1, virus('h-v1', 'green'), vaccine('h-va1', 'blue')];

    const res = playCard(state, 'p1', { cardId: 'h-red', kind: 'organ' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body).toHaveLength(1);
    expect(res.state.players[0].body[0].organ.id).toBe('h-red');
    expect(res.state.players[0].hand).toHaveLength(3);
    expect(res.state.currentPlayerIndex).toBe(1);
  });

  it('rejects duplicate organ color or playing out of turn', () => {
    const o1 = organ('h-red-2', 'red');
    const state = makeState();
    state.players[0].body = [slot(organ('b-red', 'red'))];
    state.players[0].hand = [o1, virus('h-v1', 'green'), vaccine('h-va1', 'blue')];

    expect(playCard(state, 'p1', { cardId: 'h-red-2', kind: 'organ' }).ok).toBe(false);
    expect(playCard(state, 'p2', { cardId: 'h-red-2', kind: 'organ' }).ok).toBe(false);
  });

  it('detects victory immediately upon laying down 4th healthy organ (even with 5th infected)', () => {
    const state = makeState();
    state.players[0].body = [
      slot(organ('b1', 'red')),
      slot(organ('b2', 'green')),
      slot(organ('b3', 'blue')),
      slot(organ('b4', 'yellow'), { viruses: [virus('v1', 'yellow')] }),
    ];
    state.players[0].hand = [organ('h-multi', 'multi'), virus('v2', 'red'), vaccine('va1', 'red')];

    const res = playCard(state, 'p1', { cardId: 'h-multi', kind: 'organ' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.phase).toBe('finished');
    expect(res.state.winnerId).toBe('p1');
  });
});

describe('playCard — Virus (infect, destroy vaccine, destroy organ)', () => {
  it('infects a sterile organ', () => {
    const state = makeState();
    state.players[0].hand = [virus('v1', 'red'), organ('o1', 'green'), organ('o2', 'blue')];
    state.players[1].body = [slot(organ('t1', 'red'))];

    const res = playCard(state, 'p1', {
      cardId: 'v1',
      kind: 'virus',
      targetPlayerId: 'p2',
      targetOrganId: 't1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[1].body[0].viruses.map((v) => v.id)).toEqual(['v1']);
    expect(res.state.discardPile).toHaveLength(0);
  });

  it('destroys a vaccine and moves both virus and vaccine to discardPile', () => {
    const state = makeState();
    state.players[0].hand = [virus('v1', 'green'), organ('o1', 'red'), organ('o2', 'blue')];
    state.players[1].body = [
      slot(organ('t1', 'red'), { vaccines: [vaccine('va-multi', 'multi')] }),
    ];

    const res = playCard(state, 'p1', {
      cardId: 'v1',
      kind: 'virus',
      targetPlayerId: 'p2',
      targetOrganId: 't1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[1].body[0].vaccines).toHaveLength(0);
    expect(res.state.players[1].body[0].viruses).toHaveLength(0);
    expect(res.state.discardPile.map((c) => c.id).sort()).toEqual(['v1', 'va-multi']);
  });

  it('destroys an already infected organ and discards all 3 cards (organ + 2 viruses)', () => {
    const state = makeState();
    state.players[0].hand = [virus('v2', 'red'), organ('o1', 'green'), organ('o2', 'blue')];
    state.players[1].body = [slot(organ('t1', 'red'), { viruses: [virus('v1', 'red')] })];

    const res = playCard(state, 'p1', {
      cardId: 'v2',
      kind: 'virus',
      targetPlayerId: 'p2',
      targetOrganId: 't1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[1].body).toHaveLength(0);
    expect(res.state.discardPile.map((c) => c.id).sort()).toEqual(['t1', 'v1', 'v2']);
  });
});

describe('playCard — Vaccine (vaccinate, cure, immunize)', () => {
  it('vaccinates a sterile organ', () => {
    const state = makeState();
    state.players[0].hand = [vaccine('va1', 'blue'), organ('o1', 'red'), organ('o2', 'green')];
    state.players[0].body = [slot(organ('b1', 'blue'))];

    const res = playCard(state, 'p1', {
      cardId: 'va1',
      kind: 'vaccine',
      targetPlayerId: 'p1',
      targetOrganId: 'b1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body[0].vaccines.map((v) => v.id)).toEqual(['va1']);
  });

  it('cures an infected organ and discards both virus and vaccine', () => {
    const state = makeState();
    state.players[0].hand = [vaccine('va1', 'yellow'), organ('o1', 'red'), organ('o2', 'green')];
    state.players[0].body = [
      slot(organ('b1', 'red'), { viruses: [virus('v-multi', 'multi')] }),
    ];

    const res = playCard(state, 'p1', {
      cardId: 'va1',
      kind: 'vaccine',
      targetPlayerId: 'p1',
      targetOrganId: 'b1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body[0].viruses).toHaveLength(0);
    expect(res.state.discardPile.map((c) => c.id).sort()).toEqual(['v-multi', 'va1']);
  });

  it('immunizes a vaccinated organ on 2nd vaccine and rejects 3rd vaccine', () => {
    const state = makeState();
    state.players[0].hand = [vaccine('va2', 'red'), organ('o1', 'green'), organ('o2', 'blue')];
    state.players[0].body = [slot(organ('b1', 'red'), { vaccines: [vaccine('va1', 'red')] })];

    const res = playCard(state, 'p1', {
      cardId: 'va2',
      kind: 'vaccine',
      targetPlayerId: 'p1',
      targetOrganId: 'b1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body[0].vaccines).toHaveLength(2);

    // Trying to vaccinate immunized organ fails
    res.state.currentPlayerIndex = 0;
    res.state.players[0].hand[0] = vaccine('va3', 'red');
    const res2 = playCard(res.state, 'p1', {
      cardId: 'va3',
      kind: 'vaccine',
      targetPlayerId: 'p1',
      targetOrganId: 'b1',
    });
    expect(res2.ok).toBe(false);
  });
});

describe('playCard — Therapies', () => {
  it('Przeszczep swaps two organs (with their modifiers) between any two players', () => {
    const state = makeState();
    state.players[0].hand = [therapy('t1', 'transplant'), organ('o1', 'red'), organ('o2', 'blue')];
    state.players[1].body = [slot(organ('b2', 'red'), { viruses: [virus('v1', 'red')] })];
    state.players[2].body = [slot(organ('b3', 'green'), { vaccines: [vaccine('va1', 'green')] })];

    const res = playCard(state, 'p1', {
      cardId: 't1',
      kind: 'transplant',
      playerAId: 'p2',
      organAId: 'b2',
      playerBId: 'p3',
      organBId: 'b3',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[1].body[0].organ.id).toBe('b3');
    expect(res.state.players[1].body[0].vaccines[0].id).toBe('va1');
    expect(res.state.players[2].body[0].organ.id).toBe('b2');
    expect(res.state.players[2].body[0].viruses[0].id).toBe('v1');
    expect(res.state.discardPile.map((c) => c.id)).toContain('t1');
  });

  it('Złodziej organów steals a non-immunized organ into actor body and can trigger a win', () => {
    const state = makeState();
    state.players[0].hand = [therapy('t1', 'organ_thief'), organ('o1', 'red'), organ('o2', 'blue')];
    state.players[0].body = [
      slot(organ('a1', 'red')),
      slot(organ('a2', 'green')),
      slot(organ('a3', 'blue')),
    ];
    state.players[1].body = [slot(organ('b1', 'yellow'), { vaccines: [vaccine('va1', 'yellow')] })];

    const res = playCard(state, 'p1', {
      cardId: 't1',
      kind: 'organ_thief',
      targetPlayerId: 'p2',
      targetOrganId: 'b1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body).toHaveLength(4);
    expect(res.state.players[1].body).toHaveLength(0);
    expect(res.state.phase).toBe('finished');
    expect(res.state.winnerId).toBe('p1');
  });

  it('Epidemia moves maximum possible viruses to chosen sterile opponent organs and can win', () => {
    const state = makeState();
    state.players[0].hand = [therapy('t1', 'epidemic'), organ('o1', 'red'), organ('o2', 'blue')];
    state.players[0].body = [
      slot(organ('a1', 'red'), { viruses: [virus('v1', 'red')] }),
      slot(organ('a2', 'green')),
      slot(organ('a3', 'blue')),
      slot(organ('a4', 'yellow')),
    ];
    state.players[1].body = [slot(organ('b1', 'red'))];

    const res = playCard(state, 'p1', {
      cardId: 't1',
      kind: 'epidemic',
      transfers: [{ sourceOrganId: 'a1', targetPlayerId: 'p2', targetOrganId: 'b1' }],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body[0].viruses).toHaveLength(0);
    expect(res.state.players[1].body[0].viruses.map((v) => v.id)).toEqual(['v1']);
    expect(res.state.phase).toBe('finished');
    expect(res.state.winnerId).toBe('p1');
  });

  it('Rękawica lateksowa discards all other players hands, refills them on their skipped turns, and returns turn to actor', () => {
    const state = makeState();
    state.players[0].hand = [therapy('t-glove', 'latex_glove'), organ('a1', 'red'), organ('a2', 'blue')];
    state.players[1].hand = [organ('b1', 'red'), organ('b2', 'green'), organ('b3', 'blue')];
    state.players[2].hand = [virus('c1', 'red'), virus('c2', 'green'), virus('c3', 'blue')];

    const res = playCard(state, 'p1', { cardId: 't-glove', kind: 'latex_glove' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // Actor drew 1 card (back to 3), opponents discarded 3 each and drew 3 new cards on their skipped turns
    expect(res.state.players[0].hand).toHaveLength(3);
    expect(res.state.players[1].hand).toHaveLength(3);
    expect(res.state.players[2].hand).toHaveLength(3);
    expect(res.state.players[1].hand.some((c) => c.id === 'b1')).toBe(false);
    // Turn returns to p1 (index 0) because p2 & p3 went straight to Phase 2 (draw 3) and ended turn!
    expect(res.state.currentPlayerIndex).toBe(0);
    expect(res.state.discardPile.map((c) => c.id)).toContain('t-glove');
  });

  it('Błąd lekarski swaps entire bodies including immunized organs and empty bodies', () => {
    const state = makeState();
    state.players[0].hand = [therapy('t-err', 'medical_error'), organ('a1', 'red'), organ('a2', 'blue')];
    state.players[0].body = [];
    state.players[1].body = [
      slot(organ('b1', 'red'), { vaccines: [vaccine('va1', 'red'), vaccine('va2', 'red')] }),
      slot(organ('b2', 'green')),
    ];

    const res = playCard(state, 'p1', {
      cardId: 't-err',
      kind: 'medical_error',
      targetPlayerId: 'p2',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].body.map((s) => s.organ.id)).toEqual(['b1', 'b2']);
    expect(res.state.players[1].body).toHaveLength(0);
  });
});

describe('discardCards', () => {
  it('discards 1 to 3 selected cards, refills hand to 3, and advances turn', () => {
    const state = makeState();
    state.players[0].hand = [organ('h1', 'red'), organ('h2', 'green'), organ('h3', 'blue')];

    const res = discardCards(state, 'p1', ['h1', 'h3']);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.players[0].hand).toHaveLength(3);
    expect(res.state.players[0].hand.some((c) => c.id === 'h2')).toBe(true);
    expect(res.state.discardPile.map((c) => c.id).sort()).toEqual(['h1', 'h3']);
    expect(res.state.currentPlayerIndex).toBe(1);
  });

  it('rejects discarding 0 cards, duplicate IDs, or cards not in hand', () => {
    const state = makeState();
    state.players[0].hand = [organ('h1', 'red'), organ('h2', 'green'), organ('h3', 'blue')];

    expect(discardCards(state, 'p1', []).ok).toBe(false);
    expect(discardCards(state, 'p1', ['h1', 'h1']).ok).toBe(false);
    expect(discardCards(state, 'p1', ['not-in-hand']).ok).toBe(false);
    expect(discardCards(state, 'p2', ['h1']).ok).toBe(false);
  });
});

describe('removePlayerFromGame', () => {
  it('moves removed player hand and body cards to discardPile and preserves turn order', () => {
    const state = makeState({ currentPlayerIndex: 1 });
    state.players[1].hand = [organ('h1', 'red'), virus('h2', 'green')];
    state.players[1].body = [
      slot(organ('b1', 'blue'), { vaccines: [vaccine('va1', 'blue')] }),
    ];

    const next = removePlayerFromGame(state, 'p2');
    expect(next.players.map((p) => p.id)).toEqual(['p1', 'p3']);
    expect(next.players[next.currentPlayerIndex].id).toBe('p3');
    expect(next.discardPile.map((c) => c.id).sort()).toEqual(['b1', 'h1', 'h2', 'va1']);
  });

  it('declares remaining player winner if only 1 player stays in game', () => {
    const state = makeState();
    state.players = state.players.slice(0, 2);

    const next = removePlayerFromGame(state, 'p2');
    expect(next.phase).toBe('finished');
    expect(next.winnerId).toBe('p1');
  });
});

describe('sanitizeGameStateForPlayer', () => {
  it('exposes only requesting player hand and hides drawPile contents and opponents hands', () => {
    const state = createGame([
      { id: 'p1', nickname: 'Ala' },
      { id: 'p2', nickname: 'Bartek' },
    ]);
    state.discardPile.push(organ('top-disc', 'red'));

    const view = sanitizeGameStateForPlayer(state, 'p1');
    expect(view.myPlayerId).toBe('p1');
    expect(view.myHand).toEqual(state.players[0].hand);
    expect(view.players[1].handCount).toBe(3);
    expect((view.players[1] as unknown as { hand?: Card[] }).hand).toBeUndefined();
    expect(view.drawPileCount).toBe(state.drawPile.length);
    expect(view.topDiscard?.id).toBe('top-disc');
  });
});
