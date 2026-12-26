/**
 * JK moddasini jadval uchun qisqartiradi: "168-modda 3-қисми в-b." → `168-m. 3-q. "в"`.
 * To'liq yozuv `full` da qaytadi (hover/title uchun).
 */
export interface CrimeArticleParts {
  article?: string | null;
  part?: string | null;
  band?: string | null;
  /** JK 25-moddasi (suiqasd) belgisi. */
  isAttempt?: boolean;
}

function shortArticle(article: string): string {
  const m = /^\s*([\d^¹²³⁴⁵⁶⁷⁸⁹]+(?:\/\d+)?)/.exec(article);
  return m ? `${m[1]}-m.` : article.trim();
}

function shortPart(part: string): string {
  const m = /(\d+)/.exec(part);
  return m ? `${m[1]}-q.` : part.trim();
}

function cleanBand(band: string): string {
  return band
    .trim()
    .replace(/["'«»“”]/g, '')
    .replace(/[-\s]*(band[a-zа-я]*|b\.?|б\.?)$/i, '')
    .trim();
}

export function formatCrimeArticle({ article, part, band, isAttempt }: CrimeArticleParts): {
  short: string;
  full: string;
} {
  const art = article?.trim() || '';
  const prt = part?.trim() || '';
  const bnd = band?.trim() ? cleanBand(band) : '';
  if (!art && !prt && !bnd) return { short: '', full: '' };

  const full = [
    isAttempt ? 'JK 25-m.,' : null,
    art || null,
    prt || null,
    bnd ? `${bnd}-band` : null,
  ]
    .filter(Boolean)
    .join(' ');
  const short = [
    isAttempt ? '25-m.,' : null,
    art ? shortArticle(art) : null,
    prt ? shortPart(prt) : null,
    bnd ? `"${bnd}"` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return { short, full };
}
