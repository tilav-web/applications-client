/**
 * Har qanday sahifani chop etishga tayyorlash (Ctrl+P yoki "Chop etish" tugmasi):
 *
 * 1. Vaqtincha yorug' mavzu — tungi mavzudagi oq matn qog'ozda yo'qolib qolmasin.
 * 2. Gorizontal scroll bo'ladigan keng jadval/bloklar qog'oz kengligiga `zoom` bilan sig'diriladi;
 *    kerak bo'lsa sahifa landscape (A4 yotiq) ga o'tadi.
 * 3. Tepada sahifa nomi va chop etilgan vaqt.
 *
 * Rasmiy hujjat (`.print-document`) chop etilayotganda 2–3 qadam o'tkazib yuboriladi.
 * Hammasi `afterprint` da asl holiga qaytadi.
 */

const MM = 96 / 25.4;
/** A4 tik: 210 mm − 2×12 mm chet */
export const PORTRAIT_WIDTH_PX = Math.floor((210 - 24) * MM);
/** A4 yotiq: 297 mm − 2×12 mm chet */
export const LANDSCAPE_WIDTH_PX = Math.floor((297 - 24) * MM);
/** Shundan kengroq bo'lsa tik sahifada juda mayda chiqadi — yotiqqa o'tiladi */
const LANDSCAPE_THRESHOLD = 1.12;
/** Kartochka ichki chetlari uchun zaxira */
const FIXED_SAFETY_PX = 32;
/** O'lchami JS bilan piksellarda qotiriladigan bloklar — print paytida o'zi qayta o'lchanmaydi */
const FIXED_WIDTH_SELECTOR = '.recharts-wrapper, canvas, [class*="ymaps"][class*="-map"]';

function isWideScroller(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth + 2) return false;
  const ox = getComputedStyle(el).overflowX;
  return ox === 'auto' || ox === 'scroll';
}

/** Ichma-ich scroll bloklardan faqat eng tashqisini qoldirish (zoom ikki marta qo'llanmasin) */
export function outermostOnly(els: HTMLElement[]): HTMLElement[] {
  return els.filter((el) => !els.some((other) => other !== el && other.contains(el)));
}

/** Sig'dirish rejasi: yo'nalish va har blok uchun zoom */
export function planPrintFit(contentWidths: number[]): {
  landscape: boolean;
  zooms: number[];
} {
  const widest = Math.max(0, ...contentWidths);
  const landscape = widest > PORTRAIT_WIDTH_PX * LANDSCAPE_THRESHOLD;
  const target = landscape ? LANDSCAPE_WIDTH_PX : PORTRAIT_WIDTH_PX;
  const zooms = contentWidths.map((w) => (w > target ? Math.max(0.3, target / w) : 1));
  return { landscape, zooms };
}

interface SavedState {
  className: string;
  style: string | null;
  surface: string | undefined;
  zoomed: Array<{ el: HTMLElement; zoom: string }>;
  heading: HTMLElement | null;
}

let saved: SavedState | null = null;

function beforePrint() {
  if (saved) return;
  const root = document.documentElement;
  saved = {
    className: root.className,
    style: root.getAttribute('style'),
    surface: root.dataset.surface,
    zoomed: [],
    heading: null,
  };

  // 1. Yorug' mavzu: inline rang o'zgaruvchilari olib tashlanadi → :root standart (yorug') qiymatlar
  root.classList.remove('dark');
  root.removeAttribute('style');
  root.style.colorScheme = 'light';
  root.dataset.surface = 'contrast';

  if (document.querySelector('body > .print-document')) return;

  const main = document.querySelector<HTMLElement>('main');
  if (!main) return;

  // 2. Keng bloklarni sig'dirish
  const scrollers = outermostOnly(
    Array.from(main.querySelectorAll<HTMLElement>('*')).filter(isWideScroller),
  );
  const { landscape, zooms } = planPrintFit(scrollers.map((el) => el.scrollWidth));
  root.classList.toggle('print-landscape', landscape);
  scrollers.forEach((el, i) => {
    el.setAttribute('data-print-fit', '');
    if (zooms[i] < 1) {
      saved!.zoomed.push({ el, zoom: el.style.zoom });
      el.style.zoom = String(zooms[i]);
    }
  });

  // 2b. Ekrandagi piksel kengligida qotib qoladigan grafik/xarita/canvas (Recharts, Yandex)
  const target = (landscape ? LANDSCAPE_WIDTH_PX : PORTRAIT_WIDTH_PX) - FIXED_SAFETY_PX;
  const fixed = outermostOnly(
    Array.from(main.querySelectorAll<HTMLElement>(FIXED_WIDTH_SELECTOR)).filter(
      (el) => !scrollers.some((s) => s.contains(el)) && el.getBoundingClientRect().width > target,
    ),
  );
  for (const el of fixed) {
    saved.zoomed.push({ el, zoom: el.style.zoom });
    el.style.zoom = String(Math.max(0.3, target / el.getBoundingClientRect().width));
  }

  // 3. Sahifa nomi va vaqti
  const title = document.querySelector('[data-page-title]')?.textContent?.trim();
  const heading = document.createElement('div');
  heading.className = 'print-page-heading';
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  heading.textContent = `${title || document.title} — ${pad(now.getDate())}.${pad(
    now.getMonth() + 1,
  )}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  main.prepend(heading);
  saved.heading = heading;
}

function afterPrint() {
  if (!saved) return;
  const root = document.documentElement;
  root.className = saved.className;
  if (saved.style === null) root.removeAttribute('style');
  else root.setAttribute('style', saved.style);
  if (saved.surface === undefined) delete root.dataset.surface;
  else root.dataset.surface = saved.surface;
  for (const { el, zoom } of saved.zoomed) el.style.zoom = zoom;
  document
    .querySelectorAll('[data-print-fit]')
    .forEach((el) => el.removeAttribute('data-print-fit'));
  saved.heading?.remove();
  saved = null;
}

let installed = false;

export function installPrintSetup(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('beforeprint', beforePrint);
  window.addEventListener('afterprint', afterPrint);
}
