import { create } from 'zustand';

interface WatchNotesState {
  /** Yon panelda tez ko'rish uchun ochilgan eslatma; null — panel yopiq (va umuman yuklanmagan) */
  noteId: string | null;
  open: (noteId: string) => void;
  close: () => void;
}

export const useWatchNotesStore = create<WatchNotesState>((set) => ({
  noteId: null,
  open: (noteId) => set({ noteId }),
  close: () => set({ noteId: null }),
}));

/** Server ham shu rollarni tekshiradi: tuman hodimlari eslatmalarni ko'rmaydi */
export const WATCH_NOTE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'BOSS', 'STAFF', 'INSPECTOR'];

export function canUseWatchNotes(role: string | null | undefined): boolean {
  return WATCH_NOTE_ROLES.includes(role ?? '');
}

/** Tuman hodimlari faqat o'z yozuvidagi moslikni ko'radi (eslatmalarning o'zini emas) */
export function canSeeRecordMatches(role: string | null | undefined): boolean {
  return canUseWatchNotes(role) || role === 'DISTRICT_OFFICER' || role === 'OPERATOR';
}
