import { describe, expect, it } from 'vitest';

import type { Application } from '@/types/models';

import { getMissingItems } from './application-missing';

// Sun'iy test raqamlari: birinchisi Luhn tekshiruvidan o'tadi, ikkinchisi o'tmaydi
const GOOD_CARD = '4111111111111111';
const BAD_CARD = '4111111111111112';

const transfer = (patch: Record<string, unknown> = {}) => ({
  id: 't1',
  amount: 1000,
  transfer_date: '2026-01-05',
  sender_card: { card_number: GOOD_CARD },
  ...patch,
});

const keys = (patch: Record<string, unknown> = {}) =>
  getMissingItems({
    id: 'a1',
    crime_method_id: 'm1',
    repeat_type: 'PRIMARY',
    transfer: transfer(),
    ...patch,
  } as unknown as Application).map((i) => i.key);

describe('getMissingItems', () => {
  it('to‘liq arizada hech narsa yo‘q', () => {
    expect(keys()).toEqual([]);
  });

  it('zarar: o‘tkazma, zarar bandi va damage_status bo‘lmasa', () => {
    expect(keys({ transfer: null })).toEqual(['damage']);
    expect(keys({ transfer: null, damage_status: 'NONE' })).toEqual([]);
    expect(keys({ transfer: null, damage_status: 'UNKNOWN' })).toEqual([]);
    expect(keys({ transfer: null, damages: [{ id: 'd1' }] })).toEqual([]);
    expect(keys({ transfer: null, custom_fields: [{ transfer: transfer() }] })).toEqual([]);
  });

  it('jinoyat usuli', () => {
    expect(keys({ crime_method_id: null })).toEqual(['crime_method']);
  });

  it('sana va summa qo‘shimcha o‘tkazmalarda ham tekshiriladi', () => {
    const extra = (patch: Record<string, unknown>) => ({
      custom_fields: [{ transfer: transfer({ id: 't2', ...patch }) }],
    });
    expect(keys(extra({ transfer_date: null }))).toEqual(['transfer_date']);
    expect(keys(extra({ amount: null }))).toEqual(['transfer_amount']);
    expect(keys({ transfer: transfer({ amount: 0 }) })).toEqual(['transfer_amount']);
  });

  it('shubhali karta: ariza, yuboruvchi yoki qabul qiluvchi', () => {
    expect(keys({ card: { card_number: BAD_CARD } })).toEqual(['card']);
    expect(keys({ transfer: transfer({ receiver_card: { card_number: BAD_CARD } }) })).toEqual([
      'card',
    ]);
    expect(keys({ card: { card_number: '411111******1112' } })).toEqual([]);
  });

  it('takroriy ariza avvalgisiga bog‘lanmagan', () => {
    expect(keys({ repeat_type: 'REPEAT' })).toEqual(['parent']);
    expect(keys({ repeat_type: 'REPEAT', parent_application_id: 'a0' })).toEqual([]);
  });
});
