import { describe, expect, it } from 'vitest';

import { createDefaultTransferEntry } from './application-form.helpers';
import {
  copyReceiverDown,
  copyVictimDown,
  insertTransferWithSender,
  insertTransitStep,
  removeTransferWithDescendants,
  updateTransferEntryAt,
} from './use-transfer-list-handlers';

describe('transfer list transitions', () => {
  it('inserts a same-sender row that stays in the source sender group', () => {
    const root = createDefaultTransferEntry({ clientId: 'r1', victimCardNumber: '8600 1234' });
    const next = insertTransferWithSender([root], 0, false);
    expect(next).toHaveLength(2);
    expect(next[0].senderGroupKey).toBe('r1');
    expect(next[1].senderGroupKey).toBe('r1');
    expect(next[1].victimCardNumber).toBe('8600 1234');
  });

  it('propagates receiver changes to non-edited transit children only', () => {
    const root = createDefaultTransferEntry({ clientId: 'r1' });
    const withTransit = insertTransitStep([root], 'r1');
    const manual = { ...insertTransitStep(withTransit, 'r1')[2], senderManuallyEdited: true };
    const list = [withTransit[0], withTransit[1], manual];

    const next = updateTransferEntryAt(list, 0, { receiverCardNumber: '9860 0000 1111 2222' });
    expect(next[1].victimCardNumber).toBe('9860 0000 1111 2222');
    expect(next[2].victimCardNumber).toBe('');
  });

  it('removes a row together with its transit descendants and never leaves the list empty', () => {
    const root = createDefaultTransferEntry({ clientId: 'r1' });
    const list = insertTransitStep([root], 'r1');
    expect(removeTransferWithDescendants(list, 0)).toHaveLength(1);
    expect(removeTransferWithDescendants(list, 0)[0].clientId).not.toBe('r1');
  });
});

describe('copy-down helpers', () => {
  const victim = {
    victimCardNumber: '8600 1111 2222 3333',
    victimCardFullName: 'ALI VALIYEV',
    victimBankName: 'NBU',
    victimCardPhone: '+998901234567',
  };
  const receiver = {
    receiverCardNumber: '9860 0000 1111 2222',
    receiverCardFullName: 'FIRIBGAR',
    receiverBankName: 'KAPITAL',
  };

  it('fills an empty last block instead of appending', () => {
    const a = createDefaultTransferEntry({ clientId: 'a', ...victim });
    const b = createDefaultTransferEntry({ clientId: 'b' });
    const res = copyVictimDown([a, b], 0);
    expect(res.entries).toHaveLength(2);
    expect(res.targetClientId).toBe('b');
    expect(res.entries[1].clientId).toBe('b');
    expect(res.entries[1].victimCardNumber).toBe(victim.victimCardNumber);
    expect(res.entries[1].victimCardPhone).toBe(victim.victimCardPhone);
    expect(res.entries[1].amount).toBe('');
  });

  it('appends a new block when the last victim is already filled', () => {
    const a = createDefaultTransferEntry({ clientId: 'a', ...victim });
    const b = createDefaultTransferEntry({ clientId: 'b', victimCardNumber: '8600 9999' });
    const res = copyVictimDown([a, b], 0);
    expect(res.entries).toHaveLength(3);
    expect(res.entries[1]).toBe(b);
    expect(res.entries[2].clientId).toBe(res.targetClientId);
    expect(res.entries[2].victimCardNumber).toBe(victim.victimCardNumber);
    expect(res.entries[2].receiverCardNumber).toBe('');
    expect(res.entries[2].amount).toBe('');
  });

  it('appends when the source is the last block, and ignores an empty source', () => {
    const a = createDefaultTransferEntry({ clientId: 'a', ...victim, ...receiver });
    expect(copyVictimDown([a], 0).entries).toHaveLength(2);
    expect(copyReceiverDown([a], 0).entries).toHaveLength(2);
    const empty = createDefaultTransferEntry({ clientId: 'e' });
    expect(copyVictimDown([empty], 0).targetClientId).toBeNull();
    expect(copyReceiverDown([empty], 0).targetClientId).toBeNull();
  });

  it('lands victim and receiver in the same bottom block', () => {
    const a = createDefaultTransferEntry({ clientId: 'a', ...victim, ...receiver });
    const afterVictim = copyVictimDown([a], 0);
    expect(afterVictim.entries).toHaveLength(2);
    const afterReceiver = copyReceiverDown(afterVictim.entries, 0);
    expect(afterReceiver.entries).toHaveLength(2);
    expect(afterReceiver.targetClientId).toBe(afterVictim.targetClientId);
    const last = afterReceiver.entries[1];
    expect(last.victimCardNumber).toBe(victim.victimCardNumber);
    expect(last.receiverCardNumber).toBe(receiver.receiverCardNumber);
    // Endi qabul qiluvchi to'la: keyingi nusxa yangi blok yaratadi.
    expect(copyReceiverDown(afterReceiver.entries, 0).entries).toHaveLength(3);
  });

  it('copies non-card channels including platform', () => {
    const a = createDefaultTransferEntry({
      clientId: 'a',
      destinationType: 'CRYPTO',
      destinationPlatform: 'Binance',
      destinationValue: 'UID 1',
    });
    const b = createDefaultTransferEntry({ clientId: 'b' });
    const res = copyReceiverDown([a, b], 0);
    expect(res.entries[1].destinationType).toBe('CRYPTO');
    expect(res.entries[1].destinationPlatform).toBe('Binance');
    expect(res.entries[1].destinationValue).toBe('UID 1');
  });

  it('gives copies a fresh clientId and senderGroupKey so edits stay independent', () => {
    const a = createDefaultTransferEntry({ clientId: 'a', senderGroupKey: 'g', ...victim });
    const created = copyVictimDown([a], 0);
    expect(created.entries[1].clientId).not.toBe('a');
    expect(created.entries[1].senderGroupKey).toBeTruthy();
    expect(created.entries[1].senderGroupKey).not.toBe('g');
    const filled = copyVictimDown([a, createDefaultTransferEntry({ clientId: 'b' })], 0);
    expect(filled.entries[1].clientId).toBe('b');
    expect(filled.entries[1].senderGroupKey).not.toBe('g');
  });

  it('leaves transit entries untouched', () => {
    const root = createDefaultTransferEntry({ clientId: 'r', ...victim, ...receiver });
    const [, transit] = insertTransitStep([root], 'r');
    const list = [root, transit];
    const v = copyVictimDown(list, 0);
    expect(v.entries).toHaveLength(3);
    expect(v.entries[1]).toBe(transit);
    expect(v.entries[2].isTransit).toBeFalsy();
    expect(v.entries[2].parentClientId).toBeFalsy();
    // Tranzitning qabul qiluvchisi bo'sh: unga yoziladi, lekin tranzit aloqalari saqlanadi.
    const r = copyReceiverDown(list, 0);
    expect(r.entries).toHaveLength(2);
    expect(r.entries[1].clientId).toBe(transit.clientId);
    expect(r.entries[1].isTransit).toBe(true);
    expect(r.entries[1].parentClientId).toBe('r');
    expect(r.entries[1].victimCardNumber).toBe(receiver.receiverCardNumber);
    expect(r.entries[1].receiverCardNumber).toBe(receiver.receiverCardNumber);
  });
});
