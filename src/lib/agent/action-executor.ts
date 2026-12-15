import { toast } from 'sonner';

import { canUserExecuteProposal } from '@/lib/agent/mutation-executor';
import {
  closeActiveDialog,
  getActiveAgentPageController,
  scrollActiveViewport,
  type ScrollDirection,
  startDictationOnElement,
} from '@/lib/agent/page-registry';
import {
  type ActionProposal,
  type AgentCommandResponse,
  SITE_AGENT_MANIFEST,
  type SiteToolDef,
} from '@/lib/agent/site-manifest';
import { applicationsApi, cardsApi, citizensApi, reportsApi, transfersApi } from '@/lib/api';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

const TOOL_BY_ID = new Map<string, SiteToolDef>(SITE_AGENT_MANIFEST.tools.map((t) => [t.id, t]));
const TOOL_BY_ROUTE = new Map<string, SiteToolDef>(
  SITE_AGENT_MANIFEST.tools
    .filter((t): t is SiteToolDef & { route: string } => Boolean(t.route))
    .map((t) => [t.route, t]),
);
const ALLOWED_ROUTES = new Set<string>(
  SITE_AGENT_MANIFEST.tools.map((t) => t.route).filter((r): r is string => Boolean(r)),
);
const UUID_SEGMENT = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const SAFE_DYNAMIC_DETAIL_ROUTE = new RegExp(
  `^/(?:(?:applications|criminal-cases|detected-crimes|cards|citizens)/${UUID_SEGMENT}|applications/(?:edit|create)/${UUID_SEGMENT}|(?:criminal-cases|detected-crimes|cards)/${UUID_SEGMENT}/edit|applications/${UUID_SEGMENT}/relations|dossier/(?:phone|identifier)/${UUID_SEGMENT})$`,
  'i',
);

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export interface AgentExecutorDeps {
  isAuthenticated: boolean;
  userRole: string | null | undefined;
  isRoot?: boolean;
  navigate: (to: string) => void;
  navigateBack?: () => void;
  refreshActiveData?: () => void;
  openGlobalSearch: (initialQuery?: string) => void;
  onAnalyze?: (response: AgentCommandResponse) => void;
  onProposeAction?: (proposal: ActionProposal) => void;
}

export interface AgentExecutionResult {
  executed: boolean;
  reason: 'ok' | 'unauthenticated' | 'forbidden' | 'disambiguate' | 'invalid_route' | 'none';
  message: string;
  targetUrl?: string;
}

export function isSafeInternalAgentRoute(route: string | null | undefined): route is string {
  if (!route) return false;
  const trimmed = route.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('..')) {
    return false;
  }
  const pathname = trimmed.split('?')[0].split('#')[0];
  return ALLOWED_ROUTES.has(pathname) || SAFE_DYNAMIC_DETAIL_ROUTE.test(pathname);
}

export function canUserAccessTool(
  tool: SiteToolDef | undefined,
  userRole: string | null | undefined,
  isRoot?: boolean,
): { allowed: boolean; message?: string } {
  if (!tool) return { allowed: true };
  if (!userRole) {
    return { allowed: false, message: 'Avval tizimga kiring.' };
  }
  if (tool.disallowed_roles && tool.disallowed_roles.includes(userRole)) {
    return {
      allowed: false,
      message: `"${tool.title}" bo'limi sizning rolingiz (${userRole}) uchun ruxsat etilmagan.`,
    };
  }
  if (tool.allowed_roles && !tool.allowed_roles.includes(userRole)) {
    return {
      allowed: false,
      message: `"${tool.title}" bo'limi faqat ruxsat etilgan rollar uchun ochiq.`,
    };
  }
  if (tool.requires_root && !(userRole === 'SUPER_ADMIN' && isRoot === true)) {
    return {
      allowed: false,
      message: `"${tool.title}" bo'limi faqat Root Super Admin uchun ruxsat etilgan.`,
    };
  }
  return { allowed: true };
}

/**
 * Executes a structured client-side UI action returned by applications-agent.exe.
 * Never bypasses auth or RBAC: unauthenticated users are redirected to /login and
 * role-restricted routes are blocked both here (for instant UX feedback) and by RoleRoute.
 */
