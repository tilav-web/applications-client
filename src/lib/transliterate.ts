/**
 * Frontend client-side qidiruv va filtrlash uchun Krill -> Lotin va apostrof normallashtirish.
 * Backenddagi `uzbek-latin.util.ts` qoidalari bilan 100% mos.
 */

const CYR_SINGLE_MAP: Record<string, string> = {
  А: 'A',
  а: 'a',
  Б: 'B',
  б: 'b',
  В: 'V',
  в: 'v',
  Г: 'G',
  г: 'g',
  Д: 'D',
  д: 'd',
  Ж: 'J',
  ж: 'j',
  З: 'Z',
  з: 'z',
  И: 'I',
  и: 'i',
  Й: 'Y',
  й: 'y',
  К: 'K',
  к: 'k',
  Л: 'L',
  л: 'l',
  М: 'M',
  м: 'm',
  Н: 'N',
  н: 'n',
  О: 'O',
  о: 'o',
  П: 'P',
  п: 'p',
  Р: 'R',
  р: 'r',
  С: 'S',
  с: 's',
  Т: 'T',
  т: 't',
  У: 'U',
  у: 'u',
  Ф: 'F',
  ф: 'f',
  Х: 'X',
  х: 'x',
  Ҳ: 'H',
  ҳ: 'h',
  Қ: 'Q',
  қ: 'q',
  Э: 'E',
  э: 'e',
  Ы: 'I',
  ы: 'i',
};

const CYR_DIGRAPH_MAP: Record<string, string> = {
  Ш: 'Sh',
  ш: 'sh',
  Ч: 'Ch',
  ч: 'ch',
  Щ: 'Sh',
  щ: 'sh',
  Ё: 'Yo',
  ё: 'yo',
  Ю: 'Yu',
  ю: 'yu',
  Я: 'Ya',
  я: 'ya',
  Ц: 'Ts',
  ц: 'ts',
};

const VOWELS = new Set([
  'А',
  'Е',
  'Ё',
  'И',
  'О',
  'У',
  'Э',
  'Ю',
  'Я',
  'Ў',
  'Ы',
  'а',
  'е',
  'ё',
  'и',
  'о',
  'у',
  'э',
  'ю',
  'я',
  'ў',
  'ы',
  'A',
  'E',
  'I',
  'O',
  'U',
  'a',
  'e',
  'i',
  'o',
  'u',
]);

const HARD_OR_SOFT_SIGN = new Set(['Ъ', 'ъ', 'Ь', 'ь']);
const APOSTROPHE_REGEX = /[\u2018\u2019\u02BB\u02BC\u02B9\u0060\u00B4]/g;
const HAS_CYRILLIC_REGEX = /[\u0400-\u04FF]/;
const LETTER_OR_DIGIT_REGEX = /[\p{L}\p{N}]/u;

export function toLatinNormalized(text?: string | null): string {
  if (!text) return '';
  if (!HAS_CYRILLIC_REGEX.test(text)) {
    return text.replace(APOSTROPHE_REGEX, "'");
  }

  const chars = Array.from(text);
  const out: string[] = [];

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const prev = i > 0 ? chars[i - 1] : '';

    if (c === 'Ў') out.push("O'");
    else if (c === 'ў') out.push("o'");
    else if (c === 'Ғ') out.push("G'");
    else if (c === 'ғ') out.push("g'");
    else if (c === 'Ъ' || c === 'ъ') out.push("'");
    else if (c === 'Ь' || c === 'ь') continue;
    else if (c === 'Е' || c === 'е') {
      const isStart = i === 0 || !LETTER_OR_DIGIT_REGEX.test(prev);
      const isAfterVowelOrSign = VOWELS.has(prev) || HARD_OR_SOFT_SIGN.has(prev);
      if (isStart || isAfterVowelOrSign) {
        out.push(c === 'Е' ? 'Ye' : 'ye');
      } else {
        out.push(c === 'Е' ? 'E' : 'e');
      }
    } else if (c in CYR_DIGRAPH_MAP) {
      out.push(CYR_DIGRAPH_MAP[c]);
    } else if (c in CYR_SINGLE_MAP) {
      out.push(CYR_SINGLE_MAP[c]);
    } else {
      out.push(c);
    }
  }

  return out.join('').replace(APOSTROPHE_REGEX, "'");
}

