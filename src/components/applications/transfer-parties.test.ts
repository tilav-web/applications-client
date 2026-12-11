import { describe, expect, it } from 'vitest';

import { createDefaultTransferEntry } from './application-form.helpers';
import type { FinancialTransferEntry } from './application-form.types';
import {
  appendReceiverParty,
  appendTransactionLikeLast,
  appendTransitFromReceiver,
  appendVictimParty,
  buildTransferParties,
  countRowsAffectedByRemoval,
  NEW_RECEIVER_OPTION,
  NEW_VICTIM_OPTION,
  patchReceiverParty,
  patchVictimParty,
  receiverPartyKey,
  removeTransfersWithReparent,
  setTransferReceiver,
  setTransferSender,
  victimPartyKey,
} from './transfer-parties';

const VICTIM_A = '8600 1111 1111 1111';
const VICTIM_B = '8600 2222 2222 2222';
const FRAUD_X = '9860 3333 3333 3333';
const FRAUD_Y = '9860 4444 4444 4444';

function row(overrides: Partial<FinancialTransferEntry> = {}): FinancialTransferEntry {
  return createDefaultTransferEntry(overrides);
}

describe('buildTransferParties', () => {
  it('bitta jabrlanuvchi → bitta firibgar, ko‘p tranzaksiya: 1 + 1 tomon', () => {
    const rows = [
      row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X, amount: '100' }),
      row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X, amount: '200' }),
      row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X, amount: '300' }),
    ];
    const model = buildTransferParties(rows);
    expect(model.victims).toHaveLength(1);
    expect(model.receivers).toHaveLength(1);
    expect(model.victims[0].indices).toEqual([0, 1, 2]);
    expect(model.victims[0].label).toBe('J1');
    expect(model.receivers[0].label).toBe('F1');
  });

  it('bir nechta jabrlanuvchi kartasi → bitta firibgar kartasi', () => {
    const rows = [
      row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X }),
      row({ victimCardNumber: VICTIM_B, receiverCardNumber: FRAUD_X }),
    ];
    const model = buildTransferParties(rows);
    expect(model.victims.map((p) => p.label)).toEqual(['J1', 'J2']);
    expect(model.receivers).toHaveLength(1);
    expect(model.receivers[0].indices).toEqual([0, 1]);
  });

  it('to‘liq bo‘lmagan karta guruh kaliti bo‘yicha birlashadi', () => {
    const a = row({ victimCardNumber: '8600 11', senderGroupKey: 'g1' });
    const b = row({ victimCardNumber: '8600 11', senderGroupKey: 'g1' });
    const c = row({ victimCardNumber: '8600 11' });
    const model = buildTransferParties([a, b, c]);
    expect(model.victims).toHaveLength(2);
    expect(victimPartyKey(a)).toBe(victimPartyKey(b));
  });

  it('kripto qabul qiluvchi qiymat bo‘yicha (registrsiz) birlashadi', () => {
    const a = row({
      destinationType: 'CRYPTO',
      destinationPlatform: 'Binance',
      destinationValue: 'UID 1',
    });
    const b = row({
      destinationType: 'CRYPTO',
      destinationPlatform: 'binance',
      destinationValue: 'uid 1',
    });
    expect(receiverPartyKey(a)).toBe(receiverPartyKey(b));
  });

  it('tranzit qator jo‘natuvchisi qabul qiluvchi tomoniga bog‘lanadi', () => {
    const parent = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const transit = row({
      isTransit: true,
      parentClientId: parent.clientId,
      victimCardNumber: FRAUD_X,
      receiverCardNumber: FRAUD_Y,
    });
    const model = buildTransferParties([parent, transit]);
    expect(model.victims).toHaveLength(1);
    expect(model.receivers.map((p) => p.label)).toEqual(['F1', 'F2']);
    expect(model.receivers[0].outgoingTransitIndices).toEqual([1]);
    expect(model.rowParties.get(transit.clientId)?.fromKey).toBe(model.receivers[0].key);
  });
});

