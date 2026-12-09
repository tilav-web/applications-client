import { beforeEach, describe, expect, it, vi } from 'vitest';

import { canUserExecuteProposal, executeConfirmedAgentProposal } from './mutation-executor';
import { registerAgentPageController } from './page-registry';
import type { ActionProposal } from './site-manifest';

const mocks = vi.hoisted(() => ({
  appUpdate: vi.fn(),
  appDelete: vi.fn(),
  appExtendDeadline: vi.fn(),
  cardUpdate: vi.fn(),
  cardAttachPhone: vi.fn(),
  userDelete: vi.fn(),
  blockIp: vi.fn(),
  unblockIp: vi.fn(),
  statusGetAll: vi.fn(),
  statusCreate: vi.fn(),
  sendDigestNow: vi.fn(),
  intelSyncAll: vi.fn(),
  reanalyzeAll: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  applicationsApi: {
    update: mocks.appUpdate,
    delete: mocks.appDelete,
    extendDeadline: mocks.appExtendDeadline,
  },
  applicationStatusesApi: { getAll: mocks.statusGetAll, create: mocks.statusCreate },
  cardsApi: { update: mocks.cardUpdate, delete: vi.fn(), attachPhone: mocks.cardAttachPhone },
  citizensApi: { update: vi.fn(), delete: vi.fn() },
  criminalCasesApi: { update: vi.fn(), delete: vi.fn(), reanalyzeAll: mocks.reanalyzeAll },
  detectedCrimesApi: { update: vi.fn(), delete: vi.fn() },
  intelligenceApi: { syncAll: mocks.intelSyncAll },
  notificationsApi: { sendDigestNow: mocks.sendDigestNow },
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

  it('executes extend_deadline, card phone attach, deduplicated status creation, and Super Admin ops', async () => {
    mocks.appExtendDeadline.mockResolvedValue({});
    mocks.cardAttachPhone.mockResolvedValue({});
    mocks.statusGetAll.mockResolvedValue({ items: [{ id: 'st-1', name: 'Yangi' }] });
    mocks.statusCreate.mockResolvedValue({ id: 'st-2', name: 'Ekspertizada' });
    mocks.sendDigestNow.mockResolvedValue({ sentCount: 4 });
    mocks.intelSyncAll.mockResolvedValue({ synced: 12 });
    mocks.reanalyzeAll.mockResolvedValue({});

    const ext = await executeConfirmedAgentProposal(
      makeProposal({
        api_action: {
          method: 'POST',
          endpoint: `/applications/${VALID_UUID}/extend-deadline`,
          payload: { op: 'extend_deadline', extend_days: 15, reason: 'Qo‘shimcha tekshiruv' },
        },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(ext.ok).toBe(true);
    expect(mocks.appExtendDeadline).toHaveBeenCalledWith(VALID_UUID, {
      extend_days: 15,
      reason: 'Qo‘shimcha tekshiruv',
    });

    const ph = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'card',
        api_action: {
          method: 'POST',
          endpoint: `/cards/${VALID_UUID}/phones`,
          payload: { op: 'attach_phone', phone_number: '+998901234567' },
        },
      }),
      { isAuthenticated: true, userRole: 'STAFF' },
    );
    expect(ph.ok).toBe(true);
    expect(mocks.cardAttachPhone).toHaveBeenCalledWith(VALID_UUID, {
      phone_number: '+998901234567',
    });

    // Deduplication check: existing status must NOT call create()
    const dup = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'reference',
        entity_id: null,
        mutation_kind: 'create',
        api_action: {
          method: 'POST',
          endpoint: '/application-statuses',
          payload: { reference_kind: 'application_status', name: 'yangi' },
        },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(dup.ok).toBe(true);
    expect(mocks.statusCreate).not.toHaveBeenCalled();

    const created = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'reference',
        entity_id: null,
        mutation_kind: 'create',
        api_action: {
          method: 'POST',
          endpoint: '/application-statuses',
          payload: { reference_kind: 'application_status', name: 'Ekspertizada' },
        },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(created.ok).toBe(true);
    expect(mocks.statusCreate).toHaveBeenCalledWith({ name: 'Ekspertizada' });

    // admin_ops blocked for STAFF, allowed for SUPER_ADMIN
    const staffOp = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'admin_ops',
        entity_id: null,
        mutation_kind: 'admin_action',
        api_action: {
          method: 'POST',
          endpoint: '/notifications/admin/digest/send-now',
          payload: { op: 'telegram_digest' },
        },
      }),
      { isAuthenticated: true, userRole: 'STAFF' },
    );
    expect(staffOp.ok).toBe(false);

    const tg = await executeConfirmedAgentProposal(
      makeProposal({
        entity_type: 'admin_ops',
        entity_id: null,
        mutation_kind: 'admin_action',
        api_action: {
          method: 'POST',
          endpoint: '/notifications/admin/digest/send-now',
          payload: { op: 'telegram_digest' },
        },
      }),
      { isAuthenticated: true, userRole: 'SUPER_ADMIN', isRoot: true },
    );
    expect(tg.ok).toBe(true);
    expect(mocks.sendDigestNow).toHaveBeenCalledTimes(1);
  });
});
