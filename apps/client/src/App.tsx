import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PlayCardPayload,
  RoomJoinResponse,
  RoomSettings,
  RoomSnapshot,
  SimpleResponse,
} from '@wirus/shared';
import { GameBoard } from './components/GameBoard';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import {
  clearSession,
  getInviteRoomCodeFromUrl,
  loadSession,
  saveSession,
  syncUrlWithRoom,
} from './lib/session';
import { getSocket } from './lib/socket';
import { applySkin, loadSkin, saveSkin, type CardSkin } from './lib/theme';

export function App() {
  const [skin, setSkin] = useState<CardSkin>(() => {
    const initial = loadSkin();
    applySkin(initial);
    return initial;
  });
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initialCode] = useState<string>(
    () => getInviteRoomCodeFromUrl(window.location.pathname, window.location.search) ?? ''
  );
  const [initialNickname] = useState<string>(() => loadSession()?.nickname ?? '');

  const errorTimerRef = useRef<number | null>(null);

  const handleSkinChange = useCallback((nextSkin: CardSkin) => {
    setSkin(nextSkin);
    saveSkin(nextSkin);
    applySkin(nextSkin);
  }, []);

  const showError = useCallback((msg: string) => {
    setError(msg);
    if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setError(null), 5000);
  }, []);

  const attemptAutoReconnect = useCallback(() => {
    const saved = loadSession();
    if (!saved) return;

    const urlCode = getInviteRoomCodeFromUrl(window.location.pathname, window.location.search);
    if (urlCode && urlCode !== saved.roomCode) {
      return;
    }

    const socket = getSocket();
    socket.emit(
      'room:reconnect',
      { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
      (res: RoomJoinResponse) => {
        if (res.ok && res.snapshot && res.playerId) {
          setSnapshot(res.snapshot);
          setMyPlayerId(res.playerId);
          syncUrlWithRoom(res.snapshot.code);
        } else {
          clearSession();
        }
      }
    );
  }, []);

  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setConnected(true);
      attemptAutoReconnect();
    };
    const onDisconnect = () => {
      setConnected(false);
    };
    const onRoomState = (next: RoomSnapshot) => {
      setSnapshot(next);
      const saved = loadSession();
      if (saved && !next.players.some((p) => p.id === saved.playerId)) {
        clearSession();
        setSnapshot(null);
        setMyPlayerId(null);
        syncUrlWithRoom(null);
        showError('Zostałeś usunięty z pokoju.');
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);

    if (socket.connected) {
      attemptAutoReconnect();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!socket.connected) {
          socket.connect();
        } else {
          attemptAutoReconnect();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [attemptAutoReconnect, showError]);

  const handleCreateRoom = (nickname: string) => {
    setBusy(true);
    setError(null);
    getSocket().emit('room:create', { nickname }, (res: RoomJoinResponse) => {
      setBusy(false);
      if (!res.ok || !res.snapshot || !res.playerId || !res.sessionToken || !res.roomCode) {
        showError(res.error ?? 'Nie udało się utworzyć pokoju.');
        return;
      }
      saveSession({
        roomCode: res.roomCode,
        sessionToken: res.sessionToken,
        playerId: res.playerId,
        nickname,
      });
      setMyPlayerId(res.playerId);
      setSnapshot(res.snapshot);
      syncUrlWithRoom(res.roomCode);
    });
  };

  const handleJoinRoom = (roomCode: string, nickname: string) => {
    setBusy(true);
    setError(null);
    getSocket().emit('room:join', { roomCode, nickname }, (res: RoomJoinResponse) => {
      setBusy(false);
      if (!res.ok || !res.snapshot || !res.playerId || !res.sessionToken || !res.roomCode) {
        showError(res.error ?? 'Nie udało się dołączyć do pokoju.');
        return;
      }
      saveSession({
        roomCode: res.roomCode,
        sessionToken: res.sessionToken,
        playerId: res.playerId,
        nickname,
      });
      setMyPlayerId(res.playerId);
      setSnapshot(res.snapshot);
      syncUrlWithRoom(res.roomCode);
    });
  };

  const emitAction = (event: string, payload?: unknown) => {
    setError(null);
    const handleAck = (res: SimpleResponse) => {
      if (!res?.ok && res?.error) {
        showError(res.error);
      }
    };
    if (payload === undefined) {
      getSocket().emit(event, handleAck);
    } else {
      getSocket().emit(event, payload, handleAck);
    }
  };

  const handleLeave = () => {
    getSocket().emit('room:leave', () => {
      clearSession();
      setSnapshot(null);
      setMyPlayerId(null);
      setError(null);
      syncUrlWithRoom(null);
    });
  };

  return (
    <div className="app-root">
      {!connected && (
        <div className="connection-banner" role="status">
          Utracono połączenie z serwerem — ponowne łączenie...
        </div>
      )}

      {!snapshot || !myPlayerId ? (
        <HomeScreen
          initialCode={initialCode}
          initialNickname={initialNickname}
          busy={busy}
          error={error}
          skin={skin}
          onSkinChange={handleSkinChange}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
        />
      ) : snapshot.status === 'lobby' || !snapshot.game ? (
        <LobbyScreen
          snapshot={snapshot}
          myPlayerId={myPlayerId}
          error={error}
          skin={skin}
          onSkinChange={handleSkinChange}
          onStart={() => emitAction('room:start')}
          onUpdateSettings={(s: Partial<RoomSettings>) => emitAction('room:update_settings', s)}
          onKick={(targetPlayerId: string) => emitAction('room:kick', { targetPlayerId })}
          onLeave={handleLeave}
        />
      ) : (
        <GameBoard
          snapshot={snapshot}
          myPlayerId={myPlayerId}
          error={error}
          skin={skin}
          onSkinChange={handleSkinChange}
          onPlayCard={(p: PlayCardPayload) => emitAction('game:play_card', p)}
          onDiscard={(cardIds: string[]) => emitAction('game:discard', { cardIds })}
          onKickOffline={(targetPlayerId: string) => emitAction('room:kick', { targetPlayerId })}
          onRematch={() => emitAction('room:rematch')}
          onReturnToLobby={() => emitAction('room:return_to_lobby')}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
