const PREFIX = 'svg:';
const MAX_SVG_LENGTH = 50_000;
const SVG_NS = 'http://www.w3.org/2000/svg';

export interface CustomIcon {
  id: string;
  name: string;
  svg: string;
}

export interface CustomIconView {
  /** Bazaga yoziladigan qiymat: `svg:<id>` */
  value: string;
  id: string;
  name: string;
  uri: string;
  /** Bir rangli ikonka matn rangini oladi (lucide kabi), ko'p ranglisi o'z ranglarida chiziladi */
  mono: boolean;
}

export function isCustomIcon(icon: string | null | undefined): icon is string {
  return Boolean(icon?.startsWith(PREFIX));
}

/** SVG faqat rasm sifatida chiziladi — ichidagi skript hech qachon ishga tushmaydi */
export function svgToDataUri(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function isMonochromeSvg(svg: string): boolean {
  // clipPath / mask ichidagi ranglar ekranda ko'rinmaydi (Figma eksportida doim bor)
  const visible = svg.replace(/<(clipPath|mask)\b[\s\S]*?<\/\1>/g, '');
  const colors = new Set<string>();
  for (const m of visible.matchAll(
    /(?:^|[\s;"'{])(?:fill|stroke|stop-color|color)\s*(?:=\s*["']|:)\s*([^"';}]+)/g,
  )) {
    const c = m[1].trim().toLowerCase();
    if (!/^(none|currentcolor|inherit|transparent|url\()/.test(c)) colors.add(c);
  }
  return colors.size <= 1;
}

export function toCustomIconView({ id, name, svg }: CustomIcon): CustomIconView {
  return { value: PREFIX + id, id, name, uri: svgToDataUri(svg), mono: isMonochromeSvg(svg) };
}

/** Joylangan kod / fayl matnini saqlashga tayyorlaydi; yaroqsiz bo'lsa sababini aytadi */
export function prepareSvg(raw: string): { svg: string } | { error: string } {
  const start = raw.search(/<\?xml|<!DOCTYPE|<svg/i);
  if (start < 0) return { error: 'Bu SVG kodi emas — kod <svg …> bilan boshlanishi kerak' };
  let source = raw.slice(start).trim();
  if (/\sxlink:/.test(source) && !source.includes('xmlns:xlink')) {
    source = source.replace(/<svg\b/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  }
  if (!/<svg\b[^>]*\sxmlns\s*=/i.test(source)) {
    source = source.replace(/<svg\b/i, `<svg xmlns="${SVG_NS}"`);
  }

  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) {
    return { error: 'SVG kodi to‘liq emas yoki xato yozilgan' };
  }
  if (!root.getAttribute('viewBox')) {
    const w = parseFloat(root.getAttribute('width') ?? '');
    const h = parseFloat(root.getAttribute('height') ?? '');
    if (!(w > 0 && h > 0)) return { error: 'SVG’da o‘lcham (viewBox) ko‘rsatilmagan' };
    root.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  // O'lchamni sahifadagi joy belgilaydi, nisbatni — viewBox
  root.removeAttribute('width');
  root.removeAttribute('height');

  const svg = new XMLSerializer().serializeToString(root).trim();
  if (svg.length > MAX_SVG_LENGTH) return { error: 'SVG juda katta (ko‘pi bilan 50 KB)' };
  return { svg };
}
