import { describe, expect, it } from 'vitest';

import { getCitizenIdentifierError, normalizePassportInput } from './citizen-identifiers';

describe('citizen identifiers', () => {
  it('maps Cyrillic look-alikes to Latin and validates format', () => {
    expect(normalizePassportInput('АЕ 4724080')).toBe('AE4724080');
    expect(
      getCitizenIdentifierError({ passport: 'АВ6606513', pinfl: '31205951230014' }),
    ).toBeNull();
    expect(getCitizenIdentifierError({ passport: 'AD338738' })).toContain('Pasport');
    expect(getCitizenIdentifierError({ pinfl: '123' })).toContain('14');
    expect(getCitizenIdentifierError({})).toBeNull();
  });

  it('does not reject unchanged stored legacy values', () => {
    expect(
      getCitizenIdentifierError(
        { passport: 'AD338738', pinfl: '1234567890123' },
        { passport: 'AD338738', pinfl: '1234567890123' },
      ),
    ).toBeNull();
  });
});