describe('tomonni tahrirlash', () => {
  it('jabrlanuvchi tomoni barcha qatorlarida yangilanadi va guruh kaliti saqlanadi', () => {
    const rows = [
      row({ victimCardNumber: VICTIM_A }),
      row({ victimCardNumber: VICTIM_A }),
      row({ victimCardNumber: VICTIM_B }),
    ];
    const party = buildTransferParties(rows).victims[0];
    // Bitta raqam o'chirilsa ham qatorlar ajralib ketmasligi kerak.
    const next = patchVictimParty(rows, party.clientIds, {
      victimCardNumber: '8600 1111 1111 111',
    });
    const model = buildTransferParties(next);
    expect(model.victims).toHaveLength(2);
    expect(model.victims[0].indices).toEqual([0, 1]);
    expect(next[2].victimCardNumber).toBe(VICTIM_B);
  });

  it('qabul qiluvchi kartasi o‘zgarsa tranzit qatorlar jo‘natuvchisi ham yangilanadi', () => {
    const parent = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const transit = row({
      isTransit: true,
      parentClientId: parent.clientId,
      victimCardNumber: FRAUD_X,
      receiverCardNumber: FRAUD_Y,
    });
    const party = buildTransferParties([parent, transit]).receivers[0];
    const next = patchReceiverParty([parent, transit], party.clientIds, {
      receiverCardNumber: '9860 5555 5555 5555',
      receiverCardFullName: 'FIRIBGAR',
    });
    expect(next[1].victimCardNumber).toBe('9860 5555 5555 5555');
    expect(next[1].victimCardFullName).toBe('FIRIBGAR');
    expect(next[1].receiverCardNumber).toBe(FRAUD_Y);
  });
});

describe('Kimdan / Kimga tanlash', () => {
  it('Kimdan = firibgar kartasi → qator tranzitga aylanadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const b = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_Y });
    const xKey = buildTransferParties([a, b]).receivers[0].key;
    const next = setTransferSender([a, b], b.clientId, xKey);
    expect(next[1].isTransit).toBe(true);
    expect(next[1].parentClientId).toBe(a.clientId);
    expect(next[1].victimCardNumber).toBe(FRAUD_X);
    expect(buildTransferParties(next).victims).toHaveLength(1);
  });

  it('o‘zi yoki o‘z avlodi ota bo‘la olmaydi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const xKey = buildTransferParties([a]).receivers[0].key;
    expect(setTransferSender([a], a.clientId, xKey)).toEqual([a]);
  });

  it('Kimdan = jabrlanuvchi → tranzitlik olib tashlanadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const t = row({
      isTransit: true,
      parentClientId: a.clientId,
      victimCardNumber: FRAUD_X,
      receiverCardNumber: FRAUD_Y,
    });
    const vKey = buildTransferParties([a, t]).victims[0].key;
    const next = setTransferSender([a, t], t.clientId, vKey);
    expect(next[1].isTransit).toBe(false);
    expect(next[1].parentClientId).toBeNull();
    expect(next[1].victimCardNumber).toBe(VICTIM_A);
  });

  it('yangi jabrlanuvchi / yangi qabul qiluvchi alohida tomon yaratadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const b = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    let next = setTransferSender([a, b], b.clientId, NEW_VICTIM_OPTION);
    next = setTransferReceiver(next, b.clientId, NEW_RECEIVER_OPTION);
    const model = buildTransferParties(next);
    expect(model.victims).toHaveLength(2);
    expect(model.receivers).toHaveLength(2);
    expect(next[1].victimCardNumber).toBe('');
    expect(next[1].receiverCardNumber).toBe('');
  });

  it('Kimga o‘zgarsa tranzit bolalar eski qabul qiluvchidagi boshqa qatorga o‘tadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const b = row({ victimCardNumber: VICTIM_B, receiverCardNumber: FRAUD_X });
    const t = row({
      isTransit: true,
      parentClientId: a.clientId,
      victimCardNumber: FRAUD_X,
      receiverCardNumber: FRAUD_Y,
    });
    const yKey = buildTransferParties([a, b, t]).receivers[1].key;
    const next = setTransferReceiver([a, b, t], a.clientId, yKey);
    expect(next[0].receiverCardNumber).toBe(FRAUD_Y);
    expect(next[2].parentClientId).toBe(b.clientId);
  });
});