export function executeAgentAction(
  response: AgentCommandResponse,
  deps: AgentExecutorDeps,
): AgentExecutionResult {
  if (!deps.isAuthenticated) {
    deps.navigate('/login');
    return {
      executed: false,
      reason: 'unauthenticated',
      message: 'Tizimga kirmagansiz — login sahifasiga yo‘naltirilmoqda.',
      targetUrl: '/login',
    };
  }

  if (response.action === 'chat') {
    return {
      executed: true,
      reason: 'ok',
      message: response.reply || 'E-Cyber AI Agent tayyor.',
    };
  }

  if (response.action === 'disambiguate') {
    return {
      executed: false,
      reason: 'disambiguate',
      message: response.reply || "Quyidagi bo'limlardan birini tanlang.",
    };
  }

  if (!response.ok || response.action === 'none') {
    return {
      executed: false,
      reason: 'none',
      message: response.reply || 'Buyruq bajarilmadi.',
    };
  }

  const routePathname = response.route?.trim().split('?')[0].split('#')[0];
  const tool =
    (response.tool_id ? TOOL_BY_ID.get(response.tool_id) : undefined) ??
    (routePathname ? TOOL_BY_ROUTE.get(routePathname) : undefined);
  const perm = canUserAccessTool(tool, deps.userRole, deps.isRoot);
  if (!perm.allowed) {
    return {
      executed: false,
      reason: 'forbidden',
      message: perm.message || "Ushbu bo'limga ruxsat yo'q.",
    };
  }

  if (response.action === 'confirm_action') {
    const proposal = response.proposal;
    if (!proposal) {
      return {
        executed: false,
        reason: 'none',
        message: "Tasdiqlash taklifi ma'lumotlari to'liq emas.",
      };
    }
    const proposalPerm = canUserExecuteProposal(
      proposal,
      deps.isAuthenticated,
      deps.userRole,
      deps.isRoot,
    );
    if (!proposalPerm.allowed) {
      return {
        executed: false,
        reason: 'forbidden',
        message: proposalPerm.reason || "Ushbu amalni bajarishga ruxsat yo'q.",
      };
    }
    if (deps.onProposeAction) {
      deps.onProposeAction(proposal);
    } else {
      useAgentHudStore.getState().setPendingProposal(proposal);
    }
    return {
      executed: true,
      reason: 'ok',
      message:
        response.reply ||
        `"${proposal.title}" uchun tasdiqlash oynasi ochildi — davom etish uchun o'zingiz tasdiqlang.`,
    };
  }

  if (response.action === 'analyze') {
    if (deps.onAnalyze) {
      deps.onAnalyze(response);
      return {
        executed: true,
        reason: 'ok',
        message: response.reply || 'Tahlil bajarilmoqda...',
      };
    }
    return {
      executed: false,
      reason: 'none',
      message: 'Tahlil moduli ulanmagan.',
    };
  }

  if (response.action === 'global_search') {
    const query = response.search_text?.trim() ?? '';
    deps.openGlobalSearch(query);
    return {
      executed: true,
      reason: 'ok',
      message: response.reply || 'Global qidiruv ochildi.',
    };
  }

  if (response.action === 'ui_action') {
    const params = response.params ?? {};
    const controller = getActiveAgentPageController();
    const tid = response.tool_id ?? '';

    if (tid === 'ui.form_mode') {
      const enabled = params.enabled === 'true';
      if (enabled && response.route) {
        const createTool = TOOL_BY_ID.get('applications.create');
        const createPerm = canUserAccessTool(createTool, deps.userRole, deps.isRoot);
        if (!createPerm.allowed) {
          return {
            executed: false,
            reason: 'forbidden',
            message: createPerm.message || 'Yangi ariza yaratishga ruxsat yo‘q.',
          };
        }
        if (isSafeInternalAgentRoute(response.route)) {
          deps.navigate(response.route);
        }
      }
      return {
        executed: true,
        reason: 'ok',
        message:
          response.reply || (enabled ? 'Forma rejimi yoqildi.' : 'Suhbat rejimi to‘xtatildi.'),
      };
    }

    if (tid === 'ui.scroll') {
      const dir = (params.direction as ScrollDirection) || 'down';
      const ok = scrollActiveViewport(dir, params.section);
      return {
        executed: ok,
        reason: ok ? 'ok' : 'none',
        message: ok
          ? response.reply || 'Sahifa surildi.'
          : 'Ko‘rsatilgan bo‘lim ushbu sahifada topilmadi.',
      };
    }

    if (tid === 'ui.back') {
      if (deps.navigateBack) {
        deps.navigateBack();
      } else {
        window.history.back();
      }
      return {
        executed: true,
        reason: 'ok',
        message: response.reply || 'Oldingi sahifaga qaytildi.',
      };
    }

    if (tid === 'ui.close_modal') {
      const closed = closeActiveDialog();
      return {
        executed: closed,
        reason: closed ? 'ok' : 'none',
        message: closed ? 'Ochiq oyna yopildi.' : 'Hozir ochiq oyna yo‘q.',
      };
    }

    if (tid === 'ui.cancel') {
      if (controller?.handlers.onCancel?.()) {
        return { executed: true, reason: 'ok', message: response.reply || 'Bekor qilish ochildi.' };
      }
      if (closeActiveDialog()) {
        return { executed: true, reason: 'ok', message: 'Ochiq oyna yopildi.' };
      }
      if (deps.navigateBack) {
        deps.navigateBack();
        return { executed: true, reason: 'ok', message: 'Oldingi sahifaga qaytildi.' };
      }
      return { executed: false, reason: 'none', message: 'Bekor qilinadigan amal topilmadi.' };
    }

    if (tid === 'ui.refresh') {
      if (controller?.handlers.onRefresh?.()) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Ma‘lumotlar yangilandi.',
        };
      }
      deps.refreshActiveData?.();
      return {
        executed: true,
        reason: 'ok',
        message: response.reply || 'Ma‘lumotlar yangilanmoqda.',
      };
    }

    if (tid === 'ui.select_map_district') {
      const district = (params.district_name ?? '').trim();
      const targetUrl = district ? `/?district=${encodeURIComponent(district)}` : '/';
      deps.navigate(targetUrl);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('app:agent-select-map-district', {
            detail: { district: district || null },
          }),
        );
      }
      return {
        executed: true,
        reason: 'ok',
        message:
          response.reply ||
          (district ? `Xaritada ${district} tanlandi.` : 'Xaritadagi tanlov bekor qilindi.'),
        targetUrl,
      };
    }

    if (tid === 'ui.export_excel') {
      const resource = (params.resource ?? '').trim();
      const apiFilterParams: Record<string, string> = {};
      for (const key of [
        'crime_method_id',
        'crime_id',
        'district_id',
        'search',
        'status_id',
        'date_from',
        'date_to',
        'min_amount',
        'max_amount',
      ]) {
        const val = params[key]?.trim();
        if (val) apiFilterParams[key] = val;
      }

      if (resource || Object.keys(apiFilterParams).length > 0) {
        const targetRes = resource || 'applications';
        const exportPromise =
          targetRes === 'transfers'
            ? transfersApi.exportExcel(apiFilterParams)
            : targetRes === 'cards'
              ? cardsApi.exportExcel(apiFilterParams)
              : targetRes === 'citizens'
                ? citizensApi.exportExcel(apiFilterParams)
                : applicationsApi.exportExcel(apiFilterParams);
        const dateTag = new Date().toISOString().slice(0, 10);
        void exportPromise
          .then((blob) => {
            triggerBlobDownload(blob, `${targetRes}_export_${dateTag}.xlsx`);
            toast.success('Excel fayl muvaffaqiyatli yuklab olindi');
          })
          .catch(() => {
            toast.error('Excel faylni yuklab olishda xatolik yuz berdi');
          });
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Filtrlangan Excel fayl yuklab olinmoqda...',
        };
      }

      if (controller?.handlers.onExportExcel?.()) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Excel yuklab olinmoqda.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada Excel eksport tugmasi mavjud emas.',
      };
    }

    if (tid === 'ui.export_report') {
      const reportKind = (params.report_kind ?? '').trim();
      const dateTag = new Date().toISOString().slice(0, 10);
      if (reportKind === 'operational_matrix') {
        void reportsApi
          .exportOperationalMatrixExcel()
          .then((blob) => {
            triggerBlobDownload(blob, `operational_matrix_${dateTag}.xlsx`);
            toast.success('Operativ matritsa Excel fayli yuklab olindi');
          })
          .catch(() => {
            toast.error('Operativ matritsa eksportida xatolik yuz berdi');
          });
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Operativ matritsa eksport qilinmoqda...',
        };
      }
      if (reportKind === 'registry') {
        void reportsApi
          .exportRegistryExcel()
          .then((blob) => {
            triggerBlobDownload(blob, `cybercrime_registry_${dateTag}.xlsx`);
            toast.success('Kiberjinoyat reyestri Excel fayli yuklab olindi');
          })
          .catch(() => {
            toast.error('Reyestr eksportida xatolik yuz berdi');
          });
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Kiberjinoyat reyestri yuklab olinmoqda...',
        };
      }
      if (reportKind === 'cybercontrol') {
        deps.navigate('/applications');
        return {
          executed: true,
          reason: 'ok',
          message:
            response.reply ||
            "Cybercontrol shablonida eksport uchun arizalar ro'yxati ochildi — kerakli arizalarni belgilang.",
          targetUrl: '/applications',
        };
      }
      deps.navigate('/citizens');
      return {
        executed: true,
        reason: 'ok',
        message: response.reply || "Dosye eksporti uchun fuqarolar bo'limi ochildi.",
        targetUrl: '/citizens',
      };
    }

    if (tid === 'documents.generate') {
      const targetUrl = params.mode === 'bulk' ? '/applications' : '/templates';
      deps.navigate(targetUrl);
      return {
        executed: true,
        reason: 'ok',
        message: response.reply || 'Hujjat generatsiyasi sahifasi ochildi.',
        targetUrl,
      };
    }

    if (tid === 'ui.clear_filters') {
      if (controller?.handlers.onClearFilters?.()) {
        return { executed: true, reason: 'ok', message: response.reply || 'Filtrlar tozalandi.' };
      }
      return { executed: false, reason: 'none', message: 'Ushbu sahifada faol filtr topilmadi.' };
    }

    if (tid === 'ui.fullscreen') {
      if (controller?.handlers.onToggleFullscreen?.()) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'To‘liq ekran almashtirildi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada to‘liq ekran rejimi yo‘q.',
      };
    }

    if (tid === 'ui.toggle_stats') {
      if (controller?.handlers.onToggleStats?.()) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Statistika paneli almashtirildi.',
        };
      }
      return { executed: false, reason: 'none', message: 'Ushbu sahifada statistika paneli yo‘q.' };
    }

    if (tid === 'ui.switch_tab' && params.tab) {
      if (controller?.handlers.onSwitchTab?.(params.tab)) {
        return { executed: true, reason: 'ok', message: response.reply || 'Tab almashtirildi.' };
      }
      return { executed: false, reason: 'none', message: 'Ushbu sahifada bunday tab topilmadi.' };
    }

    if (tid === 'ui.filter_table') {
      if (controller?.handlers.onApplyFilters?.(params)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || "Jadval filtrlari qo'llandi.",
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada filtrlanadigan jadval topilmadi.',
      };
    }

    if (tid === 'ui.open_create') {
      const canWrite =
        Boolean(deps.userRole) && deps.userRole !== 'BOSS' && deps.userRole !== 'USER';
      if (!canWrite) {
        return {
          executed: false,
          reason: 'forbidden',
          message: 'Sizning rolingizda yangi yozuv yaratish ruxsat etilmagan.',
        };
      }
      if (controller?.handlers.onOpenCreate?.()) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Yangi yozuv yaratish oynasi ochildi.',
        };
      }
      if (response.route && isSafeInternalAgentRoute(response.route)) {
        deps.navigate(response.route);
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Yaratish sahifasi ochildi.',
          targetUrl: response.route,
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada yaratish oynasi topilmadi.',
      };
    }

    if (tid === 'ui.open_edit' && params.id) {
      const canWrite =
        Boolean(deps.userRole) && deps.userRole !== 'BOSS' && deps.userRole !== 'USER';
      if (!canWrite) {
        return {
          executed: false,
          reason: 'forbidden',
          message: 'Sizning rolingizda tahrirlash ruxsat etilmagan.',
        };
      }
      if (controller?.handlers.onOpenEdit?.(params.id)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Tahrirlash oynasi ochildi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Tahrirlash uchun mos yozuv topilmadi.',
      };
    }

    if (tid === 'ui.select_row' && params.id) {
      if (controller?.handlers.onSelectRow?.(params.id)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Yozuv ochildi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: "Ushbu sahifada ko'rsatilgan yozuv topilmadi.",
      };
    }

    if (tid === 'ui.focus_entity') {
      const query = (params.query || params.id || '').trim();
      if (query && controller?.handlers.onFocusEntity?.(query)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Obyekt fokuslandi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada fokuslanadigan obyekt topilmadi.',
      };
    }
  }

  if (response.action === 'fill_form') {
    const canWrite = Boolean(deps.userRole) && deps.userRole !== 'BOSS' && deps.userRole !== 'USER';
    if (!canWrite) {
      return {
        executed: false,
        reason: 'forbidden',
        message: 'Sizning rolingiz faqat ko‘rish uchun — formani to‘ldirish ruxsat etilmagan.',
      };
    }
    const controller = getActiveAgentPageController();
    if (!controller?.handlers.onFillFields) {
      return {
        executed: false,
        reason: 'none',
        message: 'Avval ariza yaratish yoki tahrirlash sahifasini oching.',
      };
    }
    const outcome = controller.handlers.onFillFields(response.prefill ?? {});
    if (outcome.appliedCount === 0) {
      return {
        executed: false,
        reason: 'none',
        message: outcome.summary || 'Formaga mos maydon qiymati topilmadi.',
      };
    }
    return {
      executed: true,
      reason: 'ok',
      message:
        outcome.summary || response.reply || `${outcome.appliedCount} ta maydon to‘ldirildi.`,
    };
  }

  if (response.action === 'form_action') {
    const canWrite = Boolean(deps.userRole) && deps.userRole !== 'BOSS' && deps.userRole !== 'USER';
    if (!canWrite) {
      return {
        executed: false,
        reason: 'forbidden',
        message: 'Sizning rolingizda forma amallarini bajarish ruxsat etilmagan.',
      };
    }
    const params = response.params ?? {};
    const op = params.op ?? '';
    const controller = getActiveAgentPageController();

    if (op === 'dictate_field') {
      const field = params.field || 'fabula';
      if (controller?.handlers.onDictateField?.(field)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Ovozli yozish yoqildi.',
        };
      }
      const domId = field === 'officer_notes' ? 'app-officer-notes' : 'app-fabula';
      if (startDictationOnElement(domId)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Ovozli yozish yoqildi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada Fabula yoki Ko‘rsatma maydoni topilmadi.',
      };
    }

    if (op === 'add_row' && params.row_kind) {
      if (controller?.handlers.onAddRow?.(params.row_kind)) {
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Yangi qator qo‘shildi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada qator qo‘shib bo‘lmaydi.',
      };
    }

    if (op === 'save') {
      if (controller?.handlers.onSave) {
        const saveProposal: ActionProposal = {
          proposal_id: `form_save_${Date.now().toString(36)}`,
          mutation_kind: 'create',
          risk_level: 'medium',
          entity_type: controller.context.page_id || 'application',
          entity_id: null,
          title: `${controller.context.title || 'Forma'} — saqlashni tasdiqlash`,
          summary:
            response.reply || "Joriy formadagi ma'lumotlarni bazaga saqlash uchun tugmani bosing.",
          target_route: null,
          api_action: null,
          diff: [],
        };
        if (deps.onProposeAction) {
          deps.onProposeAction(saveProposal);
        } else {
          useAgentHudStore.getState().setPendingProposal(saveProposal);
        }
        return {
          executed: true,
          reason: 'ok',
          message: response.reply || 'Saqlash uchun tasdiqlash oynasi ochildi.',
        };
      }
      return {
        executed: false,
        reason: 'none',
        message: 'Ushbu sahifada saqlanadigan forma yo‘q.',
      };
    }
  }

  if (response.action === 'navigate') {
    if (!isSafeInternalAgentRoute(response.route)) {
      return {
        executed: false,
        reason: 'invalid_route',
        message: "Noto'g'ri yoki ruxsat etilmagan sahifa manzili.",
      };
    }

    const params = new URLSearchParams();
    const allowedParams = new Set(tool?.allowed_query_params ?? []);
    for (const [k, v] of Object.entries(response.query ?? {})) {
      if (allowedParams.has(k) && typeof v === 'string' && v.trim()) {
        params.set(k, v.trim());
      }
    }
    const qs = params.toString();
    const targetUrl = qs ? `${response.route}?${qs}` : response.route;
    deps.navigate(targetUrl);

    return {
      executed: true,
      reason: 'ok',
      message: response.reply || `${tool?.title ?? targetUrl} ochildi.`,
      targetUrl,
    };
  }

  return {
    executed: false,
    reason: 'none',
    message: response.reply || "Ushbu amal turi hali qo'llab-quvvatlanmaydi.",
  };
}
