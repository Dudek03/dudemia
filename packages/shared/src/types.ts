export type BaseColor = 'red' | 'green' | 'blue' | 'yellow';
export type OrganColor = BaseColor | 'multi';

export type CardKind = 'organ' | 'virus' | 'vaccine' | 'therapy';

export type TherapyType =
  | 'transplant'
  | 'organ_thief'
  | 'epidemic'
  | 'latex_glove'
  | 'medical_error';

export interface OrganCard {
  id: string;
  kind: 'organ';
  color: OrganColor;
}

export interface VirusCard {
  id: string;
  kind: 'virus';
  color: OrganColor;
}

export interface VaccineCard {
  id: string;
  kind: 'vaccine';
  color: OrganColor;
}

export interface TherapyCard {
  id: string;
  kind: 'therapy';
  therapy: TherapyType;
}

export type Card = OrganCard | VirusCard | VaccineCard | TherapyCard;

export type OrganStatus = 'sterile' | 'infected' | 'vaccinated' | 'immunized';

export interface OrganSlot {
  organ: OrganCard;
  viruses: VirusCard[];
  vaccines: VaccineCard[];
}

export interface PlayerState {
  id: string;
  nickname: string;
  hand: Card[];
  body: OrganSlot[];
  connected: boolean;
}

export interface ActionLogEntry {
  id: string;
  timestamp: number;
  actorId: string | null;
  type:
    | 'game_start'
    | 'play_organ'
    | 'infect'
    | 'destroy_vaccine'
    | 'destroy_organ'
    | 'vaccinate'
    | 'cure'
    | 'immunize'
    | 'transplant'
    | 'organ_thief'
    | 'epidemic'
    | 'latex_glove'
    | 'medical_error'
    | 'discard'
    | 'auto_discard'
    | 'deck_reshuffle'
    | 'player_removed'
    | 'win';
  message: string;
}

export type DeckTier = 'standard' | 'extended' | 'mega';

export interface DeckProfile {
  tier: DeckTier;
  label: string;
  minPlayers: number;
  maxPlayers: number;
  totalCards: number;
  organsPerColor: number;
  multiOrgans: number;
  virusesPerColor: number;
  multiViruses: number;
  vaccinesPerColor: number;
  multiVaccines: number;
  therapies: Record<TherapyType, number>;
}

export type GamePhase = 'playing' | 'finished';

export interface GameState {
  phase: GamePhase;
  players: PlayerState[];
  currentPlayerIndex: number;
  drawPile: Card[];
  discardPile: Card[];
  winnerId: string | null;
  turnNumber: number;
  deckProfile: DeckProfile;
  log: ActionLogEntry[];
}

export interface SanitizedPlayerState {
  id: string;
  nickname: string;
  handCount: number;
  body: OrganSlot[];
  connected: boolean;
}

export interface ClientGameState {
  phase: GamePhase;
  myPlayerId: string;
  myHand: Card[];
  players: SanitizedPlayerState[];
  currentPlayerIndex: number;
  drawPileCount: number;
  discardPileCount: number;
  topDiscard: Card | null;
  winnerId: string | null;
  turnNumber: number;
  deckProfile: DeckProfile;
  log: ActionLogEntry[];
}

export interface EpidemicTransfer {
  sourceOrganId: string;
  targetPlayerId: string;
  targetOrganId: string;
}

export type PlayCardPayload =
  | { cardId: string; kind: 'organ' }
  | { cardId: string; kind: 'virus'; targetPlayerId: string; targetOrganId: string }
  | { cardId: string; kind: 'vaccine'; targetPlayerId: string; targetOrganId: string }
  | {
      cardId: string;
      kind: 'transplant';
      playerAId: string;
      organAId: string;
      playerBId: string;
      organBId: string;
    }
  | { cardId: string; kind: 'organ_thief'; targetPlayerId: string; targetOrganId: string }
  | { cardId: string; kind: 'epidemic'; transfers: EpidemicTransfer[] }
  | { cardId: string; kind: 'latex_glove' }
  | { cardId: string; kind: 'medical_error'; targetPlayerId: string };

export interface ActionResult {
  ok: true;
  state: GameState;
}

export interface ActionError {
  ok: false;
  error: string;
}

export type EngineResult = ActionResult | ActionError;

// Room & Multiplayer shared contracts
export type TurnTimerOption = 0 | 30 | 45 | 60 | 90;

export interface RoomSettings {
  turnTimerSeconds: TurnTimerOption;
}

export interface LobbyPlayer {
  id: string;
  nickname: string;
  isHost: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  hostId: string;
  players: LobbyPlayer[];
  settings: RoomSettings;
  deckProfile: DeckProfile;
  turnDeadline: number | null;
  game: ClientGameState | null;
}

export interface RoomJoinResponse {
  ok: boolean;
  error?: string;
  roomCode?: string;
  playerId?: string;
  sessionToken?: string;
  snapshot?: RoomSnapshot;
}

export interface SimpleResponse {
  ok: boolean;
  error?: string;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const HAND_SIZE = 3;
export const ORGANS_TO_WIN = 4;
export const BASE_COLORS: readonly BaseColor[] = ['red', 'green', 'blue', 'yellow'] as const;
export const ALL_ORGAN_COLORS: readonly OrganColor[] = ['red', 'green', 'blue', 'yellow', 'multi'] as const;
