export interface OfflineBrowserIntent {
  toolId: string;
  params: Record<string, string>;
}

const MULTI_FILTER_GUARD =
  /(?:modda|\bmln\b|million|\bmlrd\b|milliard|\bming\b|\bclick\b|\bpayme\b|\buzum\b|agrobank|hamkorbank|kapitalbank|ipak|anorbank|fosh etilmagan|hal qilinmagan|otkazma|o'tkazma|o‘tkazma|tranzaksiya)/i;

function extractStrictCardDigits(text: string): string | null {
  const match = text.match(/\b(\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4})\b/);
  if (!match) return null;
  const digits = match[1].replace(/\D/g, '');
  return digits.length === 16 ? digits : null;
}

function extractStrictUzPhone(text: string): string | null {
  const match = text.match(
    /(?:\+?998[\s-]?)?(?:9[0-9]|33|50|55|70|71|77|88)[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/,
  );
  if (!match) return null;
  const digits = match[0].replace(/\D/g, '');
  if (digits.length === 9) return `998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return digits;
  return null;
}

/**
 * Strict, non-guessing intent matcher used ONLY when `applications-agent.exe` is offline.
 * Returns `null` for free-form, out-of-domain, or multi-filter queries instead of blindly
 * falling back to `analytics.overview` with an unrelated answer.
 */
export function resolveOfflineBrowserIntent(
  rawQuery: string,
  currentRoute: string,
  explicit?: OfflineBrowserIntent | null,
): OfflineBrowserIntent | null {
  const q = rawQuery.trim();
  if (!q) return null;

  if (explicit) {
    if (explicit.toolId === 'agent.chain') {
      return null;
    }
    return {
      toolId: explicit.toolId,
      params: { question: q, ...explicit.params },
    };
  }

  const lower = q.toLowerCase();
  const hasMultiFilter = MULTI_FILTER_GUARD.test(lower);

  // 1. Explicit current open page analysis
  if (
    lower.includes('bu sahifa') ||
    lower.includes('shu sahifa') ||
    lower.includes('bu ariza') ||
    lower.includes('shu ariza') ||
    lower.includes('bu karta') ||
    lower.includes('bu fuqaro')
  ) {
    return {
      toolId: 'intel.analyze_current_page',
      params: { question: q, route: currentRoute },
    };
  }

  // 2. Exact 16-digit card or Uzbek phone number (only when not a multi-filter transfer query)
  if (!hasMultiFilter) {
    const card = extractStrictCardDigits(q);
    if (card) {
      return {
        toolId: 'intel.analyze_entity',
        params: { question: q, query: card, entity_type: 'card' },
      };
    }
    const phone = extractStrictUzPhone(q);
    if (phone) {
      return {
        toolId: 'intel.analyze_entity',
        params: { question: q, query: phone, entity_type: 'phone' },
      };
    }
  }

  // 2.5 Explicit Daily Executive Brief ("Bugungi holat qanday?")
  if (
    lower.includes('bugungi holat') ||
    lower.includes('kunlik holat') ||
    lower.includes('kunlik hisobot')
  ) {
    return {
      toolId: 'analytics.daily_brief',
      params: { question: q },
    };
  }

  // 2.6 Explicit APK topic brief ("APK bo'yicha arizalar bormi?")
  if (/\bapk\b/i.test(lower) && !hasMultiFilter) {
    return {
      toolId: 'analytics.topic_brief',
      params: {
        question: q,
        topic: 'APK',
        period: lower.includes('bugun') ? 'today' : 'all',
      },
    };
  }

  // Multi-filter / chained queries MUST use the desktop agent — never guess overview stats
  if (hasMultiFilter) {
    return null;
  }

  // 3. Explicit SLA / overdue query
  if (
    lower.includes('muddati') ||
    lower.includes('muddat') ||
    lower.includes('kechikkan') ||
    /\bsla\b/i.test(lower)
  ) {
    return {
      toolId: 'analytics.sla_urgent',
      params: { question: q },
    };
  }

  // 4. Explicit Audit / Security query
  if (lower.includes('audit') || lower.includes('crowdsec') || lower.includes('xavfsizlik')) {
    return {
      toolId: 'audit.security_summary',
      params: { question: q },
    };
  }

  // 5. Explicit Criminal Cases summary
  if (lower.includes('jinoyat ish')) {
    return {
      toolId: 'analytics.criminal_cases',
      params: { question: q, period: lower.includes('bugun') ? 'today' : 'month' },
    };
  }

  // 6. Explicit general overview / statistics query ONLY
  const asksExplicitOverview =
    lower.includes('statistika') ||
    lower.includes('umumiy tahlil') ||
    lower.includes('umumiy holat') ||
    lower.includes('umumiy hisobot') ||
    lower.includes('top tuman') ||
    (lower.includes('nechta') && lower.includes('ariza')) ||
    (lower.includes('qaysi tuman') && lower.includes('ariza'));

  if (asksExplicitOverview) {
    const period = lower.includes('bugun')
      ? 'today'
      : lower.includes('hafta')
        ? 'week'
        : lower.includes('yil')
          ? 'year'
          : 'month';
    return {
      toolId: 'analytics.overview',
      params: { question: q, period },
    };
  }

  // Anything else (out-of-domain, free chat, navigation, ambiguous text) -> require Desktop Agent
  return null;
}
