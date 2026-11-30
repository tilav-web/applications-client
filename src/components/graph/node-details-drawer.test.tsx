import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { IGraphNode } from '@/types/models';

import { NodeDetailsDrawer } from './node-details-drawer';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function renderDrawer(node: IGraphNode): string {
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter>
        <NodeDetailsDrawer node={node} onClose={vi.fn()} />
      </MemoryRouter>,
    );
  });
  const html = container.innerHTML;
  act(() => {
    root.unmount();
  });
  return html;
}

describe('NodeDetailsDrawer formatting & 360° dossier navigation', () => {
  it('formats real 16-digit plastic cards in 4x4 groups and shows 360° Dosye button', () => {
    const html = renderDrawer({
      id: '11111111-2222-3333-4444-555555555555',
      cardNumber: '8600123456789012',
      maskedCard: '8600 **** **** 9012',
      bankName: 'Milliy Bank',
      totalIn: 5000000,
      totalOut: 0,
      netFlow: 5000000,
      inDegree: 2,
      outDegree: 0,
      reportsCount: 1,
      reportIds: [],
      riskScore: 85,
      role: 'MULE_DROPPER',
      isBlacklisted: true,
      linkedApplications: [],
    });

    expect(html).toContain('8600 1234 5678 9012');
    expect(html).toContain('360° Dosye');
  });

  it('does NOT mangle crypto wallet addresses containing 16 digits into fake plastic card numbers', () => {
    const walletLabel = '0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f'; // contains >10 hex digits (exactly 16 numeric digits if constructed!)
    const exact16DigitHexWallet = '0x1234a5678b9012c3456d';
    const html = renderDrawer({
      id: 'ident__99999999-8888-7777-6666-555555555555',
      cardNumber: exact16DigitHexWallet,
      maskedCard: walletLabel,
      bankName: 'Kripto-hamyon / Birja',
      totalIn: 9500000,
      totalOut: 0,
      netFlow: 9500000,
      inDegree: 1,
      outDegree: 0,
      reportsCount: 0,
      reportIds: [],
      riskScore: 90,
      role: 'CRYPTO_CASHOUT',
      destinationType: 'CRYPTO',
      isBlacklisted: true,
      linkedApplications: [],
    });

    expect(html).toContain(exact16DigitHexWallet);
    expect(html).not.toContain('0123 4567 8901 2345');
    expect(html).toContain('360° Dosye');
  });
});
