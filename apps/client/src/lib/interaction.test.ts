import { describe, it, expect } from 'vitest';
import { getDeckProfile, type ClientGameState, type OrganCard, type OrganColor, type OrganSlot, type TherapyCard, type TherapyType, type VaccineCard, type VirusCard } from '@wirus/shared';
import {
  createInitialInteraction,
  selectCard,
  toggleDiscardMode,
  toggleDiscardCard,
  getHighlightedOrgans,
  getHighlightedPlayers,
  handleOrganClick,
  handlePlayerPanelClick,
  getInteractionPrompt,
} from './interaction';

const organ = (id: string, color: OrganColor): OrganCard => ({ id, kind: 'organ', color });
const virus = (id: string, color: OrganColor): VirusCard => ({ id, kind: 'virus', color });
const vaccine = (id: string, color: OrganColor): VaccineCard => ({ id, kind: 'vaccine', color });
const therapy = (id: string, type: TherapyType): TherapyCard => ({ id, kind: 'therapy', therapy: type });
const slot = (o: OrganCard, opts: { viruses?: VirusCard[]; vaccines?: VaccineCard[] } = {}): OrganSlot => ({
  organ: o,
  viruses: opts.viruses ?? [],
  vaccines: opts.vaccines ?? [],
});

function makeClientGame(overrides: Partial<ClientGameState> = {}): ClientGameState {
  return {
    phase: 'playing',
    myPlayerId: 'p1',
    myHand: [organ('h-blue', 'blue'), virus('h-vred', 'red'), therapy('h-trans', 'transplant')],
    players: [
      {
        id: 'p1',
        nickname: 'Ala',
        handCount: 3,
        connected: true,
        body: [
          slot(organ('p1-red', 'red'), { viruses: [virus('v-on-p1', 'red')] }),
          slot(organ('p1-green', 'green')),
        ],
      },
      {
        id: 'p2',
        nickname: 'Bartek',
        handCount: 3,
        connected: true,
        body: [
          slot(organ('p2-red', 'red')),
          slot(organ('p2-yellow', 'yellow')),
        ],
      },
    ],
    currentPlayerIndex: 0,
    drawPileCount: 40,
    discardPileCount: 2,
    topDiscard: null,
    winnerId: null,
    turnNumber: 1,
    deckProfile: getDeckProfile(2),
    log: [],
    ...overrides,
  };
}

describe('UI card interaction state machine', () => {
  it('highlights valid virus targets and emits play_card payload on organ click', () => {
    const game = makeClientGame();
    let state = createInitialInteraction();
    state = selectCard(game, state, game.myHand[1]); // red virus

    const highlighted = getHighlightedOrgans(game, state);
    expect(highlighted.has('p1:p1-red')).toBe(true);
    expect(highlighted.has('p2:p2-red')).toBe(true);
    expect(highlighted.has('p2:p2-yellow')).toBe(false);

    const res = handleOrganClick(game, state, 'p2', 'p2-red');
    expect(res.payload).toEqual({
      cardId: 'h-vred',
      kind: 'virus',
      targetPlayerId: 'p2',
      targetOrganId: 'p2-red',
    });
  });

  it('supports two-step Przeszczep selection across players', () => {
    const game = makeClientGame();
    let state = createInitialInteraction();
    state = selectCard(game, state, game.myHand[2]); // transplant

    // Step 1: pick p1's green organ
    const step1 = handleOrganClick(game, state, 'p1', 'p1-green');
    expect(step1.payload).toBeUndefined();
    expect(getInteractionPrompt(game, step1.interaction)).toContain('2.');

    // Step 2: only legal swap partners should be highlighted (p2-yellow is valid, p2-red would duplicate p1-red!)
    const step2Highlights = getHighlightedOrgans(game, step1.interaction);
    expect(step2Highlights.has('p2:p2-yellow')).toBe(true);
    expect(step2Highlights.has('p2:p2-red')).toBe(false);

    const step2 = handleOrganClick(game, step1.interaction, 'p2', 'p2-yellow');
    expect(step2.payload).toEqual({
      cardId: 'h-trans',
      kind: 'transplant',
      playerAId: 'p1',
      organAId: 'p1-green',
      playerBId: 'p2',
      organBId: 'p2-yellow',
    });
  });

  it('supports interactive Epidemic transfer assignment respecting maximum matching', () => {
    const epiCard = therapy('h-epi', 'epidemic');
    const game = makeClientGame({ myHand: [epiCard, organ('o1', 'blue'), vaccine('va1', 'green')] });

    let state = selectCard(game, createInitialInteraction(), epiCard);
    // First select infected source organ on p1 (p1-red has red virus)
    const afterSrc = handleOrganClick(game, state, 'p1', 'p1-red');
    expect(afterSrc.payload).toBeUndefined();

    // Valid sterile target is p2:p2-red
    const targetHighlights = getHighlightedOrgans(game, afterSrc.interaction);
    expect(targetHighlights.has('p2:p2-red')).toBe(true);
    expect(targetHighlights.has('p2:p2-yellow')).toBe(false);

    // Clicking p2:p2-red completes the max (1/1) transfer and emits payload!
    const done = handleOrganClick(game, afterSrc.interaction, 'p2', 'p2-red');
    expect(done.payload).toEqual({
      cardId: 'h-epi',
      kind: 'epidemic',
      transfers: [{ sourceOrganId: 'p1-red', targetPlayerId: 'p2', targetOrganId: 'p2-red' }],
    });
  });

  it('supports Medical Error opponent selection and discard card toggling', () => {
    const medErr = therapy('h-err', 'medical_error');
    const game = makeClientGame({ myHand: [medErr, organ('o1', 'blue'), organ('o2', 'yellow')] });

    const sel = selectCard(game, createInitialInteraction(), medErr);
    expect(getHighlightedPlayers(game, sel).has('p2')).toBe(true);
    expect(getHighlightedPlayers(game, sel).has('p1')).toBe(false);

    const played = handlePlayerPanelClick(game, sel, 'p2');
    expect(played.payload).toEqual({
      cardId: 'h-err',
      kind: 'medical_error',
      targetPlayerId: 'p2',
    });

    // Discard mode toggling
    let disc = toggleDiscardMode(createInitialInteraction());
    disc = toggleDiscardCard(disc, 'o1');
    disc = toggleDiscardCard(disc, 'o2');
    expect(disc.discardIds).toEqual(['o1', 'o2']);
    disc = toggleDiscardCard(disc, 'o1');
    expect(disc.discardIds).toEqual(['o2']);
  });
});
