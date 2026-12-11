import { describe, expect, it } from 'vitest';

import { createDefaultTransferEntry } from './application-form.helpers';
import {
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
