import {
  ORGANS_TO_WIN,
  type Card,
  type EpidemicTransfer,
  type OrganCard,
  type OrganSlot,
  type OrganStatus,
  type PlayerState,
  type VaccineCard,
  type VirusCard,
} from './types.js';

export interface OrganTarget {
  playerId: string;
  organId: string;
}

export interface TransplantPair {
  playerAId: string;
  organAId: string;
  playerBId: string;
  organBId: string;
}

export function getOrganStatus(slot: OrganSlot): OrganStatus {
  if (slot.vaccines.length >= 2) return 'immunized';
  if (slot.vaccines.length === 1) return 'vaccinated';
  if (slot.viruses.length >= 1) return 'infected';
  return 'sterile';
}

export function isOrganHealthy(slot: OrganSlot): boolean {
  return getOrganStatus(slot) !== 'infected';
}

export function countHealthyOrgans(body: readonly OrganSlot[]): number {
  return body.filter(isOrganHealthy).length;
}

export function hasPlayerWon(player: PlayerState): boolean {
  return countHealthyOrgans(player.body) >= ORGANS_TO_WIN;
}

export function canPlayOrgan(player: PlayerState, card: OrganCard): boolean {
  return !player.body.some((slot) => slot.organ.color === card.color);
}

export function canVirusTargetOrgan(virus: VirusCard, slot: OrganSlot): boolean {
  const status = getOrganStatus(slot);
  if (status === 'immunized') return false;

  if (virus.color === 'multi') return true;
  if (slot.organ.color === 'multi') return true;
  if (status === 'vaccinated' && slot.vaccines[0]?.color === 'multi') return true;

  return virus.color === slot.organ.color;
}

export function canVaccineTargetOrgan(vaccine: VaccineCard, slot: OrganSlot): boolean {
  const status = getOrganStatus(slot);
  if (status === 'immunized') return false;

  if (vaccine.color === 'multi') return true;
  if (slot.organ.color === 'multi') return true;
  if (status === 'infected' && slot.viruses[0]?.color === 'multi') return true;

  return vaccine.color === slot.organ.color;
}

export function getValidVirusTargets(
  players: readonly PlayerState[],
  virus: VirusCard
): OrganTarget[] {
  const targets: OrganTarget[] = [];
  for (const player of players) {
    for (const slot of player.body) {
      if (canVirusTargetOrgan(virus, slot)) {
        targets.push({ playerId: player.id, organId: slot.organ.id });
      }
    }
  }
  return targets;
}

export function getValidVaccineTargets(
  players: readonly PlayerState[],
  vaccine: VaccineCard
): OrganTarget[] {
  const targets: OrganTarget[] = [];
  for (const player of players) {
    for (const slot of player.body) {
      if (canVaccineTargetOrgan(vaccine, slot)) {
        targets.push({ playerId: player.id, organId: slot.organ.id });
      }
    }
  }
  return targets;
}

export function canTransplantOrgans(
  playerA: PlayerState,
  slotA: OrganSlot,
  playerB: PlayerState,
  slotB: OrganSlot
): boolean {
  if (playerA.id === playerB.id) return false;
  if (getOrganStatus(slotA) === 'immunized' || getOrganStatus(slotB) === 'immunized') {
    return false;
  }

  const aWouldDuplicate = playerA.body.some(
    (s) => s.organ.id !== slotA.organ.id && s.organ.color === slotB.organ.color
  );
  if (aWouldDuplicate) return false;

  const bWouldDuplicate = playerB.body.some(
    (s) => s.organ.id !== slotB.organ.id && s.organ.color === slotA.organ.color
  );
  if (bWouldDuplicate) return false;

  return true;
}

export function getValidTransplantPairs(players: readonly PlayerState[]): TransplantPair[] {
  const pairs: TransplantPair[] = [];
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const pA = players[i];
      const pB = players[j];
      for (const sA of pA.body) {
        for (const sB of pB.body) {
          if (canTransplantOrgans(pA, sA, pB, sB)) {
            pairs.push({
              playerAId: pA.id,
              organAId: sA.organ.id,
              playerBId: pB.id,
              organBId: sB.organ.id,
            });
          }
        }
      }
    }
  }
  return pairs;
}

