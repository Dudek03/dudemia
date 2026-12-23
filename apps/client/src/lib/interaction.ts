import {
  computeEpidemicMaxTransfers,
  getValidEpidemicNextTargets,
  getValidMedicalErrorTargets,
  getValidOrganThiefTargets,
  getValidTransplantPairs,
  getValidVaccineTargets,
  getValidVirusTargets,
  type Card,
  type ClientGameState,
  type EpidemicTransfer,
  type PlayCardPayload,
  type PlayerState,
} from '@wirus/shared';

export interface TransplantStep {
  playerAId: string;
  organAId: string;
}

export interface InteractionState {
  mode: 'idle' | 'play_card' | 'discard';
  selectedCard: Card | null;
  transplantFirst: TransplantStep | null;
  epidemicTransfers: EpidemicTransfer[];
  epidemicActiveSourceOrganId: string | null;
  discardIds: string[];
}

export function createInitialInteraction(): InteractionState {
  return {
    mode: 'idle',
    selectedCard: null,
    transplantFirst: null,
    epidemicTransfers: [],
    epidemicActiveSourceOrganId: null,
    discardIds: [],
  };
}

function toPseudoPlayers(game: ClientGameState): PlayerState[] {
  return game.players.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    hand: p.id === game.myPlayerId ? game.myHand : [],
    body: p.body,
    connected: p.connected,
  }));
}

export function selectCard(
  _game: ClientGameState,
  state: InteractionState,
  card: Card
): InteractionState {
  if (state.mode === 'play_card' && state.selectedCard?.id === card.id) {
    return createInitialInteraction();
  }
  return {
    mode: 'play_card',
    selectedCard: card,
    transplantFirst: null,
    epidemicTransfers: [],
    epidemicActiveSourceOrganId: null,
    discardIds: [],
  };
}

export function toggleDiscardMode(state: InteractionState): InteractionState {
  if (state.mode === 'discard') {
    return createInitialInteraction();
  }
  return {
    ...createInitialInteraction(),
    mode: 'discard',
  };
}

export function toggleDiscardCard(state: InteractionState, cardId: string): InteractionState {
  if (state.mode !== 'discard') return state;
  const exists = state.discardIds.includes(cardId);
  return {
    ...state,
    discardIds: exists
      ? state.discardIds.filter((id) => id !== cardId)
      : [...state.discardIds, cardId],
  };
}

export function getHighlightedOrgans(
  game: ClientGameState,
  state: InteractionState
): Set<string> {
  const result = new Set<string>();
  if (state.mode !== 'play_card' || !state.selectedCard) return result;

  const players = toPseudoPlayers(game);
  const card = state.selectedCard;

  if (card.kind === 'virus') {
    for (const t of getValidVirusTargets(players, card)) {
      result.add(`${t.playerId}:${t.organId}`);
    }
    return result;
  }

  if (card.kind === 'vaccine') {
    for (const t of getValidVaccineTargets(players, card)) {
      result.add(`${t.playerId}:${t.organId}`);
    }
    return result;
  }

  if (card.kind === 'therapy' && card.therapy === 'organ_thief') {
    for (const t of getValidOrganThiefTargets(players, game.myPlayerId)) {
      result.add(`${t.playerId}:${t.organId}`);
    }
    return result;
  }

  if (card.kind === 'therapy' && card.therapy === 'transplant') {
    const pairs = getValidTransplantPairs(players);
    if (!state.transplantFirst) {
      for (const pair of pairs) {
        result.add(`${pair.playerAId}:${pair.organAId}`);
        result.add(`${pair.playerBId}:${pair.organBId}`);
      }
    } else {
      const { playerAId, organAId } = state.transplantFirst;
      for (const pair of pairs) {
        if (pair.playerAId === playerAId && pair.organAId === organAId) {
          result.add(`${pair.playerBId}:${pair.organBId}`);
        } else if (pair.playerBId === playerAId && pair.organBId === organAId) {
          result.add(`${pair.playerAId}:${pair.organAId}`);
        }
      }
    }
    return result;
  }

  if (card.kind === 'therapy' && card.therapy === 'epidemic') {
    const me = players.find((p) => p.id === game.myPlayerId);
    if (!me) return result;

    if (!state.epidemicActiveSourceOrganId) {
      // Highlight actor's infected organs that still have valid next targets
      for (const slot of me.body) {
        if (slot.viruses.length === 1) {
          const validTargets = getValidEpidemicNextTargets(
            players,
            game.myPlayerId,
            state.epidemicTransfers,
            slot.organ.id
          );
          if (validTargets.length > 0) {
            result.add(`${game.myPlayerId}:${slot.organ.id}`);
          }
        }
      }
    } else {
      // Highlight valid opponent sterile organs for the active source virus
      const validTargets = getValidEpidemicNextTargets(
        players,
        game.myPlayerId,
        state.epidemicTransfers,
        state.epidemicActiveSourceOrganId
      );
      for (const t of validTargets) {
        result.add(`${t.playerId}:${t.organId}`);
      }
    }
    return result;
  }

  return result;
}

