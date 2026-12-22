import { apiClient } from '../axios';

/** Moliyaviy oqimni fayldan (Excel) yuklash — server `financial-flow/import` javob turlari */

export type FlowTargetKind = 'CARD' | 'CASH' | 'PLATFORM' | 'CRYPTO' | 'OTHER';
export type FlowEdgeStatus = 'new' | 'exists' | 'similar' | 'error' | 'excluded';
export type FlowIssueSeverity = 'error' | 'warning' | 'info';
export type FlowEditField =
  | 'fromCard'
  | 'toCard'
  | 'amount'
  | 'at'
  | 'terminal'
  | 'merchantId'
  | 'description'
  | 'provider'
  | 'targetKind'
  | 'targetLabel';

export interface FlowCellRef {
  field: string;
  cell: string;
  raw: string;
  merged?: boolean;
  /** PDF: [sahifa, x, y, kenglik, balandlik] */
  rect?: [number, number, number, number, number];
  /** PDF: OCR ishonchi 0–100 */
  confidence?: number;
}

export interface FlowPdfBlock {
  index: number;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'header' | 'root' | 'transfer';
  depth: number;
  edgeId: string | null;
  card: string | null;
}

export interface FlowPdfSnapshot {
  pages: Array<{ index: number; width: number; height: number }>;
  blocks: FlowPdfBlock[];
}

export interface FlowSourceRef {
  sheet: string;
  row: number;
  cells: FlowCellRef[];
}

export interface FlowIssue {
  id: string;
  severity: FlowIssueSeverity;
  code: string;
  message: string;
  edgeId?: string;
  card?: string;
  cell?: string;
  decision?: { kind: string; options: Array<{ value: string; label: string }> };
}

export interface FlowDuplicateCandidate {
  transferId: string;
  amount: number | null;
  at: string | null;
  sender: string | null;
  receiver: string | null;
  terminal: string | null;
  destinationType: string | null;
  destinationLabel: string | null;
  applicationId: string | null;
  applicationNumber: string | null;
  importBatchId: string | null;
  reason: string;
}

export interface FlowEdgeView {
  id: string;
  depth: number;
  parentId: string | null;
  fromCard: string | null;
  fromCardRaw: string | null;
  targetKind: FlowTargetKind;
  toCard: string | null;
  targetLabel: string | null;
  targetRaw: string | null;
  amount: number | null;
  amountRaw: string | null;
  currency: string;
  at: string | null;
  atRaw: string | null;
  atPrecision: 'second' | 'minute' | null;
  terminal: string | null;
  merchantId: string | null;
  description: string | null;
  provider: string | null;
  providerGuessed: boolean;
  note: string | null;
  occurrences: number;
  duplicateRows: number[];
  sourceRef: FlowSourceRef;
  excluded: boolean;
  edited: Partial<Record<FlowEditField, string | null>>;
  rootCard: string | null;
  status: FlowEdgeStatus;
  match: {
    status: 'new' | 'exact' | 'similar';
    exact: FlowDuplicateCandidate | null;
    similar: FlowDuplicateCandidate[];
  } | null;
  linkTransferId: string | null;
  decision: string | null;
  applicationId: string | null;
  isTransit: boolean;
}

export interface FlowCardMatch {
  card: string;
  exists: boolean;
  cardId: string | null;
  holderName: string | null;
  bankName: string | null;
  citizenId: string | null;
  citizenName: string | null;
  citizenPinfl: string | null;
  transferCount: number;
  applications: Array<{ id: string; number: string | null }>;
  applicationCount: number;
  phones: string[];
}

export interface FlowOwnerDraft {
  card: string;
  fullName: string | null;
  pinfl: string | null;
  phone: string | null;
  bank: string | null;
  sources: FlowSourceRef[];
}

export interface FlowOwnerMatch {
  card: string;
  action: 'keep-db' | 'link-citizen' | 'create-citizen' | 'holder-name-only' | 'conflict' | 'none';
  citizenId: string | null;
  citizenName: string | null;
  message: string | null;
}

export interface FlowRootSuggestion {
  id: string;
  number: string | null;
  date: string | null;
  citizenName: string | null;
  districtId: string | null;
  districtName: string | null;
  matchedBy: 'victim-card' | 'transfer-sender';
}

