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
  action_kind:
    | 'navigate'
    | 'global_search'
    | 'fill_form'
    | 'analyze'
    | 'ui_action'
    | 'confirm_action'
    | 'chat';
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

export interface ProposalDiffItem {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
}

export interface ProposalApiHint {
  method: string;
  endpoint: string;
  payload?: Record<string, unknown>;
}

export interface ActionProposal {
  proposal_id: string;
  mutation_kind:
    'update' | 'delete' | 'create' | 'status_change' | 'bulk_action' | 'admin_action' | string;
  risk_level: 'low' | 'medium' | 'high' | string;
  entity_type:
    | 'application'
    | 'criminal_case'
    | 'detected_crime'
    | 'card'
    | 'citizen'
    | 'transfer'
    | 'reference'
    | 'user'
    | 'ip_block'
    | 'audit'
    | string;
  entity_id: string | null;
  title: string;
  summary: string;
  target_route: string | null;
  api_action?: ProposalApiHint | null;
  diff: ProposalDiffItem[];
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
    | 'confirm_action'
    | 'chat'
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
  proposal?: ActionProposal | null;
  latency_ms?: number | null;
  /** Router-model context for AI training feedback (sent by newer agent builds only). */
  candidate_tool_ids?: string[] | null;
  prompt_version?: string | null;
  routed_params?: Record<string, unknown> | null;
  lang?: string | null;
}

/**
 * 7-domain WebMCP-style capability manifest mirroring client/src/router.tsx.
 * Sent to applications-agent.exe (127.0.0.1) so 2-stage hierarchical routing
 * only exposes Top 3–5 relevant tools to small local LLMs.
 */
