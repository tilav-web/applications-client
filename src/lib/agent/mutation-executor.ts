import type { QueryClient } from '@tanstack/react-query';

import { refreshActiveAgentQueries } from '@/lib/agent/context-builder';
import { getActiveAgentPageController } from '@/lib/agent/page-registry';
import type { ActionProposal } from '@/lib/agent/site-manifest';
import {
  applicationsApi,
  auditApi,
  cardsApi,
  citizensApi,
  criminalCasesApi,
  detectedCrimesApi,
  transfersApi,
  usersApi,
} from '@/lib/api';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MutationPermissionResult {
  allowed: boolean;
  reason?: string;
}

export interface MutationExecutionDeps {
  isAuthenticated: boolean;
  userRole: string | null | undefined;
  isRoot?: boolean;
  queryClient?: QueryClient | null;
  navigate?: (to: string) => void;
}

export interface MutationExecutionOutcome {
  ok: boolean;
  message: string;
}

/**
 * Strict fail-closed RBAC gate evaluated BOTH before rendering the confirmation dialog
 * and again at click-time when executing the user-confirmed mutation.
 */
export function canUserExecuteProposal(
  proposal: ActionProposal,
  isAuthenticated: boolean,
  userRole: string | null | undefined,
  isRoot?: boolean,
): MutationPermissionResult {
  if (!isAuthenticated || !userRole) {
    return { allowed: false, reason: 'Amalni bajarish uchun tizimga kirish shart.' };
  }
  if (userRole === 'BOSS' || userRole === 'USER') {
    return {
      allowed: false,
      reason: `${userRole} rolida tahrirlash yoki o'chirish amallari ruxsat etilmagan.`,
    };
  }
  if (proposal.entity_type === 'user') {
    if (!(userRole === 'SUPER_ADMIN' && isRoot === true)) {
      return {
        allowed: false,
        reason: 'Foydalanuvchilarni boshqarish faqat Root Super Admin uchun ruxsat etilgan.',
      };
    }
  }
  if (proposal.entity_type === 'ip_block' || proposal.entity_type === 'audit') {
    if (userRole !== 'SUPER_ADMIN') {
      return {
        allowed: false,
        reason: 'Audit va IP bloklash amallari faqat Super Admin uchun ruxsat etilgan.',
      };
    }
  }
  return { allowed: true };
}

function assertValidEntityId(id: string | null | undefined): string {
  const clean = (id ?? '').trim();
  if (!UUID_REGEX.test(clean)) {
    throw new Error("Noto'g'ri yoki ko'rsatilmagan yozuv identifikatori (UUID).");
  }
  return clean;
}

/**
 * Strictly allowlisted client-side mutation executor.
 * NEVER issues raw arbitrary URLs from LLM output — dispatches ONLY through typed
 * client API methods using the logged-in user's own browser session (enforced by
 * NestJS JwtAuthGuard, RolesGuard, and AuditInterceptor).
 */
export async function executeConfirmedAgentProposal(
  proposal: ActionProposal,
  deps: MutationExecutionDeps,
): Promise<MutationExecutionOutcome> {
  const perm = canUserExecuteProposal(proposal, deps.isAuthenticated, deps.userRole, deps.isRoot);
  if (!perm.allowed) {
    return { ok: false, message: perm.reason || "Ruxsat yo'q." };
  }

  const payload = (proposal.api_action?.payload ?? {}) as Record<string, unknown>;
  const method = (proposal.api_action?.method ?? '').toUpperCase();

  // 1. In-page form save confirmation (delegates to the active page controller's save handler)
  if (proposal.mutation_kind === 'create' && !proposal.api_action) {
    const controller = getActiveAgentPageController();
    if (controller?.handlers.onSave?.()) {
      return { ok: true, message: 'Forma saqlash jarayoni ishga tushirildi.' };
    }
    return {
      ok: false,
      message: 'Faol sahifada saqlanadigan forma topilmadi.',
    };
  }

  // 2. Allowlisted typed entity mutations
  switch (proposal.entity_type) {
    case 'application': {
      const id = assertValidEntityId(proposal.entity_id);
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await applicationsApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "Ariza muvaffaqiyatli o'chirildi." };
      }
      await applicationsApi.update(id, payload);
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: 'Ariza muvaffaqiyatli yangilandi.' };
    }

    case 'criminal_case': {
      const id = assertValidEntityId(proposal.entity_id);
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await criminalCasesApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "Jinoyat ishi muvaffaqiyatli o'chirildi." };
      }
      await criminalCasesApi.update(
        id,
        payload as unknown as Parameters<typeof criminalCasesApi.update>[1],
      );
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: 'Jinoyat ishi muvaffaqiyatli yangilandi.' };
    }

    case 'detected_crime': {
      const id = assertValidEntityId(proposal.entity_id);
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await detectedCrimesApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "Aniqlangan jinoyat muvaffaqiyatli o'chirildi." };
      }
      await detectedCrimesApi.update(id, payload);
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: 'Aniqlangan jinoyat muvaffaqiyatli yangilandi.' };
    }

    case 'card': {
      const id = assertValidEntityId(proposal.entity_id);
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await cardsApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "Karta muvaffaqiyatli o'chirildi." };
      }
      await cardsApi.update(id, payload as Parameters<typeof cardsApi.update>[1]);
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: 'Karta ma‘lumotlari yangilandi.' };
    }

    case 'citizen': {
      const id = assertValidEntityId(proposal.entity_id);
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await citizensApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "Fuqaro yozuvi muvaffaqiyatli o'chirildi." };
      }
      await citizensApi.update(id, payload as Parameters<typeof citizensApi.update>[1]);
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: 'Fuqaro ma‘lumotlari yangilandi.' };
    }

    case 'transfer': {
      const id = assertValidEntityId(proposal.entity_id);
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await transfersApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "O'tkazma muvaffaqiyatli o'chirildi." };
      }
      await transfersApi.update(id, payload);
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: "O'tkazma muvaffaqiyatli yangilandi." };
    }

    case 'user': {
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        const id = assertValidEntityId(proposal.entity_id);
        await usersApi.delete(id);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: "Foydalanuvchi hisobi o'chirildi." };
      }
      const id = assertValidEntityId(proposal.entity_id);
      await usersApi.update(id, payload as Parameters<typeof usersApi.update>[1]);
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: 'Foydalanuvchi ma‘lumotlari yangilandi.' };
    }

    case 'ip_block': {
      const ip = typeof payload.ip === 'string' ? payload.ip.trim() : '';
      if (!ip) {
        return { ok: false, message: "Bloklanadigan IP manzil ko'rsatilmagan." };
      }
      if (proposal.mutation_kind === 'delete' || method === 'DELETE') {
        await auditApi.unblockIp(ip);
        if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
        return { ok: true, message: `${ip} blokdan chiqarildi.` };
      }
      await auditApi.blockIp({
        ip,
        reason: typeof payload.reason === 'string' ? payload.reason : proposal.summary,
        duration_hours:
          typeof payload.duration_hours === 'number' ? payload.duration_hours : undefined,
      });
      if (deps.queryClient) refreshActiveAgentQueries(deps.queryClient);
      return { ok: true, message: `${ip} muvaffaqiyatli bloklandi.` };
    }

    default:
      return {
        ok: false,
        message: `"${proposal.entity_type}" obyekti uchun avtomatik tasdiqlash amali qo'llab-quvvatlanmaydi.`,
      };
  }
}
