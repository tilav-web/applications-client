import { describe, expect, it } from 'vitest';

import {
  cloneTransferWithSameParties,
  cloneTransferWithSameSender,
  createDefaultTransferEntry,
  groupTransfersIntoSenderGroups,
  parseExcelTransferRows,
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

  it('parses tab-separated Excel transfer rows accurately', () => {
    const sample = [
      '2 758 000,00\t2026-11-08 15:54:53\t92902927\t90510021914\tALIF UZ U2U 075\t5614681888986696',
      '6 955 200,00\t2026-11-08 22:18:07\t92902926\t90510021915\tALIF UZ U2H 075\t9860606757090331',
    ].join('\n');

    const parsed = parseExcelTransferRows(sample);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
      senderCardNumber: undefined,
      receiverCardNumber: '5614 6818 8898 6696',
      amount: '2758000',
      transferDate: '2026-11-08',
      transferTime: '15:54',
      transactionId: '',
      terminalId: '92902927',
      merchantId: '90510021914',
    });
    expect(parsed[1].receiverCardNumber).toBe('9860 6067 5709 0331');
    expect(parsed[1].amount).toBe('6955200');
  });
});
