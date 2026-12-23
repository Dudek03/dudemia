import React, { useEffect, useState } from 'react';
import type { Card } from '@wirus/shared';
import type { CardSkin } from '../lib/theme';
import { HandCard } from './CardVisual';
import { RulesModal } from './RulesModal';
import { SkinToggle } from './SkinToggle';

interface HomeScreenProps {
  initialCode: string;
  initialNickname: string;
  busy: boolean;
  error: string | null;
  skin?: CardSkin;
  onSkinChange?: (skin: CardSkin) => void;
  onCreateRoom: (nickname: string) => void;
  onJoinRoom: (roomCode: string, nickname: string) => void;
}

const LEFT_FAN_CARDS: Card[] = [
  { id: 'dec-l1', kind: 'organ', color: 'red' },
  { id: 'dec-l2', kind: 'virus', color: 'green' },
  { id: 'dec-l3', kind: 'vaccine', color: 'blue' },
  { id: 'dec-l4', kind: 'therapy', therapy: 'transplant' },
];

const RIGHT_FAN_CARDS: Card[] = [
  { id: 'dec-r1', kind: 'organ', color: 'blue' },
  { id: 'dec-r2', kind: 'organ', color: 'yellow' },
  { id: 'dec-r3', kind: 'therapy', therapy: 'epidemic' },
  { id: 'dec-r4', kind: 'organ', color: 'multi' },
];

export function HomeScreen({
  initialCode,
  initialNickname,
  busy,
  error,
  skin = 'pop',
  onSkinChange,
  onCreateRoom,
  onJoinRoom,
}: HomeScreenProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [roomCode, setRoomCode] = useState(initialCode);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    if (initialCode) setRoomCode(initialCode);
  }, [initialCode]);

  const trimmedNick = nickname.trim();
  const trimmedCode = roomCode.trim().toUpperCase();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedNick || busy) return;
    onCreateRoom(trimmedNick);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedNick || !trimmedCode || busy) return;
    onJoinRoom(trimmedCode, trimmedNick);
  };

  return (
    <main className="home-page">
      {/* Decorative left margin card fan */}
      <div className="home-margin-fan fan-left" data-testid="home-fan-left" aria-hidden="true">
        {LEFT_FAN_CARDS.map((card) => (
          <HandCard
            key={card.id}
            card={card}
            playable={true}
            selected={false}
            discardSelected={false}
            decorative={true}
          />
        ))}
      </div>

      {/* Centered ~78% content shell */}
      <div className="home-stage">
        <div className="home-utility-bar">
          {onSkinChange && <SkinToggle skin={skin} onChange={onSkinChange} />}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRulesOpen(true)}>
            Zasady gry
          </button>
        </div>

        <div className="home-card">
          <header className="brand-header">
            <div className="brand-badge">KARCIANKA ONLINE • 2–10 GRACZY</div>
            <h1 className="brand-title">
              DUDEMIA<span>!</span>
            </h1>
            <p className="brand-subtitle">
              Skompletuj 4 zdrowe organy zanim dudemia opanuje oddział. Graj na komputerze lub
              telefonie — bez logowania.
            </p>
          </header>

          {error && (
            <div className="alert-error" role="alert">
              {error}
            </div>
          )}

          <div className="field-group">
            <label htmlFor="nickname-input">Twój nick</label>
            <input
              id="nickname-input"
              type="text"
              className="text-input"
              placeholder="np. Dr House"
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              autoComplete="nickname"
            />
          </div>

          <div className="home-actions-grid">
            <form className="action-panel" onSubmit={handleCreate}>
              <div>
                <h2>Nowa partia</h2>
                <p className="muted-text">
                  Stwórz pokój, zgarnij 5-znakowy kod i wyślij znajomym link.
                </p>
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={busy || !trimmedNick}
              >
                {busy ? 'Tworzenie...' : 'Utwórz nowy pokój'}
              </button>
            </form>

            <form className="action-panel" onSubmit={handleJoin}>
              <div>
                <h2>Masz kod pokoju?</h2>
                <div className="field-group compact">
                  <label htmlFor="room-code-input">Kod pokoju</label>
                  <input
                    id="room-code-input"
                    type="text"
                    className="text-input code-input"
                    placeholder="np. K7M4P"
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    autoCapitalize="characters"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="btn btn-secondary btn-full"
                disabled={busy || !trimmedNick || trimmedCode.length < 4}
              >
                {busy ? 'Dołączanie...' : 'Dołącz do pokoju'}
              </button>
            </form>
          </div>

          <footer className="home-footer">
            <span className="muted-text">
              Skalowana talia: <strong>68</strong> (2–6) / <strong>99</strong> (7–8) /{' '}
              <strong>133</strong> karty (9–10 graczy)
            </span>
          </footer>
        </div>
      </div>

      {/* Decorative right margin card fan */}
      <div className="home-margin-fan fan-right" data-testid="home-fan-right" aria-hidden="true">
        {RIGHT_FAN_CARDS.map((card) => (
          <HandCard
            key={card.id}
            card={card}
            playable={true}
            selected={false}
            discardSelected={false}
            decorative={true}
          />
        ))}
      </div>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </main>
  );
}
