import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { financialFlowApi } from '@/lib/api';
import { renderAt } from '@/test/url-router';

import { FinancialFlowPage } from './financial-flow-page';

vi.mock('@/hooks/use-permissions', () => ({ usePermissions: () => ({ canWrite: false }) }));
vi.mock('@/components/graph/graph-canvas', () => ({ GraphCanvas: () => <div /> }));
vi.mock('@/components/graph/node-details-drawer', () => ({ NodeDetailsDrawer: () => null }));
vi.mock('@/components/intelligence/transit-transfer-dialog', () => ({
  TransitTransferDialog: () => null,
}));

describe('FinancialFlowPage URL', () => {
  beforeEach(() => {
    vi.spyOn(financialFlowApi, 'getGraph').mockImplementation(
      () => new Promise<never>(() => undefined),
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const lastGraph = () => vi.mocked(financialFlowApi.getGraph).mock.calls.at(-1)?.[0];

  it('reads filters from the URL, writes a choice and restores it on back', async () => {
    const view = renderAt(<FinancialFlowPage />, '/financial-flow?risk_level=RED&card=0000');
    await waitFor(() => expect(financialFlowApi.getGraph).toHaveBeenCalled());
    expect(lastGraph()).toMatchObject({ riskLevel: 'RED' });
    expect(screen.getByDisplayValue('0000')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue(/Firibgar/), { target: { value: 'BLUE' } });
    await waitFor(() => expect(view.params().get('risk_level')).toBe('BLUE'));
    expect(lastGraph()).toMatchObject({ riskLevel: 'BLUE' });
    await view.back();
    expect(view.params().get('risk_level')).toBe('RED');
  });

  it('still understands the old ?search= link and replaces it on typing', async () => {
    const view = renderAt(<FinancialFlowPage />, '/financial-flow?search=0000');
    const input = await screen.findByDisplayValue('0000');
    fireEvent.change(input, { target: { value: '00001' } });
    await waitFor(() => expect(view.router.state.location.search).toBe('?card=00001'));
  });
});
