import { describe, expect, it } from 'vitest';

import { luhnValid, shouldWarnCardNumber } from './card-luhn';

// Sun'iy test raqamlari
const VALID = '4111 1111 1111 1111';
const INVALID = '4111 1111 1111 1112';

describe('card luhn', () => {
  it('accepts a valid number without warning', () => {
    expect(luhnValid(VALID)).toBe(true);
    expect(shouldWarnCardNumber(VALID)).toBe(false);
  });

  it('warns for a full 16-digit number that fails the check', () => {
    expect(luhnValid(INVALID)).toBe(false);
    expect(shouldWarnCardNumber(INVALID)).toBe(true);
  });

  it('stays silent for masked, 15-digit and empty values', () => {
    expect(shouldWarnCardNumber('411111******1112')).toBe(false);
    expect(shouldWarnCardNumber('4111 1111 1111 111')).toBe(false);
    expect(shouldWarnCardNumber('')).toBe(false);
  });
});
