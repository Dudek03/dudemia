import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RoomManager, generateRoomCode } from './roomManager.js';

describe('generateRoomCode', () => {
  it('generates 5-character uppercase unambiguous codes', () => {
    for (let i = 0; i < 30; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
    }
  });
});

describe('RoomManager', () => {
  let manager: RoomManager;
  let onUpdate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    onUpdate = vi.fn();
    manager = new RoomManager({ onRoomUpdated: onUpdate });
  });

  afterEach(() => {
    manager.dispose();
    vi.useRealTimers();
  });

  it('creates a room, assigns creator as host, and returns snapshot with deck preview', () => {
    const res = manager.createRoom('sock-1', '  Ala  ');
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.roomCode).toHaveLength(5);
    expect(res.sessionToken).toBeTruthy();
    expect(res.snapshot.hostId).toBe(res.playerId);
    expect(res.snapshot.players).toHaveLength(1);
    expect(res.snapshot.players[0].nickname).toBe('Ala');
    expect(res.snapshot.deckProfile.totalCards).toBe(68);
  });

  it('rejects empty or too-long nicknames', () => {
    expect(manager.createRoom('s1', '   ').ok).toBe(false);
    expect(manager.createRoom('s1', 'A'.repeat(25)).ok).toBe(false);
  });

  it('allows up to 10 players to join a lobby, updates deck profile dynamically, and rejects 11th player', () => {
    const created = manager.createRoom('s1', 'G1');
    if (!created.ok) throw new Error('expected ok');

    for (let i = 2; i <= 10; i++) {
      const joined = manager.joinRoom(created.roomCode, `s${i}`, `G${i}`);
      expect(joined.ok).toBe(true);
      if (joined.ok) {
        if (i === 7) expect(joined.snapshot.deckProfile.totalCards).toBe(99);
        if (i === 9) expect(joined.snapshot.deckProfile.totalCards).toBe(133);
      }
    }

    const eleventh = manager.joinRoom(created.roomCode, 's11', 'G11');
    expect(eleventh.ok).toBe(false);
  });

  it('rejects joining nonexistent room, case-insensitively matches room code, and prevents duplicate nicknames', () => {
    expect(manager.joinRoom('ZZZZZ', 's2', 'Bartek').ok).toBe(false);

    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');

    expect(manager.joinRoom(created.roomCode.toLowerCase(), 's2', 'ala').ok).toBe(false);
    expect(manager.joinRoom(created.roomCode.toLowerCase(), 's2', 'Bartek').ok).toBe(true);
  });

  it('updates turn timer settings only by host in lobby', () => {
    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');
    manager.joinRoom(created.roomCode, 's2', 'Bartek');

    expect(manager.updateSettings('s2', { turnTimerSeconds: 30 }).ok).toBe(false);
    const updated = manager.updateSettings('s1', { turnTimerSeconds: 45 });
    expect(updated.ok).toBe(true);
    expect(manager.getSnapshotForSocket('s1')?.settings.turnTimerSeconds).toBe(45);
  });

  it('starts game only by host with >= 2 players and prevents late joiners while playing', () => {
    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');

    // Only 1 player -> cannot start
    expect(manager.startGame('s1').ok).toBe(false);

    manager.joinRoom(created.roomCode, 's2', 'Bartek');
    // Non-host -> cannot start
    expect(manager.startGame('s2').ok).toBe(false);

    const started = manager.startGame('s1');
    expect(started.ok).toBe(true);
    expect(manager.getSnapshotForSocket('s1')?.status).toBe('playing');
    expect(manager.getSnapshotForSocket('s1')?.game?.myHand).toHaveLength(3);

    // Late join rejected
    expect(manager.joinRoom(created.roomCode, 's3', 'Celina').ok).toBe(false);
  });

  it('supports disconnect, host migration when host goes offline, reconnect via sessionToken, and kicking offline player mid-game', () => {
    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');
    const j2 = manager.joinRoom(created.roomCode, 's2', 'Bartek');
    const j3 = manager.joinRoom(created.roomCode, 's3', 'Celina');
    if (!j2.ok || !j3.ok) throw new Error('expected ok');

    manager.startGame('s1');

    // Host (s1) disconnects -> marked offline, host migrates to connected player (s2)
    const discCode = manager.handleDisconnect('s1');
    expect(discCode).toBe(created.roomCode);
    const snapAfterDisc = manager.getSnapshotForSocket('s2')!;
    expect(snapAfterDisc.hostId).toBe(j2.playerId);
    expect(snapAfterDisc.players.find((p) => p.id === created.playerId)?.connected).toBe(false);

    // Reconnect restores session & connected flag
    const rec = manager.reconnectPlayer(created.roomCode, created.sessionToken, 's1-new');
    expect(rec.ok).toBe(true);
    expect(manager.getSnapshotForSocket('s1-new')?.players.find((p) => p.id === created.playerId)?.connected).toBe(true);

    // Cannot kick an ONLINE player mid-game
    expect(manager.kickPlayer('s2', created.playerId).ok).toBe(false);

    // When s3 goes offline, current host (s2) can kick s3 mid-game
    manager.handleDisconnect('s3');
    const kicked = manager.kickPlayer('s2', j3.playerId);
    expect(kicked.ok).toBe(true);
    expect(manager.getSnapshotForSocket('s2')?.game?.players).toHaveLength(2);
  });

  it('auto-discards 1 card when turn timer expires and advances turn', () => {
    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');
    manager.joinRoom(created.roomCode, 's2', 'Bartek');
    manager.updateSettings('s1', { turnTimerSeconds: 30 });
    manager.startGame('s1');

    const before = manager.getSnapshotForSocket('s1')!;
    expect(before.game?.currentPlayerIndex).toBe(0);
    expect(before.turnDeadline).not.toBeNull();

    vi.advanceTimersByTime(30_000);

    const after = manager.getSnapshotForSocket('s1')!;
    expect(after.game?.currentPlayerIndex).toBe(1);
    expect(after.game?.log.some((e) => e.type === 'auto_discard')).toBe(true);
    expect(onUpdate).toHaveBeenCalledWith(created.roomCode);
  });

  it('handles playCard, discardCards, rematch, returnToLobby, and leaveRoom cleanup', () => {
    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');
    manager.joinRoom(created.roomCode, 's2', 'Bartek');
    manager.startGame('s1');

    const snap1 = manager.getSnapshotForSocket('s1')!;
    const firstCard = snap1.game!.myHand[0];
    const disc = manager.discardCards('s1', [firstCard.id]);
    expect(disc.ok).toBe(true);
    expect(manager.getSnapshotForSocket('s1')?.game?.currentPlayerIndex).toBe(1);

    // Simulate s2 leaving mid-game -> s1 wins immediately!
    const leaveRes = manager.leaveRoom('s2');
    expect(leaveRes).toBe(created.roomCode);
    const snapWin = manager.getSnapshotForSocket('s1')!;
    expect(snapWin.status).toBe('finished');
    expect(snapWin.game?.winnerId).toBe(created.playerId);

    // Return to lobby
    const ret = manager.returnToLobby('s1');
    expect(ret.ok).toBe(true);
    expect(manager.getSnapshotForSocket('s1')?.status).toBe('lobby');

    // Join s3 and test rematch after finishing
    manager.joinRoom(created.roomCode, 's3', 'Celina');
    manager.startGame('s1');
    manager.handleDisconnect('s3');
    // Kick offline s3 -> s1 wins, then rematch fails because only 1 player
    const j3Id = manager.getSnapshotForSocket('s1')!.players.find((p) => p.nickname === 'Celina')!.id;
    manager.kickPlayer('s1', j3Id);
    expect(manager.rematch('s1').ok).toBe(false);

    // Last player leaves -> room is deleted
    manager.leaveRoom('s1');
    expect(manager.getRoomCount()).toBe(0);
  });

  it('executes playCard action through RoomManager and rejects invalid payloads', () => {
    const created = manager.createRoom('s1', 'Ala');
    if (!created.ok) throw new Error('expected ok');
    manager.joinRoom(created.roomCode, 's2', 'Bartek');
    manager.startGame('s1');

    // Invalid card id fails cleanly
    expect(manager.playCard('s1', { cardId: 'nonexistent', kind: 'organ' }).ok).toBe(false);

    // Find an organ in hand (or discard until we test a valid playCard / verify error path)
    const snap = manager.getSnapshotForSocket('s1')!;
    const organCard = snap.game!.myHand.find((c) => c.kind === 'organ');
    if (organCard) {
      const res = manager.playCard('s1', { cardId: organCard.id, kind: 'organ' });
      expect(res.ok).toBe(true);
      expect(manager.getSnapshotForSocket('s1')!.game!.players[0].body).toHaveLength(1);
    }
  });
});
