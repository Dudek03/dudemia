import { randomBytes } from 'node:crypto';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  createGame,
  discardCards,
  getDeckProfile,
  playCard,
  removePlayerFromGame,
  sanitizeGameStateForPlayer,
  type GameState,
  type PlayCardPayload,
  type RoomSettings,
  type RoomSnapshot,
  type TurnTimerOption,
} from '@wirus/shared';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;
const VALID_TIMER_OPTIONS: readonly TurnTimerOption[] = [0, 30, 45, 60, 90];

export function generateRoomCode(): string {
  const bytes = randomBytes(ROOM_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

function generateId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}

function normalizeNickname(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1) {
    return { ok: false, error: 'Podaj swój nick (minimum 1 znak).' };
  }
  if (trimmed.length > 20) {
    return { ok: false, error: 'Nick może mieć maksymalnie 20 znaków.' };
  }
  return { ok: true, value: trimmed };
}

interface RoomMember {
  id: string;
  nickname: string;
  sessionToken: string;
  socketId: string | null;
  connected: boolean;
}

interface RoomRecord {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  hostId: string;
  members: RoomMember[];
  settings: RoomSettings;
  game: GameState | null;
  turnDeadline: number | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
}

export interface RoomManagerOptions {
  onRoomUpdated?: (roomCode: string) => void;
  rng?: () => number;
}

export type JoinResult =
  | {
      ok: true;
      roomCode: string;
      playerId: string;
      sessionToken: string;
      snapshot: RoomSnapshot;
    }
  | { ok: false; error: string };

export type ActionStatus =
  | { ok: true; roomCode: string }
  | { ok: false; error: string };

export class RoomManager {
  private rooms = new Map<string, RoomRecord>();
  private socketIndex = new Map<string, { roomCode: string; playerId: string }>();
  private onRoomUpdated?: (roomCode: string) => void;
  private rng: () => number;

