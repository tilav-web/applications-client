import { getVoiceBridgeBaseUrl } from '@/lib/voice-bridge';

export interface SiteDomainDef {
  id: string;
  title: string;
  description: string;
  keywords: string[];
}

export interface SiteToolDef {
  id: string;
  domain_id: string;
  action_kind: 'navigate' | 'global_search' | 'fill_form';
  route?: string | null;
  title: string;
  description: string;
  keywords: string[];
  allowed_query_params?: string[];
  allowed_fields?: string[];
  allowed_roles?: string[] | null;
  disallowed_roles?: string[] | null;
  requires_root?: boolean;
}

export interface SiteManifest {
  version: string;
  domains: SiteDomainDef[];
  tools: SiteToolDef[];
}

export interface ReferenceHintItem {
  id: string;
  name: string;
}

export interface ActivePageContext {
  page_id: string;
  title: string;
  available_tabs?: string[];
  available_sections?: string[];
  available_actions?: string[];
}

export interface ClientContextSnapshot {
  current_route: string;
  user_role: string | null;
  is_root?: boolean;
  is_authenticated: boolean;
  active_page_fields?: string[];
  active_page?: ActivePageContext;
  reference_hints?: {
    districts: ReferenceHintItem[];
    crimes: ReferenceHintItem[];
    statuses: ReferenceHintItem[];
  };
  tab_id?: string;
  is_focused?: boolean;
}

export interface CommandCandidate {
  tool_id: string;
  domain_id: string;
  title: string;
  route: string | null;
  score: number;
}

export interface AgentCommandResponse {
  ok: boolean;
  domain_id: string | null;
  tool_id: string | null;
  action:
    | 'navigate'
    | 'global_search'
    | 'analyze'
    | 'ui_action'
    | 'fill_form'
    | 'form_action'
    | 'disambiguate'
    | 'none'
    | string;
  route: string | null;
  query: Record<string, string>;
  params?: Record<string, string>;
  search_text: string | null;
  prefill: Record<string, string>;
  confidence: number;
  mode: 'rules' | 'llm' | 'disambiguate' | 'none' | string;
  reply: string;
  candidates: CommandCandidate[];
}

/**
 * 7-domain WebMCP-style capability manifest mirroring client/src/router.tsx.
 * Sent to applications-agent.exe (127.0.0.1) so 2-stage hierarchical routing
 * only exposes Top 3–5 relevant tools to small local LLMs.
 */