export function getValidOrganThiefTargets(
  players: readonly PlayerState[],
  actorId: string
): OrganTarget[] {
  const actor = players.find((p) => p.id === actorId);
  if (!actor) return [];

  const targets: OrganTarget[] = [];
  for (const player of players) {
    if (player.id === actorId) continue;
    for (const slot of player.body) {
      if (getOrganStatus(slot) === 'immunized') continue;
      if (!canPlayOrgan(actor, slot.organ)) continue;
      targets.push({ playerId: player.id, organId: slot.organ.id });
    }
  }
  return targets;
}

export function getValidMedicalErrorTargets(
  players: readonly PlayerState[],
  actorId: string
): string[] {
  return players.filter((p) => p.id !== actorId).map((p) => p.id);
}

interface EpidemicSourceNode {
  organId: string;
  virus: VirusCard;
}

interface EpidemicTargetNode {
  playerId: string;
  organId: string;
  slot: OrganSlot;
}

function canEpidemicVirusHitSterile(virus: VirusCard, target: OrganSlot): boolean {
  if (getOrganStatus(target) !== 'sterile') return false;
  if (virus.color === 'multi') return true;
  if (target.organ.color === 'multi') return true;
  return virus.color === target.organ.color;
}

function getEpidemicGraph(players: readonly PlayerState[], actorId: string): {
  sources: EpidemicSourceNode[];
  targets: EpidemicTargetNode[];
} {
  const actor = players.find((p) => p.id === actorId);
  if (!actor) return { sources: [], targets: [] };

  const sources: EpidemicSourceNode[] = actor.body
    .filter((s) => s.viruses.length === 1)
    .map((s) => ({ organId: s.organ.id, virus: s.viruses[0] }));

  const targets: EpidemicTargetNode[] = [];
  for (const p of players) {
    if (p.id === actorId) continue;
    for (const s of p.body) {
      if (getOrganStatus(s) === 'sterile') {
        targets.push({ playerId: p.id, organId: s.organ.id, slot: s });
      }
    }
  }

  return { sources, targets };
}

function maxBipartiteMatching(
  sources: readonly EpidemicSourceNode[],
  targets: readonly EpidemicTargetNode[]
): number {
  const matchTarget = new Array<number>(targets.length).fill(-1);

  const dfs = (srcIdx: number, visited: boolean[]): boolean => {
    const src = sources[srcIdx];
    for (let tIdx = 0; tIdx < targets.length; tIdx++) {
      if (visited[tIdx]) continue;
      if (!canEpidemicVirusHitSterile(src.virus, targets[tIdx].slot)) continue;
      visited[tIdx] = true;
      if (matchTarget[tIdx] === -1 || dfs(matchTarget[tIdx], visited)) {
        matchTarget[tIdx] = srcIdx;
        return true;
      }
    }
    return false;
  };

  let matched = 0;
  for (let i = 0; i < sources.length; i++) {
    const visited = new Array<boolean>(targets.length).fill(false);
    if (dfs(i, visited)) matched++;
  }
  return matched;
}

export function computeEpidemicMaxTransfers(
  players: readonly PlayerState[],
  actorId: string
): number {
  const { sources, targets } = getEpidemicGraph(players, actorId);
  return maxBipartiteMatching(sources, targets);
}

