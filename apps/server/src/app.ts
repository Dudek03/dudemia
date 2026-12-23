import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import type {
  PlayCardPayload,
  RoomJoinResponse,
  RoomSettings,
  SimpleResponse,
} from '@wirus/shared';
import { RoomManager } from './roomManager.js';

export interface CreateServerAppOptions {
  staticDir?: string;
  corsOrigin?: string | string[] | boolean;
}

export interface ServerAppInstance {
  app: Express;
  httpServer: HttpServer;
  io: SocketIOServer;
  roomManager: RoomManager;
  close: () => Promise<void>;
}

export function createServerApp(options: CreateServerAppOptions = {}): ServerAppInstance {
  const app = express();
  const corsOrigin = options.corsOrigin ?? true;

  app.use(cors({ origin: corsOrigin }));
  app.use(express.json());

  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: corsOrigin },
    transports: ['websocket', 'polling'],
    pingTimeout: 20_000,
    pingInterval: 10_000,
  });

  const broadcastRoom = (roomCode: string) => {
    const targets = roomManager.getRoomBroadcastTargets(roomCode);
    for (const { socketId, snapshot } of targets) {
      io.to(socketId).emit('room:state', snapshot);
    }
  };

  const roomManager = new RoomManager({
    onRoomUpdated: broadcastRoom,
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      rooms: roomManager.getRoomCount(),
      timestamp: Date.now(),
    });
  });

  if (options.staticDir && existsSync(options.staticDir)) {
    app.use(express.static(options.staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(options.staticDir!, 'index.html'));
    });
  }

  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (
        data: { nickname: string },
        ack?: (res: RoomJoinResponse) => void
      ) => {
        const res = roomManager.createRoom(socket.id, data?.nickname ?? '');
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({
          ok: true,
          roomCode: res.roomCode,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          snapshot: res.snapshot,
        });
      }
    );

    socket.on(
      'room:join',
      (
        data: { roomCode: string; nickname: string },
        ack?: (res: RoomJoinResponse) => void
      ) => {
        const res = roomManager.joinRoom(data?.roomCode ?? '', socket.id, data?.nickname ?? '');
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({
          ok: true,
          roomCode: res.roomCode,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          snapshot: res.snapshot,
        });
        broadcastRoom(res.roomCode);
      }
    );

    socket.on(
      'room:reconnect',
      (
        data: { roomCode: string; sessionToken: string },
        ack?: (res: RoomJoinResponse) => void
      ) => {
        const res = roomManager.reconnectPlayer(
          data?.roomCode ?? '',
          data?.sessionToken ?? '',
          socket.id
        );
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({
          ok: true,
          roomCode: res.roomCode,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          snapshot: res.snapshot,
        });
        broadcastRoom(res.roomCode);
      }
    );

    socket.on(
      'room:update_settings',
      (settings: Partial<RoomSettings>, ack?: (res: SimpleResponse) => void) => {
        const res = roomManager.updateSettings(socket.id, settings ?? {});
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({ ok: true });
        broadcastRoom(res.roomCode);
      }
    );

    socket.on('room:start', (ack?: (res: SimpleResponse) => void) => {
      const res = roomManager.startGame(socket.id);
      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      ack?.({ ok: true });
      broadcastRoom(res.roomCode);
    });

    socket.on(
      'room:kick',
      (data: { targetPlayerId: string }, ack?: (res: SimpleResponse) => void) => {
        const res = roomManager.kickPlayer(socket.id, data?.targetPlayerId ?? '');
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({ ok: true });
        broadcastRoom(res.roomCode);
      }
    );

    socket.on('room:rematch', (ack?: (res: SimpleResponse) => void) => {
      const res = roomManager.rematch(socket.id);
      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      ack?.({ ok: true });
      broadcastRoom(res.roomCode);
    });

    socket.on('room:return_to_lobby', (ack?: (res: SimpleResponse) => void) => {
      const res = roomManager.returnToLobby(socket.id);
      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      ack?.({ ok: true });
      broadcastRoom(res.roomCode);
    });

    socket.on('room:leave', (ack?: (res: SimpleResponse) => void) => {
      const roomCode = roomManager.leaveRoom(socket.id);
      ack?.({ ok: true });
      if (roomCode) broadcastRoom(roomCode);
    });

    socket.on(
      'game:play_card',
      (payload: PlayCardPayload, ack?: (res: SimpleResponse) => void) => {
        const res = roomManager.playCard(socket.id, payload);
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({ ok: true });
        broadcastRoom(res.roomCode);
      }
    );

    socket.on(
      'game:discard',
      (data: { cardIds: string[] }, ack?: (res: SimpleResponse) => void) => {
        const res = roomManager.discardCards(socket.id, data?.cardIds ?? []);
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({ ok: true });
        broadcastRoom(res.roomCode);
      }
    );

    socket.on('disconnect', () => {
      const roomCode = roomManager.handleDisconnect(socket.id);
      if (roomCode) broadcastRoom(roomCode);
    });
  });

  const close = async () => {
    roomManager.dispose();
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    if (httpServer.listening) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    }
  };

  return { app, httpServer, io, roomManager, close };
}
