import React from 'react';
import {
  ORGAN_COLOR_LABELS,
  THERAPY_DESCRIPTIONS,
  THERAPY_LABELS,
  getOrganStatus,
  type Card,
  type OrganColor,
  type OrganSlot,
  type TherapyType,
} from '@wirus/shared';

function getCornerSymbol(card: Card): string {
  if (card.kind === 'organ') {
    switch (card.color) {
      case 'red':
        return '♥';
      case 'green':
        return '✦';
      case 'blue':
        return '◈';
      case 'yellow':
        return '◆';
      case 'multi':
        return '★';
    }
  }
  if (card.kind === 'virus') return '☣';
  if (card.kind === 'vaccine') return '✚';
  switch (card.therapy) {
    case 'transplant':
      return '⇄';
    case 'organ_thief':
      return '⚡';
    case 'epidemic':
      return '☢';
    case 'latex_glove':
      return '✋';
    case 'medical_error':
      return '⟲';
  }
}

function OrganGlyph({ color }: { color: OrganColor }) {
  switch (color) {
    case 'red':
      // Stylized Heart (Serce)
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <path
            d="M32 54 C32 54 10 40 10 23 C10 14.5 16.5 9 23.5 9 C27.8 9 30.8 11.4 32 14.2 C33.2 11.4 36.2 9 40.5 9 C47.5 9 54 14.5 54 23 C54 40 32 54 32 54 Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />
          <path
            d="M17 30 L24 30 L27.5 22 L33 38 L37 28 L47 28"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'green':
      // Stylized Stomach (Żołądek)
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <path
            d="M27 10 V20 C27 23 23 24 20 26 C13 30 12 42 18 49 C24 55 37 54 45 48 C52 42 53 31 48 24 C44 18 37 18 35 22 V10"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M22 39 C26 44 35 44 41 38"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'blue':
      // Stylized Brain (Mózg)
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <path
            d="M32 14 C25 11 16 15 15 23 C10 25 9 34 14 39 C13 46 20 52 28 50 C30 50 31 48 32 47 C33 48 34 50 36 50 C44 52 51 46 50 39 C55 34 54 25 49 23 C48 15 39 11 32 14 Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M32 15 V47 M21 24 C25 24 26 29 22 31 M43 24 C39 24 38 29 42 31 M21 39 C25 38 27 42 25 45 M43 39 C39 38 37 42 39 45"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'yellow':
      // Clean symmetrical classic Bone (Kość) — mirrored double-knobs on both ends
      return (
        <svg
          viewBox="0 0 64 64"
          className="card-glyph"
          data-testid="glyph-bone"
          aria-hidden="true"
        >
          <g transform="rotate(-38 32 32)">
            <path
              d="M20 27.5 H44 C44 21 54 19 55.5 25 C56.5 28.5 54 31 51 32 C54 33 56.5 35.5 55.5 39 C54 45 44 43 44 36.5 H20 C20 43 10 45 8.5 39 C7.5 35.5 10 33 13 32 C10 31 7.5 28.5 8.5 25 C10 19 20 21 20 27.5 Z"
              fill="currentColor"
              fillOpacity="0.24"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <line
              x1="24"
              y1="32"
              x2="40"
              y2="32"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeOpacity="0.65"
            />
          </g>
        </svg>
      );
    case 'multi':
      // Prismatic Wild Organ (Rainbow Heart + Star Core)
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <defs>
            <linearGradient id="prismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e11d48" />
              <stop offset="33%" stopColor="#f59e0b" />
              <stop offset="66%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>
          <path
            d="M32 54 C32 54 10 40 10 23 C10 14.5 16.5 9 23.5 9 C27.8 9 30.8 11.4 32 14.2 C33.2 11.4 36.2 9 40.5 9 C47.5 9 54 14.5 54 23 C54 40 32 54 32 54 Z"
            fill="url(#prismGrad)"
            fillOpacity="0.28"
            stroke="url(#prismGrad)"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
          <path
            d="M32 20 L35 28 L43 30 L35 32 L32 40 L29 32 L21 30 L29 28 Z"
            fill="url(#prismGrad)"
          />
        </svg>
      );
  }
}

