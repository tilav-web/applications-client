/**
 * Converts natural spoken Uzbek/Russian values into normalized form fields & database entity IDs
 * using the already-cached TanStack Query reference lists (zero extra backend calls, obeys AGENTS.md §1).
 */

export function normalizeMatchKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ı/g, 'i')
    .replace(/[а]/g, 'a')
    .replace(/[б]/g, 'b')
    .replace(/[в]/g, 'v')
    .replace(/[гғ]/g, 'g')
    .replace(/[д]/g, 'd')
    .replace(/[еёэ]/g, 'e')
    .replace(/[ж]/g, 'j')
    .replace(/[з]/g, 'z')
    .replace(/[ийы]/g, 'i')
    .replace(/[к]/g, 'k')
    .replace(/[қ]/g, 'q')
    .replace(/[л]/g, 'l')
    .replace(/[м]/g, 'm')
    .replace(/[н]/g, 'n')
    .replace(/[оў]/g, 'o')
    .replace(/[п]/g, 'p')
    .replace(/[р]/g, 'r')
    .replace(/[с]/g, 's')
    .replace(/[т]/g, 't')
    .replace(/[у]/g, 'u')
    .replace(/[ф]/g, 'f')
    .replace(/[х]/g, 'x')
    .replace(/[ҳ]/g, 'h')
    .replace(/ц/g, 'ts')
    .replace(/ч/g, 'ch')
    .replace(/[шщ]/g, 'sh')
    .replace(/ю/g, 'yu')
    .replace(/я/g, 'ya')
    .replace(/[ъь'’‘`ʻʼ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface NamedLookupItem {
  id: string;
  name?: string | null;
  article?: string | null;
  label?: string | null;
  code?: string | null;
  title?: string | null;
}

/**
 * Fuzzy-matches a spoken Uzbek phrase against a cached master table list (`districts`, `mahallas`,
 * `crimes`, `crime_methods`, `sources`, `statuses`, `banks`, `providers`) without creating duplicates.
 */
export function matchBestReferenceItem<T extends NamedLookupItem>(
  spoken: string | undefined,
  items: readonly T[],
): T | null {
  if (!spoken?.trim() || items.length === 0) return null;
  const q = normalizeMatchKey(spoken);
  if (!q) return null;

  const qTokens = q.split(' ').filter((t) => t.length >= 2);
  let best: { item: T; score: number } | null = null;

  for (const item of items) {
    const rawNames = [item.name, item.article, item.label, item.title, item.code].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0,
    );

    let itemScore = 0;
    for (const raw of rawNames) {
      const cand = normalizeMatchKey(raw);
      if (!cand) continue;

      if (cand === q) {
        itemScore = Math.max(itemScore, 1.0);
      } else if (cand.includes(q)) {
        itemScore = Math.max(itemScore, 0.88 + (q.length / Math.max(cand.length, 1)) * 0.1);
      } else if (q.includes(cand) && cand.length >= 3) {
        itemScore = Math.max(itemScore, 0.82 + (cand.length / Math.max(q.length, 1)) * 0.1);
      } else {
        // Match leading criminal code number like "168" in "168-modda"
        const numMatch = q.match(/\b(\d{2,3})\b/);
        const candNum = cand.match(/\b(\d{2,3})\b/);
        if (numMatch && candNum && numMatch[1] === candNum[1]) {
          itemScore = Math.max(itemScore, 0.94);
        } else if (qTokens.length > 0) {
          const cTokens = cand.split(' ');
          const hits = qTokens.filter((qt) =>
            cTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.startsWith(qt))),
          ).length;
          if (hits > 0) {
            itemScore = Math.max(itemScore, (hits / qTokens.length) * 0.78);
          }
        }
      }
    }

    if (itemScore >= 0.65 && (!best || itemScore > best.score)) {
      best = { item, score: itemScore };
    }
  }

  return best?.item ?? null;
}

const UZ_SMALL_NUMS: Record<string, number> = {
  bir: 1,
  ikki: 2,
  uch: 3,
  tort: 4,
  besh: 5,
  olti: 6,
  yetti: 7,
  sakkiz: 8,
  toqqiz: 9,
  on: 10,
  yigirma: 20,
  ottiz: 30,
  qirq: 40,
  ellik: 50,
  oltmish: 60,
  yetmish: 70,
  sakson: 80,
  toqson: 90,
  yuz: 100,
};

