import type { OrganColor, TherapyType } from './types.js';

export const ORGAN_COLOR_LABELS: Record<OrganColor, string> = {
  red: 'Serce',
  green: 'Żołądek',
  blue: 'Mózg',
  yellow: 'Kość',
  multi: 'Wielokolorowy',
};

export const COLOR_ADJECTIVES: Record<OrganColor, string> = {
  red: 'czerwony',
  green: 'zielony',
  blue: 'niebieski',
  yellow: 'żółty',
  multi: 'wielokolorowy',
};

export const THERAPY_LABELS: Record<TherapyType, string> = {
  transplant: 'Przeszczep',
  organ_thief: 'Złodziej organów',
  epidemic: 'Epidemia',
  latex_glove: 'Rękawica lateksowa',
  medical_error: 'Błąd lekarski',
};

export const THERAPY_DESCRIPTIONS: Record<TherapyType, string> = {
  transplant: 'Zamień 1 organ (nieuodporniony) między dowolnymi dwoma graczami.',
  organ_thief: 'Ukradnij nieuodporniony organ innego gracza do swojego ciała.',
  epidemic: 'Przenieś jak najwięcej wirusów ze swoich organów na sterylne organy rywali.',
  latex_glove: 'Wszyscy pozostali gracze odrzucają karty z ręki i w swojej turze tylko dobierają 3 karty.',
  medical_error: 'Wymień całe swoje ciało z ciałem innego gracza (łącznie z uodpornionymi).',
};
