import React, { useState } from 'react';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  type RoomSettings,
  type RoomSnapshot,
  type TurnTimerOption,
} from '@wirus/shared';
import { buildInviteUrl } from '../lib/session';
import type { CardSkin } from '../lib/theme';
import { RulesModal } from './RulesModal';
import { SkinToggle } from './SkinToggle';

interface LobbyScreenProps {
  snapshot: RoomSnapshot;
  myPlayerId: string;
  error: string | null;
  skin?: CardSkin;
  onSkinChange?: (skin: CardSkin) => void;
  onStart: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onKick: (playerId: string) => void;
  onLeave: () => void;
}

const TIMER_OPTIONS: { value: TurnTimerOption; label: string }[] = [
  { value: 0, label: 'Brak' },
  { value: 30, label: '30s' },
  { value: 45, label: '45s' },
  { value: 60, label: '60s' },
  { value: 90, label: '90s' },
];

export function LobbyScreen({
  snapshot,
  myPlayerId,
  error,
  skin = 'pop',
  onSkinChange,
  onStart,
  onUpdateSettings,
  onKick,
  onLeave,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const isHost = snapshot.hostId === myPlayerId;
  const connectedCount = snapshot.players.filter((p) => p.connected).length;
  const canStart = isHost && connectedCount >= MIN_PLAYERS && connectedCount <= MAX_PLAYERS;
  const deck = snapshot.deckProfile;

  const totalOrgans = deck.organsPerColor * 4 + deck.multiOrgans;
  const totalViruses = deck.virusesPerColor * 4 + deck.multiViruses;
  const totalVaccines = deck.vaccinesPerColor * 4 + deck.multiVaccines;
  const totalTherapies = Object.values(deck.therapies).reduce((a, b) => a + b, 0);

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  return (
    <main className="lobby-page">
      <div className="lobby-container">
        <header className="lobby-topbar">
          <div>
            <span className="eyebrow">POKÓJ OCZEKIWANIA</span>
            <div className="room-code-row">
              <strong className="room-code-value">{snapshot.code}</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyText(snapshot.code, 'code')}
              >
                {copied === 'code' ? 'Skopiowano!' : 'Kopiuj kod'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  copyText(buildInviteUrl(window.location.origin, snapshot.code), 'link')
                }
              >
                {copied === 'link' ? 'Link skopiowany!' : 'Kopiuj link'}
              </button>
            </div>
          </div>

          <div className="lobby-top-actions">
            {onSkinChange && <SkinToggle skin={skin} onChange={onSkinChange} compact />}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRulesOpen(true)}>
              Zasady
            </button>
            <button type="button" className="btn btn-danger-ghost btn-sm" onClick={onLeave}>
              Wyjdź
            </button>
          </div>
        </header>

        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="lobby-grid">
          <section className="panel">
            <div className="panel-header">
              <h2>
                Gracze ({snapshot.players.length}/{MAX_PLAYERS})
              </h2>
              <span className="pill">Min. {MIN_PLAYERS} graczy</span>
            </div>

            <ul className="player-list">
              {snapshot.players.map((p) => (
                <li key={p.id} className={`player-row ${!p.connected ? 'is-offline' : ''}`}>
                  <div className="player-row-name">
                    <span className={`status-dot ${p.connected ? 'online' : 'offline'}`} />
                    <span>{p.nickname}</span>
                    {p.id === myPlayerId && <span className="tag tag-me">Ty</span>}
                    {p.isHost && <span className="tag tag-host">Host</span>}
                    {!p.connected && <span className="tag tag-offline">Offline</span>}
                  </div>
                  {isHost && p.id !== myPlayerId && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-xs"
                      onClick={() => onKick(p.id)}
                    >
                      Usuń
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>Ustawienia i talia</h2>
              <span className="pill pill-accent">{deck.totalCards} kart</span>
            </div>

            <div className="setting-block">
              <div className="setting-label">Limit czasu tury</div>
              <div className="segmented-control">
                {TIMER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`seg-btn ${
                      snapshot.settings.turnTimerSeconds === opt.value ? 'is-active' : ''
                    }`}
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ turnTimerSeconds: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {!isHost && <p className="muted-text small">Ustawienia zmienia host pokoju.</p>}
            </div>

            <div className="deck-preview">
              <div className="deck-preview-header">
                <strong>{deck.label}</strong>
                <span className="muted-text small">Skalowana automatycznie do liczby graczy</span>
              </div>
              <div className="deck-stats-grid">
                <div className="deck-stat">
                  <span className="deck-stat-num">{totalOrgans}</span>
                  <span className="deck-stat-lbl">
                    Organy ({deck.organsPerColor}×4 + {deck.multiOrgans} joker)
                  </span>
                </div>
                <div className="deck-stat">
                  <span className="deck-stat-num">{totalViruses}</span>
                  <span className="deck-stat-lbl">
                    Wirusy ({deck.virusesPerColor}×4 + {deck.multiViruses} joker)
                  </span>
                </div>
                <div className="deck-stat">
                  <span className="deck-stat-num">{totalVaccines}</span>
                  <span className="deck-stat-lbl">
                    Szczepionki ({deck.vaccinesPerColor}×4 + {deck.multiVaccines} joker)
                  </span>
                </div>
                <div className="deck-stat">
                  <span className="deck-stat-num">{totalTherapies}</span>
                  <span className="deck-stat-lbl">
                    Terapie (Podm.:{deck.therapies.transplant} Czar.R:{deck.therapies.organ_thief} Apsik:
                    {deck.therapies.epidemic} Dezy.:{deck.therapies.latex_glove} Kart.:
                    {deck.therapies.medical_error})
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>

        <footer className="lobby-footer">
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={!canStart}
              onClick={onStart}
            >
              {connectedCount < MIN_PLAYERS
                ? `Czekaj na graczy (${connectedCount}/${MIN_PLAYERS})`
                : `Rozpocznij grę (${connectedCount} graczy)`}
            </button>
          ) : (
            <div className="waiting-pill">Czekanie, aż host rozpocznie rozgrywkę...</div>
          )}
        </footer>
      </div>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </main>
  );
}
