export type CardSkin = 'pop' | 'foil';

export const DEFAULT_SKIN: CardSkin = 'pop';
const SKIN_STORAGE_KEY = 'wirus_skin_v1';

export function loadSkin(): CardSkin {
  try {
    const raw = localStorage.getItem(SKIN_STORAGE_KEY);
    if (raw === 'pop' || raw === 'foil') {
      return raw;
    }
    return DEFAULT_SKIN;
  } catch {
    return DEFAULT_SKIN;
  }
}

export function saveSkin(skin: CardSkin): void {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, skin);
  } catch {
    // Ignore storage errors
  }
}

export function applySkin(skin: CardSkin): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-skin', skin);
  }
}
