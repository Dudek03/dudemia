import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { OrganSlot } from '@wirus/shared';
import { OrganSlotCard, HandCard } from './CardVisual';

describe('OrganSlotCard visual states (anti-clutter UI)', () => {
  it('renders clean sterile organ without crack or shield overlays', () => {
    const slot: OrganSlot = {
      organ: { id: 'o1', kind: 'organ', color: 'red' },
      viruses: [],
      vaccines: [],
    };
    render(<OrganSlotCard slot={slot} />);
    const el = screen.getByTestId('organ-slot-o1');
    expect(el).toHaveAttribute('data-status', 'sterile');
    expect(screen.queryByTestId('organ-crack-overlay')).not.toBeInTheDocument();
    expect(screen.queryByTestId('organ-immunized-badge')).not.toBeInTheDocument();
  });

  it('renders cracked texture overlay for infected organ and prismatic crack for multicolor virus', () => {
    const normalInfected: OrganSlot = {
      organ: { id: 'o2', kind: 'organ', color: 'green' },
      viruses: [{ id: 'v1', kind: 'virus', color: 'green' }],
      vaccines: [],
    };
    const { rerender } = render(<OrganSlotCard slot={normalInfected} />);
    expect(screen.getByTestId('organ-slot-o2')).toHaveAttribute('data-status', 'infected');
    const crack = screen.getByTestId('organ-crack-overlay');
    expect(crack).toBeInTheDocument();
    expect(crack).toHaveAttribute('data-prismatic', 'false');

    const multiVirusInfected: OrganSlot = {
      organ: { id: 'o2', kind: 'organ', color: 'green' },
      viruses: [{ id: 'vm', kind: 'virus', color: 'multi' }],
      vaccines: [],
    };
    rerender(<OrganSlotCard slot={multiVirusInfected} />);
    expect(screen.getByTestId('organ-crack-overlay')).toHaveAttribute('data-prismatic', 'true');
  });

  it('renders vaccinated glow/border (and prismatic variant for multicolor vaccine)', () => {
    const vacSlot: OrganSlot = {
      organ: { id: 'o3', kind: 'organ', color: 'blue' },
      viruses: [],
      vaccines: [{ id: 'va1', kind: 'vaccine', color: 'multi' }],
    };
    render(<OrganSlotCard slot={vacSlot} />);
    const el = screen.getByTestId('organ-slot-o3');
    expect(el).toHaveAttribute('data-status', 'vaccinated');
    expect(el).toHaveAttribute('data-prismatic', 'true');
  });

  it('renders immunized fortified border and shield/lock badge', () => {
    const immSlot: OrganSlot = {
      organ: { id: 'o4', kind: 'organ', color: 'yellow' },
      viruses: [],
      vaccines: [
        { id: 'va1', kind: 'vaccine', color: 'yellow' },
        { id: 'va2', kind: 'vaccine', color: 'yellow' },
      ],
    };
    render(<OrganSlotCard slot={immSlot} />);
    expect(screen.getByTestId('organ-slot-o4')).toHaveAttribute('data-status', 'immunized');
    expect(screen.getByTestId('organ-immunized-badge')).toBeInTheDocument();
  });

  it('renders HandCard for therapy cards with DUDEMIA! Polish labels (Dezynfekcja & Apsik!)', () => {
    const { rerender } = render(
      <HandCard
        card={{ id: 't1', kind: 'therapy', therapy: 'latex_glove' }}
        playable={true}
        selected={false}
        discardSelected={false}
        onClick={() => {}}
      />
    );
    expect(screen.getByText('Dezynfekcja')).toBeInTheDocument();

    rerender(
      <HandCard
        card={{ id: 't2', kind: 'therapy', therapy: 'epidemic' }}
        playable={true}
        selected={false}
        discardSelected={false}
        onClick={() => {}}
      />
    );
    expect(screen.getByText('Apsik!')).toBeInTheDocument();
  });

  it('renders redesigned clean symmetrical Bone organ SVG with corner indices on hand card', () => {
    render(
      <HandCard
        card={{ id: 'o-bone', kind: 'organ', color: 'yellow' }}
        playable={true}
        selected={false}
        discardSelected={false}
        onClick={() => {}}
      />
    );
    expect(screen.getByText('Kość')).toBeInTheDocument();
    expect(screen.getByTestId('glyph-bone')).toBeInTheDocument();
    expect(screen.getAllByTestId('card-corner-pip')).toHaveLength(2);
  });
});
