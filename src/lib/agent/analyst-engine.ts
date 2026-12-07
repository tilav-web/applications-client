import { matchBestReferenceItem } from '@/lib/agent/form-entity-resolver';
import { type AgentCommandResponse, analyzeFactsWithAgent } from '@/lib/agent/site-manifest';
import { applicationsApi, auditApi, intelligenceApi, reportsApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import {
  type AnalystActionLink,
  type AnalystCardEntry,
  type AnalystKpiItem,
  useAgentHudStore,
} from '@/store/use-agent-hud-store';

export interface RunAnalystDeps {
  port: number;
  token?: string;
  userRole: string | null | undefined;
  currentRoute: string;
}

const PERIOD_LABELS: Record<string, string> = {
  today: 'Bugun',
  week: 'Oxirgi 7 kun',
  month: 'Bu oy',
  year: 'Bu yil',
  all: 'Jami davr',
};

function fmtNum(val: number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('uz-UZ').format(Math.round(n));
}

function fmtMoneyUzs(val: number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n) || n === 0) return '0 so‘m';
  if (n >= 1_000_000_000) {
    return `${(n / 1_000_000_000).toFixed(2)} mlrd so‘m`;
  }
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1)} mln so‘m`;
  }
  return `${fmtNum(n)} so‘m`;
}

interface FactsBundle {
  topic: string;
  kpis: AnalystKpiItem[];
  fallbackSummary: string;
  fallbackHighlights: string[];
  links: AnalystActionLink[];
  factsForLlm: Record<string, unknown>;
}

async function gatherAnalyticsOverview(params: Record<string, string>): Promise<FactsBundle> {
  const period = params.period || 'month';
  const periodLabel = PERIOD_LABELS[period] ?? period;
  const stats = await applicationsApi.getStatistics({ period });
  const s = stats.summary;

  const topDistricts = [...(stats.byDistrict ?? [])].sort((a, b) => b.count - a.count).slice(0, 5);
  const topCrimes = [...(stats.byCrime ?? [])].sort((a, b) => b.count - a.count).slice(0, 4);

  const changePct = s.comparison?.totalPercentChange ?? 0;
  const changeSign = changePct > 0 ? `+${changePct.toFixed(1)}%` : `${changePct.toFixed(1)}%`;

  const kpis: AnalystKpiItem[] = [
    { label: `Arizalar (${periodLabel})`, value: fmtNum(s.totalApplications), tone: 'primary' },
    { label: 'Jami zarar', value: fmtMoneyUzs(s.totalLoss), tone: 'danger' },
    { label: 'Jarayonda', value: fmtNum(s.inProgressApplications), tone: 'warning' },
    {
      label: 'Hal qilingan',
      value: `${fmtNum(s.resolvedApplications)} (${Math.round(s.resolutionRate ?? 0)}%)`,
      tone: 'success',
    },
  ];

  const topDistLine = topDistricts[0]
    ? `Eng ko‘p murojaat ${topDistricts[0].name} hissasiga to‘g‘ri keladi (${fmtNum(topDistricts[0].count)} ta, ${fmtMoneyUzs(topDistricts[0].totalLoss)}).`
    : 'Tumanlar kesimida murojaatlar qayd etilmagan.';

  const fallbackHighlights: string[] = [];
  if (topDistricts.length > 0) {
    fallbackHighlights.push(
      `Top hududlar: ${topDistricts
        .slice(0, 3)
        .map((d) => `${d.name} (${d.count} ta)`)
        .join(', ')}.`,
    );
  }
  if (topCrimes.length > 0) {
    fallbackHighlights.push(
      `Asosiy moddalar: ${topCrimes
        .slice(0, 3)
        .map((c) => `${c.article} (${c.count} ta)`)
        .join(', ')}.`,
    );
  }
  if (s.comparison) {
    fallbackHighlights.push(`Oldingi davrga nisbatan arizalar dinamikasi: ${changeSign}.`);
  }

  const links: AnalystActionLink[] = [
    { label: 'Statistika sahifasi', route: '/reports?tab=applications' },
    { label: 'Arizalar ro‘yxati', route: '/applications' },
  ];
  if (topDistricts[0]?.id) {
    links.push({
      label: `${topDistricts[0].name} arizalari`,
      route: `/applications?district_id=${encodeURIComponent(topDistricts[0].id)}`,
    });
  }

  return {
    topic: `Umumiy statistika (${periodLabel})`,
    kpis,
    fallbackSummary: `${periodLabel} davomida jami ${fmtNum(s.totalApplications)} ta ariza kelib tushgan, umumiy zarar ${fmtMoneyUzs(s.totalLoss)}. ${topDistLine}`,
    fallbackHighlights,
    links,
    factsForLlm: {
      period: periodLabel,
      totalApplications: s.totalApplications,
      newApplications: s.newApplications,
      inProgress: s.inProgressApplications,
      resolved: s.resolvedApplications,
      rejected: s.rejectedApplications,
      resolutionRatePercent: s.resolutionRate,
      totalLossUzs: s.totalLoss,
      percentChangeVsPrevPeriod: changePct,
      topDistricts: topDistricts.map((d) => ({
        name: d.name,
        count: d.count,
        lossUzs: d.totalLoss,
      })),
      topCrimes: topCrimes.map((c) => ({ article: c.article, count: c.count })),
    },
  };
}

async function gatherDistrictDetail(params: Record<string, string>): Promise<FactsBundle> {
  const districtName = params.district_name || '';
  const matrix = await reportsApi.getOperationalMatrix();
  const lookupItems = matrix.rows.map((r, i) => ({
    id: r.district_id ?? `row-${i}`,
    name: r.district_name,
    row: r,
  }));

  const matched =
    (params.district_id ? lookupItems.find((item) => item.id === params.district_id) : null) ??
    matchBestReferenceItem(districtName, lookupItems);

  if (!matched) {
    return {
      topic: 'Tuman hisoboti',
      kpis: [
        { label: 'Viloyat jami (oy)', value: fmtNum(matrix.total.month_total), tone: 'primary' },
      ],
      fallbackSummary: `"${districtName}" bo‘yicha tuman qatori topilmadi. Viloyat bo‘yicha joriy oyda ${fmtNum(matrix.total.month_total)} ta, yil boshidan ${fmtNum(matrix.total.year_total)} ta ariza mavjud.`,
      fallbackHighlights: [],
      links: [{ label: 'Tezkor svodka', route: '/reports?tab=matrix' }],
      factsForLlm: {
        requestedDistrict: districtName,
        provinceMonthTotal: matrix.total.month_total,
        provinceYearTotal: matrix.total.year_total,
      },
    };
  }

  const r = matched.row;
  const kpis: AnalystKpiItem[] = [
    {
      label: 'Bugun / Oy',
      value: `${fmtNum(r.daily_total)} / ${fmtNum(r.month_total)}`,
      tone: 'primary',
    },
    { label: 'Yil boshidan', value: fmtNum(r.year_total), tone: 'default' },
    { label: 'J/I qo‘zg‘atilgan', value: fmtNum(r.initiated_total), tone: 'success' },
    {
      label: 'Jarayonda / Rad',
      value: `${fmtNum(r.in_progress_total)} / ${fmtNum(r.rejected_total)}`,
      tone: 'warning',
    },
  ];

  const fallbackHighlights = [
    `168-modda: oyda ${r.m168_month} ta, yilda ${r.m168_year} ta; 169-modda: oyda ${r.m169_month} ta, yilda ${r.m169_year} ta.`,
    `Takroriy murojaatlar: ${r.repeated_count} ta; Karta bloklangan: ${r.card_blocked} ta.`,
  ];

  const links: AnalystActionLink[] = [{ label: 'Tezkor svodka', route: '/reports?tab=matrix' }];
  if (r.district_id) {
    links.unshift({
      label: `${r.district_name} arizalari`,
      route: `/applications?district_id=${encodeURIComponent(r.district_id)}`,
    });
  }

  return {
    topic: `${r.district_name} operativ tahlili`,
    kpis,
    fallbackSummary: `${r.district_name} bo‘yicha bugun ${r.daily_total} ta, bu oyda ${r.month_total} ta, yil boshidan ${r.year_total} ta ariza qayd etilgan. Ulardan ${r.initiated_total} tasi bo‘yicha jinoyat ishi qo‘zg‘atilgan, ${r.in_progress_total} tasi jarayonda.`,
    fallbackHighlights,
    links,
    factsForLlm: {
      district: r.district_name,
      dailyTotal: r.daily_total,
      monthTotal: r.month_total,
      yearTotal: r.year_total,
      m168Month: r.m168_month,
      m168Year: r.m168_year,
      m169Month: r.m169_month,
      m169Year: r.m169_year,
      repeatedCount: r.repeated_count,
      inProgress: r.in_progress_total,
      rejected: r.rejected_total,
      initiatedCriminalCases: r.initiated_total,
      cardBlocked: r.card_blocked,
    },
  };
}

async function gatherSlaUrgent(): Promise<FactsBundle> {
  const sla = await applicationsApi.getSlaOverview();
  const urgent = (sla.urgentItems ?? []).slice(0, 4);

  const kpis: AnalystKpiItem[] = [
    {
      label: 'Muddati o‘tgan',
      value: fmtNum(sla.overdueCount),
      tone: sla.overdueCount > 0 ? 'danger' : 'success',
    },
    { label: '24 soat ichida', value: fmtNum(sla.due24hCount), tone: 'warning' },
    { label: '72 soat ichida', value: fmtNum(sla.due72hCount), tone: 'default' },
    { label: 'Faol nazoratda', value: fmtNum(sla.totalActive), tone: 'primary' },
  ];

  const fallbackHighlights = urgent.map((u) => {
    const num = u.application_number ? `№ ${u.application_number}` : 'Raqamsiz';
    const dist = u.district_name || 'Hudud ko‘rsatilmagan';
    const cit = u.citizen_name || 'Fuqaro';
    return `${num} — ${cit} (${dist})`;
  });

  const links: AnalystActionLink[] = [
    { label: 'Muddati o‘tgan arizalar', route: '/applications?sla_filter=overdue' },
  ];
  for (const u of urgent.slice(0, 2)) {
    links.push({
      label: u.application_number ? `Ariza № ${u.application_number}` : 'Shoshilinch ariza',
      route: `/applications/${u.id}`,
    });
  }

  return {
    topic: 'SLA va Muddatlar nazorati',
    kpis,
    fallbackSummary: `Hozir ${fmtNum(sla.totalActive)} ta faol arizadan ${fmtNum(sla.overdueCount)} tasining muddati o‘tgan, ${fmtNum(sla.due24hCount)} tasi 24 soat ichida tugaydi, ${fmtNum(sla.extendedCount)} tasi uzaytirilgan.`,
    fallbackHighlights,
    links,
    factsForLlm: {
      totalActive: sla.totalActive,
      overdueCount: sla.overdueCount,
      due24hCount: sla.due24hCount,
      due72hCount: sla.due72hCount,
      extendedCount: sla.extendedCount,
      onTrackCount: sla.onTrackCount,
      urgentSamples: urgent.map((u) => ({
        number: u.application_number,
        citizen: u.citizen_name,
        district: u.district_name,
      })),
    },
  };
}

async function gatherEntityAnalysis(params: Record<string, string>): Promise<FactsBundle> {
  const query = (params.query || '').trim();
  const searchRes = await intelligenceApi.globalSearch({ q: query, limit: 8 });
  const first = searchRes.items[0];

  if (!first) {
    return {
      topic: `Qidiruv: ${query}`,
      kpis: [{ label: 'Natija', value: 'Topilmadi', tone: 'warning' }],
      fallbackSummary: `"${query}" bo‘yicha bazada birorta karta, fuqaro yoki ariza topilmadi.`,
      fallbackHighlights: [],
      links: [{ label: 'Arizalar ro‘yxati', route: '/applications' }],
      factsForLlm: { query, found: false },
    };
  }

  // Load full 360° dossier for cards, citizens, phones, or digital identifiers
  let dossier = null;
  let dossierRoute = first.targetRoute || '/applications';
  if (first.category === 'cards') {
    dossier = await intelligenceApi.getCardDossier(first.id);
    dossierRoute = `/cards/${first.id}`;
  } else if (first.category === 'citizens') {
    dossier = await intelligenceApi.getCitizenDossier(first.id);
    dossierRoute = `/citizens/${first.id}`;
  } else if (first.category === 'phones') {
    dossier = await intelligenceApi.getPhoneDossier(first.id);
    dossierRoute = `/dossier/phone/${first.id}`;
  } else if (first.category === 'identifiers') {
    dossier = await intelligenceApi.getIdentifierDossier(first.id);
    dossierRoute = `/dossier/identifier/${first.id}`;
  }

  if (dossier) {
    const st = dossier.stats;
    const ownerName = dossier.citizen?.full_name || dossier.card?.full_name || first.title;
    const kpis: AnalystKpiItem[] = [
      { label: 'Jami arizalar', value: fmtNum(st.totalApplications), tone: 'primary' },
      {
        label: 'Gumonlanuvchi / Jabr.',
        value: `${st.suspectOrDropperAppsCount} / ${st.victimAppsCount}`,
        tone: st.suspectOrDropperAppsCount > 0 ? 'danger' : 'default',
      },
      {
        label: 'Zarar / Aylanma',
        value: fmtMoneyUzs(st.totalLossInLinkedApps || st.totalIncomingAmount),
        tone: 'danger',
      },
      {
        label: 'Xavf darajasi',
        value: `${st.riskLabel || st.riskLevel} (${st.riskScore})`,
        tone: st.riskLevel === 'CRITICAL' || st.riskLevel === 'HIGH' ? 'danger' : 'warning',
      },
    ];

    const fallbackHighlights: string[] = [];
    if (dossier.multiHopChains.length > 0) {
      fallbackHighlights.push(
        `Aniqlangan tranzit zanjirlar soni: ${dossier.multiHopChains.length} ta.`,
      );
    }
    if (st.byDistrict.length > 0) {
      fallbackHighlights.push(
        `Uchragan hududlar: ${st.byDistrict
          .slice(0, 3)
          .map((d) => `${d.name} (${d.count})`)
          .join(', ')}.`,
      );
    }
    if (dossier.criminalCases && dossier.criminalCases.length > 0) {
      fallbackHighlights.push(`Bog‘langan jinoyat ishlari: ${dossier.criminalCases.length} ta.`);
    }

    return {
      topic: `360° Tahlil: ${first.title}`,
      kpis,
      fallbackSummary: `${first.title} (${ownerName}) jami ${st.totalApplications} ta arizada qayd etilgan (${st.suspectOrDropperAppsCount} ta gumonlanuvchi/dropper, ${st.victimAppsCount} ta jabrlanuvchi). Umumiy zarar ${fmtMoneyUzs(st.totalLossInLinkedApps)}, xavf darajasi — ${st.riskLabel || st.riskLevel}.`,
      fallbackHighlights,
      links: [{ label: '360° Dosyeni ochish', route: dossierRoute }],
      factsForLlm: {
        entityType: dossier.entityType,
        title: first.title,
        owner: ownerName,
        totalApplications: st.totalApplications,
        suspectApps: st.suspectOrDropperAppsCount,
        victimApps: st.victimAppsCount,
        totalLossUzs: st.totalLossInLinkedApps,
        totalIncomingUzs: st.totalIncomingAmount,
        totalOutgoingUzs: st.totalOutgoingAmount,
        transactionsCount: st.transactionsCount,
        riskLevel: st.riskLevel,
        riskScore: st.riskScore,
        multiHopChainsCount: dossier.multiHopChains.length,
        districts: st.byDistrict.slice(0, 5),
        criminalCasesCount: dossier.criminalCases?.length ?? 0,
      },
    };
  }

  return {
    topic: `Topilgan yozuv: ${first.title}`,
    kpis: [{ label: 'Topilgan yozuvlar', value: fmtNum(searchRes.totalCount), tone: 'primary' }],
    fallbackSummary: `"${query}" bo‘yicha ${searchRes.totalCount} ta mos yozuv topildi. Eng mos natija: ${first.title}${first.subtitle ? ` (${first.subtitle})` : ''}.`,
    fallbackHighlights: searchRes.items
      .slice(0, 3)
      .map((i) => `${i.title}${i.subtitle ? ` — ${i.subtitle}` : ''}`),
    links: [{ label: 'Batafsil ochish', route: dossierRoute }],
    factsForLlm: {
      query,
      totalCount: searchRes.totalCount,
      topMatches: searchRes.items.slice(0, 4).map((i) => ({
        category: i.category,
        title: i.title,
        subtitle: i.subtitle,
      })),
    },
  };
}

async function gatherCurrentPageAnalysis(currentRoute: string): Promise<FactsBundle> {
  const appMatch = currentRoute.match(/^\/applications\/([^/]+)/);
  if (appMatch && appMatch[1] !== 'create' && appMatch[1] !== 'edit') {
    const appId = appMatch[1];
    const [app, rel] = await Promise.all([
      applicationsApi.getOne(appId),
      applicationsApi.getRelations(appId).catch(() => null),
    ]);

    const linkedCount = rel?.stats?.total_linked_applications ?? 0;
    const currentLoss = rel?.stats?.current_app_loss ?? app.transfer?.amount ?? 0;
    const totalLinkedLoss = rel?.stats?.total_linked_loss ?? currentLoss;

    const kpis: AnalystKpiItem[] = [
      { label: 'Ariza zarari', value: fmtMoneyUzs(currentLoss), tone: 'danger' },
      {
        label: 'Bog‘liq arizalar',
        value: fmtNum(linkedCount),
        tone: linkedCount > 0 ? 'danger' : 'success',
      },
      { label: 'Bog‘liq jami zarar', value: fmtMoneyUzs(totalLinkedLoss), tone: 'warning' },
      { label: 'Holat', value: app.application_status?.name || app.status || '—', tone: 'primary' },
    ];

    const fallbackHighlights: string[] = [];
    if (app.citizen?.full_name) {
      fallbackHighlights.push(
        `Arizachi: ${app.citizen.full_name}${app.district?.name ? ` (${app.district.name})` : ''}.`,
      );
    }
    if (app.crime?.article) {
      fallbackHighlights.push(
        `Jinoyat turi: ${app.crime.article}${app.crime_method?.name ? ` — ${app.crime_method.name}` : ''}.`,
      );
    }
    if (linkedCount > 0) {
      fallbackHighlights.push(
        `Diqqat: ushbu ish bo‘yicha yana ${linkedCount} ta bog‘liq ariza aniqlandi (jami zarar ${fmtMoneyUzs(totalLinkedLoss)}).`,
      );
    } else {
      fallbackHighlights.push('Ushbu ariza bo‘yicha boshqa arizalar bilan kesishuv aniqlanmagan.');
    }

    return {
      topic: `Ariza № ${app.application_number || appId.slice(0, 8)} tahlili`,
      kpis,
      fallbackSummary: `Ariza ${app.application_number ? `№ ${app.application_number}` : ''} (${app.citizen?.full_name || 'Fuqaro'}, ${app.district?.name || 'Hudud'}) bo‘yicha zarar ${fmtMoneyUzs(currentLoss)}. Boshqa ishlar bilan ${linkedCount} ta bog‘liqlik mavjud.`,
      fallbackHighlights,
      links: [{ label: 'Bog‘liqliklar grafigi', route: `/applications/${appId}/relations` }],
      factsForLlm: {
        applicationNumber: app.application_number,
        status: app.application_status?.name || app.status,
        citizen: app.citizen?.full_name,
        district: app.district?.name,
        crime: app.crime?.article,
        crimeMethod: app.crime_method?.name,
        currentLossUzs: currentLoss,
        linkedApplicationsCount: linkedCount,
        totalLinkedLossUzs: totalLinkedLoss,
        fabulaExcerpt: (app.description || '').slice(0, 400),
      },
    };
  }

  const cardMatch = currentRoute.match(/^\/cards\/([^/]+)/);
  if (cardMatch) {
    const dossier = await intelligenceApi.getCardDossier(cardMatch[1]);
    const st = dossier.stats;
    return {
      topic: `Karta ${dossier.card?.card_number || ''} tahlili`,
      kpis: [
        { label: 'Jami arizalar', value: fmtNum(st.totalApplications), tone: 'primary' },
        { label: 'Gumonlanuvchi', value: fmtNum(st.suspectOrDropperAppsCount), tone: 'danger' },
        {
          label: 'Aylanma',
          value: fmtMoneyUzs(st.totalIncomingAmount + st.totalOutgoingAmount),
          tone: 'warning',
        },
        { label: 'Xavf', value: `${st.riskLabel} (${st.riskScore})`, tone: 'danger' },
      ],
      fallbackSummary: `Ochiq karta (${dossier.card?.card_number || ''}) ${st.totalApplications} ta arizada qatnashgan (${st.suspectOrDropperAppsCount} ta gumonlanuvchi sifatida), jami kiruvchi o‘tkazma ${fmtMoneyUzs(st.totalIncomingAmount)}.`,
      fallbackHighlights: [
        `Tranzaksiyalar soni: ${st.transactionsCount} ta; Zanjirlar: ${dossier.multiHopChains.length} ta.`,
      ],
      links: [{ label: 'Moliyaviy sxema', route: '/financial-flow/diagram' }],
      factsForLlm: {
        cardNumber: dossier.card?.card_number,
        owner: dossier.citizen?.full_name,
        totalApplications: st.totalApplications,
        suspectApps: st.suspectOrDropperAppsCount,
        incomingUzs: st.totalIncomingAmount,
        outgoingUzs: st.totalOutgoingAmount,
        riskLevel: st.riskLevel,
        riskScore: st.riskScore,
      },
    };
  }

  const citizenMatch = currentRoute.match(/^\/citizens\/([^/]+)/);
  if (citizenMatch) {
    const dossier = await intelligenceApi.getCitizenDossier(citizenMatch[1]);
    const st = dossier.stats;
    return {
      topic: `Fuqaro ${dossier.citizen?.full_name || ''} tahlili`,
      kpis: [
        { label: 'Jami arizalar', value: fmtNum(st.totalApplications), tone: 'primary' },
        { label: 'Kartalari', value: fmtNum(dossier.ownedCards.length), tone: 'default' },
        { label: 'Telefonlari', value: fmtNum(dossier.ownedPhones.length), tone: 'default' },
        { label: 'Xavf', value: `${st.riskLabel} (${st.riskScore})`, tone: 'warning' },
      ],
      fallbackSummary: `${dossier.citizen?.full_name || 'Fuqaro'} jami ${st.totalApplications} ta arizada qatnashgan (${st.victimAppsCount} ta jabrlanuvchi, ${st.suspectOrDropperAppsCount} ta gumonlanuvchi).`,
      fallbackHighlights: [
        `Bog‘langan kartalar: ${dossier.ownedCards.length} ta, telefonlar: ${dossier.ownedPhones.length} ta.`,
      ],
      links: [],
      factsForLlm: {
        citizen: dossier.citizen?.full_name,
        totalApplications: st.totalApplications,
        victimApps: st.victimAppsCount,
        suspectApps: st.suspectOrDropperAppsCount,
        cardsCount: dossier.ownedCards.length,
        phonesCount: dossier.ownedPhones.length,
        riskLevel: st.riskLevel,
      },
    };
  }

  return gatherAnalyticsOverview({ period: 'month' });
}

async function gatherAuditSecuritySummary(
  userRole: string | null | undefined,
): Promise<FactsBundle> {
  if (userRole !== 'SUPER_ADMIN') {
    throw new Error('Audit va xavfsizlik tahlili faqat SUPER_ADMIN roli uchun ruxsat etilgan.');
  }
  const [stats, traffic] = await Promise.all([
    auditApi.getStats(),
    auditApi.getTraffic().catch(() => null),
  ]);

  const blockedCount = traffic?.blocked_ips?.length ?? 0;
  const kpis: AnalystKpiItem[] = [
    { label: 'Bugungi loglar', value: fmtNum(stats.today_count), tone: 'primary' },
    {
      label: 'Xato login (24s)',
      value: fmtNum(stats.failed_auth_24h),
      tone: stats.failed_auth_24h > 5 ? 'danger' : 'default',
    },
    {
      label: 'Kritik (24s)',
      value: fmtNum(stats.critical_24h),
      tone: stats.critical_24h > 0 ? 'danger' : 'success',
    },
    {
      label: 'Bloklangan IP',
      value: fmtNum(blockedCount),
      tone: blockedCount > 0 ? 'warning' : 'success',
    },
  ];

  const fallbackHighlights = [
    `Oxirgi 24 soatda eksportlar: ${stats.exports_24h} ta, o‘chirishlar: ${stats.deletes_24h} ta.`,
    `CrowdSec holati: ${traffic?.crowdsec?.connected ? 'Ulangan' : 'Ulanmagan'} (${traffic?.crowdsec?.decisions?.length ?? 0} ta qaror).`,
  ];

  return {
    topic: 'Audit va Xavfsizlik tahlili',
    kpis,
    fallbackSummary: `Bugun ${fmtNum(stats.today_count)} ta audit hodisasi qayd etildi. Oxirgi 24 soatda ${stats.failed_auth_24h} ta muvaffaqiyatsiz kirish, ${stats.critical_24h} ta kritik hodisa va ${blockedCount} ta bloklangan IP mavjud.`,
    fallbackHighlights,
    links: [{ label: 'Audit & Xavfsizlik sahifasi', route: '/audit' }],
    factsForLlm: {
      todayLogs: stats.today_count,
      failedAuth24h: stats.failed_auth_24h,
      critical24h: stats.critical_24h,
      exports24h: stats.exports_24h,
      deletes24h: stats.deletes_24h,
      blockedIpsCount: blockedCount,
      crowdsecConnected: traffic?.crowdsec?.connected ?? false,
    },
  };
}

/**
 * Executes a fact-grounded analytical query:
 * 1. Fetches real, RBAC-scoped data from existing backend APIs and renders KPIs immediately.
 * 2. Enhances the explanation via local Qwen2.5 (`POST /agent/analyze`) with 0% invented numbers.
 */
export async function runAnalystQuery(
  response: AgentCommandResponse,
  deps: RunAnalystDeps,
): Promise<void> {
  const store = useAgentHudStore.getState();
  const params = response.params ?? {};
  const question = params.question || response.reply || 'Tahlil so‘rovi';
  const toolId = response.tool_id || 'analytics.overview';
  const entryId = `an_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  store.setStatus('analyzing');
  const initialEntry: AnalystCardEntry = {
    id: entryId,
    question,
    topic: response.reply || 'Tahlil qilinmoqda...',
    createdAt: Date.now(),
    loading: true,
    aiLoading: false,
    mode: 'facts',
    kpis: [],
    summary: '',
    highlights: [],
    links: [],
  };
  store.addEntry(initialEntry);

  try {
    let bundle: FactsBundle;
    if (toolId === 'analytics.district_detail') {
      bundle = await gatherDistrictDetail(params);
    } else if (toolId === 'analytics.sla_urgent') {
      bundle = await gatherSlaUrgent();
    } else if (toolId === 'intel.analyze_entity') {
      bundle = await gatherEntityAnalysis(params);
    } else if (toolId === 'intel.analyze_current_page') {
      bundle = await gatherCurrentPageAnalysis(params.route || deps.currentRoute);
    } else if (toolId === 'audit.security_summary') {
      bundle = await gatherAuditSecuritySummary(deps.userRole);
    } else {
      bundle = await gatherAnalyticsOverview(params);
    }

    // Step 1: Render 100% verified numbers + deterministic Uzbek summary IMMEDIATELY (<300ms)
    useAgentHudStore.getState().updateEntry(entryId, {
      topic: bundle.topic,
      loading: false,
      aiLoading: true,
      mode: 'facts',
      kpis: bundle.kpis,
      summary: bundle.fallbackSummary,
      highlights: bundle.fallbackHighlights,
      links: bundle.links,
    });

    // Step 2: Ask local Qwen2.5 (127.0.0.1) to synthesize a sharper operational brief from exact facts
    try {
      const aiRes = await analyzeFactsWithAgent(
        deps.port,
        question,
        bundle.topic,
        bundle.factsForLlm,
        deps.token,
      );
      if (aiRes.ok && aiRes.summary.trim()) {
        useAgentHudStore.getState().updateEntry(entryId, {
          aiLoading: false,
          mode: 'llm',
          summary: aiRes.summary.trim(),
          highlights: aiRes.highlights.length > 0 ? aiRes.highlights : bundle.fallbackHighlights,
        });
      } else {
        useAgentHudStore.getState().updateEntry(entryId, { aiLoading: false });
      }
    } catch {
      // Keep clean deterministic fallback summary on Lite PCs or if LLM is offline
      useAgentHudStore.getState().updateEntry(entryId, { aiLoading: false });
    }
  } catch (err) {
    useAgentHudStore.getState().updateEntry(entryId, {
      loading: false,
      aiLoading: false,
      mode: 'error',
      error: getErrorMessage(err, 'Ma‘lumotlarni tahlil qilishda xatolik yuz berdi.'),
    });
  } finally {
    const cur = useAgentHudStore.getState();
    cur.setStatus(cur.connected ? 'ready' : 'offline');
  }
}
