import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fromServer, uiPreferencesApi } from '@/lib/api/ui-preferences';
import { useAppStore } from '@/store';

import { AppearanceSync } from './appearance-sync';

describe('fromServer', () => {
  it("noto'g'ri qiymatlarni tashlab yuboradi", () => {
    expect(
      fromServer({
        theme_preference: 'sepia' as never,
        accent: 'violet',
        custom_hue: Number.NaN,
        surface: 'contrast',
      }),
    ).toEqual({ accent: 'violet', surface: 'contrast' });
  });
});

describe('AppearanceSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useAppStore.getState().resetAppearance();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const flushPromises = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  it("serverdagi sozlamani qo'llaydi va uni qayta yubormaydi", async () => {
    vi.spyOn(uiPreferencesApi, 'get').mockResolvedValue({
      theme_preference: 'light',
      accent: 'teal',
      surface: 'neutral',
    });
    const update = vi.spyOn(uiPreferencesApi, 'update').mockResolvedValue({});

    render(<AppearanceSync />);
    await flushPromises();

    const s = useAppStore.getState();
    expect(s.themePreference).toBe('light');
    expect(s.accent).toBe('teal');
    expect(s.surface).toBe('neutral');
    vi.advanceTimersByTime(2000);
    expect(update).not.toHaveBeenCalled();
  });

  it("serverda bo'sh bo'lsa lokal sozlamani yuboradi", async () => {
    vi.spyOn(uiPreferencesApi, 'get').mockResolvedValue({});
    const update = vi.spyOn(uiPreferencesApi, 'update').mockResolvedValue({});

    render(<AppearanceSync />);
    await flushPromises();

    expect(update).toHaveBeenCalledWith({
      theme_preference: 'dark',
      accent: 'blue',
      custom_hue: 262,
      surface: 'tinted',
      bg_hue: null,
      bg_shade: 0,
      custom_color: null,
      bg_color: null,
    });
  });

  it("o'zgarishlarni debounce bilan bitta so'rovda saqlaydi", async () => {
    vi.spyOn(uiPreferencesApi, 'get').mockResolvedValue({ accent: 'blue' });
    const update = vi.spyOn(uiPreferencesApi, 'update').mockResolvedValue({});

    render(<AppearanceSync />);
    await flushPromises();

    act(() => {
      useAppStore.getState().setCustomHue(10);
      useAppStore.getState().setCustomHue(20);
      useAppStore.getState().setCustomHue(30);
    });
    expect(update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(900);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ accent: 'custom', custom_hue: 30 }),
    );
  });

  it("unmount bo'lganda kutilayotgan o'zgarish yuboriladi", async () => {
    vi.spyOn(uiPreferencesApi, 'get').mockResolvedValue({ accent: 'blue' });
    const update = vi.spyOn(uiPreferencesApi, 'update').mockResolvedValue({});

    const { unmount } = render(<AppearanceSync />);
    await flushPromises();
    act(() => useAppStore.getState().setSurface('contrast'));
    unmount();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ surface: 'contrast' }));
  });

  it('tarmoq xatosida jim qoladi', async () => {
    vi.spyOn(uiPreferencesApi, 'get').mockRejectedValue(new Error('offline'));
    const update = vi.spyOn(uiPreferencesApi, 'update').mockResolvedValue({});

    render(<AppearanceSync />);
    await flushPromises();
    act(() => useAppStore.getState().setAccent('violet'));
    vi.advanceTimersByTime(900);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ accent: 'violet' }));
  });
});