export function getHighlightedPlayers(
  game: ClientGameState,
  state: InteractionState
): Set<string> {
  const result = new Set<string>();
  if (
    state.mode === 'play_card' &&
    state.selectedCard?.kind === 'therapy' &&
    state.selectedCard.therapy === 'medical_error'
  ) {
    for (const id of getValidMedicalErrorTargets(toPseudoPlayers(game), game.myPlayerId)) {
      result.add(id);
    }
  }
  return result;
}

export function handleOrganClick(
  game: ClientGameState,
  state: InteractionState,
  playerId: string,
  organId: string
): { interaction: InteractionState; payload?: PlayCardPayload } {
  if (state.mode !== 'play_card' || !state.selectedCard) {
    return { interaction: state };
  }

  const card = state.selectedCard;
  const highlighted = getHighlightedOrgans(game, state);
  const key = `${playerId}:${organId}`;

  if (card.kind === 'virus') {
    if (!highlighted.has(key)) return { interaction: state };
    return {
      interaction: createInitialInteraction(),
      payload: {
        cardId: card.id,
        kind: 'virus',
        targetPlayerId: playerId,
        targetOrganId: organId,
      },
    };
  }

  if (card.kind === 'vaccine') {
    if (!highlighted.has(key)) return { interaction: state };
    return {
      interaction: createInitialInteraction(),
      payload: {
        cardId: card.id,
        kind: 'vaccine',
        targetPlayerId: playerId,
        targetOrganId: organId,
      },
    };
  }

  if (card.kind === 'therapy' && card.therapy === 'organ_thief') {
    if (!highlighted.has(key)) return { interaction: state };
    return {
      interaction: createInitialInteraction(),
      payload: {
        cardId: card.id,
        kind: 'organ_thief',
        targetPlayerId: playerId,
        targetOrganId: organId,
      },
    };
  }

  if (card.kind === 'therapy' && card.therapy === 'transplant') {
    if (
      state.transplantFirst &&
      state.transplantFirst.playerAId === playerId &&
      state.transplantFirst.organAId === organId
    ) {
      return {
        interaction: { ...state, transplantFirst: null },
      };
    }
    if (!highlighted.has(key)) return { interaction: state };

    if (!state.transplantFirst) {
      return {
        interaction: {
          ...state,
          transplantFirst: { playerAId: playerId, organAId: organId },
        },
      };
    }

    return {
      interaction: createInitialInteraction(),
      payload: {
        cardId: card.id,
        kind: 'transplant',
        playerAId: state.transplantFirst.playerAId,
        organAId: state.transplantFirst.organAId,
        playerBId: playerId,
        organBId: organId,
      },
    };
  }

  if (card.kind === 'therapy' && card.therapy === 'epidemic') {
    if (
      state.epidemicActiveSourceOrganId &&
      playerId === game.myPlayerId &&
      organId === state.epidemicActiveSourceOrganId
    ) {
      return { interaction: { ...state, epidemicActiveSourceOrganId: null } };
    }
    if (!highlighted.has(key)) return { interaction: state };

    if (!state.epidemicActiveSourceOrganId) {
      return {
        interaction: {
          ...state,
          epidemicActiveSourceOrganId: organId,
        },
      };
    }

    const nextTransfers: EpidemicTransfer[] = [
      ...state.epidemicTransfers,
      {
        sourceOrganId: state.epidemicActiveSourceOrganId,
        targetPlayerId: playerId,
        targetOrganId: organId,
      },
    ];
    const maxTransfers = computeEpidemicMaxTransfers(toPseudoPlayers(game), game.myPlayerId);

    if (nextTransfers.length >= maxTransfers) {
      return {
        interaction: createInitialInteraction(),
        payload: {
          cardId: card.id,
          kind: 'epidemic',
          transfers: nextTransfers,
        },
      };
    }

    return {
      interaction: {
        ...state,
        epidemicTransfers: nextTransfers,
        epidemicActiveSourceOrganId: null,
      },
    };
  }

  return { interaction: state };
}

