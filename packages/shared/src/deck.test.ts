import { describe, it, expect } from 'vitest';
import { getDeckProfile, createDeck, shuffleCards } from './deck.js';
import type { Card } from './types.js';

describe('getDeckProfile', () => {
  it('returns standard 68-card profile for 2 to 6 players', () => {
    for (const count of [2, 3, 4, 5, 6]) {
      const profile = getDeckProfile(count);
      expect(profile.tier).toBe('standard');
      expect(profile.totalCards).toBe(68);
      expect(profile.organsPerColor).toBe(5);
      expect(profile.multiOrgans).toBe(1);
      expect(profile.virusesPerColor).toBe(4);
      expect(profile.multiViruses).toBe(1);
      expect(profile.vaccinesPerColor).toBe(4);
      expect(profile.multiVaccines).toBe(4);
      expect(profile.therapies).toEqual({
        transplant: 3,
        organ_thief: 3,
        epidemic: 2,
        latex_glove: 1,
        medical_error: 1,
      });
    }
  });

  it('returns extended 99-card profile for 7 to 8 players with capped latex glove', () => {
    for (const count of [7, 8]) {
      const profile = getDeckProfile(count);
      expect(profile.tier).toBe('extended');
      expect(profile.totalCards).toBe(99);
      expect(profile.organsPerColor).toBe(7);
      expect(profile.multiOrgans).toBe(2);
      expect(profile.virusesPerColor).toBe(6);
      expect(profile.multiViruses).toBe(2);
      expect(profile.vaccinesPerColor).toBe(6);
      expect(profile.multiVaccines).toBe(5);
      expect(profile.therapies.latex_glove).toBe(1);
      expect(profile.therapies.medical_error).toBe(2);
    }
  });

  it('returns mega 133-card profile for 9 to 10 players', () => {
    for (const count of [9, 10]) {
      const profile = getDeckProfile(count);
      expect(profile.tier).toBe('mega');
      expect(profile.totalCards).toBe(133);
      expect(profile.organsPerColor).toBe(10);
      expect(profile.multiOrgans).toBe(2);
      expect(profile.virusesPerColor).toBe(8);
      expect(profile.multiViruses).toBe(2);
      expect(profile.vaccinesPerColor).toBe(8);
      expect(profile.multiVaccines).toBe(7);
      expect(profile.therapies.latex_glove).toBe(1);
      expect(profile.therapies.medical_error).toBe(2);
    }
  });

  it('clamps out-of-range player counts gracefully to valid tier', () => {
    expect(getDeckProfile(1).tier).toBe('standard');
    expect(getDeckProfile(12).tier).toBe('mega');
  });
});

describe('createDeck', () => {
  it('generates exact 68 cards with unique IDs for standard 2-6 player game', () => {
    const deck = createDeck(4);
    expect(deck).toHaveLength(68);

    const uniqueIds = new Set(deck.map((c) => c.id));
    expect(uniqueIds.size).toBe(68);

    const organs = deck.filter((c) => c.kind === 'organ');
    const viruses = deck.filter((c) => c.kind === 'virus');
    const vaccines = deck.filter((c) => c.kind === 'vaccine');
    const therapies = deck.filter((c) => c.kind === 'therapy');

    expect(organs).toHaveLength(21);
    expect(viruses).toHaveLength(17);
    expect(vaccines).toHaveLength(20);
    expect(therapies).toHaveLength(10);
  });

  it('generates exact 99 cards for 7-8 players and 133 cards for 9-10 players', () => {
    const deck8 = createDeck(8);
    expect(deck8).toHaveLength(99);
    expect(new Set(deck8.map((c) => c.id)).size).toBe(99);

    const deck10 = createDeck(10);
    expect(deck10).toHaveLength(133);
    expect(new Set(deck10.map((c) => c.id)).size).toBe(133);
  });

  it('produces exact color distribution for organs, viruses, vaccines', () => {
    const deck = createDeck(6);
    expect(deck.filter((c) => c.kind === 'organ' && c.color === 'red')).toHaveLength(5);
    expect(deck.filter((c) => c.kind === 'organ' && c.color === 'multi')).toHaveLength(1);
    expect(deck.filter((c) => c.kind === 'virus' && c.color === 'green')).toHaveLength(4);
    expect(deck.filter((c) => c.kind === 'virus' && c.color === 'multi')).toHaveLength(1);
    expect(deck.filter((c) => c.kind === 'vaccine' && c.color === 'blue')).toHaveLength(4);
    expect(deck.filter((c) => c.kind === 'vaccine' && c.color === 'multi')).toHaveLength(4);
  });
});

describe('shuffleCards', () => {
  it('returns a new array with identical elements without mutating input', () => {
    const original: Card[] = createDeck(2);
    const snapshot = original.map((c) => c.id);
    const shuffled = shuffleCards(original, () => 0.42);

    expect(original.map((c) => c.id)).toEqual(snapshot);
    expect(shuffled).toHaveLength(original.length);
    expect(new Set(shuffled.map((c) => c.id))).toEqual(new Set(snapshot));
  });

  it('produces deterministic order for a seeded rng and changes order', () => {
    const deck = createDeck(2).slice(0, 10);
    let seed = 1;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const a = shuffleCards(deck, rng);

    seed = 1;
    const b = shuffleCards(deck, rng);

    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
    expect(a.map((c) => c.id)).not.toEqual(deck.map((c) => c.id));
  });
});