describe('qo‘shish', () => {
  it('yangi tranzaksiya oxirgi qatorning tomonlari va sanasini oladi', () => {
    const a = row({
      victimCardNumber: VICTIM_A,
      receiverCardNumber: FRAUD_X,
      amount: '500',
      transferDate: '2026-12-01',
      transferTime: '10:00',
    });
    const next = appendTransactionLikeLast([a]);
    expect(next).toHaveLength(2);
    expect(next[1].victimCardNumber).toBe(VICTIM_A);
    expect(next[1].receiverCardNumber).toBe(FRAUD_X);
    expect(next[1].transferDate).toBe('2026-12-01');
    expect(next[1].transferTime).toBe('');
    expect(next[1].amount).toBe('');
    const model = buildTransferParties(next);
    expect(model.victims).toHaveLength(1);
    expect(model.receivers).toHaveLength(1);
  });

  it('to‘liq bo‘lmagan kartalar bilan ham yangi qator shu tomonlarda qoladi', () => {
    const a = row({ victimCardNumber: '8600', receiverCardNumber: '' });
    const model = buildTransferParties(appendTransactionLikeLast([a]));
    expect(model.victims).toHaveLength(1);
    expect(model.receivers).toHaveLength(1);
  });

  it('yana jabrlanuvchi kartasi — qabul qiluvchi saqlanadi; yana qabul qiluvchi — jabrlanuvchi saqlanadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const withVictim = appendVictimParty([a]);
    let model = buildTransferParties(withVictim);
    expect(model.victims).toHaveLength(2);
    expect(model.receivers).toHaveLength(1);

    const withReceiver = appendReceiverParty([a]);
    model = buildTransferParties(withReceiver);
    expect(model.victims).toHaveLength(1);
    expect(model.receivers).toHaveLength(2);
  });

  it('qabul qiluvchidan tranzit qator qo‘shadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const xKey = buildTransferParties([a]).receivers[0].key;
    const next = appendTransitFromReceiver([a], xKey);
    expect(next[1].isTransit).toBe(true);
    expect(next[1].parentClientId).toBe(a.clientId);
    expect(next[1].victimCardNumber).toBe(FRAUD_X);
  });
});

describe('o‘chirish', () => {
  it('tranzit bola boshqa otaga qayta bog‘lanadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const b = row({ victimCardNumber: VICTIM_B, receiverCardNumber: FRAUD_X });
    const t = row({
      isTransit: true,
      parentClientId: a.clientId,
      victimCardNumber: FRAUD_X,
      receiverCardNumber: FRAUD_Y,
    });
    const next = removeTransfersWithReparent([a, b, t], [a.clientId]);
    expect(next.map((e) => e.clientId)).toEqual([b.clientId, t.clientId]);
    expect(next[1].parentClientId).toBe(b.clientId);
    expect(countRowsAffectedByRemoval([a, b, t], [a.clientId])).toBe(1);
  });

  it('qayta bog‘lanadigan ota bo‘lmasa tranzit avlodlar ham o‘chadi', () => {
    const a = row({ victimCardNumber: VICTIM_A, receiverCardNumber: FRAUD_X });
    const t = row({
      isTransit: true,
      parentClientId: a.clientId,
      victimCardNumber: FRAUD_X,
      receiverCardNumber: FRAUD_Y,
    });
    const other = row({ victimCardNumber: VICTIM_B, receiverCardNumber: FRAUD_Y });
    expect(countRowsAffectedByRemoval([a, t, other], [a.clientId])).toBe(2);
    expect(removeTransfersWithReparent([a, t, other], [a.clientId]).map((e) => e.clientId)).toEqual(
      [other.clientId],
    );
  });

  it('ro‘yxat hech qachon bo‘sh qolmaydi', () => {
    const a = row({ victimCardNumber: VICTIM_A });
    const next = removeTransfersWithReparent([a], [a.clientId]);
    expect(next).toHaveLength(1);
    expect(next[0].clientId).not.toBe(a.clientId);
    expect(countRowsAffectedByRemoval([a], [a.clientId])).toBe(1);
  });
});
