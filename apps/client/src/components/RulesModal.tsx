import React from 'react';
import { THERAPY_DESCRIPTIONS, THERAPY_LABELS, type TherapyType } from '@wirus/shared';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const THERAPIES: TherapyType[] = [
  'transplant',
  'organ_thief',
  'epidemic',
  'latex_glove',
  'medical_error',
];

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card rules-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Zasady gry DUDEMIA!</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Zamknij
          </button>
        </div>

        <div className="rules-body">
          <section>
            <h3>Cel gry</h3>
            <p>
              Zbuduj jako pierwszy <strong>4 różne zdrowe organy</strong> (sterylne, zaszczepione
              lub uodpornione). Z wielokolorowym organem możesz mieć 5 organów — wygrywasz, gdy 4 z
              nich są zdrowe.
            </p>
          </section>

          <section>
            <h3>Przebieg tury</h3>
            <p>
              W swojej turze wykonujesz <strong>1 akcję</strong>: zagrywasz 1 kartę z ręki{' '}
              <strong>albo</strong> odrzucasz 1–3 wybrane karty. Następnie automatycznie dobierasz
              karty do 3 na ręce. Gdy talia się kończy, stos odrzuconych jest tasowany i dokładany
              pod spód pozostałych kart.
            </p>
          </section>

          <section>
            <h3>Czytanie stanów organów (bez stosów kart)</h3>
            <ul className="rules-legend">
              <li>
                <span className="legend-dot dot-sterile" />
                <strong>Sterylny:</strong> czysta karta organu — zdrowy, podatny na wirusy.
              </li>
              <li>
                <span className="legend-dot dot-infected" />
                <strong>Zarażony (popękana tekstura):</strong> 1 wirus. Drugi wirus niszczy organ!
                Tęczowe pęknięcie oznacza wirusa wielokolorowego (leczy go każda szczepionka).
              </li>
              <li>
                <span className="legend-dot dot-vaccinated" />
                <strong>Zaszczepiony (poświata i ramka +1):</strong> 1 szczepionka. Chroni przed 1
                wirusem. Tęczowa poświata oznacza szczepionkę wielokolorową (niszczy ją każdy
                wirus).
              </li>
              <li>
                <span className="legend-dot dot-immunized" />
                <strong>Uodporniony (podwójna ramka + tarcza):</strong> 2 szczepionki. Chroniony na
                zawsze przed wirusami, Podmianką i Czarnym rynkiem (nie chroni przed Pomyloną
                kartoteką).
              </li>
            </ul>
          </section>

          <section>
            <h3>Karty terapii</h3>
            <ul className="rules-therapies">
              {THERAPIES.map((t) => (
                <li key={t}>
                  <strong>{THERAPY_LABELS[t]}:</strong> {THERAPY_DESCRIPTIONS[t]}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