export const SITE_AGENT_MANIFEST: SiteManifest = {
  version: '1',
  domains: [
    {
      id: 'dashboard',
      title: 'Asosiy panel va xarita',
      description: "Bosh sahifa, Qashqadaryo xaritasi va umumiy ko'rsatkichlar",
      keywords: [
        'asosiy',
        'bosh sahifa',
        'dashboard',
        'xarita',
        'glavnaya',
        'home',
        'baza',
        'bazani och',
        'ishni boshlaymiz',
        'ishni boshla',
        'saytni och',
        'tizimni och',
        'dasturni och',
      ],
    },
    {
      id: 'applications',
      title: 'Arizalar',
      description: "Fuqarolar arizalari ro'yxati, filtrlash va yangi ariza qabul qilish",
      keywords: [
        'ariza',
        'arizalar',
        'murojaat',
        'murojaatlar',
        'yangi ariza',
        'qabul qilish',
        'fabula',
        'zayavka',
      ],
    },
    {
      id: 'criminal_cases',
      title: 'Jinoyat ishlari',
      description: "Jinoyat ishlari ro'yxati va yangi jinoyat ishi kiritish",
      keywords: ['jinoyat ishi', 'jinoyat ishlari', 'ugolovnoe delo', 'tergov ishi'],
    },
    {
      id: 'detected_crimes',
      title: 'Aniqlangan jinoyatlar',
      description: "Aniqlangan jinoyatlar ro'yxati va ro'yxatga olish",
      keywords: ['aniqlangan jinoyat', 'aniqlangan jinoyatlar', 'fosh etilgan'],
    },
    {
      id: 'intelligence',
      title: 'Qidiruv, Kartalar va Moliyaviy oqim',
      description: "Fuqarolar, plastik kartalar, pul o'tkazmalari, graf, sxema va global qidiruv",
      keywords: [
        'karta',
        'kartalar',
        'plastik',
        'fuqaro',
        'fuqarolar',
        'otkazma',
        'otkazmalar',
        'moliyaviy oqim',
        'graf',
        'sxema',
        'diagramma',
        'qidir',
        'qidiruv',
        'tekshir',
      ],
    },
    {
      id: 'reports_templates',
      title: 'Hisobotlar, Statistika va Shablonlar',
      description: 'Statistik hisobotlar va Word hujjat shablonlari',
      keywords: ['hisobot', 'hisobotlar', 'statistika', 'otchet', 'shablon', 'shablonlar'],
    },
    {
      id: 'admin_settings',
      title: "Ma'lumotnomalar, Audit, Xodimlar va Profil",
      description: "Ma'lumotnomalar, audit loglar, foydalanuvchilar va profil sozlamalari",
      keywords: [
        'malumotnoma',
        'malumotnomalar',
        'spravochnik',
        'audit',
        'audit log',
        'loglar',
        'xodimlar',
        'foydalanuvchilar',
        'users',
        'profil',
        'sozlamalar',
      ],
    },
  ],
  tools: [
    {
      id: 'dashboard.open',
      domain_id: 'dashboard',
      action_kind: 'navigate',
      route: '/',
      title: 'Asosiy sahifa (Dashboard)',
      description: 'Bosh sahifa va xaritani ochish',
      keywords: [
        'asosiy',
        'bosh sahifa',
        'dashboard',
        'xarita',
        'glavnaya',
        'baza',
        'bazani och',
        'ishni boshlaymiz',
        'ishni boshla',
        'saytni och',
        'tizimni och',
        'dasturni och',
      ],
    },
    {
      id: 'applications.create',
      domain_id: 'applications',
      action_kind: 'navigate',
      route: '/applications/create',
      title: 'Yangi ariza yaratish',
      description: 'Yangi ariza qabul qilish va kiritish sahifasini ochish',
      keywords: [
        'yangi ariza',
        'ariza yaratish',
        'ariza qabul qilish',
        'ariza kiritish',
        'murojaat qabul',
        'create application',
        'novaya zayavka',
      ],
      allowed_fields: ['citizen_name', 'phone', 'district_id', 'crime_id', 'amount', 'fabula'],
      disallowed_roles: ['BOSS'],
    },
    {
      id: 'applications.list',
      domain_id: 'applications',
      action_kind: 'navigate',
      route: '/applications',
      title: "Arizalar ro'yxati",
      description: "Arizalar jadvalini ochish va tuman/modda/status bo'yicha filtrlash",
      keywords: ['arizalar', 'ariza royxati', 'barcha arizalar', 'murojaatlar', 'spisok zayavok'],
      allowed_query_params: [
        'district_id',
        'crime_id',
        'status_id',
        'date_from',
        'date_to',
        'min_amount',
        'max_amount',
        'sla',
        'has_criminal_case',
      ],
    },
    {
      id: 'criminal_cases.create',
      domain_id: 'criminal_cases',
      action_kind: 'navigate',
      route: '/criminal-cases/create',
      title: 'Yangi jinoyat ishi yaratish',
      description: 'Yangi jinoyat ishi kiritish formasini ochish',
      keywords: ['yangi jinoyat ishi', 'jinoyat ishi yaratish', 'jinoyat ishi qoshish'],
      disallowed_roles: ['BOSS'],
    },
    {
      id: 'criminal_cases.list',
      domain_id: 'criminal_cases',
      action_kind: 'navigate',
      route: '/criminal-cases',
      title: "Jinoyat ishlari ro'yxati",
      description: 'Jinoyat ishlari jadvalini ochish',
      keywords: ['jinoyat ishlari', 'jinoyat ishi royxati', 'ugolovnie dela'],
    },
    {
      id: 'detected_crimes.create',
      domain_id: 'detected_crimes',
      action_kind: 'navigate',
      route: '/detected-crimes/create',
      title: 'Yangi aniqlangan jinoyat kiritish',
      description: 'Yangi aniqlangan jinoyat formasini ochish',
      keywords: [
        'yangi aniqlangan jinoyat',
        'aniqlangan jinoyat yaratish',
        'aniqlangan jinoyat qoshish',
      ],
      disallowed_roles: ['BOSS'],
    },
    {
      id: 'detected_crimes.list',
      domain_id: 'detected_crimes',
      action_kind: 'navigate',
      route: '/detected-crimes',
      title: 'Aniqlangan jinoyatlar',
      description: "Aniqlangan jinoyatlar ro'yxatini ochish",
      keywords: ['aniqlangan jinoyatlar', 'fosh etilgan jinoyatlar'],
    },
    {
      id: 'intelligence.global_search',
      domain_id: 'intelligence',
      action_kind: 'global_search',
      route: null,
      title: 'Global qidiruv (Karta / Fuqaro / Telefon)',
      description: "Karta raqami, telefon, pasport, JSHSHIR yoki ism bo'yicha qidirish",
      keywords: [
        'qidir',
        'qidiruv',
        'tekshir',
        'topib ber',
        'kartani tekshir',
        'kartani qidir',
        'fuqaroni qidir',
        'nayti',
      ],
    },
    {
      id: 'intelligence.cards',
      domain_id: 'intelligence',
      action_kind: 'navigate',
      route: '/cards',
      title: 'Plastik kartalar',
      description: "Barcha plastik kartalar ro'yxatini ochish",
      keywords: ['kartalar', 'plastik kartalar', 'kartalar royxati'],
    },
    {
      id: 'intelligence.citizens',
      domain_id: 'intelligence',
      action_kind: 'navigate',
      route: '/citizens',
      title: 'Fuqarolar',
      description: "Fuqarolar ro'yxatini ochish",
      keywords: ['fuqarolar', 'jabrlanuvchilar', 'fuqaro royxati'],
    },
    {
      id: 'intelligence.transfers',
      domain_id: 'intelligence',
      action_kind: 'navigate',
      route: '/transfers',
      title: "Pul o'tkazmalari",
      description: "Kartalararo pul o'tkazmalari jadvalini ochish",
      keywords: ['otkazmalar', 'pul otkazmalari', 'tranzaksiyalar'],
    },
    {
      id: 'intelligence.financial_flow',
      domain_id: 'intelligence',
      action_kind: 'navigate',
      route: '/financial-flow',
      title: 'Moliyaviy oqim (Graf)',
      description: "Kartalar va o'tkazmalar tarmoq grafini ochish",
      keywords: ['moliyaviy oqim', 'graf', 'tarmoq grafi'],
      allowed_query_params: ['card', 'search'],
    },
    {
      id: 'intelligence.financial_diagram',
      domain_id: 'intelligence',
      action_kind: 'navigate',
      route: '/financial-flow/diagram',
      title: 'Moliyaviy oqim (Sxema diagramma)',
      description: 'Interaktiv moliyaviy sxema diagrammasini ochish',
      keywords: ['sxema', 'diagramma', 'sxema diagramma', 'oqim sxemasi'],
      allowed_query_params: ['card', 'search'],
    },
    {
      id: 'reports.open',
      domain_id: 'reports_templates',
      action_kind: 'navigate',
      route: '/reports',
      title: 'Statistika va hisobotlar',
      description: 'Statistika, tezkor svodka, tahliliy reestr va hisobotlar sahifasini ochish',
      keywords: [
        'hisobot',
        'hisobotlar',
        'statistika',
        'statistikalar',
        'statistika sahifasi',
        'svodka',
        'tezkor svodka',
        'reestr',
        'tahliliy reestr',
        'tahlil',
        'otchet',
        'reports',
      ],
      allowed_query_params: ['tab', 'date'],
    },
    {
      id: 'templates.open',
      domain_id: 'reports_templates',
      action_kind: 'navigate',
      route: '/templates',
      title: 'Hujjat shablonlari',
      description: 'Word hujjat shablonlari sahifasini ochish',
      keywords: ['shablon', 'shablonlar', 'hujjat shablonlari'],
      allowed_roles: ['SUPER_ADMIN', 'ADMIN', 'INSPECTOR', 'STAFF', 'DISTRICT_OFFICER'],
    },
    {
      id: 'admin.references',
      domain_id: 'admin_settings',
      action_kind: 'navigate',
      route: '/references',
      title: "Ma'lumotnomalar",
      description: "Tumanlar, moddalar, banklar va statuslar ma'lumotnomasini ochish",
      keywords: ['malumotnoma', 'malumotnomalar', 'spravochnik', 'tumanlar royxati'],
      allowed_query_params: ['tab'],
      allowed_roles: ['SUPER_ADMIN', 'ADMIN', 'INSPECTOR', 'STAFF'],
    },
    {
      id: 'admin.audit',
      domain_id: 'admin_settings',
      action_kind: 'navigate',
      route: '/audit',
      title: 'Audit loglar',
      description: 'Tizim audit loglari sahifasini ochish (faqat Super Admin)',
      keywords: ['audit', 'audit log', 'audit loglar', 'loglar', 'harakatlar tarixi'],
      allowed_roles: ['SUPER_ADMIN'],
    },
    {
      id: 'admin.users',
      domain_id: 'admin_settings',
      action_kind: 'navigate',
      route: '/users',
      title: 'Foydalanuvchilar (Xodimlar)',
      description: 'Tizim foydalanuvchilari va rollarni boshqarish sahifasini ochish',
      keywords: ['foydalanuvchilar', 'xodimlar', 'users'],
      allowed_roles: ['SUPER_ADMIN'],
      requires_root: true,
    },
    {
      id: 'applications.statistics',
      domain_id: 'applications',
      action_kind: 'navigate',
      route: '/applications/statistics',
      title: 'Arizalar statistikasi',
      description: "Arizalar bo'yicha grafiklar, dinamika va hududiy statistika sahifasi",
      keywords: ['arizalar statistikasi', 'ariza statistikasi', 'dinamika'],
      allowed_query_params: [],
      allowed_fields: [],
    },
    {
      id: 'criminal_cases.statistics',
      domain_id: 'criminal_cases',
      action_kind: 'navigate',
      route: '/criminal-cases/statistics',
      title: 'Jinoyat ishlari statistikasi',
      description: "Qo'zg'atilgan jinoyat ishlari statistikasi sahifasi",
      keywords: ['jinoyat ishlari statistikasi', 'jinoyat ishi statistikasi'],
      allowed_query_params: [],
      allowed_fields: [],
    },
    {
      id: 'admin.desktop_agent',
      domain_id: 'admin_settings',
      action_kind: 'navigate',
      route: '/profile?tab=extensions',
      title: 'Desktop Agent sozlamalari',
      description: 'Desktop Agent yuklab olish va server modellari sahifasi',
      keywords: ['desktop agent', 'agent sozlamalari', 'agent yuklab olish'],
      allowed_query_params: [],
      allowed_fields: [],
    },
    {
      id: 'admin.profile',
      domain_id: 'admin_settings',
      action_kind: 'navigate',
      route: '/profile',
      title: 'Profil va sozlamalar',
      description: "Shaxsiy profil va qo'shimcha imkoniyatlar sozlamalarini ochish",
      keywords: ['profil', 'sozlamalar', 'qoshimcha imkoniyatlar', 'kengaytmalar'],
      allowed_query_params: ['tab'],
    },
  ],
};

