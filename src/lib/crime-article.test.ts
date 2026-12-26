import { describe, expect, it } from 'vitest';

import { formatCrimeArticle } from './crime-article';

describe('formatCrimeArticle', () => {
  it('moddani qisqartiradi', () => {
    expect(formatCrimeArticle({ article: '168-modda', part: '3-қисми', band: 'в' })).toEqual({
      short: '168-m. 3-q. "в"',
      full: '168-modda 3-қисми в-band',
    });
    expect(formatCrimeArticle({ article: '169-modda', part: '3-qism', band: 'b-b.' }).short).toBe(
      '169-m. 3-q. "b"',
    );
    expect(formatCrimeArticle({ article: '244^1-modda' }).short).toBe('244^1-m.');
    expect(formatCrimeArticle({ article: '278/8-modda' }).short).toBe('278/8-m.');
  });

  it('suiqasd va bo‘sh qiymatlar', () => {
    expect(formatCrimeArticle({ article: '168-modda', part: '2', isAttempt: true }).short).toBe(
      '25-m., 168-m. 2-q.',
    );
    expect(formatCrimeArticle({})).toEqual({ short: '', full: '' });
    expect(formatCrimeArticle({ article: 'MJtK 41' }).short).toBe('MJtK 41');
  });
});
