import { describe, it, expect, beforeEach } from 'vitest';
import { loadSkin, saveSkin, applySkin, DEFAULT_SKIN } from './theme';

describe('theme / skin persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-skin');
  });

  it('defaults to Karcianka Pop skin when nothing is stored', () => {
    expect(DEFAULT_SKIN).toBe('pop');
    expect(loadSkin()).toBe('pop');
  });

  it('saves, loads, and applies Obsidian Foil and Pop skins cleanly', () => {
    saveSkin('foil');
    expect(loadSkin()).toBe('foil');

    applySkin('foil');
    expect(document.documentElement.getAttribute('data-skin')).toBe('foil');

    saveSkin('pop');
    applySkin('pop');
    expect(loadSkin()).toBe('pop');
    expect(document.documentElement.getAttribute('data-skin')).toBe('pop');
  });

  it('falls back to default skin for invalid stored values', () => {
    localStorage.setItem('wirus_skin_v1', 'unknown-skin');
    expect(loadSkin()).toBe('pop');
  });
});
