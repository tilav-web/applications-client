import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionProposal } from '@/lib/agent/site-manifest';
import { useAuthStore } from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

import { ConfirmAgentActionDialog } from './confirm-agent-action-dialog';

const apiMocks = vi.hoisted(() => ({
  appUpdate: vi.fn(),
  appDelete: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  applicationsApi: { update: apiMocks.appUpdate, delete: apiMocks.appDelete },
  cardsApi: { update: vi.fn(), delete: vi.fn() },
  citizensApi: { update: vi.fn(), delete: vi.fn() },
  criminalCasesApi: { update: vi.fn(), delete: vi.fn() },
  detectedCrimesApi: { update: vi.fn(), delete: vi.fn() },
  transfersApi: { update: vi.fn(), delete: vi.fn() },
  usersApi: { update: vi.fn(), delete: vi.fn() },
  auditApi: { blockIp: vi.fn(), unblockIp: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const VALID_UUID = '550e8400-e29b-41d4-a716-446655440001';

function makeProposal(overrides: Partial<ActionProposal> = {}): ActionProposal {
  return {
    proposal_id: 'prop-ui-1',
    mutation_kind: 'update',
    risk_level: 'medium',
    entity_type: 'application',
    entity_id: VALID_UUID,
    title: 'Ariza holatini o‘zgartirish',
    summary: 'Arizani "Hal qilindi" holatiga o‘tkazish',
    target_route: null,
    api_action: {
      method: 'PATCH',
      endpoint: `/applications/${VALID_UUID}`,
      payload: { status_id: '550e8400-e29b-41d4-a716-446655440099' },
    },
    diff: [{ field: 'status_id', label: 'Holat', before: 'Yangi', after: 'Hal qilindi' }],
    ...overrides,
  };
}

function renderDialog() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ConfirmAgentActionDialog />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConfirmAgentActionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'u-1',
        username: 'admin',
        full_name: 'Admin User',
        role: 'SUPER_ADMIN',
        is_root: true,
      } as never,
    });
    useAgentHudStore.getState().clearEntries();
  });

  afterEach(() => {
    cleanup();
    useAgentHudStore.getState().clearEntries();
  });

  it('renders Oldin -> Keyin diff and cancels cleanly with 0 API calls', () => {
    useAgentHudStore.getState().setPendingProposal(makeProposal());
    renderDialog();

    expect(screen.getByText('Ariza holatini o‘zgartirish')).toBeInTheDocument();
    expect(screen.getByText('Yangi')).toBeInTheDocument();
    expect(screen.getByText('Hal qilindi')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));

    expect(useAgentHudStore.getState().pendingProposal).toBeNull();
    expect(apiMocks.appUpdate).not.toHaveBeenCalled();
  });

  it('executes allowlisted delete API only when user clicks Confirm', async () => {
    apiMocks.appDelete.mockResolvedValue(undefined);
    useAgentHudStore.getState().setPendingProposal(
      makeProposal({
        mutation_kind: 'delete',
        risk_level: 'high',
        title: "Arizani o'chirish",
        api_action: { method: 'DELETE', endpoint: `/applications/${VALID_UUID}` },
        diff: [{ field: 'application_number', label: 'Ariza', before: '№ 145', after: null }],
      }),
    );
    renderDialog();

    expect(screen.getByText("O'CHIRISH")).toBeInTheDocument();
    expect(apiMocks.appDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: "O'chirishni tasdiqlash" }));

    await waitFor(() => {
      expect(apiMocks.appDelete).toHaveBeenCalledWith(VALID_UUID);
    });
    await waitFor(() => {
      expect(useAgentHudStore.getState().pendingProposal).toBeNull();
    });
  });

  it('disables confirmation button for read-only BOSS role', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'u-boss',
        username: 'boss',
        full_name: 'Boss User',
        role: 'BOSS',
        is_root: false,
      } as never,
    });
    useAgentHudStore.getState().setPendingProposal(makeProposal());
    renderDialog();

    const confirmBtn = screen.getByRole('button', { name: "O'zgarishni tasdiqlash" });
    expect(confirmBtn).toBeDisabled();
    expect(apiMocks.appUpdate).not.toHaveBeenCalled();
  });
});
