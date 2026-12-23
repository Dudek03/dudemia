import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type { RoomJoinResponse, RoomSnapshot, SimpleResponse } from '@wirus/shared';
import { createServerApp, type ServerAppInstance } from './app.js';

function waitForEvent<T>(socket: Socket, event: string, predicate?: (data: T) => boolean): Promise<T> {
  return new Promise((resolve) => {
    const handler = (data: T) => {
      if (!predicate || predicate(data)) {
        socket.off(event, handler);
        resolve(data);
      }
    };
    socket.on(event, handler);
  });
}

describe('Socket.IO server integration', () => {
  let serverApp: ServerAppInstance;
  let port: number;
  const sockets: Socket[] = [];

  beforeEach(async () => {
    serverApp = createServerApp({ corsOrigin: '*' });
    await new Promise<void>((resolve) => {
      serverApp.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = serverApp.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid address');
    port = addr.port;
  });

  afterEach(async () => {
    for (const s of sockets) {
      s.disconnect();
    }
    sockets.length = 0;
    await serverApp.close();
  });

  function connectClient(): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = createClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        forceNew: true,
      });
      sockets.push(socket);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  it('serves /api/health endpoint', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; rooms: number };
    expect(body.status).toBe('ok');
    expect(body.rooms).toBe(0);
  });

  it('runs full multiplayer flow: create room, join, start, discard turn, and reconnect', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();

    const created = await new Promise<RoomJoinResponse>((resolve) => {
      c1.emit('room:create', { nickname: 'Ala' }, resolve);
    });
    expect(created.ok).toBe(true);
    const roomCode = created.roomCode!;

    const c1UpdateAfterJoin = waitForEvent<RoomSnapshot>(c1, 'room:state');
    const joined = await new Promise<RoomJoinResponse>((resolve) => {
      c2.emit('room:join', { roomCode, nickname: 'Bartek' }, resolve);
    });
    expect(joined.ok).toBe(true);
    const snapAfterJoin = await c1UpdateAfterJoin;
    expect(snapAfterJoin.players).toHaveLength(2);

    const c1GameStart = waitForEvent<RoomSnapshot>(c1, 'room:state');
    const c2GameStart = waitForEvent<RoomSnapshot>(c2, 'room:state');
    const startRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('room:start', resolve);
    });
    expect(startRes.ok).toBe(true);

    const [s1, s2] = await Promise.all([c1GameStart, c2GameStart]);
    expect(s1.status).toBe('playing');
    expect(s1.game!.myHand).toHaveLength(3);
    expect(s2.game!.myHand).toHaveLength(3);
    // Each player sees only their own distinct hand!
    expect(s1.game!.myHand.map((c) => c.id)).not.toEqual(s2.game!.myHand.map((c) => c.id));

    // Player 1 discards 1 card
    const c2TurnState = waitForEvent<RoomSnapshot>(c2, 'room:state');
    const discardRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('game:discard', { cardIds: [s1.game!.myHand[0].id] }, resolve);
    });
    expect(discardRes.ok).toBe(true);
    const s2AfterTurn = await c2TurnState;
    expect(s2AfterTurn.game!.currentPlayerIndex).toBe(1);

    // Player 2 disconnects and reconnects with sessionToken
    c2.disconnect();
    const c2Reconnected = await connectClient();
    const recRes = await new Promise<RoomJoinResponse>((resolve) => {
      c2Reconnected.emit(
        'room:reconnect',
        { roomCode, sessionToken: joined.sessionToken! },
        resolve
      );
    });
    expect(recRes.ok).toBe(true);
    expect(recRes.snapshot!.game!.myPlayerId).toBe(joined.playerId);
    expect(recRes.snapshot!.game!.currentPlayerIndex).toBe(1);
  });

  it('handles settings update, play_card, kick, return_to_lobby, rematch, and leave events over Socket.IO', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();

    const created = await new Promise<RoomJoinResponse>((resolve) => {
      c1.emit('room:create', { nickname: 'Host' }, resolve);
    });
    const roomCode = created.roomCode!;
    const j2 = await new Promise<RoomJoinResponse>((resolve) => {
      c2.emit('room:join', { roomCode, nickname: 'Gracz2' }, resolve);
    });
    const j3 = await new Promise<RoomJoinResponse>((resolve) => {
      c3.emit('room:join', { roomCode, nickname: 'Gracz3' }, resolve);
    });

    // Update settings
    const settingsUpdated = waitForEvent<RoomSnapshot>(
      c2,
      'room:state',
      (s) => s.settings.turnTimerSeconds === 60
    );
    const setRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('room:update_settings', { turnTimerSeconds: 60 }, resolve);
    });
    expect(setRes.ok).toBe(true);
    expect((await settingsUpdated).settings.turnTimerSeconds).toBe(60);

    // Kick player 3 in lobby
    const kickRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('room:kick', { targetPlayerId: j3.playerId! }, resolve);
    });
    expect(kickRes.ok).toBe(true);

    // Start game
    const startSnapP = waitForEvent<RoomSnapshot>(c1, 'room:state', (s) => s.status === 'playing');
    await new Promise<SimpleResponse>((resolve) => c1.emit('room:start', resolve));
    const startSnap = await startSnapP;

    // Call game:play_card (valid or cleanly rejected depending on dealt hand)
    const playRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('game:play_card', { cardId: startSnap.game!.myHand[0].id, kind: 'organ' }, resolve);
    });
    expect(typeof playRes.ok).toBe('boolean');

    // Return to lobby
    const lobbySnapP = waitForEvent<RoomSnapshot>(c1, 'room:state', (s) => s.status === 'lobby');
    const retRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('room:return_to_lobby', resolve);
    });
    expect(retRes.ok).toBe(true);
    expect((await lobbySnapP).status).toBe('lobby');

    // Start again, player 2 leaves -> game finishes -> rematch rejected with 1 player
    await new Promise<SimpleResponse>((resolve) => c1.emit('room:start', resolve));
    const winSnapP = waitForEvent<RoomSnapshot>(c1, 'room:state', (s) => s.status === 'finished');
    await new Promise<SimpleResponse>((resolve) => c2.emit('room:leave', resolve));
    const winSnap = await winSnapP;
    expect(winSnap.status).toBe('finished');

    const rematchRes = await new Promise<SimpleResponse>((resolve) => {
      c1.emit('room:rematch', resolve);
    });
    expect(rematchRes.ok).toBe(false);
    expect(j2.ok).toBe(true);
  });
});