function buildHeaders(token?: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const trimmed = token?.trim();
  if (trimmed) {
    headers.Authorization = `Bearer ${trimmed}`;
  }
  return headers;
}

export async function syncAgentManifest(port: number, token?: string): Promise<void> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/manifest`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(SITE_AGENT_MANIFEST),
    signal: AbortSignal.timeout(2500),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
}

export async function sendAgentCommand(
  port: number,
  text: string,
  context: ClientContextSnapshot,
  token?: string,
): Promise<AgentCommandResponse> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/command`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({ text, context }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(err || `HTTP ${res.status}`);
  }
  return (await res.json()) as AgentCommandResponse;
}

export interface AgentAnalyzeResponse {
  ok: boolean;
  summary: string;
  highlights: string[];
  mode: 'llm' | 'fallback' | string;
}

export async function analyzeFactsWithAgent(
  port: number,
  question: string,
  topic: string,
  facts: unknown,
  token?: string,
): Promise<AgentAnalyzeResponse> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/analyze`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({ question, topic, facts }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as AgentAnalyzeResponse;
}

export interface AgentDirectQueryResult {
  ok: boolean;
  mode: 'facts' | 'llm' | string;
  topic: string;
  kpis: Array<{
    label: string;
    value: string;
    tone?: 'default' | 'primary' | 'danger' | 'warning' | 'success';
  }>;
  summary: string;
  highlights: string[];
  links: Array<{ label: string; route: string }>;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    resource: string;
  } | null;
}

export class AgentDirectQueryError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AgentDirectQueryError';
    this.status = status;
  }
}

export function resolveAbsoluteApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '/api';
  if (/^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5173';
  const normalizedPath = raw.startsWith('/') ? raw : `/${raw}`;
  return `${origin}${normalizedPath}`.replace(/\/+$/, '');
}

export async function syncAgentBackendSession(
  port: number,
  payload: {
    agent_token: string;
    api_base_url: string;
    expires_in_sec: number;
    user_role?: string | null;
    is_root?: boolean;
  },
  token?: string,
): Promise<void> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/session`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
}

export async function clearAgentBackendSession(port: number, token?: string): Promise<void> {
  try {
    await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/session`, {
      method: 'DELETE',
      headers: buildHeaders(token),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Ignore when agent is offline
  }
}

export async function runDirectAgentQuery(
  port: number,
  payload: {
    question: string;
    tool_id: string;
    params: Record<string, string>;
    current_route: string;
  },
  token?: string,
): Promise<AgentDirectQueryResult> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/query`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AgentDirectQueryError(res.status, errText || `HTTP ${res.status}`);
  }
  return (await res.json()) as AgentDirectQueryResult;
}

export async function unloadAgentLlm(port: number, token?: string): Promise<void> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/llm/unload`, {
    method: 'POST',
    headers: buildHeaders(token),
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
}
