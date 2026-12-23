import { describe, it, expect } from 'vitest';
import {
  getOrganStatus,
  isOrganHealthy,
  countHealthyOrgans,
  hasPlayerWon,
  canPlayOrgan,
  canVirusTargetOrgan,
  canVaccineTargetOrgan,
  getValidVirusTargets,
  getValidVaccineTargets,
  getValidTransplantPairs,
  getValidOrganThiefTargets,
  getValidMedicalErrorTargets,
  computeEpidemicMaxTransfers,
  getValidEpidemicNextTargets,
  validateEpidemicTransfers,
  isCardPlayable,
} from './rules.js';
import type {
  OrganCard,
  OrganColor,
  OrganSlot,
  PlayerState,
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

const player = (id: string, body: OrganSlot[] = []): PlayerState => ({
  id,
  nickname: id,
  hand: [],
  body,
  connected: true,
});

describe('organ status & win rules', () => {
  it('derives sterile, infected, vaccinated, and immunized statuses accurately', () => {
    expect(getOrganStatus(slot(organ('o1', 'red')))).toBe('sterile');
    expect(getOrganStatus(slot(organ('o2', 'red'), { viruses: [virus('v1', 'red')] }))).toBe('infected');
    expect(getOrganStatus(slot(organ('o3', 'red'), { vaccines: [vaccine('va1', 'red')] }))).toBe('vaccinated');
    expect(
      getOrganStatus(
        slot(organ('o4', 'red'), { vaccines: [vaccine('va1', 'red'), vaccine('va2', 'red')] })
      )
    ).toBe('immunized');
  });

  it('considers sterile, vaccinated, and immunized healthy, but not infected', () => {
    expect(isOrganHealthy(slot(organ('o1', 'red')))).toBe(true);
    expect(isOrganHealthy(slot(organ('o2', 'red'), { vaccines: [vaccine('va1', 'red')] }))).toBe(true);
    expect(
      isOrganHealthy(
        slot(organ('o3', 'red'), { vaccines: [vaccine('va1', 'red'), vaccine('va2', 'red')] })
      )
    ).toBe(true);
    expect(isOrganHealthy(slot(organ('o4', 'red'), { viruses: [virus('v1', 'red')] }))).toBe(false);
  });

  it('wins with 4 healthy organs even when a 5th organ (with multicolor) is infected', () => {
    const p = player('p1', [
      slot(organ('o1', 'red')),
      slot(organ('o2', 'green'), { vaccines: [vaccine('va1', 'green')] }),
      slot(organ('o3', 'blue'), { vaccines: [vaccine('va2', 'blue'), vaccine('va3', 'blue')] }),
      slot(organ('o4', 'multi')),
      slot(organ('o5', 'yellow'), { viruses: [virus('v1', 'yellow')] }),
    ]);

    expect(countHealthyOrgans(p.body)).toBe(4);
    expect(hasPlayerWon(p)).toBe(true);
  });

  it('does not win with 3 healthy and 1 infected organ', () => {
    const p = player('p1', [
      slot(organ('o1', 'red')),
      slot(organ('o2', 'green')),
      slot(organ('o3', 'blue')),
      slot(organ('o4', 'yellow'), { viruses: [virus('v1', 'yellow')] }),
    ]);

    expect(countHealthyOrgans(p.body)).toBe(3);
    expect(hasPlayerWon(p)).toBe(false);
  });
});

describe('canPlayOrgan', () => {
  it('allows playing an organ of a color not yet in body, including multicolor as 5th organ', () => {
    const p = player('p1', [
      slot(organ('o1', 'red')),
      slot(organ('o2', 'green')),
      slot(organ('o3', 'blue')),
      slot(organ('o4', 'yellow')),
    ]);

    expect(canPlayOrgan(p, organ('o5', 'multi'))).toBe(true);
    expect(canPlayOrgan(p, organ('o6', 'red'))).toBe(false);
  });

  it('forbids having two multicolor organs in the same body (scaled decks)', () => {
    const p = player('p1', [slot(organ('o1', 'multi'))]);
    expect(canPlayOrgan(p, organ('o2', 'multi'))).toBe(false);
  });
});

describe('canVirusTargetOrgan', () => {
  it('allows matching color virus on sterile, infected, or vaccinated organ, but blocks immunized', () => {
    const vRed = virus('v1', 'red');
    expect(canVirusTargetOrgan(vRed, slot(organ('o1', 'red')))).toBe(true);
    expect(canVirusTargetOrgan(vRed, slot(organ('o1', 'red'), { viruses: [virus('v0', 'red')] }))).toBe(true);
    expect(canVirusTargetOrgan(vRed, slot(organ('o1', 'red'), { vaccines: [vaccine('va1', 'red')] }))).toBe(true);
    expect(
      canVirusTargetOrgan(
        vRed,
        slot(organ('o1', 'red'), { vaccines: [vaccine('va1', 'red'), vaccine('va2', 'red')] })
      )
    ).toBe(false);
  });

  it('rejects mismatched color on normal organ, unless virus, organ, or attached vaccine is multicolor', () => {
    const vGreen = virus('v1', 'green');
    expect(canVirusTargetOrgan(vGreen, slot(organ('o1', 'red')))).toBe(false);
    expect(canVirusTargetOrgan(virus('vm', 'multi'), slot(organ('o1', 'red')))).toBe(true);
    expect(canVirusTargetOrgan(vGreen, slot(organ('om', 'multi')))).toBe(true);
    // Multicolor vaccine on red organ can be destroyed by ANY virus color
    expect(
      canVirusTargetOrgan(vGreen, slot(organ('o1', 'red'), { vaccines: [vaccine('vam', 'multi')] }))
    ).toBe(true);
    // Multicolor organ with red virus can be destroyed by a green virus
    expect(
      canVirusTargetOrgan(vGreen, slot(organ('om', 'multi'), { viruses: [virus('vr', 'red')] }))
    ).toBe(true);
    // Red organ with multicolor virus CANNOT be destroyed by green virus (green doesn't match red organ)
    expect(
      canVirusTargetOrgan(vGreen, slot(organ('o1', 'red'), { viruses: [virus('vm', 'multi')] }))
    ).toBe(false);
  });
});

describe('canVaccineTargetOrgan', () => {
  it('allows matching color vaccine on sterile, infected, or vaccinated organ, but blocks immunized', () => {
    const vaBlue = vaccine('va1', 'blue');
    expect(canVaccineTargetOrgan(vaBlue, slot(organ('o1', 'blue')))).toBe(true);
    expect(canVaccineTargetOrgan(vaBlue, slot(organ('o1', 'blue'), { viruses: [virus('v1', 'blue')] }))).toBe(true);
    expect(canVaccineTargetOrgan(vaBlue, slot(organ('o1', 'blue'), { vaccines: [vaccine('va0', 'blue')] }))).toBe(true);
    expect(
      canVaccineTargetOrgan(
        vaBlue,
        slot(organ('o1', 'blue'), { vaccines: [vaccine('va0', 'blue'), vaccine('va2', 'blue')] })
      )
    ).toBe(false);
  });

  it('supports multicolor vaccine, multicolor organ, and curing multicolor virus with any vaccine', () => {
    const vaYellow = vaccine('va1', 'yellow');
    expect(canVaccineTargetOrgan(vaYellow, slot(organ('o1', 'red')))).toBe(false);
    expect(canVaccineTargetOrgan(vaccine('vam', 'multi'), slot(organ('o1', 'red')))).toBe(true);
    expect(canVaccineTargetOrgan(vaYellow, slot(organ('om', 'multi')))).toBe(true);
    // Any vaccine cures a multicolor virus on a red organ
    expect(
      canVaccineTargetOrgan(vaYellow, slot(organ('o1', 'red'), { viruses: [virus('vm', 'multi')] }))
    ).toBe(true);
    // Multicolor organ with blue vaccine can be immunized with yellow vaccine
    expect(
      canVaccineTargetOrgan(vaYellow, slot(organ('om', 'multi'), { vaccines: [vaccine('vab', 'blue')] }))
    ).toBe(true);
  });
});

describe('target enumeration helpers', () => {
  it('getValidVirusTargets and getValidVaccineTargets return targets across all players (including self)', () => {
    const p1 = player('p1', [slot(organ('o1', 'red'))]);
    const p2 = player('p2', [
      slot(organ('o2', 'red')),
      slot(organ('o3', 'green')),
    ]);
    const virusTargets = getValidVirusTargets([p1, p2], virus('v1', 'red'));
    expect(virusTargets).toEqual([
      { playerId: 'p1', organId: 'o1' },
      { playerId: 'p2', organId: 'o2' },
    ]);

    const vaccineTargets = getValidVaccineTargets([p1, p2], vaccine('va1', 'green'));
    expect(vaccineTargets).toEqual([{ playerId: 'p2', organId: 'o3' }]);
  });

  it('getValidTransplantPairs allows swapping between any two distinct players while forbidding immunized & duplicates', () => {
    const p1 = player('p1', [
      slot(organ('o1', 'red')),
      slot(organ('o2', 'blue'), { vaccines: [vaccine('va1', 'blue'), vaccine('va2', 'blue')] }),
    ]);
    const p2 = player('p2', [
      slot(organ('o3', 'red'), { viruses: [virus('v1', 'red')] }),
      slot(organ('o4', 'green')),
    ]);
    const p3 = player('p3', [slot(organ('o5', 'yellow'))]);

    const pairs = getValidTransplantPairs([p1, p2, p3]);
    // p1(red) <-> p2(red) is ALLOWED (same color swap!)
    expect(pairs).toContainEqual({
      playerAId: 'p1',
      organAId: 'o1',
      playerBId: 'p2',
      organBId: 'o3',
    });
    // p1(red) <-> p2(green) is FORBIDDEN because p2 already has red!
    expect(pairs).not.toContainEqual({
      playerAId: 'p1',
      organAId: 'o1',
      playerBId: 'p2',
      organBId: 'o4',
    });
    // p1(blue immunized) cannot be swapped at all
    expect(pairs.some((p) => p.organAId === 'o2' || p.organBId === 'o2')).toBe(false);
    // p2(green) <-> p3(yellow) is ALLOWED even though acting player might be p1
    expect(pairs).toContainEqual({
      playerAId: 'p2',
      organAId: 'o4',
      playerBId: 'p3',
      organBId: 'o5',
    });
  });

  it('getValidOrganThiefTargets excludes own organs, immunized organs, and duplicate colors', () => {
    const p1 = player('p1', [slot(organ('o1', 'red'))]);
    const p2 = player('p2', [
      slot(organ('o2', 'red')),
      slot(organ('o3', 'green')),
      slot(organ('o4', 'blue'), { vaccines: [vaccine('va1', 'blue'), vaccine('va2', 'blue')] }),
      slot(organ('o5', 'yellow'), { viruses: [virus('v1', 'yellow')] }),
    ]);

    expect(getValidOrganThiefTargets([p1, p2], 'p1')).toEqual([
      { playerId: 'p2', organId: 'o3' },
      { playerId: 'p2', organId: 'o5' },
    ]);
  });

  it('getValidMedicalErrorTargets returns all other players even if bodies are empty', () => {
    const players = [player('p1'), player('p2'), player('p3')];
    expect(getValidMedicalErrorTargets(players, 'p1')).toEqual(['p2', 'p3']);
  });
});

describe('Epidemic matching & validation rules', () => {
  it('computes exact maximum matching when multicolor virus must avoid blocking a colored virus', () => {
    // Actor has: red organ with red virus + multi organ with multi virus
    // Opponent has: red sterile organ + green sterile organ
    // Maximum transfers = 2 (red virus -> red organ, multi virus -> green organ)
    const actor = player('p1', [
      slot(organ('a-red', 'red'), { viruses: [virus('v-red', 'red')] }),
      slot(organ('a-multi', 'multi'), { viruses: [virus('v-multi', 'multi')] }),
    ]);
    const opp = player('p2', [
      slot(organ('o-red', 'red')),
      slot(organ('o-green', 'green')),
    ]);

    expect(computeEpidemicMaxTransfers([actor, opp], 'p1')).toBe(2);

    // If user tries to put multi virus onto o-red first, red virus has nowhere to go -> blocked!
    const validNextForMulti = getValidEpidemicNextTargets([actor, opp], 'p1', [], 'a-multi');
    expect(validNextForMulti).toEqual([{ playerId: 'p2', organId: 'o-green' }]);

    // Valid full selection of size 2 passes validation
    expect(
      validateEpidemicTransfers([actor, opp], 'p1', [
        { sourceOrganId: 'a-red', targetPlayerId: 'p2', targetOrganId: 'o-red' },
        { sourceOrganId: 'a-multi', targetPlayerId: 'p2', targetOrganId: 'o-green' },
      ]).ok
    ).toBe(true);

    // Suboptimal selection of size 1 fails validation ("Przenieś tyle wirusów, ile możesz")
    expect(
      validateEpidemicTransfers([actor, opp], 'p1', [
        { sourceOrganId: 'a-multi', targetPlayerId: 'p2', targetOrganId: 'o-red' },
      ]).ok
    ).toBe(false);
  });

  it('cannot transfer viruses onto vaccinated, immunized, or already infected organs', () => {
    const actor = player('p1', [
      slot(organ('a-red', 'red'), { viruses: [virus('v-red', 'red')] }),
    ]);
    const opp = player('p2', [
      slot(organ('o-vac', 'red'), { vaccines: [vaccine('va1', 'red')] }),
      slot(organ('o-inf', 'multi'), { viruses: [virus('v2', 'green')] }),
      slot(organ('o-imm', 'multi'), { vaccines: [vaccine('va2', 'red'), vaccine('va3', 'blue')] }),
    ]);

    expect(computeEpidemicMaxTransfers([actor, opp], 'p1')).toBe(0);
    expect(isCardPlayable([actor, opp], 'p1', therapy('t1', 'epidemic'))).toBe(false);
  });

  it('allows transferring a colored virus from a multicolor organ onto a matching sterile organ', () => {
    const actor = player('p1', [
      slot(organ('a-multi', 'multi'), { viruses: [virus('v-blue', 'blue')] }),
    ]);
    const opp = player('p2', [slot(organ('o-blue', 'blue'))]);

    expect(computeEpidemicMaxTransfers([actor, opp], 'p1')).toBe(1);
    expect(
      validateEpidemicTransfers([actor, opp], 'p1', [
        { sourceOrganId: 'a-multi', targetPlayerId: 'p2', targetOrganId: 'o-blue' },
      ]).ok
    ).toBe(true);
  });
});

describe('isCardPlayable', () => {
  it('checks playability for every card kind', () => {
    const p1 = player('p1', [slot(organ('o1', 'red'))]);
    const p2 = player('p2', [slot(organ('o2', 'green'))]);
    const players = [p1, p2];

    expect(isCardPlayable(players, 'p1', organ('new-red', 'red'))).toBe(false);
    expect(isCardPlayable(players, 'p1', organ('new-blue', 'blue'))).toBe(true);
    expect(isCardPlayable(players, 'p1', virus('v-blue', 'blue'))).toBe(false);
    expect(isCardPlayable(players, 'p1', virus('v-green', 'green'))).toBe(true);
    expect(isCardPlayable(players, 'p1', vaccine('va-red', 'red'))).toBe(true);
    expect(isCardPlayable(players, 'p1', therapy('t-glove', 'latex_glove'))).toBe(true);
    expect(isCardPlayable(players, 'p1', therapy('t-err', 'medical_error'))).toBe(true);
    expect(isCardPlayable(players, 'p1', therapy('t-thief', 'organ_thief'))).toBe(true);
    expect(isCardPlayable(players, 'p1', therapy('t-trans', 'transplant'))).toBe(true);
    expect(isCardPlayable(players, 'p1', therapy('t-epi', 'epidemic'))).toBe(false);
  });
});
