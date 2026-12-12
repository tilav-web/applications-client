import type { EntityChangeAction } from '@/lib/api';

export const CHANGE_ACTION_LABELS: Record<EntityChangeAction, string> = {
  CREATE: 'Yaratildi',
  UPDATE: 'Tahrirlandi',
  DELETE: 'O‘chirildi',
  SOFT_DELETE: 'Arxivlandi',
  RESTORE: 'Tiklandi',
};

export const CHANGE_SOURCE_LABELS: Record<string, string> = {
  HTTP: 'Foydalanuvchi',
  IMPORT: 'Excel import',
  JOB: 'Fon ish',
  SCRIPT: 'Skript',
  SYSTEM: 'Tizim',
};

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  application: 'Ariza',
  citizen: 'Fuqaro',
  criminal_case: 'Jinoyat ishi',
  detected_crime: 'Aniqlangan jinoyat',
  card: 'Plastik karta',
  transfer: 'O‘tkazma',
  application_damage: 'Zarar',
  user: 'Hodim',
  auth: 'Hisob (login/rol)',
  application_status: 'Ariza statusi',
  import_job: 'Excel import',
  notification: 'Bildirishnoma',
  extension: 'Kengaytma',
  analytical_report: 'Analitik hisobot',
  reference: 'Ma’lumotnoma (eski)',
  district: 'Tuman',
  region: 'Viloyat',
  neighborhood: 'Mahalla',
  crime: 'Jinoyat moddasi',
  crime_method: 'Jinoyat usuli',
  bank: 'Bank',
  payment_provider: 'To‘lov provayderi',
  awareness_status: 'Xabardorlik statusi',
  rejection_reason: 'Rad etish sababi',
  application_source: 'Ariza manbasi',
  occupation_category: 'Kasb toifasi',
  occupation: 'Kasb',
  workplace: 'Ish joyi',
  external_system: 'Tashqi tizim',
  transfer_channel: 'O‘tkazma kanali',
  merchant: 'Savdo nuqtasi',
  payment_terminal: 'To‘lov terminali',
  detected_crime_status: 'Aniqlangan jinoyat statusi',
  detection_source: 'Aniqlash manbasi',
  investigating_organ: 'Tergov organi',
  investigator: 'Tergovchi',
  document_template: 'Hujjat shabloni',
};

const FIELD_LABELS: Record<string, string> = {
  status_id: 'Status',
  status: 'Status (kod)',
  application_number: 'Ariza raqami',
  case_number: 'Ish raqami',
  full_name: 'F.I.SH.',
  phone_number: 'Telefon',
  passport: 'Pasport',
  pinfl: 'JSHSHIR',
  card_number: 'Karta raqami',
  district_id: 'Tuman',
  neighborhood_id: 'Mahalla',
  crime_id: 'Modda',
  crime_method_id: 'Usul',
  criminal_case_id: 'Jinoyat ishi',
  citizen_id: 'Fuqaro',
  is_deleted: 'O‘chirilgan',
  deleted_at: 'O‘chirilgan vaqt',
  decision_number: 'Qaror raqami',
  decision_date: 'Qaror sanasi',
  deadline_at: 'Muddat',
  is_solved: 'Ochilgan',
  amount: 'Summa',
  fabula: 'Fabula',
  role: 'Rol',
  username: 'Login',
  password: 'Parol',
  name: 'Nomi',
};

export function changeFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

export function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ha' : 'Yo‘q';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return '[obyekt]';
  }
}