export const SITE_AGENT_MANIFEST: SiteManifest = {
  version: '2',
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
        'firibgar',
        'firibgarlar',
        'fribgar',
        'fribgarlar',
        'dropper',
        'klaster',
        'yashirin',
        'anomaliya',
        'radar',
        'tahlil',
        'taxlil',
        'analiz',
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
    {
      id: 'analytics.overview',
      domain_id: 'reports_templates',
      action_kind: 'analyze',
      route: null,
      title: 'Umumiy oylik/haftalik/yillik statistika',
      description: "Tizim bo'yicha umumiy oylik, haftalik yoki yillik statistika va ko'rsatkichlar",
      keywords: [
        'oylik statistika',
        'umumiy statistika',
        'haftalik statistika',
        'yillik statistika',
      ],
    },
    {
      id: 'audit.security_summary',
      domain_id: 'admin_settings',
      action_kind: 'analyze',
      route: null,
      title: 'Audit va xavfsizlik tahlili',
      description: 'Bugungi audit loglari, shubhali trafik va bloklangan IP manzillar tahlili',
      keywords: ['bugungi audit loglari', 'shubhali trafik', 'shubhali iplar', 'audit holati'],
      allowed_roles: ['SUPER_ADMIN'],
    },
    {
      id: 'intel.application_relations',
      domain_id: 'applications',
      action_kind: 'analyze',
      route: null,
      title: "Ariza bog'lanishlar zanjiri",
      description: "Aniq ariza bo'yicha bog'liq arizalar va obyektlar zanjiri",
      keywords: ['boglanishlar zanjiri', 'ariza boglanishlari', 'ariza zanjiri'],
    },
    {
      id: 'analytics.criminal_cases',
      domain_id: 'criminal_cases',
      action_kind: 'analyze',
      route: null,
      title: 'Jinoyat ishlari umumiy tahlili',
      description: "Qo'zg'atilgan va fosh etilgan jinoyat ishlari statistikasi",
      keywords: ['jinoyat ishlari tahlili', 'fosh etilgan jinoyatlar statistikasi'],
    },
    {
      id: 'analytics.fraudsters',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: "Firibgarlar ro'yxati va xavf tahlili",
      description: "Eng xavfli firibgar karta, telefon, gumonlanuvchi va hisoblar ro'yxati",
      keywords: [
        'firibgar',
        'firibgarlar',
        'fribgar',
        'fribgarlar',
        'moshennik',
        'top firibgarlar',
        'xavfli kartalar',
      ],
    },
    {
      id: 'analytics.clusters',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: 'Uyushgan firibgarlik guruhlari (Klasterlar)',
      description: 'Umumiy karta, telefon va hamyonlar orqali bog‘langan jinoiy guruhlar',
      keywords: ['klaster', 'guruh', 'uyushgan guruh', 'tarmoq', 'banda'],
    },
    {
      id: 'analytics.hidden_links',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: "Yashirin bog'lanishlar tahlili",
      description: "Ko'p bosqichli yashirin bog'lanishlar va rol to'qnashuvlari",
      keywords: ['yashirin boglanish', 'boglanish', 'zanjir', 'hidden links'],
    },
    {
      id: 'analytics.anomalies',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: 'Anomaliyalar va shubhali naqshlar',
      description: "Tezkor naqdlashtirish, keskin o'sish, smurfing va dublikat fabulalar",
      keywords: ['anomaliya', 'shubhali', 'tezkor naqd', 'smurfing'],
    },
    {
      id: 'intel.financial_flow_card',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: 'Karta moliyaviy oqimi tahlili',
      description: "Karta kiruvchi va chiquvchi pul o'tkazmalari tahlili",
      keywords: ['karta oqimi', 'pul oqimi', 'tranzaksiya zanjiri'],
    },
    {
      id: 'analytics.district_comparison',
      domain_id: 'reports_templates',
      action_kind: 'analyze',
      route: null,
      title: 'Tumanlararo taqqoslash',
      description: "Tumanlar bo'yicha zarar, ariza va SLA ko'rsatkichlarini taqqoslash",
      keywords: ['tumanlarni taqqosla', 'taqqoslash', 'qaysi tuman'],
    },
    {
      id: 'analytics.deep_investigate',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: "Ko'p bosqichli chuqur tergov tahlili",
      description:
        "Firibgarlar, klasterlar, yashirin bog'liqliklar va anomaliyalar bo'yicha kompleks tahlil",
      keywords: [
        'chuqur tahlil',
        'baza tahlili',
        'bazani tahlil qil',
        'taxlil',
        'tizim kormagan',
        'kompleks tahlil',
      ],
    },
    {
      id: 'intel.radar_check',
      domain_id: 'intelligence',
      action_kind: 'analyze',
      route: null,
      title: 'Tezkor kiber-razvedka radari',
      description: 'Karta, telefon, IMEI yoki nikneym bo‘yicha live radar tekshiruvi',
      keywords: ['radar', 'tezkor tekshir', 'kiber radar'],
    },
    {
      id: 'ui.filter_table',
      domain_id: 'applications',
      action_kind: 'ui_action',
      route: null,
      title: 'Jadvalni filtrlash',
      description: "Faol sahifadagi jadvalga qidiruv yoki filtr qo'llash",
      keywords: ['filtrla', 'sarala', 'jadvaldan qidir'],
    },
    {
      id: 'ui.open_create',
      domain_id: 'applications',
      action_kind: 'ui_action',
      route: null,
      title: 'Yangi yozuv oynasini ochish',
      description: 'Faol sahifada yangi yozuv yaratish oynasi yoki sahifasini ochish',
      keywords: ['yangi qosh', 'yaratish oynasi'],
      disallowed_roles: ['BOSS', 'USER'],
    },
    {
      id: 'record.propose_edit',
      domain_id: 'applications',
      action_kind: 'confirm_action',
      route: null,
      title: 'Yozuvni tahrirlashni taklif qilish',
      description: "Ma'lumotni tahrirlash uchun tasdiqlash oynasini ochish",
      keywords: ['tahrirla', 'ozgartir', 'yangila', 'statusini ozgartir'],
      disallowed_roles: ['BOSS', 'USER'],
    },
    {
      id: 'record.propose_delete',
      domain_id: 'applications',
      action_kind: 'confirm_action',
      route: null,
      title: "Yozuvni o'chirishni taklif qilish",
      description: "Yozuvni o'chirish uchun xavfsiz tasdiqlash oynasini ochish",
      keywords: ['ochir', 'ochirib tashla', 'udalit'],
      disallowed_roles: ['BOSS', 'USER'],
    },
    {
      id: 'mutation.propose_user_action',
      domain_id: 'admin_settings',
      action_kind: 'confirm_action',
      route: null,
      title: 'Foydalanuvchi hisobini boshqarish',
      description: 'Xodim hisobini tahrirlash/bloklash uchun tasdiqlash oynasi (Root Super Admin)',
      keywords: ['xodimni blokla', 'foydalanuvchini ozgartir'],
      allowed_roles: ['SUPER_ADMIN'],
      requires_root: true,
    },
    {
      id: 'mutation.propose_ip_block',
      domain_id: 'admin_settings',
      action_kind: 'confirm_action',
      route: null,
      title: 'IP manzilni bloklash',
      description: 'Shubhali IP manzilni bloklash uchun tasdiqlash oynasi (Super Admin)',
      keywords: ['ip blokla', 'ip manzilni blokla'],
      allowed_roles: ['SUPER_ADMIN'],
    },
    {
      id: 'analytics.breakdown',
      domain_id: 'reports_templates',
      action_kind: 'analyze',
      route: null,
      title: "Kesimlar bo'yicha reyting va statistika",
      description:
        'Jinoyat usullari, muammoli mahallalar, banklar, provayderlar, takroriy fuqarolar, xodimlar va tergovchilar kesimi',
      keywords: [
        'jinoyat usullari',
        'muammoli mahallalar',
        'banklar kesimida',
        'provayderlar ulushi',
      ],
    },
    {
      id: 'admin.system_health',
      domain_id: 'admin_settings',
      action_kind: 'analyze',
      route: null,
      title: "Tizim sog'ligi va import holati",
      description: 'PostgreSQL, xotira, uptime va fon import jarayonlari holati (Super Admin)',
      keywords: ['tizim holati', 'import jarayonlari'],
      allowed_roles: ['SUPER_ADMIN'],
    },
    {
      id: 'ui.export_report',
      domain_id: 'reports_templates',
      action_kind: 'ui_action',
      route: '/reports',
      title: 'Maxsus hisobot / reyestr / dosye eksporti',
      description: 'Operativ matritsa, reyestr, Cybercontrol va dosye eksporti',
      keywords: ['operativ matritsa', 'reyestrini yukla', 'cybercontrol', 'dosye pdf'],
    },
    {
      id: 'documents.generate',
      domain_id: 'reports_templates',
      action_kind: 'ui_action',
      route: '/templates',
      title: 'Hujjat va ommaviy hujjat yaratish',
      description: 'Shablon asosida ariza hujjati yoki ommaviy hujjat yaratish',
      keywords: ['hujjat yarat', 'ommaviy hujjat', 'qaror yarat'],
      allowed_roles: ['SUPER_ADMIN', 'ADMIN', 'INSPECTOR', 'STAFF', 'DISTRICT_OFFICER'],
    },
    {
      id: 'admin.propose_operation',
      domain_id: 'admin_settings',
      action_kind: 'confirm_action',
      route: null,
      title: 'Super Admin tizim amali (tasdiqlash)',
      description:
        'Telegram dayjest yuborish, razvedka sinxronlash, qayta tahlillash yoki ariza statusi qo‘shish',
      keywords: ['telegram dayjest', 'razvedka sinxronla', 'qayta tahlilla', 'ariza statusi'],
      allowed_roles: ['SUPER_ADMIN', 'ADMIN'],
    },
    {
      id: 'knowledge.legal_help',
      domain_id: 'reports_templates',
      action_kind: 'analyze',
      route: null,
      title: 'Qonunchilik va SLA yo‘riqnomasi',
      description:
        'Jinoyat kodeksi 168/169/278 moddalari, ariza ko‘rib chiqish SLA muddatlari va bank so‘rov tartiblari',
      keywords: [
        '168-modda qismi',
        '169-modda',
        '278-modda',
        'necha kun muddat',
        'bank so‘rov tartibi',
      ],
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
  forceToolId?: string,
): Promise<AgentCommandResponse> {
  const payload: Record<string, unknown> = { text, context };
  if (forceToolId?.trim()) {
    payload.force_tool_id = forceToolId.trim();
  }
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/agent/command`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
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

export interface WebSessionAuthResponse {
  ok: boolean;
  web_token: string;
  expires_in_sec: number;
  session_active: boolean;
}

export class AgentWebSessionError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AgentWebSessionError';
    this.status = status;
  }
}

export async function bootstrapAgentWebSession(
  port: number,
  payload: {
    agent_token: string;
    api_base_url: string;
    expires_in_sec: number;
    user_id?: string | null;
    user_role?: string | null;
    is_root?: boolean;
  },
): Promise<WebSessionAuthResponse> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/auth/web-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AgentWebSessionError(res.status, errText || `HTTP ${res.status}`);
  }
  return (await res.json()) as WebSessionAuthResponse;
}

export async function syncAgentBackendSession(
  port: number,
  payload: {
    agent_token: string;
    api_base_url: string;
    expires_in_sec: number;
    user_id?: string | null;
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
