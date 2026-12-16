import type { AnalystCardEntry } from '@/store/use-agent-hud-store';

/** Longest answer read aloud; anything longer is summarised and shown on screen. */
const MAX_SPOKEN_CHARS = 200;
const SHOWN_ON_SCREEN = 'Batafsil natijani ekranga chiqardim.';
const ONLY_ON_SCREEN = 'Natijani ekranga chiqardim.';

/**
 * Expands written abbreviations so they are spoken as words and do not break sentences:
 * "Qarshi sh." → "Qarshi shahri", "Koson t." → "Koson tumani", "J/I" → "jinoyat ishi".
 */
export function expandSpokenAbbreviations(text: string): string {
  return text
    .replace(/(\p{Lu}[\p{L}'‘’ʻ]*) sh\.(?=\s|$|[,;:])/gu, '$1 shahri')
    .replace(/(\p{Lu}[\p{L}'‘’ʻ]*) t\.(?=\s|$|[,;:])/gu, '$1 tumani')
    .replace(/\bJ\/I\b/g, 'jinoyat ishi');
}

function splitSentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? []).map((s) => s.trim()).filter(Boolean);
}

function ensureStop(text: string): string {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * Builds the short reply the agent says aloud after a voice command: the leading sentences of
 * the fact summary (as many as fit), plus "Batafsil natijani ekranga chiqardim" when the screen
 * shows more than was spoken. Large tabular answers are never read out in full.
 */
export function buildSpokenAnswer(
  entry: Pick<AnalystCardEntry, 'mode' | 'summary' | 'highlights' | 'kpis' | 'error' | 'topic'>,
): string {
  if (entry.mode === 'error') {
    const reason = splitSentences(entry.error ?? '')[0];
    return reason
      ? `Kechirasiz, ${ensureStop(reason.charAt(0).toLowerCase() + reason.slice(1))}`
      : 'Kechirasiz, natijani olib bo‘lmadi.';
  }

  const sentences = splitSentences(expandSpokenAbbreviations(entry.summary ?? ''));
  if (sentences.length === 0) {
    return ONLY_ON_SCREEN;
  }

  const spoken: string[] = [];
  let length = 0;
  for (const sentence of sentences) {
    if (spoken.length > 0 && length + sentence.length + 1 > MAX_SPOKEN_CHARS) break;
    spoken.push(sentence);
    length += sentence.length + 1;
  }

  const hasMoreOnScreen =
    spoken.length < sentences.length ||
    (entry.highlights?.length ?? 0) > 0 ||
    (entry.kpis?.length ?? 0) > 2;

  const text = spoken.map(ensureStop).join(' ');
  return hasMoreOnScreen ? `${text} ${SHOWN_ON_SCREEN}` : text;
}
