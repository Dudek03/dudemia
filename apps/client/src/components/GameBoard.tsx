import React, { useEffect, useMemo, useState } from 'react';
import {
  ORGAN_COLOR_LABELS,
  THERAPY_LABELS,
  countHealthyOrgans,
  isCardPlayable,
  type Card,
  type PlayCardPayload,
  type PlayerState,
  type RoomSnapshot,
} from '@wirus/shared';
import {
  createInitialInteraction,
  getHighlightedOrgans,
  getHighlightedPlayers,
  getInteractionPrompt,
  handleOrganClick,
  handlePlayerPanelClick,
  selectCard,
  toggleDiscardCard,
  toggleDiscardMode,
  type InteractionState,
} from '../lib/interaction';
import type { CardSkin } from '../lib/theme';
import { HandCard, OrganSlotCard } from './CardVisual';
import { RulesModal } from './RulesModal';
import { SkinToggle } from './SkinToggle';

interface GameBoardProps {
  snapshot: RoomSnapshot;
  myPlayerId: string;
  error: string | null;
  skin: CardSkin;
  onSkinChange: (skin: CardSkin) => void;
  onPlayCard: (payload: PlayCardPayload) => void;
  onDiscard: (cardIds: string[]) => void;
  onKickOffline: (playerId: string) => void;
  onRematch: () => void;
  onReturnToLobby: () => void;
  onLeave: () => void;
}

function formatCardName(card: Card): string {
  if (card.kind === 'therapy') return THERAPY_LABELS[card.therapy];
  const colorName = ORGAN_COLOR_LABELS[card.color];
  if (card.kind === 'organ') return `Organ (${colorName})`;
  if (card.kind === 'virus') return `Wirus (${colorName})`;
  return `Szczepionka (${colorName})`;
}