const DUAL_CYR_SINGLE: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ҳ: 'x',
  қ: 'q',
  э: 'e',
  ы: 'i',
};

const HAS_LATIN_REGEX = /[A-Za-z]/;

/**
 * Backend `uz_search_norm(text)` bilan 1:1 mos ikki alifboli (Kirill <-> Lotin)
 * yumshoq o'zbekcha qidiruv normalizatsiyasi:
 * - Apostroflar va `ъ/ь` olib tashlanadi (`Qo'zg'atilgan == Qozgatilgan == Қўзғатилган`)
 * - `sh`/`ch` digraflarini buzmagan holda `h` -> `x` (`Hasanov == Xasanov == Ҳасанов == Хасанов`)
 * - So'z boshidagi `ye` -> `e` (`Ешонқудуқ == Yeshonquduq == Eshonquduq`)
 */
export function normalizeForDualScriptSearch(input?: string | null): string {
  if (!input) return '';
  let s = input
    .toLowerCase()
    .replace(/ш/g, 'sh')
    .replace(/щ/g, 'sh')
    .replace(/ч/g, 'ch')
    .replace(/ё/g, 'yo')
    .replace(/ю/g, 'yu')
    .replace(/я/g, 'ya')
    .replace(/ц/g, 'ts')
    .replace(/ў/g, 'o')
    .replace(/ғ/g, 'g');

  let translated = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    translated += DUAL_CYR_SINGLE[ch] ?? ch;
  }
  s = translated
    .replace(/[ъь'‘’ʻʼ`´]/g, '')
    .replace(/(^|[^a-z])ye/g, '$1e')
    .replace(/sh/g, '\u0001')
    .replace(/ch/g, '\u0002')
    .replace(/h/g, 'x')
    .replaceAll('\u0001', 'sh')
    .replaceAll('\u0002', 'ch');

  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Kiritilgan qidiruv matni va bazadagi yozuv boshqa alifbolarda (Kirill <-> Lotin) bo'lib,
 * yumshoq o'zbekcha normalizatsiya bo'yicha mos kelishini aniqlaydi.
 */
export function isCrossScriptMatch(query?: string | null, candidate?: string | null): boolean {
  if (!query || !candidate) return false;
  const qHasCyr = HAS_CYRILLIC_REGEX.test(query);
  const cHasCyr = HAS_CYRILLIC_REGEX.test(candidate);
  const qHasLat = HAS_LATIN_REGEX.test(query);
  const cHasLat = HAS_LATIN_REGEX.test(candidate);

  const differentScripts = (qHasCyr && !cHasCyr && cHasLat) || (!qHasCyr && qHasLat && cHasCyr);
  if (!differentScripts) return false;

  const qNorm = normalizeForDualScriptSearch(query);
  if (qNorm.length < 2) return false;
  return normalizeForDualScriptSearch(candidate).includes(qNorm);
}

/**
 * Qidiruv matni (krill yoki lotin) berilgan qiymat ichida bor-yo'qligini tekshiradi.
 */
export function matchesLatinSearch(target?: string | null, query?: string | null): boolean {
  const qRaw = (query || '').trim();
  if (!qRaw) return true;
  if (!target) return false;
  const qNorm = normalizeForDualScriptSearch(qRaw);
  if (qNorm && normalizeForDualScriptSearch(target).includes(qNorm)) {
    return true;
  }
  const q = toLatinNormalized(qRaw).toLowerCase();
  return toLatinNormalized(target).toLowerCase().includes(q);
}