function VirusGlyph({ color }: { color: OrganColor }) {
  const stroke = color === 'multi' ? 'url(#prismVirus)' : 'currentColor';
  return (
    <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
      {color === 'multi' && (
        <defs>
          <linearGradient id="prismVirus" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e11d48" />
            <stop offset="35%" stopColor="#f59e0b" />
            <stop offset="70%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
        </defs>
      )}
      <circle
        cx="32"
        cy="32"
        r="14"
        fill={stroke}
        fillOpacity="0.24"
        stroke={stroke}
        strokeWidth="3.5"
      />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 32 32)`}>
          <line x1="32" y1="18" x2="32" y2="9" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="32" cy="8" r="2.6" fill={stroke} />
        </g>
      ))}
      <circle cx="27" cy="29" r="2.2" fill={stroke} />
      <circle cx="37" cy="29" r="2.2" fill={stroke} />
      <path d="M26 37 Q32 34 38 37" fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function VaccineGlyph({ color }: { color: OrganColor }) {
  const stroke = color === 'multi' ? 'url(#prismVac)' : 'currentColor';
  return (
    <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
      {color === 'multi' && (
        <defs>
          <linearGradient id="prismVac" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e11d48" />
            <stop offset="35%" stopColor="#f59e0b" />
            <stop offset="70%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
        </defs>
      )}
      <g transform="rotate(-45 32 32)">
        <rect
          x="24"
          y="16"
          width="16"
          height="28"
          rx="4"
          fill={stroke}
          fillOpacity="0.22"
          stroke={stroke}
          strokeWidth="3.3"
        />
        <line x1="32" y1="44" x2="32" y2="56" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        <line x1="27" y1="10" x2="37" y2="10" stroke={stroke} strokeWidth="3.3" strokeLinecap="round" />
        <line x1="32" y1="10" x2="32" y2="16" stroke={stroke} strokeWidth="3.3" />
        <line x1="25" y1="24" x2="31" y2="24" stroke={stroke} strokeWidth="2.2" />
        <line x1="25" y1="30" x2="33" y2="30" stroke={stroke} strokeWidth="2.2" />
        <line x1="25" y1="36" x2="31" y2="36" stroke={stroke} strokeWidth="2.2" />
      </g>
    </svg>
  );
}

function TherapyGlyph({ therapy }: { therapy: TherapyType }) {
  switch (therapy) {
    case 'transplant':
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <path d="M16 24 H46 M38 16 L46 24 L38 32" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M48 40 H18 M26 32 L18 40 L26 48" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'organ_thief':
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <path d="M12 28 C16 20 48 20 52 28 C50 38 42 40 36 35 L32 32 L28 35 C22 40 14 38 12 28 Z" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="3.3" strokeLinejoin="round" />
          <circle cx="23" cy="29" r="3" fill="currentColor" />
          <circle cx="41" cy="29" r="3" fill="currentColor" />
          <path d="M22 47 L42 47" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'epidemic':
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <circle cx="32" cy="32" r="7" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="3" />
          <circle cx="15" cy="18" r="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="49" cy="18" r="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="15" cy="46" r="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="49" cy="46" r="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.6" />
          <path d="M26 27 L19 21 M38 27 L45 21 M26 37 L19 43 M38 37 L45 43" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'latex_glove':
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <path
            d="M22 34 V17 C22 14.8 25.5 14.8 25.5 17 V28 V13 C25.5 10.8 29.5 10.8 29.5 13 V27 V14 C29.5 11.8 33.5 11.8 33.5 14 V27 V18 C33.5 15.8 37.5 15.8 37.5 18 V33 L42 29 C44 27 47 29.5 45 32 L38 44 C36 48 33 51 28 51 H23 C19 51 17 47 17 42 V30 C17 27.8 22 27.8 22 30 Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="2.9"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'medical_error':
      return (
        <svg viewBox="0 0 64 64" className="card-glyph" aria-hidden="true">
          <rect x="12" y="16" width="16" height="32" rx="4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="3" />
          <rect x="36" y="16" width="16" height="32" rx="4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="3" />
          <path d="M25 27 L39 27 M34 22 L39 27 L34 32" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M39 37 L25 37 M30 32 L25 37 L30 42" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

/** Cracked glass / fracture texture SVG rendered directly over infected organs (anti-clutter) */
function CrackOverlay({ prismatic }: { prismatic: boolean }) {
  const gradId = prismatic ? 'crackPrism' : undefined;
  const stroke = prismatic ? `url(#${gradId})` : '#e11d48';
  return (
    <svg
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      className={`crack-overlay ${prismatic ? 'crack-prismatic' : ''}`}
      data-testid="organ-crack-overlay"
      data-prismatic={prismatic ? 'true' : 'false'}
      aria-hidden="true"
    >
      {prismatic && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e11d48" />
            <stop offset="33%" stopColor="#f59e0b" />
            <stop offset="66%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M14 0 L35 30 L24 50 L54 70 L43 96 L72 122 L62 140"
        fill="none"
        stroke="rgba(10, 12, 16, 0.78)"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 0 L35 30 L24 50 L54 70 L43 96 L72 122 L62 140"
        fill="none"
        stroke={stroke}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M35 30 L70 20 L94 6 M54 70 L84 58 L100 66 M43 96 L14 106 L0 120 M24 50 L4 60"
        fill="none"
        stroke="rgba(10, 12, 16, 0.68)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M35 30 L70 20 L94 6 M54 70 L84 58 L100 66 M43 96 L14 106 L0 120 M24 50 L4 60"
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface OrganSlotCardProps {
  slot: OrganSlot;
  size?: 'md' | 'sm' | 'xs';
  compact?: boolean;
  highlighted?: boolean;
  selected?: boolean;
  onClick?: () => void;
}

export function OrganSlotCard({
  slot,
  size,
  compact = false,
  highlighted = false,
  selected = false,
  onClick,
}: OrganSlotCardProps) {
  const resolvedSize = size ?? (compact ? 'xs' : 'sm');
  const status = getOrganStatus(slot);
  const isInfectedPrismatic = status === 'infected' && slot.viruses[0]?.color === 'multi';
  const isVaccinatedPrismatic = status === 'vaccinated' && slot.vaccines[0]?.color === 'multi';
  const isPrismaticModifier = isInfectedPrismatic || isVaccinatedPrismatic;

  const statusLabel =
    status === 'immunized'
      ? 'Uodporniony'
      : status === 'vaccinated'
      ? isVaccinatedPrismatic
        ? 'Zaszczepiony (joker)'
        : 'Zaszczepiony'
      : status === 'infected'
      ? isInfectedPrismatic
        ? 'Zarażony (wirus joker)'
        : 'Zarażony'
      : 'Sterylny';

  return (
    <button
      type="button"
      className={[
        'organ-slot-card',
        `size-${resolvedSize}`,
        `color-${slot.organ.color}`,
        `status-${status}`,
        isPrismaticModifier ? 'modifier-prismatic' : '',
        highlighted ? 'is-highlighted' : '',
        selected ? 'is-selected' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid={`organ-slot-${slot.organ.id}`}
      data-status={status}
      data-prismatic={isPrismaticModifier ? 'true' : 'false'}
      title={`${ORGAN_COLOR_LABELS[slot.organ.color]} — ${statusLabel}`}
      onClick={onClick}
      disabled={!onClick}
    >
      <span className="card-paper-grain" aria-hidden="true" />
      <span className="card-inner-frame" aria-hidden="true" />

      <div className="organ-slot-inner">
        <OrganGlyph color={slot.organ.color} />
        <span className="organ-slot-name">{ORGAN_COLOR_LABELS[slot.organ.color]}</span>
      </div>

      {status === 'infected' && <CrackOverlay prismatic={isInfectedPrismatic} />}

      {status === 'vaccinated' && (
        <span
          className={`organ-status-pip pip-vaccinated ${isVaccinatedPrismatic ? 'pip-prismatic' : ''}`}
          title={statusLabel}
        >
          {isVaccinatedPrismatic ? '★+1' : '+1'}
        </span>
      )}

      {status === 'immunized' && (
        <span
          className="organ-immunized-badge"
          data-testid="organ-immunized-badge"
          title="Uodporniony (chroniony na zawsze przed wirusami i kradzieżą)"
        >
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <path
              d="M12 2 L20 5.5 V11.5 C20 16.5 16.5 20.5 12 22 C7.5 20.5 4 16.5 4 11.5 V5.5 Z"
              fill="currentColor"
              fillOpacity="0.28"
              stroke="currentColor"
              strokeWidth="2"
            />
            <rect x="9" y="10.5" width="6" height="5" rx="1" fill="currentColor" />
            <path d="M10 10.5 V8.8 C10 7.7 11 7 12 7 C13 7 14 7.7 14 8.8 V10.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
          </svg>
        </span>
      )}
    </button>
  );
}

export interface HandCardProps {
  card: Card;
  playable: boolean;
  selected: boolean;
  discardSelected: boolean;
  disabled?: boolean;
  decorative?: boolean;
  onClick?: () => void;
}

export function HandCard({
  card,
  playable,
  selected,
  discardSelected,
  disabled = false,
  decorative = false,
  onClick,
}: HandCardProps) {
  const colorClass = card.kind === 'therapy' ? 'color-therapy' : `color-${card.color}`;
  const cornerSymbol = getCornerSymbol(card);

  const kindBadge =
    card.kind === 'organ'
      ? 'Organ'
      : card.kind === 'virus'
      ? 'Wirus'
      : card.kind === 'vaccine'
      ? 'Szczepionka'
      : 'Terapia';

  const title =
    card.kind === 'therapy'
      ? THERAPY_LABELS[card.therapy]
      : card.kind === 'organ'
      ? ORGAN_COLOR_LABELS[card.color]
      : card.color === 'multi'
      ? 'Wielokolorowy'
      : ORGAN_COLOR_LABELS[card.color];

  const subtitle = card.kind === 'therapy' ? THERAPY_DESCRIPTIONS[card.therapy] : null;

  return (
    <button
      type="button"
      className={[
        'hand-card',
        colorClass,
        `kind-${card.kind}`,
        playable ? 'is-playable' : 'is-unplayable',
        selected ? 'is-selected' : '',
        discardSelected ? 'is-discard-selected' : '',
        decorative ? 'is-decorative' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      disabled={disabled || decorative}
      tabIndex={decorative ? -1 : 0}
      title={subtitle ?? `${kindBadge}: ${title}`}
    >
      <span className="card-paper-grain" aria-hidden="true" />
      <span className="card-inner-frame" aria-hidden="true" />

      <div className="hand-card-top">
        <span className="card-corner-pip" data-testid="card-corner-pip">
          {cornerSymbol}
        </span>
        {discardSelected ? (
          <span className="discard-check">ODRZUĆ</span>
        ) : (
          <span className="hand-card-kind">{kindBadge}</span>
        )}
      </div>

      <div className="hand-card-art">
        {card.kind === 'organ' && <OrganGlyph color={card.color} />}
        {card.kind === 'virus' && <VirusGlyph color={card.color} />}
        {card.kind === 'vaccine' && <VaccineGlyph color={card.color} />}
        {card.kind === 'therapy' && <TherapyGlyph therapy={card.therapy} />}
      </div>

      <div className="hand-card-bottom">
        <div className="hand-card-labels">
          <span className="hand-card-title">{title}</span>
          {!decorative && subtitle && <span className="hand-card-desc">{subtitle}</span>}
        </div>
        <span className="card-corner-pip corner-br" data-testid="card-corner-pip">
          {cornerSymbol}
        </span>
      </div>
    </button>
  );
}
