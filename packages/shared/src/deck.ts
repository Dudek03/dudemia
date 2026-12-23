import { BASE_COLORS, type Card, type DeckProfile, type TherapyType } from './types.js';

const STANDARD_PROFILE: DeckProfile = {
  tier: 'standard',
  label: 'Klasyczna (2–6 graczy)',
  minPlayers: 2,
  maxPlayers: 6,
  totalCards: 68,
  organsPerColor: 5,
  multiOrgans: 1,
  virusesPerColor: 4,
  multiViruses: 1,
  vaccinesPerColor: 4,
  multiVaccines: 4,
  therapies: {
    transplant: 3,
    organ_thief: 3,
    epidemic: 2,
    latex_glove: 1,
    medical_error: 1,
  },
};

const EXTENDED_PROFILE: DeckProfile = {
  tier: 'extended',
  label: 'Rozszerzona ~1.5× (7–8 graczy)',
  minPlayers: 7,
  maxPlayers: 8,
  totalCards: 99,
  organsPerColor: 7,
  multiOrgans: 2,
  virusesPerColor: 6,
  multiViruses: 2,
  vaccinesPerColor: 6,
  multiVaccines: 5,
  therapies: {
    transplant: 4,
    organ_thief: 4,
    epidemic: 3,
    latex_glove: 1,
    medical_error: 2,
  },
};

const MEGA_PROFILE: DeckProfile = {
  tier: 'mega',
  label: 'Duża ~2× (9–10 graczy)',
  minPlayers: 9,
  maxPlayers: 10,
  totalCards: 133,
  organsPerColor: 10,
  multiOrgans: 2,
  virusesPerColor: 8,
  multiViruses: 2,
  vaccinesPerColor: 8,
  multiVaccines: 7,
  therapies: {
    transplant: 6,
    organ_thief: 6,
    epidemic: 3,
    latex_glove: 1,
    medical_error: 2,
  },
};

export function getDeckProfile(playerCount: number): DeckProfile {
  if (playerCount <= 6) {
    return { ...STANDARD_PROFILE, therapies: { ...STANDARD_PROFILE.therapies } };
  }
  if (playerCount <= 8) {
    return { ...EXTENDED_PROFILE, therapies: { ...EXTENDED_PROFILE.therapies } };
  }
  return { ...MEGA_PROFILE, therapies: { ...MEGA_PROFILE.therapies } };
}

export function createDeck(playerCount: number): Card[] {
  const profile = getDeckProfile(playerCount);
  const cards: Card[] = [];

  for (const color of BASE_COLORS) {
    for (let i = 1; i <= profile.organsPerColor; i++) {
      cards.push({ id: `organ-${color}-${i}`, kind: 'organ', color });
    }
    for (let i = 1; i <= profile.virusesPerColor; i++) {
      cards.push({ id: `virus-${color}-${i}`, kind: 'virus', color });
    }
    for (let i = 1; i <= profile.vaccinesPerColor; i++) {
      cards.push({ id: `vaccine-${color}-${i}`, kind: 'vaccine', color });
    }
  }

  for (let i = 1; i <= profile.multiOrgans; i++) {
    cards.push({ id: `organ-multi-${i}`, kind: 'organ', color: 'multi' });
  }
  for (let i = 1; i <= profile.multiViruses; i++) {
    cards.push({ id: `virus-multi-${i}`, kind: 'virus', color: 'multi' });
  }
  for (let i = 1; i <= profile.multiVaccines; i++) {
    cards.push({ id: `vaccine-multi-${i}`, kind: 'vaccine', color: 'multi' });
  }

  const therapyEntries = Object.entries(profile.therapies) as [TherapyType, number][];
  for (const [therapy, count] of therapyEntries) {
    for (let i = 1; i <= count; i++) {
      cards.push({ id: `therapy-${therapy}-${i}`, kind: 'therapy', therapy });
    }
  }

  return cards;
}

export function shuffleCards<T>(cards: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
