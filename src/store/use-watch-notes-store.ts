import { create } from 'zustand';

export type WatchNotesView =
  | { mode: 'list' }
  | { mode: 'view'; id: string }
  | { mode: 'edit'; id: string | null; value: string };

interface WatchNotesState {
  /** null — panel yopiq (va umuman yuklanmagan) */
  view: WatchNotesView | null;
  open: (view: WatchNotesView) => void;
  close: () => void;
}

export const useWatchNotesStore = create<WatchNotesState>((set) => ({
  view: null,
  open: (view) => set({ view }),
  close: () => set({ view: null }),
}));

/** Server ham shu rollarni tekshiradi: tuman hodimlari eslatmalarni ko'rmaydi */
const WATCH_NOTE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'BOSS', 'STAFF', 'INSPECTOR'];

export function canUseWatchNotes(role: string | null | undefined): boolean {
  return WATCH_NOTE_ROLES.includes(role ?? '');
}

/** Tuman hodimlari faqat o'z yozuvidagi moslikni ko'radi (eslatmalarning o'zini emas) */
export function canSeeRecordMatches(role: string | null | undefined): boolean {
  return canUseWatchNotes(role) || role === 'DISTRICT_OFFICER' || role === 'OPERATOR';
}
