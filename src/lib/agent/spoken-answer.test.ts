import { describe, expect, it } from 'vitest';

import { buildSpokenAnswer, expandSpokenAbbreviations } from './spoken-answer';

const base = { mode: 'facts' as const, topic: 'Tahlil', highlights: [], kpis: [], summary: '' };

describe('buildSpokenAnswer', () => {
  it('reads a short summary in full', () => {
    expect(
      buildSpokenAnswer({
        ...base,
        summary:
          'Qarshi sh. bo‘yicha bugun 11 ta ariza kelib tushgan: ulardan 3 tasi firibgarlik, 4 tasi o‘g‘rilik va 4 tasi boshqa turdagi.',
      }),
    ).toBe(
      'Qarshi shahri bo‘yicha bugun 11 ta ariza kelib tushgan: ulardan 3 tasi firibgarlik, 4 tasi o‘g‘rilik va 4 tasi boshqa turdagi.',
    );
  });

  it('mentions the screen when highlights carry more detail', () => {
    expect(
      buildSpokenAnswer({
        ...base,
        summary: 'Bugun 5 ta ariza kelib tushgan',
        highlights: ['Top hududlar: Qarshi (3 ta).'],
      }),
    ).toBe('Bugun 5 ta ariza kelib tushgan. Batafsil natijani ekranga chiqardim.');
  });

  it('stops before the spoken limit on long summaries', () => {
    const sentence =
      'Bu juda uzun tahliliy gap bo‘lib, ekranda ko‘rsatilishi kerak bo‘lgan tafsilotlar bor.';
    const result = buildSpokenAnswer({ ...base, summary: Array(8).fill(sentence).join(' ') });
    expect(result.endsWith('Batafsil natijani ekranga chiqardim.')).toBe(true);
    expect(result.length).toBeLessThan(400);
  });

  it('falls back to a screen notice without a summary', () => {
    expect(buildSpokenAnswer(base)).toBe('Natijani ekranga chiqardim.');
  });

  it('apologises with the error reason', () => {
    expect(
      buildSpokenAnswer({ ...base, mode: 'error', error: 'Ruxsat yo‘q. Admin bilan bog‘laning.' }),
    ).toBe('Kechirasiz, ruxsat yo‘q.');
  });

  it('expands district abbreviations', () => {
    expect(expandSpokenAbbreviations("Qarshi sh., G'uzor t. va Ko‘kdala t. J/I")).toBe(
      "Qarshi shahri, G'uzor tumani va Ko‘kdala tumani jinoyat ishi",
    );
  });
});