export interface FlowSheetSnapshot {
  name: string;
  rowCount: number;
  colCount: number;
  cells: Array<[number, number, string]>;
  merges: string[];
  chainRows: [number, number] | null;
}

export interface FlowPreviewResult {
  previewId: string;
  expiresAt: string;
  source: { kind: 'xlsx' | 'pdf'; fileName: string; sha256: string; size: number };
  sheets: FlowSheetSnapshot[];
  pdf: FlowPdfSnapshot | null;
  roots: string[];
  nodes: Array<{ card: string; bank: string | null; isRoot: boolean; note: string | null }>;
  owners: FlowOwnerDraft[];
  registry: Array<{
    index: number | null;
    fromCard: string | null;
    amount: number | null;
    at: string | null;
    bank: string | null;
    sourceRef: FlowSourceRef;
    matchedEdgeId: string | null;
  }>;
  edges: FlowEdgeView[];
  cards: Record<string, FlowCardMatch>;
  banks: Record<
    string,
    { raw: string; bankId: string | null; bankName: string | null; via: 'alias' | 'name' | 'new' }
  >;
  ownerMatches: Record<string, FlowOwnerMatch>;
  terminalsKnown: string[];
  merchantsKnown: string[];
  providersKnown: string[];
  rootSuggestions: Record<string, FlowRootSuggestion[]>;
  rootApplications: Record<string, { id: string; number: string | null; canEdit: boolean } | null>;
  fileImported: {
    batchId: string;
    createdAt: string;
    createdBy: string | null;
    transferCount: number | null;
  } | null;
  issues: FlowIssue[];
  summary: {
    total: number;
    toCreate: number;
    toLink: number;
    similarPending: number;
    withErrors: number;
    excluded: number;
    warnings: number;
    newCards: number;
    existingCards: number;
    newBanks: number;
    newCitizens: number;
    linkedCitizens: number;
    ownerConflicts: number;
    totalAmount: number;
    applications: number;
  };
  blockers: string[];
  canCommit: boolean;
}

export interface FlowImportInput {
  edits?: Array<{ edgeId: string; field: FlowEditField; value: string | null }>;
  excludedEdgeIds?: string[];
  decisions?: Record<string, string>;
  rootAssignments?: Record<string, string | null>;
  criminalCaseId?: string | null;
}

export interface FlowCommitResult {
  batchId: string;
  created: number;
  linked: number;
  excluded: number;
  cardsCreated: number;
  citizensCreated: number;
  applicationIds: string[];
}

export interface FlowImportBatchRow {
  id: string;
  file_name: string;
  source_kind: string;
  mode: string;
  status: 'COMMITTED' | 'ROLLED_BACK';
  stats: Record<string, number> | null;
  created_at: string;
  application_id: string | null;
  application_number: string | null;
  rolled_back_at: string | null;
  created_by_name: string | null;
}

export const flowImportApi = {
  preview: async (file: File, input: FlowImportInput) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('input', JSON.stringify(input));
    const res = await apiClient.post<FlowPreviewResult>('/financial-flow/import/preview', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300_000,
    });
    return res.data;
  },
  /** PDF sahifasi rasmi (PNG) — faqat ko'rib chiqish paytida */
  previewPage: async (previewId: string, page: number) => {
    const res = await apiClient.get<Blob>(
      `/financial-flow/import/preview/${previewId}/pages/${page}`,
      { responseType: 'blob', timeout: 60_000 },
    );
    return res.data;
  },
  revalidate: async (previewId: string, input: FlowImportInput) => {
    const res = await apiClient.post<FlowPreviewResult>('/financial-flow/import/revalidate', {
      previewId,
      ...input,
    });
    return res.data;
  },
  commit: async (previewId: string, input: FlowImportInput) => {
    const res = await apiClient.post<FlowCommitResult>(
      '/financial-flow/import/commit',
      { previewId, ...input },
      { timeout: 180_000 },
    );
    return res.data;
  },
  listBatches: async (params?: { applicationId?: string; limit?: number }) => {
    const res = await apiClient.get<FlowImportBatchRow[]>('/financial-flow/import/batches', {
      params,
    });
    return res.data;
  },
  rollback: async (batchId: string) => {
    const res = await apiClient.delete<{ ok: boolean; applications: number }>(
      `/financial-flow/import/batches/${batchId}`,
    );
    return res.data;
  },
};
