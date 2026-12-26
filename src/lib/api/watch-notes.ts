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

export interface WatchNoteDetail extends WatchNoteHead {
  items: WatchNoteItem[];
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
  remove: async (id: string) => {
    await apiClient.delete(`/watch-notes/${id}`);
  },
};
