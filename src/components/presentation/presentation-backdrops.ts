/**
 * Taqdimot xaritasi atrofidagi harakatlanuvchi fonlar. `id` — sahna3d.js shader'idagi `bgAny`
 * tartib raqami, `key` esa brauzerda saqlanadi (o'zgartirilsa, saqlangan tanlov yo'qoladi).
 */
export const BACKDROPS = [
  { id: 0, key: 'grid', label: 'Raqamli to‘r' },
  { id: 1, key: 'hex', label: 'Himoya qalqoni' },
  { id: 2, key: 'code', label: 'Kod oqimi' },
  { id: 3, key: 'chip', label: 'Mikrosxema' },
  { id: 4, key: 'radar', label: 'Radar' },
  { id: 5, key: 'dots', label: 'Nuqtali to‘lqin' },
  { id: 6, key: 'flow', label: 'Neon oqim' },
] as const;

export type BackdropKey = (typeof BACKDROPS)[number]['key'];

export const DEFAULT_BACKDROP: BackdropKey = 'grid';

export function parseBackdrop(value: unknown): BackdropKey {
  return BACKDROPS.find((b) => b.key === value)?.key ?? DEFAULT_BACKDROP;
}

export function backdropId(key: BackdropKey): number {
  return BACKDROPS.find((b) => b.key === key)?.id ?? 0;
}

export function nextBackdrop(key: BackdropKey): BackdropKey {
  const i = BACKDROPS.findIndex((b) => b.key === key);
  return BACKDROPS[(i + 1) % BACKDROPS.length].key;
}
