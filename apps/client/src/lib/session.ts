export interface StoredSession {
  roomCode: string;
  sessionToken: string;
  playerId: string;
  nickname: string;
}

const SESSION_KEY = 'wirus_session_v1';

export function saveSession(session: StoredSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.sessionToken === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.nickname === 'string'
    ) {
      return {
        roomCode: parsed.roomCode,
        sessionToken: parsed.sessionToken,
        playerId: parsed.playerId,
        nickname: parsed.nickname,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getInviteRoomCodeFromUrl(pathname: string, search: string): string | null {
  const pathMatch = pathname.match(/^\/room\/([A-Za-z0-9]{4,8})\/?$/);
  if (pathMatch) {
    return pathMatch[1].toUpperCase();
  }
  const params = new URLSearchParams(search);
  const queryCode = params.get('room');
  if (queryCode && /^[A-Za-z0-9]{4,8}$/.test(queryCode.trim())) {
    return queryCode.trim().toUpperCase();
  }
  return null;
}

export function buildInviteUrl(origin: string, roomCode: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/room/${roomCode.trim().toUpperCase()}`;
}

export function syncUrlWithRoom(roomCode: string | null): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const target = roomCode ? `/room/${roomCode}` : '/';
  if (window.location.pathname !== target) {
    window.history.replaceState(null, '', target);
  }
}
