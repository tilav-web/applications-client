import type { UploadedFile } from '@/lib/api';
import type {
  ApplicationRepeatType,
  ApplicationStatus,
  DamageStatus,
  Workplace,
} from '@/types/models';

import type {
  AppCustomFieldState,
  FinancialTransferEntry,
  NonCardDamageEntry,
} from './application-form.types';

export interface ApplicationCreateDraft {
  v: 1;
  savedAt: string;
  applicationNumber: string;
  description: string;
  officerNotes: string;
  suspectTree: unknown[];
  status: ApplicationStatus;
  statusId: string | null;
  sourceId: string | null;
  awarenessStatusId?: string | null;
  awarenessNote?: string;
  externalSystemIds?: string[];
  date: string;
  repeatType: ApplicationRepeatType;
  parentApplicationId: string | null;
  repeatReason: string;
  isReviewTerminated: boolean;
  terminationNote: string;
  selectedCitizenId: string | null;
  citizenForm: {
    full_name?: string;
    first_name?: string;
    last_name?: string;
    middle_name?: string;
    passport: string;
    phone_number: string;
    pinfl: string;
    address: string;
    birth_date: string;
    gender: 'male' | 'female' | '';
  };
  occupationCategoryId: string | null;
  occupationId: string | null;
  selectedWorkplace: Workplace | null;
  workPosition: string;
  citizenDistrictId: string | null;
  citizenMahallaId: string | null;
  selectedDistrictId: string | null;
  districtForm: { name: string };
  selectedCrimeId: string | null;
  selectedCrimeMethodId: string | null;
  crimeForm: { article: string };
  methodFieldValues: Record<string, string>;
  rejectionReasonId: string | null;
  slaDays: string;
  decisionNumber: string;
  decisionDate: string;
  decisionNote: string;
  hasFinancialLoss: boolean;
  financialTransfers: FinancialTransferEntry[];
  hasNonCardDamage?: boolean;
  nonCardDamages?: NonCardDamageEntry[];
  damageStatus?: DamageStatus | null;
  evidenceFiles: UploadedFile[];
  customFields: AppCustomFieldState[];
}

const DRAFT_KEY_PREFIX = 'uvd_application_create_draft_v1_';

function getDraftKey(userId?: string | null): string {
  return `${DRAFT_KEY_PREFIX}${userId || 'default'}`;
}

export function loadApplicationDraft(userId?: string | null): ApplicationCreateDraft | null {
  try {
    const key = getDraftKey(userId);
    // Xavfsizlik: qoralama PII ma'lumotlari faqat sessionStorage da saqlanadi
    const raw = window.sessionStorage.getItem(key);
    if (!raw) {
      // Eski versiyadan qolgan localStorage qoralamasini tozalab tashlaymiz
      window.localStorage.removeItem(key);
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<ApplicationCreateDraft>;
    if (!parsed || parsed.v !== 1) return null;
    return parsed as ApplicationCreateDraft;
  } catch {
    return null;
  }
}

export function saveApplicationDraft(
  userId: string | null | undefined,
  draft: ApplicationCreateDraft,
): void {
  try {
    const key = getDraftKey(userId);
    window.sessionStorage.setItem(key, JSON.stringify(draft));
    window.localStorage.removeItem(key);
  } catch {
    // sessionStorage cheklangan yoki to'lgan bo'lsa xatolik chiqarmaymiz
  }
}

export function clearApplicationDraft(userId?: string | null): void {
  try {
    const key = getDraftKey(userId);
    window.sessionStorage.removeItem(key);
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function clearAllApplicationDrafts(): void {
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k.startsWith(DRAFT_KEY_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        storage.removeItem(k);
      }
    } catch {
      // ignore storage errors
    }
  }
}