  constructor(options: RoomManagerOptions = {}) {
    this.onRoomUpdated = options.onRoomUpdated;
    this.rng = options.rng ?? Math.random;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearTurnTimer(room);
    }
    this.rooms.clear();
    this.socketIndex.clear();
  }

  private createUniqueCode(): string {
    for (let i = 0; i < 100; i++) {
      const candidate = generateRoomCode();
      if (!this.rooms.has(candidate)) return candidate;
    }
    return generateRoomCode();
  }

  private clearTurnTimer(room: RoomRecord): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    room.turnDeadline = null;
  }

  private scheduleTurnTimer(room: RoomRecord): void {
    this.clearTurnTimer(room);
    if (room.status !== 'playing' || !room.game || room.settings.turnTimerSeconds <= 0) {
      return;
    }

    const durationMs = room.settings.turnTimerSeconds * 1000;
    room.turnDeadline = Date.now() + durationMs;
    const expectedTurn = room.game.turnNumber;

    room.turnTimer = setTimeout(() => {
      this.handleTurnTimeout(room.code, expectedTurn);
    }, durationMs);
  }

  private handleTurnTimeout(roomCode: string, expectedTurn: number): void {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'playing' || !room.game) return;
    if (room.game.turnNumber !== expectedTurn) return;

    const currentPlayer = room.game.players[room.game.currentPlayerIndex];
    if (!currentPlayer || currentPlayer.hand.length === 0) return;

    const result = discardCards(
      room.game,
      currentPlayer.id,
      [currentPlayer.hand[0].id],
      this.rng,
      true
    );
    if (!result.ok) return;

    room.game = result.state;
    this.syncRoomStatusWithGame(room);
    this.scheduleTurnTimer(room);
    this.onRoomUpdated?.(room.code);
  }

  private syncRoomStatusWithGame(room: RoomRecord): void {
    if (!room.game) {
      room.status = 'lobby';
      this.clearTurnTimer(room);
      return;
    }
    if (room.game.phase === 'finished') {
      room.status = 'finished';
      this.clearTurnTimer(room);
    } else {
      room.status = 'playing';
    }
  }

  private migrateHostIfNeeded(room: RoomRecord): void {
    const currentHost = room.members.find((m) => m.id === room.hostId);
    if (currentHost && currentHost.connected) return;

    const nextConnected = room.members.find((m) => m.connected);
    if (nextConnected) {
      room.hostId = nextConnected.id;
    } else if (room.members.length > 0 && !currentHost) {
      room.hostId = room.members[0].id;
    }
  }

  private buildSnapshot(room: RoomRecord, viewerPlayerId: string): RoomSnapshot {
    const activePlayerCount =
      room.status === 'lobby'
        ? Math.max(MIN_PLAYERS, room.members.length)
        : room.game?.players.length ?? room.members.length;

    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      players: room.members.map((m) => ({
        id: m.id,
        nickname: m.nickname,
        isHost: m.id === room.hostId,
        connected: m.connected,
      })),
      settings: { ...room.settings },
      deckProfile: room.game?.deckProfile ?? getDeckProfile(activePlayerCount),
      turnDeadline: room.turnDeadline,
      game: room.game ? sanitizeGameStateForPlayer(room.game, viewerPlayerId) : null,
    };
  }

  getSnapshotForSocket(socketId: string): RoomSnapshot | null {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;
    return this.buildSnapshot(room, ref.playerId);
  }

  getRoomBroadcastTargets(roomCode: string): Array<{ socketId: string; snapshot: RoomSnapshot }> {
    const room = this.rooms.get(roomCode);
    if (!room) return [];

    const targets: Array<{ socketId: string; snapshot: RoomSnapshot }> = [];
    for (const member of room.members) {
      if (member.connected && member.socketId) {
        targets.push({
          socketId: member.socketId,
          snapshot: this.buildSnapshot(room, member.id),
        });
      }
    }
    return targets;
  }

  createRoom(socketId: string, rawNickname: string): JoinResult {
    const nick = normalizeNickname(rawNickname);
    if (!nick.ok) return nick;

    this.leaveRoom(socketId);

    const code = this.createUniqueCode();
    const playerId = generateId('p');
    const sessionToken = generateId('tok');

    const member: RoomMember = {
      id: playerId,
      nickname: nick.value,
      sessionToken,
      socketId,
      connected: true,
    };

    const room: RoomRecord = {
      code,
      status: 'lobby',
      hostId: playerId,
      members: [member],
      settings: { turnTimerSeconds: 0 },
      game: null,
      turnDeadline: null,
      turnTimer: null,
    };

    this.rooms.set(code, room);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return {
      ok: true,
      roomCode: code,
      playerId,
      sessionToken,
      snapshot: this.buildSnapshot(room, playerId),
    };
  }

  joinRoom(rawCode: string, socketId: string, rawNickname: string): JoinResult {
    const nick = normalizeNickname(rawNickname);
    if (!nick.ok) return nick;

    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Pokój o kodzie „${code}” nie istnieje.` };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'Gra w tym pokoju już trwa.' };
    }
    if (room.members.length >= MAX_PLAYERS) {
      return { ok: false, error: `Pokój jest pełny (maksymalnie ${MAX_PLAYERS} graczy).` };
    }
    const lowerNick = nick.value.toLowerCase();
    if (room.members.some((m) => m.nickname.toLowerCase() === lowerNick)) {
      return { ok: false, error: 'Gracz o takim nicku jest już w tym pokoju.' };
    }

    this.leaveRoom(socketId);

    const playerId = generateId('p');
    const sessionToken = generateId('tok');
    const member: RoomMember = {
      id: playerId,
      nickname: nick.value,
      sessionToken,
      socketId,
      connected: true,
    };

    room.members.push(member);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return {
      ok: true,
      roomCode: code,
      playerId,
      sessionToken,
      snapshot: this.buildSnapshot(room, playerId),
    };
  }

  reconnectPlayer(rawCode: string, sessionToken: string, newSocketId: string): JoinResult {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Pokój już nie istnieje.' };
    }

    const member = room.members.find((m) => m.sessionToken === sessionToken);
    if (!member) {
      return { ok: false, error: 'Sesja wygasła lub zostałeś usunięty z pokoju.' };
    }

    if (member.socketId && member.socketId !== newSocketId) {
      this.socketIndex.delete(member.socketId);
    }

    member.socketId = newSocketId;
    member.connected = true;
    this.socketIndex.set(newSocketId, { roomCode: code, playerId: member.id });

    if (room.game) {
      const gp = room.game.players.find((p) => p.id === member.id);
      if (gp) gp.connected = true;
    }

    return {
      ok: true,
      roomCode: code,
      playerId: member.id,
      sessionToken: member.sessionToken,
      snapshot: this.buildSnapshot(room, member.id),
    };
  }

  updateSettings(socketId: string, settings: Partial<RoomSettings>): ActionStatus {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { ok: false, error: 'Pokój nie istnieje.' };
    if (room.hostId !== ref.playerId) {
      return { ok: false, error: 'Tylko host może zmieniać ustawienia pokoju.' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'Ustawienia można zmieniać tylko w lobby.' };
    }

    if (settings.turnTimerSeconds !== undefined) {
      if (!VALID_TIMER_OPTIONS.includes(settings.turnTimerSeconds)) {
        return { ok: false, error: 'Nieprawidłowa wartość timera tury.' };
      }
      room.settings.turnTimerSeconds = settings.turnTimerSeconds;
    }

    return { ok: true, roomCode: room.code };
  }

  startGame(socketId: string): ActionStatus {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { ok: false, error: 'Pokój nie istnieje.' };
    if (room.hostId !== ref.playerId) {
      return { ok: false, error: 'Tylko host może rozpocząć grę.' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'Gra została już rozpoczęta.' };
    }

    // Prune any disconnected ghosts in lobby before starting
    const connectedMembers = room.members.filter((m) => m.connected);
    if (connectedMembers.length < MIN_PLAYERS) {
      return { ok: false, error: `Potrzeba co najmniej ${MIN_PLAYERS} połączonych graczy.` };
    }
    if (connectedMembers.length > MAX_PLAYERS) {
      return { ok: false, error: `Maksymalna liczba graczy to ${MAX_PLAYERS}.` };
    }

    room.members = connectedMembers;
    room.game = createGame(
      room.members.map((m) => ({ id: m.id, nickname: m.nickname })),
      this.rng
    );
    room.status = 'playing';
    this.scheduleTurnTimer(room);

    return { ok: true, roomCode: room.code };
  }

  playCard(socketId: string, payload: PlayCardPayload): ActionStatus {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'playing' || !room.game) {
      return { ok: false, error: 'Brak aktywnej gry w pokoju.' };
    }

    const result = playCard(room.game, ref.playerId, payload, this.rng);
    if (!result.ok) return result;

    room.game = result.state;
    this.syncRoomStatusWithGame(room);
    this.scheduleTurnTimer(room);

    return { ok: true, roomCode: room.code };
  }

  discardCards(socketId: string, cardIds: readonly string[]): ActionStatus {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'playing' || !room.game) {
      return { ok: false, error: 'Brak aktywnej gry w pokoju.' };
    }

    const result = discardCards(room.game, ref.playerId, cardIds, this.rng, false);
    if (!result.ok) return result;

    room.game = result.state;
    this.syncRoomStatusWithGame(room);
    this.scheduleTurnTimer(room);

    return { ok: true, roomCode: room.code };
  }

  kickPlayer(hostSocketId: string, targetPlayerId: string): ActionStatus {
    const ref = this.socketIndex.get(hostSocketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { ok: false, error: 'Pokój nie istnieje.' };
    if (room.hostId !== ref.playerId) {
      return { ok: false, error: 'Tylko host może usuwać graczy.' };
    }
    if (targetPlayerId === ref.playerId) {
      return { ok: false, error: 'Nie możesz wyrzucić samego siebie.' };
    }

    const targetIdx = room.members.findIndex((m) => m.id === targetPlayerId);
    if (targetIdx === -1) {
      return { ok: false, error: 'Nie znaleziono wybranego gracza.' };
    }

    const target = room.members[targetIdx];
    if (room.status === 'playing' && target.connected) {
      return {
        ok: false,
        error: 'W trakcie gry można usunąć tylko rozłączonego (offline) gracza.',
      };
    }

    if (target.socketId) {
      this.socketIndex.delete(target.socketId);
    }
    room.members.splice(targetIdx, 1);

    if (room.game && room.status === 'playing') {
      room.game = removePlayerFromGame(room.game, targetPlayerId);
      this.syncRoomStatusWithGame(room);
      this.scheduleTurnTimer(room);
    }

    return { ok: true, roomCode: room.code };
  }

  rematch(socketId: string): ActionStatus {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { ok: false, error: 'Pokój nie istnieje.' };
    if (room.hostId !== ref.playerId) {
      return { ok: false, error: 'Tylko host może rozpocząć rewanż.' };
    }
    if (room.status !== 'finished') {
      return { ok: false, error: 'Rewanż jest możliwy dopiero po zakończeniu partii.' };
    }

    const connectedMembers = room.members.filter((m) => m.connected);
    if (connectedMembers.length < MIN_PLAYERS) {
      return { ok: false, error: `Do rewanżu potrzeba co najmniej ${MIN_PLAYERS} graczy online.` };
    }

    room.members = connectedMembers;
    this.migrateHostIfNeeded(room);
    room.game = createGame(
      room.members.map((m) => ({ id: m.id, nickname: m.nickname })),
      this.rng
    );
    room.status = 'playing';
    this.scheduleTurnTimer(room);

    return { ok: true, roomCode: room.code };
  }

  returnToLobby(socketId: string): ActionStatus {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return { ok: false, error: 'Nie jesteś w żadnym pokoju.' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { ok: false, error: 'Pokój nie istnieje.' };
    if (room.hostId !== ref.playerId) {
      return { ok: false, error: 'Tylko host może wrócić do lobby.' };
    }

    this.clearTurnTimer(room);
    room.game = null;
    room.status = 'lobby';
    room.members = room.members.filter((m) => m.connected);
    this.migrateHostIfNeeded(room);

    return { ok: true, roomCode: room.code };
  }

  handleDisconnect(socketId: string): string | null {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return null;
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;

    const member = room.members.find((m) => m.id === ref.playerId);
    if (!member) return null;

    member.connected = false;
    member.socketId = null;

    if (room.game) {
      const gp = room.game.players.find((p) => p.id === member.id);
      if (gp) gp.connected = false;
    }

    this.migrateHostIfNeeded(room);

    // If everyone in a lobby room disconnected, clean up empty lobby immediately
    const anyConnected = room.members.some((m) => m.connected);
    if (!anyConnected && room.status === 'lobby') {
      this.clearTurnTimer(room);
      this.rooms.delete(room.code);
      return null;
    }

    return room.code;
  }

  leaveRoom(socketId: string): string | null {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return null;
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;

    const idx = room.members.findIndex((m) => m.id === ref.playerId);
    if (idx === -1) return null;

    room.members.splice(idx, 1);

    if (room.members.length === 0) {
      this.clearTurnTimer(room);
      this.rooms.delete(room.code);
      return null;
    }

    if (room.game && room.status === 'playing') {
      room.game = removePlayerFromGame(room.game, ref.playerId);
      this.syncRoomStatusWithGame(room);
      this.scheduleTurnTimer(room);
    }

    this.migrateHostIfNeeded(room);
    return room.code;
  }
}
