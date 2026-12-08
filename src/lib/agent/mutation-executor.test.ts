import { beforeEach, describe, expect, it, vi } from 'vitest';

import { canUserExecuteProposal, executeConfirmedAgentProposal } from './mutation-executor';
import { registerAgentPageController } from './page-registry';
import type { ActionProposal } from './site-manifest';

const mocks = vi.hoisted(() => ({
  appUpdate: vi.fn(),
  appDelete: vi.fn(),
  cardUpdate: vi.fn(),
  userDelete: vi.fn(),
  blockIp: vi.fn(),
  unblockIp: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  applicationsApi: { update: mocks.appUpdate, delete: mocks.appDelete },
  cardsApi: { update: mocks.cardUpdate, delete: vi.fn() },
  citizensApi: { update: vi.fn(), delete: vi.fn() },
  criminalCasesApi: { update: vi.fn(), delete: vi.fn() },
  detectedCrimesApi: { update: vi.fn(), delete: vi.fn() },
  transfersApi: { update: vi.fn(), delete: vi.fn() },
  usersApi: { update: vi.fn(), delete: mocks.userDelete },
  auditApi: { blockIp: mocks.blockIp, unblockIp: mocks.unblockIp },
}));

const VALID_UUID = '550e8400-e29b-41d4-a716-446655440001';

function makeProposal(overrides: Partial<ActionProposal> = {}): ActionProposal {
  return {
    proposal_id: 'prop-1',
    mutation_kind: 'update',
    risk_level: 'medium',
    entity_type: 'application',
    entity_id: VALID_UUID,
    title: 'Ariza holatini yangilash',
    summary: 'Statusni "Jarayonda" holatiga o‘tkazish',
    target_route: null,
    api_action: {
      method: 'PATCH',
      endpoint: `/applications/${VALID_UUID}`,
      payload: { status_id: '550e8400-e29b-41d4-a716-446655440099' },
    },
    diff: [{ field: 'status_id', label: 'Holat', before: 'Yangi', after: 'Jarayonda' }],
    ...overrides,
  };
}

describe('mutation-executor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces strict fail-closed RBAC in canUserExecuteProposal', () => {
    const appProp = makeProposal();
    expect(canUserExecuteProposal(appProp, false, 'SUPER_ADMIN', true).allowed).toBe(false);
    expect(canUserExecuteProposal(appProp, true, 'BOSS', false).allowed).toBe(false);
    expect(canUserExecuteProposal(appProp, true, 'USER', false).allowed).toBe(false);
    expect(canUserExecuteProposal(appProp, true, 'STAFF', false).allowed).toBe(true);

    const userProp = makeProposal({ entity_type: 'user', mutation_kind: 'delete' });
    expect(canUserExecuteProposal(userProp, true, 'STAFF', false).allowed).toBe(false);
    expect(canUserExecuteProposal(userProp, true, 'SUPER_ADMIN', false).allowed).toBe(false);
    expect(canUserExecuteProposal(userProp, true, 'SUPER_ADMIN', true).allowed).toBe(true);

    const ipProp = makeProposal({ entity_type: 'ip_block', mutation_kind: 'admin_action' });
    expect(canUserExecuteProposal(ipProp, true, 'ADMIN', false).allowed).toBe(false);
    expect(canUserExecuteProposal(ipProp, true, 'SUPER_ADMIN', false).allowed).toBe(true);
  });

  it('executes allowlisted typed application update and delete mutations', async () => {
    mocks.appUpdate.mockResolvedValue({ id: VALID_UUID });
    mocks.appDelete.mockResolvedValue(undefined);

    const upd = await executeConfirmedAgentProposal(makeProposal(), {
      isAuthenticated: true,
      userRole: 'STAFF',
    });
    expect(upd.ok).toBe(true);
    expect(mocks.appUpdate).toHaveBeenCalledWith(VALID_UUID, {
      status_id: '550e8400-e29b-41d4-a716-446655440099',
    });

    const del = await executeConfirmedAgentProposal(
      makeProposal({
        mutation_kind: 'delete',
        api_action: { method: 'DELETE', endpoint: `/applications/${VALID_UUID}` },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(del.ok).toBe(true);
    expect(mocks.appDelete).toHaveBeenCalledWith(VALID_UUID);
  });

  it('rejects invalid UUIDs, unsupported entity types, and unauthorized users', async () => {
    const bossRes = await executeConfirmedAgentProposal(makeProposal(), {
      isAuthenticated: true,
      userRole: 'BOSS',
    });
    expect(bossRes.ok).toBe(false);
    expect(mocks.appUpdate).not.toHaveBeenCalled();

    await expect(
      executeConfirmedAgentProposal(makeProposal({ entity_id: 'not-a-uuid' }), {
        isAuthenticated: true,
        userRole: 'STAFF',
      }),
    ).rejects.toThrow(/UUID/i);

    const unknown = await executeConfirmedAgentProposal(
      makeProposal({ entity_type: 'arbitrary_table' }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(unknown.ok).toBe(false);
  });

  it('handles root user delete, IP block/unblock, and in-page form save confirmation', async () => {
    mocks.userDelete.mockResolvedValue(undefined);
    mocks.blockIp.mockResolvedValue(undefined);
    mocks.unblockIp.mockResolvedValue(undefined);

    const userDel = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'user',
        mutation_kind: 'delete',
        api_action: { method: 'DELETE', endpoint: `/users/${VALID_UUID}` },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(userDel.ok).toBe(true);
    expect(mocks.userDelete).toHaveBeenCalledWith(VALID_UUID);

    const ipBlock = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'ip_block',
        entity_id: null,
        mutation_kind: 'admin_action',
        api_action: {
          method: 'POST',
          endpoint: '/audit/block-ip',
          payload: { ip: '192.168.10.55', reason: 'Brute force', duration_hours: 24 },
        },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN' },
    );
    expect(ipBlock.ok).toBe(true);
    expect(mocks.blockIp).toHaveBeenCalledWith({
      ip: '192.168.10.55',
      reason: 'Brute force',
      duration_hours: 24,
    });

    const onSave = vi.fn(() => true);
    const unregister = registerAgentPageController({
      context: { page_id: 'application_create', title: 'Yangi ariza' },
      handlers: { onSave },
    });
    try {
      const formSave = await executeConfirmedAgentProposal(
        makeProposal({
          mutation_kind: 'create',
          entity_id: null,
          api_action: null,
        }),
        { isAuthenticated: true, userRole: 'STAFF' },
      );
      expect(formSave.ok).toBe(true);
      expect(onSave).toHaveBeenCalledTimes(1);
    } finally {
      unregister();
    }
  });
});
