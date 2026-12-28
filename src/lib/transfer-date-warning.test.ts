import { describe, expect, it } from 'vitest';

import { getTransferDateWarning } from './transfer-date-warning';

describe('getTransferDateWarning', () => {
  it('asks for a date once an amount or card is entered', () => {
    expect(getTransferDateWarning({ amount: '1 000' }, '2026-12-28')).toBe('Sana kiritilmagan');
    expect(getTransferDateWarning({ receiverCardNumber: '4111' }, '2026-12-28')).toBe(
      'Sana kiritilmagan',
    );
    expect(getTransferDateWarning({ amount: '', transferDate: '' }, '2026-12-28')).toBeNull();
  });

  it('warns when the transfer is after the application date', () => {
    expect(getTransferDateWarning({ transferDate: '2026-12-28' }, '2026-12-27')).toBe(
      'O‘tkazma sanasi ariza sanasidan keyin',
    );
    expect(getTransferDateWarning({ transferDate: '2026-12-27' }, '2026-12-27')).toBeNull();
  });
});
