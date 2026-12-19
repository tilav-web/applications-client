/**
 * Rang matematikasi: sRGB HEX ↔ OKLCH, WCAG nisbiy yorqinlik va kontrast.
 * Mavzu generatori (`build-theme.ts`) shu funksiyalar orqali har bir matn/fon
 * juftligini o'qiladigan qilib kafolatlaydi.
 */

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function normalizeHex(v: unknown): string | null {
  return typeof v === 'string' && HEX_RE.test(v.trim()) ? v.trim().toUpperCase() : null;
}

/** sRGB HEX → OKLCH */
export function hexToOklch(hex: string): Oklch {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((n >> 16) & 255);
  const g = lin((n >> 8) & 255);
  const b = lin(n & 255);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const c = Math.sqrt(A * A + B * B);
  const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

/** OKLCH → chiziqli sRGB (gamutdan tashqari qiymatlar [0,1] ga qisiladi). */
function oklchToLinearRgb({ l, c, h }: Oklch): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return [
    clamp(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    clamp(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    clamp(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}

/** WCAG nisbiy yorqinlik (0 — qora, 1 — oq). */
export function luminance(color: Oklch): number {
  const [r, g, b] = oklchToLinearRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG kontrast nisbati (1 … 21). */
export function contrastRatio(a: Oklch, b: Oklch): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * `fg` yorug'ligini barcha `bgs` fonlarida kamida `min` kontrast bo'lguncha suradi.
 * Yo'nalish — fon to'q bo'lsa ochroqqa, och bo'lsa to'qroqqa.
 */
export function ensureContrast(fg: Oklch, bgs: readonly Oklch[], min: number): Oklch {
  const worst = (c: Oklch) => Math.min(...bgs.map((bg) => contrastRatio(c, bg)));
  if (worst(fg) >= min) return fg;
  const avgLum = bgs.reduce((s, bg) => s + luminance(bg), 0) / bgs.length;
  // Oq va qora matnning qaysi biri yaxshiroq kontrast berishiga qarab yo'nalish
  const up = (1 + 0.05) / (avgLum + 0.05) >= (avgLum + 0.05) / 0.05;
  let cur = fg;
  for (let i = 0; i < 100; i++) {
    const l = cur.l + (up ? 0.01 : -0.01);
    if (l < 0 || l > 1) break;
    cur = { ...cur, l };
    if (worst(cur) >= min) return cur;
  }
  return cur;
}

/** Rang ustidagi matn: oq yoki to'q — qaysi biri yaxshiroq o'qilsa. */
export function readableOn(bg: Oklch, darkHue = bg.h): Oklch {
  const white: Oklch = { l: 0.99, c: 0, h: 0 };
  const dark: Oklch = { l: 0.18, c: 0.03, h: darkHue };
  return contrastRatio(white, bg) >= contrastRatio(dark, bg) ? white : dark;
}

export function toCss({ l, c, h }: Oklch): string {
  const L = Math.min(1, Math.max(0, l));
  return `oklch(${L.toFixed(3)} ${Math.max(0, c).toFixed(3)} ${Math.round(h * 100) / 100})`;
}