/**
 * Parses spoken Uzbek monetary amounts like "5 million so'm", "bir yarim million",
 * "350 ming", "200 dollar", "1500000" into clean numeric string + currency.
 */
export function parseSpokenUzbekAmount(raw: string): {
  amount: string;
  currency: 'UZS' | 'USD' | 'RUB';
} | null {
  const norm = normalizeMatchKey(raw);
  if (!norm) return null;

  let currency: 'UZS' | 'USD' | 'RUB' = 'UZS';
  if (norm.includes('dollar') || norm.includes('usd') || raw.includes('$')) {
    currency = 'USD';
  } else if (norm.includes('rubl') || norm.includes('rub')) {
    currency = 'RUB';
  }

  let multiplier = 1;
  if (norm.includes('milliard') || norm.includes('mlrd')) {
    multiplier = 1_000_000_000;
  } else if (norm.includes('million') || norm.includes('mln')) {
    multiplier = 1_000_000;
  } else if (norm.includes('ming')) {
    multiplier = 1_000;
  }

  // Extract leading digit/decimal value (e.g. "5.5 million" or "350 000")
  const digitMatch = raw.replace(/\s+(?=\d{3}\b)/g, '').match(/(\d+(?:[.,]\d+)?)/);
  let baseNum: number | null = digitMatch ? Number(digitMatch[1].replace(',', '.')) : null;

  if (baseNum === null || !Number.isFinite(baseNum)) {
    // Try spoken Uzbek number words (e.g. "besh million", "bir yarim million")
    let acc = 0;
    let foundWord = false;
    for (const tok of norm.split(' ')) {
      if (tok in UZ_SMALL_NUMS) {
        const val = UZ_SMALL_NUMS[tok];
        if (val === 100 && acc > 0) {
          acc *= 100;
        } else {
          acc += val;
        }
        foundWord = true;
      } else if (tok === 'yarim') {
        acc += 0.5;
        foundWord = true;
      }
    }
    if (foundWord && acc > 0) {
      baseNum = acc;
    }
  } else if (norm.includes('yarim')) {
    baseNum += 0.5;
  }

  if (baseNum === null || !Number.isFinite(baseNum) || baseNum <= 0) {
    return null;
  }

  const total = Math.round(baseNum * multiplier);
  if (total <= 0) return null;
  return { amount: String(total), currency };
}

const UZ_MONTHS: Record<string, number> = {
  yanvar: 1,
  fevral: 2,
  mart: 3,
  aprel: 4,
  may: 5,
  iyun: 6,
  iyul: 7,
  avgust: 8,
  sentyabr: 9,
  sentabr: 9,
  oktyabr: 10,
  oktabr: 10,
  noyabr: 11,
  dekabr: 12,
};

/**
 * Parses spoken Uzbek dates ("bugun", "kecha", "1995-yil 12-mart", "12.05.1995", "2026-05-01")
 * into ISO `YYYY-MM-DD`.
 */
export function parseSpokenUzbekDate(raw: string, now = new Date()): string | null {
  const norm = normalizeMatchKey(raw);
  if (!norm) return null;

  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (norm === 'bugun') return fmt(now);
  if (norm === 'kecha') {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return fmt(d);
  }

  const iso = raw.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  const dmy = raw.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  // Spoken month format: "1995 yil 12 mart" or "12 mart 1995"
  let month: number | null = null;
  for (const [mName, mNum] of Object.entries(UZ_MONTHS)) {
    if (norm.includes(mName)) {
      month = mNum;
      break;
    }
  }
  if (month !== null) {
    const yearMatch = norm.match(/\b(19\d{2}|20\d{2})\b/);
    const dayMatches = norm.match(/\b([1-9]|[12]\d|3[01])\b/g) ?? [];
    const dayStr = dayMatches.find((d) => d !== yearMatch?.[1]);
    if (dayStr) {
      const year = yearMatch ? yearMatch[1] : String(now.getFullYear());
      return `${year}-${String(month).padStart(2, '0')}-${dayStr.padStart(2, '0')}`;
    }
  }

  return null;
}
