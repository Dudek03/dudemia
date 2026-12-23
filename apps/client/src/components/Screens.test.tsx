import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { getDeckProfile, type RoomSnapshot } from '@wirus/shared';
import { HomeScreen } from './HomeScreen';
import { LobbyScreen } from './LobbyScreen';

describe('HomeScreen', () => {
  it('submits create room with nickname', () => {
    const onCreate = vi.fn();
    const onJoin = vi.fn();
    render(
      <HomeScreen
        initialCode=""
        initialNickname=""
        busy={false}
        error={null}
        onCreateRoom={onCreate}
        onJoinRoom={onJoin}
      />
    );

    fireEvent.change(screen.getByLabelText(/Twój nick/i), { target: { value: 'Kuba' } });
    fireEvent.click(screen.getByRole('button', { name: /Utwórz nowy pokój/i }));
    expect(onCreate).toHaveBeenCalledWith('Kuba');
  });

  it('prefills room code from invite link and submits join room', () => {
    const onCreate = vi.fn();
    const onJoin = vi.fn();
    render(
      <HomeScreen
        initialCode="K7M4P"
        initialNickname="Ala"
        busy={false}
        error={null}
        onCreateRoom={onCreate}
        onJoinRoom={onJoin}
      />
    );

    const codeInput = screen.getByLabelText(/Kod pokoju/i) as HTMLInputElement;
    expect(codeInput.value).toBe('K7M4P');
    fireEvent.click(screen.getByRole('button', { name: /Dołącz do pokoju/i }));
    expect(onJoin).toHaveBeenCalledWith('K7M4P', 'Ala');
    // Verifies decorative card fans exist on both margins
    expect(screen.getByTestId('home-fan-left')).toBeInTheDocument();
    expect(screen.getByTestId('home-fan-right')).toBeInTheDocument();
  });
});

describe('LobbyScreen', () => {
  const lobbySnapshot: RoomSnapshot = {
    code: 'K7M4P',
    status: 'lobby',
    hostId: 'p1',
    players: [
      { id: 'p1', nickname: 'Ala', isHost: true, connected: true },
      { id: 'p2', nickname: 'Bartek', isHost: false, connected: true },
    ],
    settings: { turnTimerSeconds: 30 },
    deckProfile: getDeckProfile(2),
    turnDeadline: null,
    game: null,
  };

  it('renders room code, deck composition preview, and lets host start game or update timer', () => {
    const onStart = vi.fn();
    const onUpdateSettings = vi.fn();
    const onKick = vi.fn();
    const onLeave = vi.fn();

    render(
      <LobbyScreen
        snapshot={lobbySnapshot}
        myPlayerId="p1"
        error={null}
        onStart={onStart}
        onUpdateSettings={onUpdateSettings}
        onKick={onKick}
        onLeave={onLeave}
      />
    );

    expect(screen.getByText('K7M4P')).toBeInTheDocument();
    expect(screen.getByText(/68 kart/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Rozpocznij grę/i }));
    expect(onStart).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /60s/i }));
    expect(onUpdateSettings).toHaveBeenCalledWith({ turnTimerSeconds: 60 });
  });
});