export function getValidEpidemicNextTargets(
  players: readonly PlayerState[],
  actorId: string,
  chosenTransfers: readonly EpidemicTransfer[],
  sourceOrganId: string
): OrganTarget[] {
  const { sources, targets } = getEpidemicGraph(players, actorId);
  const totalMax = maxBipartiteMatching(sources, targets);
  if (totalMax === 0) return [];

  const usedSources = new Set(chosenTransfers.map((t) => t.sourceOrganId));
  const usedTargets = new Set(chosenTransfers.map((t) => `${t.targetPlayerId}:${t.targetOrganId}`));

  if (usedSources.has(sourceOrganId)) return [];
  const sourceNode = sources.find((s) => s.organId === sourceOrganId);
  if (!sourceNode) return [];

  const remainingSourcesAfterPick = sources.filter(
    (s) => !usedSources.has(s.organId) && s.organId !== sourceOrganId
  );

  const valid: OrganTarget[] = [];
  for (const targetNode of targets) {
    const key = `${targetNode.playerId}:${targetNode.organId}`;
    if (usedTargets.has(key)) continue;
    if (!canEpidemicVirusHitSterile(sourceNode.virus, targetNode.slot)) continue;

    const remainingTargetsAfterPick = targets.filter(
      (t) =>
        !usedTargets.has(`${t.playerId}:${t.organId}`) &&
        `${t.playerId}:${t.organId}` !== key
    );

    const possibleTotal =
      chosenTransfers.length +
      1 +
      maxBipartiteMatching(remainingSourcesAfterPick, remainingTargetsAfterPick);

    if (possibleTotal === totalMax) {
      valid.push({ playerId: targetNode.playerId, organId: targetNode.organId });
    }
  }

  return valid;
}

export function validateEpidemicTransfers(
  players: readonly PlayerState[],
  actorId: string,
  transfers: readonly EpidemicTransfer[]
): { ok: true } | { ok: false; error: string } {
  const { sources, targets } = getEpidemicGraph(players, actorId);
  const maxPossible = maxBipartiteMatching(sources, targets);

  if (maxPossible === 0) {
    return { ok: false, error: 'Brak możliwych celów do przeniesienia wirusów kartą Apsik!.' };
  }
  if (transfers.length !== maxPossible) {
    return {
      ok: false,
      error: `Musisz przenieść maksymalną możliwą liczbę wirusów (${maxPossible}).`,
    };
  }

  const usedSources = new Set<string>();
  const usedTargets = new Set<string>();

  for (const tr of transfers) {
    if (usedSources.has(tr.sourceOrganId)) {
      return { ok: false, error: 'Nie można przenieść wirusa z tego samego organu dwa razy.' };
    }
    const targetKey = `${tr.targetPlayerId}:${tr.targetOrganId}`;
    if (usedTargets.has(targetKey)) {
      return { ok: false, error: 'Nie można przenieść dwóch wirusów na ten sam organ.' };
    }

    const src = sources.find((s) => s.organId === tr.sourceOrganId);
    if (!src) {
      return { ok: false, error: 'Wybrany organ źródłowy nie ma wirusa.' };
    }
    const tgt = targets.find(
      (t) => t.playerId === tr.targetPlayerId && t.organId === tr.targetOrganId
    );
    if (!tgt) {
      return {
        ok: false,
        error: 'Cel karty Apsik! musi być zdrowym (sterylnym) organem innego gracza.',
      };
    }
    if (!canEpidemicVirusHitSterile(src.virus, tgt.slot)) {
      return { ok: false, error: 'Kolor wirusa nie pasuje do wybranego organu docelowego.' };
    }

    usedSources.add(tr.sourceOrganId);
    usedTargets.add(targetKey);
  }

  return { ok: true };
}

export function isCardPlayable(
  players: readonly PlayerState[],
  actorId: string,
  card: Card
): boolean {
  const actor = players.find((p) => p.id === actorId);
  if (!actor) return false;

  switch (card.kind) {
    case 'organ':
      return canPlayOrgan(actor, card);
    case 'virus':
      return getValidVirusTargets(players, card).length > 0;
    case 'vaccine':
      return getValidVaccineTargets(players, card).length > 0;
    case 'therapy':
      switch (card.therapy) {
        case 'transplant':
          return getValidTransplantPairs(players).length > 0;
        case 'organ_thief':
          return getValidOrganThiefTargets(players, actorId).length > 0;
        case 'epidemic':
          return computeEpidemicMaxTransfers(players, actorId) > 0;
        case 'latex_glove':
          return players.length >= 2;
        case 'medical_error':
          return getValidMedicalErrorTargets(players, actorId).length > 0;
      }
  }
}
