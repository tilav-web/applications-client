interface SuspectNodeLike {
  value?: string;
  note?: string;
  description?: string;
  children?: unknown[];
}

/**
 * Bo'sh qator emasligini (qiymat, izoh yoki eski daraxt tugunlari mavjudligini) tekshirish
 */
export function hasSuspectItemContent(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const node = item as SuspectNodeLike;
  if (typeof node.value === 'string' && node.value.trim().length > 0) return true;
  if (typeof node.note === 'string' && node.note.trim().length > 0) return true;
  if (typeof node.description === 'string' && node.description.trim().length > 0) return true;
  if (Array.isArray(node.children) && node.children.length > 0) return true;
  return false;
}

/**
 * Saqlashdan oldin faqat to'ldirilgan gumonlanuvchi belgilarini qoldirish
 */
export function sanitizeSuspectTree(items: readonly unknown[] | null | undefined): unknown[] {
  if (!Array.isArray(items)) return [];
  return items.filter(hasSuspectItemContent);
}
