import { describe, expect, it } from 'vitest';

import {
  cardNumberForPayload,
  classifyCardInput,
  isCardNumberInputValid,
  isMaskedCardInput,
} from './card-number';

describe('card-number input rules', () => {
  it('accepts empty, 16 digit and masked (6-15 visible digits) values', () => {
    expect(isCardNumberInputValid('')).toBe(true);
    expect(isCardNumberInputValid(null)).toBe(true);
    expect(isCardNumberInputValid('8600 1111 2222 3333')).toBe(true);
    expect(isCardNumberInputValid('8600****1234')).toBe(true);
    expect(isMaskedCardInput('8600 12** **** 1234')).toBe(true);
    expect(isMaskedCardInput('8600 1111 2222 3333')).toBe(false);
  });

  it('rejects partial and too long values', () => {
    expect(isCardNumberInputValid('8600 1111')).toBe(false);
    expect(isCardNumberInputValid('8600 1111 2222 33334')).toBe(false);
    expect(isCardNumberInputValid('8600 **** **** 1')).toBe(false);
    expect(isCardNumberInputValid('****')).toBe(false);
  });

  it('builds the payload value (keeps mask, strips separators)', () => {
    expect(cardNumberForPayload('8600 1111 2222 3333')).toBe('8600111122223333');
    expect(cardNumberForPayload('8600****1234')).toBe('8600********1234');
    expect(cardNumberForPayload('8600 1111')).toBe('86001111');
    expect(classifyCardInput('860012xxxxxx1234').kind).toBe('masked');
  });
});
