import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveSession,
  loadSession,
  clearSession,
  getInviteRoomCodeFromUrl,
  buildInviteUrl,
} from './session';

describe('session persistence helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves, loads, and clears session in localStorage', () => {
    expect(loadSession()).toBeNull();

    saveSession({ roomCode: 'K7M4P', sessionToken: 'tok_123', playerId: 'p_1', nickname: 'Ala' });
    expect(loadSession()).toEqual({
      roomCode: 'K7M4P',
      sessionToken: 'tok_123',
      playerId: 'p_1',
      nickname: 'Ala',
    });

    clearSession();
    expect(loadSession()).toBeNull();
  });

  it('returns null gracefully when localStorage contains malformed JSON', () => {
    localStorage.setItem('wirus_session_v1', '{broken-json');
    expect(loadSession()).toBeNull();
  });

  it('extracts invite room code from /room/:code path or ?room= query param', () => {
    expect(getInviteRoomCodeFromUrl('/room/k7m4p', '')).toBe('K7M4P');
    expect(getInviteRoomCodeFromUrl('/', '?room=ab34c')).toBe('AB34C');
    expect(getInviteRoomCodeFromUrl('/', '')).toBeNull();
  });

  it('builds shareable invite URL cleanly', () => {
    expect(buildInviteUrl('https://wirus.ct8.pl', 'K7M4P')).toBe('https://wirus.ct8.pl/room/K7M4P');
  });
});
