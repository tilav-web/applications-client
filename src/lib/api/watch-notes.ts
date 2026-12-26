import { apiClient } from '../axios';

export type WatchRole = 'SUSPICIOUS' | 'SUSPECT' | 'FRAUDSTER' | 'VICTIM';
export type WatchRelation = 'LINK' | 'TRANSFER_OUT' | 'TRANSFER_IN';

export interface WatchNoteItem {
  id: string;
  parent_id: string | null;
  type: string;
  value: string;
  role: WatchRole | null;
  relation: WatchRelation;
  amount: number | null;
  currency: string | null;
  /** YYYY-MM-DD */
  transferred_on: string | null;
}

interface WatchNoteHead {
  id: string;
  reason: string;
  region_id: string | null;
  region_name: string | null;
  case_number: string | null;
  created_at: string;
  author_name: string | null;
  can_edit: boolean;
}

export interface WatchNoteSummary extends WatchNoteHead {
  items_count: number;
  root: WatchNoteItem | null;
  /** Qidiruv asosiy izda emas, ulangan izda topilgan bo'lsa */
  matched: WatchNoteItem | null;
}

export type WatchRecordKind = 'APPLICATION' | 'CRIMINAL_CASE' | 'DETECTED_CRIME';
export type WatchMatchStatus = 'NEW' | 'CONFIRMED' | 'REJECTED';

/** Eslatmadagi iz uchragan yozuvimiz */
export interface WatchNoteMatch {
  id: string;
  status: WatchMatchStatus;
  record_kind: WatchRecordKind;
  record_id: string;
  number: string | null;
  link_url: string;
  type: string;
  value: string;
  created_at: string;
}

export interface WatchNoteDetail extends WatchNoteHead {
  items: WatchNoteItem[];
  matches: WatchNoteMatch[];
  matches_total: number;
}

type MatchHead = Pick<WatchNoteHead, 'reason' | 'region_name' | 'author_name' | 'created_at'> & {
  note_id: string;
};
type MatchedTrace = Pick<WatchNoteItem, 'type' | 'value' | 'role'>;

/** Formada yozilgan qiymat topilgan eslatma */
export type WatchHit = MatchHead & MatchedTrace;

/** Yozuv sahifasidagi javob berilmagan moslik */
export interface RecordWatchMatch extends MatchHead {
  match_ids: string[];
  traces: MatchedTrace[];
}

export interface SaveWatchNoteItem {
  key: string;
  parent_key?: string;
  type: string;
  value: string;
  role?: WatchRole;
  relation?: WatchRelation;
  amount?: number;
  currency?: string;
  transferred_on?: string;
}

export interface SaveWatchNotePayload {
  reason: string;
  region_id: string | null;
  case_number: string | null;
  items: SaveWatchNoteItem[];
}

export interface WatchNoteListResponse {
  items: WatchNoteSummary[];
  meta: { total: number; page: number; totalPages: number; hasNextPage: boolean };
}

export const watchNotesApi = {
  list: async (params: { search?: string; mine?: true; page?: number; limit?: number }) =>
    (await apiClient.get<WatchNoteListResponse>('/watch-notes', { params })).data,
  getOne: async (id: string) => (await apiClient.get<WatchNoteDetail>(`/watch-notes/${id}`)).data,
  save: async (id: string | null, data: SaveWatchNotePayload) =>
    id
      ? (await apiClient.put<WatchNoteDetail>(`/watch-notes/${id}`, data)).data
      : (await apiClient.post<WatchNoteDetail>('/watch-notes', data)).data,
  check: async (type: string, value: string) =>
    (await apiClient.get<WatchHit[]>('/watch-notes/check', { params: { type, value } })).data,
  forRecord: async (kind: WatchRecordKind, recordId: string) =>
    (
      await apiClient.get<RecordWatchMatch[]>('/watch-notes/matches', {
        params: { kind, record_id: recordId },
      })
    ).data,
  decide: async (noteId: string, ids: string[], status: WatchMatchStatus) => {
    await apiClient.patch(`/watch-notes/${noteId}/matches`, { ids, status });
  },
  remove: async (id: string) => {
    await apiClient.delete(`/watch-notes/${id}`);
  },
};
