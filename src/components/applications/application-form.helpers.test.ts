import { describe, expect, it } from 'vitest';

import {
  buildCardOwnerAndPhonePayload,
  cloneTransferWithSameParties,
  cloneTransferWithSameSender,
  createDefaultTransferEntry,
  groupTransfersIntoSenderGroups,
  sumTransferAmountsByCurrency,
} from './application-form.helpers';

describe('application-form.helpers (Excel-style transfer grouping & cloning)', () => {
  it('clones only sender info when cloneTransferWithSameSender is used', () => {
    const source = createDefaultTransferEntry({
      victimCardId: 'card-1',
      victimCardNumber: '5614 6838 5879 3698',
      victimCardFullName: 'ESHMATOV TOSHMAT',
      victimBankName: 'Xalq banki',
      receiverCardId: 'card-2',
      receiverCardNumber: '9860 6067 5709 0331',
      amount: '2758000',
      transferDate: '2026-11-08',
      transferTime: '15:54',
      transactionId: '92902927',
    });

    const cloned = cloneTransferWithSameSender(source);
    expect(cloned.clientId).not.toBe(source.clientId);
    expect(cloned.victimCardNumber).toBe('5614 6838 5879 3698');
    expect(cloned.victimCardFullName).toBe('ESHMATOV TOSHMAT');
    expect(cloned.victimBankName).toBe('Xalq banki');
    expect(cloned.receiverCardNumber).toBe('');
    expect(cloned.receiverCardId).toBeNull();
    expect(cloned.amount).toBe('');
    expect(cloned.transactionId).toBe('');
  });

  it('clones both sender and receiver when cloneTransferWithSameParties is used', () => {
    const source = createDefaultTransferEntry({
      victimCardNumber: '5614 6838 5879 3698',
      receiverCardId: 'card-2',
      receiverCardNumber: '9860 6067 5709 0331',
      receiverCardFullName: 'FIRIBGAR',
      providerId: 'prov-1',
      providerName: 'Alif',
      amount: '2758000',
      transferDate: '2026-11-08',
      transactionId: '92902927',
    });

    const cloned = cloneTransferWithSameParties(source);
    expect(cloned.clientId).not.toBe(source.clientId);
    expect(cloned.victimCardNumber).toBe('5614 6838 5879 3698');
    expect(cloned.receiverCardId).toBe('card-2');
    expect(cloned.receiverCardNumber).toBe('9860 6067 5709 0331');
    expect(cloned.providerId).toBe('prov-1');
    expect(cloned.amount).toBe('');
    expect(cloned.transferDate).toBe('');
    expect(cloned.transactionId).toBe('');
  });

  it('groups transfers with the same sender card into one group while keeping transit children separate', () => {
    const root1 = createDefaultTransferEntry({
      clientId: 'r1',
      victimCardNumber: '5614 6838 5879 3698',
      receiverCardNumber: '5614 6818 8898 6696',
      amount: '2758000',
    });
    const root2 = cloneTransferWithSameSender(root1);
    root2.clientId = 'r2';
    root2.receiverCardNumber = '9860 6067 5709 0331';
    root2.amount = '6955200';

    const transit1 = createDefaultTransferEntry({
      clientId: 't1',
      isTransit: true,
      parentClientId: 'r2',
      victimCardNumber: '9860 6067 5709 0331',
      receiverCardNumber: '8600 1111 2222 3333',
      amount: '5000000',
    });

    const meta = new Map([
      ['r1', { stepLabel: '1', depth: 0, parentStepLabel: null }],
      ['r2', { stepLabel: '2', depth: 0, parentStepLabel: null }],
      ['t1', { stepLabel: '2.1', depth: 1, parentStepLabel: '2' }],
    ]);

    const groups = groupTransfersIntoSenderGroups([root1, root2, transit1], meta);
    expect(groups).toHaveLength(2);
    expect(groups[0].rows).toHaveLength(2);
    expect(groups[0].isTransit).toBe(false);
    expect(groups[1].rows).toHaveLength(1);
    expect(groups[1].isTransit).toBe(true);
    expect(groups[1].parentStepLabel).toBe('2');
  });

  it('keeps the same group and stable key while the sender card is being typed', () => {
    const meta = new Map<
      string,
      { stepLabel: string; depth: number; parentStepLabel: string | null }
    >();
    const lead = createDefaultTransferEntry({ clientId: 'lead', victimCardNumber: '' });
    const clone = cloneTransferWithSameSender(lead);
    clone.clientId = 'clone';

    const typedValues = ['8', '8600', '8600 12', '8600 1234 5678', '8600 1234 5678 901'];
    const seenKeys = new Set<string>();
    for (const value of typedValues) {
      // patchSender guruhdagi barcha qatorlarga bir xil qiymat yozadi
      const rows = [
        { ...lead, victimCardNumber: value },
        { ...clone, victimCardNumber: value },
      ];
      const groups = groupTransfersIntoSenderGroups(rows, meta);
      expect(groups).toHaveLength(1);
      expect(groups[0].rows).toHaveLength(2);
      seenKeys.add(groups[0].stableKey);
      seenKeys.add(groups[0].groupId);
    }
    // Yozish davomida guruh kaliti ham, React kaliti ham o'zgarmaydi
    expect(seenKeys).toEqual(new Set(['lead', 'root:group:lead']));
  });

  it('does not merge a new group into another one on a partial card prefix', () => {
    const meta = new Map<
      string,
      { stepLabel: string; depth: number; parentStepLabel: string | null }
    >();
    const a = createDefaultTransferEntry({ clientId: 'a', victimCardNumber: '8600 1234' });
    const b = createDefaultTransferEntry({ clientId: 'b', victimCardNumber: '8600 1234' });
    expect(groupTransfersIntoSenderGroups([a, b], meta)).toHaveLength(2);
  });

  it('merges rows with the same complete 16-digit sender card (e.g. loaded from the server)', () => {
    const meta = new Map<
      string,
      { stepLabel: string; depth: number; parentStepLabel: string | null }
    >();
    const a = createDefaultTransferEntry({
      clientId: 'a',
      victimCardNumber: '8600 1234 5678 9012',
    });
    const b = createDefaultTransferEntry({ clientId: 'b', victimCardNumber: '8600123456789012' });
    const groups = groupTransfersIntoSenderGroups([a, b], meta);
    expect(groups).toHaveLength(1);
    expect(groups[0].stableKey).toBe('a');
  });

  it('sums transfer amounts separately per currency', () => {
    expect(
      sumTransferAmountsByCurrency([
        { amount: '1 000 000', currency: 'UZS' },
        { amount: '500', currency: 'USD' },
        { amount: '250000', currency: undefined as unknown as string },
        { amount: '', currency: 'USD' },
        { amount: '100', currency: 'usd' },
      ]),
    ).toEqual([
      { currency: 'UZS', total: 1_250_000 },
      { currency: 'USD', total: 600 },
    ]);
  });
});

describe('buildCardOwnerAndPhonePayload', () => {
  const owner = {
    citizenId: 'cit-1',
    detach: false,
    fields: { full_name: '', phone_number: '901234567' },
  };

  it('sends owner fields for a separate card owner', () => {
    const meta = buildCardOwnerAndPhonePayload(owner, '', undefined, null, 'other-citizen');
    expect(meta.owner_citizen_id).toBe('cit-1');
    expect(meta.owner).toEqual(owner.fields);
  });

  it('does not send a stale owner snapshot when the owner is the applicant', () => {
    const meta = buildCardOwnerAndPhonePayload(owner, '901234567', undefined, owner, 'cit-1');
    expect(meta.owner_citizen_id).toBe('cit-1');
    expect(meta.owner).toBeUndefined();
    expect(meta.phone_owner_citizen_id).toBe('cit-1');
    expect(meta.phone_owner).toBeUndefined();
  });
});
