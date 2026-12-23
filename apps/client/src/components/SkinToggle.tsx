import React from 'react';
import type { CardSkin } from '../lib/theme';

interface SkinToggleProps {
  skin: CardSkin;
  onChange: (skin: CardSkin) => void;
  compact?: boolean;
}

export function SkinToggle({ skin, onChange, compact = false }: SkinToggleProps) {
  return (
    <div
      className={`skin-toggle ${compact ? 'is-compact' : ''}`}
      role="group"
      aria-label="Wybór stylu kart"
    >
      <button
        type="button"
        className={`skin-toggle-btn ${skin === 'pop' ? 'is-active' : ''}`}
        onClick={() => onChange('pop')}
        title="Jasny skin: Karcianka Pop"
      >
        <span className="skin-dot skin-dot-pop" aria-hidden="true" />
        <span>{compact ? 'Pop' : 'Karcianka Pop'}</span>
      </button>
      <button
        type="button"
        className={`skin-toggle-btn ${skin === 'foil' ? 'is-active' : ''}`}
        onClick={() => onChange('foil')}
        title="Ciemny skin: Obsidian Foil"
      >
        <span className="skin-dot skin-dot-foil" aria-hidden="true" />
        <span>{compact ? 'Foil' : 'Obsidian Foil'}</span>
      </button>
    </div>
  );
}
