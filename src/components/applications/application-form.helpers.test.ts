import { describe, expect, it } from 'vitest';

import {
  buildCardOwnerAndPhonePayload,
  collectDescendantClientIds,
  createDefaultNonCardDamageEntry,
  createDefaultTransferEntry,
  findSubtreeEndIndex,
  orderTransfersInTreeOrder,
  sanitizeRestoredTransfers,
} from './application-form.helpers';

describe('application-form.helpers', () => {
  it('orders multi-level transit transfers in deterministic depth-first tree order', () => {
    const rootA = createDefaultTransferEntry({ clientId: 'root-a' });
    const rootB = createDefaultTransferEntry({ clientId: 'root-b' });
    const childA1 = createDefaultTransferEntry({
      clientId: 'child-a1',
      isTransit: true,
      parentClientId: 'root-a',
    });
    const grandChildA1 = createDefaultTransferEntry({
      clientId: 'grand-a1',
      isTransit: true,
      parentClientId: 'child-a1',
    });

    const ordered = orderTransfersInTreeOrder([rootA, rootB, grandChildA1, childA1]);
    expect(ordered.map((x) => x.clientId)).toEqual(['root-a', 'child-a1', 'grand-a1', 'root-b']);
  });

  it('collects all recursive descendant IDs and locates subtree end index', () => {
    const rootA = createDefaultTransferEntry({ clientId: 'root-a' });
    const childA1 = createDefaultTransferEntry({
      clientId: 'child-a1',
      isTransit: true,
      parentClientId: 'root-a',
    });
    const grandA1 = createDefaultTransferEntry({
      clientId: 'grand-a1',
      isTransit: true,
      parentClientId: 'child-a1',
    });
    const rootB = createDefaultTransferEntry({ clientId: 'root-b' });
    const list = [rootA, childA1, grandA1, rootB];

    const descendants = collectDescendantClientIds(list, 'root-a');
    expect([...descendants]).toEqual(['root-a', 'child-a1', 'grand-a1']);
    expect(findSubtreeEndIndex(list, 0)).toBe(2);
    expect(findSubtreeEndIndex(list, 3)).toBe(3);
  });

  it('sanitizes duplicate clientIds and self-referential parent links in restored drafts', () => {
    const duplicate1 = createDefaultTransferEntry({ clientId: 'dup-1', isTransit: false });
    const duplicate2 = createDefaultTransferEntry({
      clientId: 'dup-1',
      isTransit: true,
      parentClientId: 'dup-1',
    });

    const sanitized = sanitizeRestoredTransfers([duplicate1, duplicate2]);
    expect(sanitized[0].clientId).toBe('dup-1');
    expect(sanitized[1].clientId).not.toBe('dup-1');
    expect(sanitized[1].parentClientId).toBe('dup-1');
  });

  it('builds normalized card owner and phone payload respecting detach flags', () => {
    const payload = buildCardOwnerAndPhonePayload(
      {
        citizenId: 'cit-1',
        detach: true,
        fields: {
          full_name: 'Test',
          passport: '',
          pinfl: '',
          phone_number: '',
          address: '',
          birth_date: '',
          gender: null,
        },
      },
      '+998 (90) 123-45-67',
      'SMS_INFORMING',
      {
        citizenId: 'cit-2',
        detach: false,
        fields: {
          full_name: 'Owner Two',
          passport: '',
          pinfl: '',
          phone_number: '',
          address: '',
          birth_date: '',
          gender: null,
        },
      },
    );

    expect(payload.owner_citizen_id).toBeNull();
    expect(payload.detach_owner).toBe(true);
    expect(payload.owner).toBeUndefined();
    expect(payload.phone_number).toBe('998901234567');
    expect(payload.phone_owner_citizen_id).toBe('cit-2');
    expect(payload.phone_owner?.full_name).toBe('Owner Two');
  });

  it('generates unique client IDs for non-card damage entries', () => {
    const a = createDefaultNonCardDamageEntry();
    const b = createDefaultNonCardDamageEntry();
    expect(a.clientId).not.toBe(b.clientId);
    expect(a.currency).toBe('UZS');
  });
});