export function handlePlayerPanelClick(
  game: ClientGameState,
  state: InteractionState,
  playerId: string
): { interaction: InteractionState; payload?: PlayCardPayload } {
  if (
    state.mode !== 'play_card' ||
    !state.selectedCard ||
    state.selectedCard.kind !== 'therapy' ||
    state.selectedCard.therapy !== 'medical_error'
  ) {
    return { interaction: state };
  }

  const highlighted = getHighlightedPlayers(game, state);
  if (!highlighted.has(playerId)) return { interaction: state };

  return {
    interaction: createInitialInteraction(),
    payload: {
      cardId: state.selectedCard.id,
      kind: 'medical_error',
      targetPlayerId: playerId,
    },
  };
}

export function getInteractionPrompt(
  game: ClientGameState,
  state: InteractionState
): string | null {
  if (state.mode === 'discard') {
    const count = state.discardIds.length;
    return count === 0
      ? 'Tryb odrzucania: wybierz 1–3 karty z ręki i zatwierdź.'
      : `Wybrano ${count} do odrzucenia — kliknij „Odrzuć wybrane”.`;
  }

  if (state.mode !== 'play_card' || !state.selectedCard) return null;
  const card = state.selectedCard;

  switch (card.kind) {
    case 'organ':
      return 'Kliknij „Zagraj organ” lub swoje ciało, aby wyłożyć ten organ.';
    case 'virus':
      return 'Wybierz podświetlony organ, aby go zarazić, zniszczyć szczepionkę lub usunąć.';
    case 'vaccine':
      return 'Wybierz podświetlony organ, aby go wyleczyć, zaszczepić lub uodpornić.';
    case 'therapy':
      switch (card.therapy) {
        case 'transplant':
          return state.transplantFirst
            ? 'Przeszczep (2/2): wybierz 2. podświetlony organ do zamiany.'
            : 'Przeszczep (1/2): wybierz 1. podświetlony organ do zamiany.';
        case 'organ_thief':
          return 'Złodziej organów: kliknij podświetlony organ rywala, aby go ukraść.';
        case 'epidemic': {
          const maxT = computeEpidemicMaxTransfers(toPseudoPlayers(game), game.myPlayerId);
          const done = state.epidemicTransfers.length;
          return state.epidemicActiveSourceOrganId
            ? `Epidemia (${done + 1}/${maxT}): wybierz podświetlony sterylny organ przeciwnika.`
            : `Epidemia (${done + 1}/${maxT}): wybierz swój podświetlony zarażony organ.`;
        }
        case 'latex_glove':
          return 'Rękawica lateksowa: kliknij „Użyj terapii”, aby pozbawić rywali kart na ręce.';
        case 'medical_error':
          return 'Błąd lekarski: kliknij panel przeciwnika, z którym chcesz zamienić całe ciało.';
      }
  }
}