export function GameBoard({
  snapshot,
  myPlayerId,
  error,
  skin,
  onSkinChange,
  onPlayCard,
  onDiscard,
  onKickOffline,
  onRematch,
  onReturnToLobby,
  onLeave,
}: GameBoardProps) {
  const game = snapshot.game!;
  const [interaction, setInteraction] = useState<InteractionState>(() =>
    createInitialInteraction()
  );
  const [logOpen, setLogOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const isHost = snapshot.hostId === myPlayerId;
  const activePlayer = game.players[game.currentPlayerIndex];
  const isMyTurn = game.phase === 'playing' && activePlayer?.id === myPlayerId;

  useEffect(() => {
    setInteraction(createInitialInteraction());
  }, [game.turnNumber, game.phase]);

  useEffect(() => {
    if (!snapshot.turnDeadline || game.phase !== 'playing') {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((snapshot.turnDeadline! - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [snapshot.turnDeadline, game.phase]);

  const pseudoPlayers: PlayerState[] = useMemo(
    () =>
      game.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        hand: p.id === myPlayerId ? game.myHand : [],
        body: p.body,
        connected: p.connected,
      })),
    [game.players, game.myHand, myPlayerId]
  );

  const me = game.players.find((p) => p.id === myPlayerId);
  const opponents = useMemo(() => {
    const myIdx = game.players.findIndex((p) => p.id === myPlayerId);
    if (myIdx === -1) return game.players;
    return [...game.players.slice(myIdx + 1), ...game.players.slice(0, myIdx)];
  }, [game.players, myPlayerId]);

  const highlightedOrgans = useMemo(
    () => (isMyTurn ? getHighlightedOrgans(game, interaction) : new Set<string>()),
    [game, interaction, isMyTurn]
  );

  const highlightedPlayers = useMemo(
    () => (isMyTurn ? getHighlightedPlayers(game, interaction) : new Set<string>()),
    [game, interaction, isMyTurn]
  );

  const promptText = isMyTurn ? getInteractionPrompt(game, interaction) : null;
  const latestLog = game.log.length > 0 ? game.log[game.log.length - 1] : null;
  const winner = game.winnerId ? game.players.find((p) => p.id === game.winnerId) : null;

  const canPlaySelectedDirect =
    isMyTurn &&
    interaction.mode === 'play_card' &&
    interaction.selectedCard &&
    (interaction.selectedCard.kind === 'organ' ||
      (interaction.selectedCard.kind === 'therapy' &&
        interaction.selectedCard.therapy === 'latex_glove'));

  const handleCardTap = (card: Card) => {
    if (!isMyTurn) return;
    if (interaction.mode === 'discard') {
      setInteraction((prev) => toggleDiscardCard(prev, card.id));
      return;
    }
    if (!isCardPlayable(pseudoPlayers, myPlayerId, card)) return;
    setInteraction((prev) => selectCard(game, prev, card));
  };

  const handleDirectPlay = () => {
    if (!canPlaySelectedDirect || !interaction.selectedCard) return;
    const card = interaction.selectedCard;
    if (card.kind === 'organ') {
      onPlayCard({ cardId: card.id, kind: 'organ' });
      setInteraction(createInitialInteraction());
    } else if (card.kind === 'therapy' && card.therapy === 'latex_glove') {
      onPlayCard({ cardId: card.id, kind: 'latex_glove' });
      setInteraction(createInitialInteraction());
    }
  };

  const handleSlotTap = (playerId: string, organId: string) => {
    if (!isMyTurn) return;
    const res = handleOrganClick(game, interaction, playerId, organId);
    setInteraction(res.interaction);
    if (res.payload) {
      onPlayCard(res.payload);
    }
  };

  const handleOpponentTap = (playerId: string) => {
    if (!isMyTurn) return;
    const res = handlePlayerPanelClick(game, interaction, playerId);
    setInteraction(res.interaction);
    if (res.payload) {
      onPlayCard(res.payload);
    }
  };

  const handleConfirmDiscard = () => {
    if (!isMyTurn || interaction.discardIds.length === 0) return;
    onDiscard(interaction.discardIds);
    setInteraction(createInitialInteraction());
  };

  const isSelectedForTransplantOrEpidemic = (playerId: string, organId: string) => {
    if (
      interaction.transplantFirst?.playerAId === playerId &&
      interaction.transplantFirst?.organAId === organId
    ) {
      return true;
    }
    if (playerId === myPlayerId && interaction.epidemicActiveSourceOrganId === organId) {
      return true;
    }
    if (
      interaction.epidemicTransfers.some(
        (t) =>
          (playerId === myPlayerId && t.sourceOrganId === organId) ||
          (t.targetPlayerId === playerId && t.targetOrganId === organId)
      )
    ) {
      return true;
    }
    return false;
  };

  // Adaptive organ card sizing for 2-10 players
  const oppCardSize: 'md' | 'sm' | 'xs' =
    opponents.length <= 2 ? 'md' : opponents.length <= 5 ? 'sm' : 'xs';
  const myCardSize: 'md' | 'sm' = opponents.length >= 6 ? 'sm' : 'md';

  const myEmptySlots = me ? Math.max(0, 4 - me.body.length) : 0;

  return (
    <div className="game-shell">
      {/* TOP TABLE BAR */}
      <header className="game-topbar">
        <div className="topbar-left">
          <span className="room-chip">{snapshot.code}</span>
          <div className={`turn-indicator ${isMyTurn ? 'is-mine' : ''}`}>
            {game.phase === 'finished'
              ? `Koniec — wygrał(a) ${winner?.nickname ?? '?'}`
              : isMyTurn
              ? 'Twoja tura!'
              : `Tura: ${activePlayer?.nickname ?? '...'}`}
            {secondsLeft !== null && (
              <span className={`timer-badge ${secondsLeft <= 10 ? 'is-urgent' : ''}`}>
                {secondsLeft}s
              </span>
            )}
          </div>
        </div>

        <div className="topbar-right">
          <SkinToggle skin={skin} onChange={onSkinChange} compact />
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setLogOpen((v) => !v)}
          >
            Historia ({game.log.length})
          </button>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setRulesOpen(true)}>
            ?
          </button>
          <button type="button" className="btn btn-danger-ghost btn-xs" onClick={onLeave}>
            Wyjdź
          </button>
        </div>
      </header>

      {/* COLLAPSIBLE LOG DRAWER */}
      {logOpen && (
        <aside className="log-drawer">
          <div className="log-drawer-header">
            <strong>Ostatnie zagrania</strong>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setLogOpen(false)}>
              Zamknij
            </button>
          </div>
          <ul className="log-list">
            {[...game.log].reverse().map((entry) => (
              <li key={entry.id}>{entry.message}</li>
            ))}
          </ul>
        </aside>
      )}

      {/* TABLETOP SURFACE: COMPACT OPPONENT TRAYS + CENTER PILE STRIP */}
      <main className="tabletop-arena">
        <section
          className={`opponents-trays-wrap count-${Math.min(opponents.length, 9)}`}
          aria-label="Przeciwnicy"
        >
          {opponents.map((opp) => {
            const isTurn = activePlayer?.id === opp.id && game.phase === 'playing';
            const isPlayerTarget = highlightedPlayers.has(opp.id);
            const healthyCount = countHealthyOrgans(opp.body);
            const emptySlots = Math.max(0, 4 - opp.body.length);

            return (
              <div
                key={opp.id}
                className={[
                  'body-tray',
                  'opponent-tray',
                  isTurn ? 'is-active-turn' : '',
                  !opp.connected ? 'is-offline' : '',
                  isPlayerTarget ? 'is-player-target' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={isPlayerTarget ? () => handleOpponentTap(opp.id) : undefined}
              >
                <div className="tray-header">
                  <div className="tray-identity">
                    <span className={`status-dot ${opp.connected ? 'online' : 'offline'}`} />
                    <strong className="tray-name">{opp.nickname}</strong>
                    {!opp.connected && <span className="tag tag-offline">Offline</span>}
                  </div>
                  <div className="tray-meta">
                    <span className="meta-pill" title="Zdrowe organy">
                      {healthyCount}/4
                    </span>
                    <span className="meta-pill" title="Karty na ręce">
                      ✋ {opp.handCount}
                    </span>
                    {isHost && !opp.connected && game.phase === 'playing' && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-xxs"
                        onClick={(e) => {
                          e.stopPropagation();
                          onKickOffline(opp.id);
                        }}
                      >
                        Wyrzuć
                      </button>
                    )}
                  </div>
                </div>

                <div className="tray-slots">
                  {opp.body.map((slot) => {
                    const key = `${opp.id}:${slot.organ.id}`;
                    const hl = highlightedOrgans.has(key);
                    const sel = isSelectedForTransplantOrEpidemic(opp.id, slot.organ.id);
                    return (
                      <OrganSlotCard
                        key={slot.organ.id}
                        slot={slot}
                        size={oppCardSize}
                        highlighted={hl}
                        selected={sel}
                        onClick={
                          hl || sel ? () => handleSlotTap(opp.id, slot.organ.id) : undefined
                        }
                      />
                    );
                  })}
                  {Array.from({ length: emptySlots }).map((_, idx) => (
                    <div
                      key={`empty-${opp.id}-${idx}`}
                      className={`empty-organ-slot size-${oppCardSize}`}
                      aria-hidden="true"
                    >
                      <span>•</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* CENTER TABLETOP BAR: DECK + DISCARD + LIVE ACTION TICKER */}
        <div className="table-center-bar">
          <div className="table-piles">
            <div className="deck-pill" title="Karty pozostałe w talii">
              <span className="deck-stack-icon" aria-hidden="true" />
              <span>Talia</span>
              <strong>{game.drawPileCount}</strong>
            </div>
            <div className="deck-pill" title="Stos kart odrzuconych">
              <span>Odrzucone</span>
              <strong>{game.discardPileCount}</strong>
              {game.topDiscard && (
                <span className="top-discard-name">({formatCardName(game.topDiscard)})</span>
              )}
            </div>
          </div>

          {(error || latestLog) && (
            <div className={`table-ticker ${error ? 'is-error' : ''}`}>
              {error ?? latestLog?.message}
            </div>
          )}
        </div>
      </main>

      {/* BOTTOM PINNED PLAYER STATION: COMPACT OWN TRAY + FANNED HAND */}
      <section className={`player-station ${isMyTurn ? 'is-my-turn' : ''}`}>
        <div className="station-top-row">
          {/* Compact centered Own Body Tray */}
          {me && (
            <div
              className={`body-tray my-body-tray ${
                canPlaySelectedDirect && interaction.selectedCard?.kind === 'organ'
                  ? 'is-drop-ready'
                  : ''
              }`}
              onClick={
                canPlaySelectedDirect && interaction.selectedCard?.kind === 'organ'
                  ? handleDirectPlay
                  : undefined
              }
            >
              <div className="tray-header">
                <div className="tray-identity">
                  <span className="status-dot online" />
                  <strong className="tray-name">Twoje ciało ({me.nickname})</strong>
                </div>
                <span className="healthy-counter">{countHealthyOrgans(me.body)} / 4 zdrowe</span>
              </div>

              <div className="tray-slots">
                {me.body.map((slot) => {
                  const key = `${me.id}:${slot.organ.id}`;
                  const hl = highlightedOrgans.has(key);
                  const sel = isSelectedForTransplantOrEpidemic(me.id, slot.organ.id);
                  return (
                    <OrganSlotCard
                      key={slot.organ.id}
                      slot={slot}
                      size={myCardSize}
                      highlighted={hl}
                      selected={sel}
                      onClick={
                        hl || sel ? () => handleSlotTap(me.id, slot.organ.id) : undefined
                      }
                    />
                  );
                })}
                {Array.from({ length: myEmptySlots }).map((_, idx) => (
                  <div
                    key={`my-empty-${idx}`}
                    className={`empty-organ-slot size-${myCardSize}`}
                    aria-hidden="true"
                  >
                    <span>
                      {canPlaySelectedDirect && interaction.selectedCard?.kind === 'organ'
                        ? '+'
                        : '•'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contextual action controls beside/above tray */}
          <div className="station-action-box">
            <div className="station-prompt">
              {promptText ? (
                <span>{promptText}</span>
              ) : isMyTurn ? (
                <span>Wybierz kartę z wachlarza albo odrzuć 1–3 karty.</span>
              ) : (
                <span className="muted-text">
                  Czekaj na ruch gracza <strong>{activePlayer?.nickname ?? '...'}</strong>
                </span>
              )}
            </div>

            <div className="station-buttons">
              {canPlaySelectedDirect && (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleDirectPlay}>
                  {interaction.selectedCard?.kind === 'organ' ? 'Zagraj organ' : 'Użyj terapii'}
                </button>
              )}

              {isMyTurn && interaction.mode === 'discard' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={interaction.discardIds.length === 0}
                  onClick={handleConfirmDiscard}
                >
                  Odrzuć wybrane ({interaction.discardIds.length})
                </button>
              )}

              {isMyTurn && interaction.mode !== 'idle' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setInteraction(createInitialInteraction())}
                >
                  Anuluj
                </button>
              )}

              {isMyTurn && interaction.mode !== 'discard' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setInteraction((prev) => toggleDiscardMode(prev))}
                >
                  Odrzuć karty
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Fanned Hand (3 cards in authentic 5:7 playing-card proportions) */}
        <div className="hand-fan-row" aria-label="Twoja ręka">
          {game.myHand.map((card) => {
            const playable = isMyTurn && isCardPlayable(pseudoPlayers, myPlayerId, card);
            const selected =
              interaction.mode === 'play_card' && interaction.selectedCard?.id === card.id;
            const discardSelected =
              interaction.mode === 'discard' && interaction.discardIds.includes(card.id);
            const canClick = isMyTurn && (interaction.mode === 'discard' || playable);

            return (
              <HandCard
                key={card.id}
                card={card}
                playable={interaction.mode === 'discard' ? true : playable}
                selected={selected}
                discardSelected={discardSelected}
                disabled={!canClick}
                onClick={() => handleCardTap(card)}
              />
            );
          })}
        </div>
      </section>

      {/* VICTORY MODAL */}
      {game.phase === 'finished' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card victory-modal">
            <span className="eyebrow">EPIDEMIA OPANOWANA!</span>
            <h2>
              {winner?.id === myPlayerId
                ? 'Wygrywasz partię!'
                : `Wygrywa ${winner?.nickname ?? 'Gracz'}!`}
            </h2>
            <p className="muted-text">Partia zakończyła się w turze {game.turnNumber}.</p>

            <div className="victory-summary">
              {game.players.map((p) => (
                <div
                  key={p.id}
                  className={`victory-row ${p.id === game.winnerId ? 'is-winner' : ''}`}
                >
                  <span>
                    {p.id === game.winnerId ? '🏆 ' : ''}
                    {p.nickname}
                  </span>
                  <strong>{countHealthyOrgans(p.body)} / 4 zdrowe</strong>
                </div>
              ))}
            </div>

            <div className="victory-actions">
              {isHost ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={snapshot.players.filter((p) => p.connected).length < 2}
                    onClick={onRematch}
                  >
                    Zagraj ponownie
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>
                    Wróć do lobby
                  </button>
                </>
              ) : (
                <div className="waiting-pill">
                  Czekanie na decyzję hosta (rewanż lub powrót do lobby)...
                </div>
              )}
              <button type="button" className="btn btn-danger-ghost" onClick={onLeave}>
                Opuść pokój
              </button>
            </div>
          </div>
        </div>
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
