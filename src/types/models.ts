export type ApplicationStatus = 'YANGI' | 'JARAYONDA' | 'HAL_QILINDI' | 'RAD_ETILDI' | string;

export type ApplicationStatusCategory = 'OPEN' | 'IN_PROGRESS' | 'EXTENDED' | 'PAUSED' | 'CLOSED';

export interface ApplicationStatusItem {
  id: string;
  name: string;
  code?: string | null;
  color?: string | null;
  description?: string | null;
  category?: ApplicationStatusCategory;
  tracks_sla?: boolean;
  default_sla_days?: number | null;
  legal_article?: string | null;
  requires_decision?: boolean;
  requires_rejection_reason?: boolean;
  is_default?: boolean;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ApplicationStatusHistoryItem {
  id: string;
  application_id: string;
  action: 'CREATED' | 'STATUS_CHANGED' | 'DEADLINE_EXTENDED' | 'DEADLINE_CHANGED' | 'CLOSED';
  from_status_id?: string | null;
  from_status_name?: string | null;
  to_status_id?: string | null;
  to_status_name?: string | null;
  old_deadline_at?: string | null;
  new_deadline_at?: string | null;
  prosecutor_approval_number?: string | null;
  prosecutor_approval_date?: string | null;
  decision_number?: string | null;
  decision_date?: string | null;
  note?: string | null;
  changed_by_id?: string | null;
  changed_by?: {
    id: string;
    first_name?: string | null;
    last_name?: string | null;
  } | null;
  created_at: string;
}

export interface SlaUrgentItem {
  id: string;
  application_number: string | null;
  deadline_at: string;
  sla_days: number | null;
  extended_until: string | null;
  district_name: string | null;
  citizen_name: string | null;
  status_name: string | null;
  status_color: string | null;
  hours_remaining: number;
}

export interface SlaOverviewResponse {
  totalActive: number;
  overdueCount: number;
  due24hCount: number;
  due72hCount: number;
  extendedCount: number;
  onTrackCount: number;
  urgentItems: SlaUrgentItem[];
}

export type CrimeGravity = 'UNCHA_OGIR_BOLMAGAN' | 'ORTA_OGIR' | 'OGIR' | 'JUDA_OGIR';

export type TransferStatus = 'KUTILMOQDA' | 'MUVAFFAQIYATLI' | 'BEKOR_QILINDI';

export type CustomFieldType =
  | 'TEXT'
  | 'STRING'
  | 'NUMBER'
  | 'BOOLEAN'
  | 'DATE'
  | 'IMAGES'
  | 'FILES'
  | 'SELECT'
  | 'CITIZEN'
  | 'DISTRICT'
  | 'CRIME'
  | 'CARD'
  | 'TRANSFER';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface Bank {
  id: string;
  name: string | null;
  code: string | null;
  mfo: string | null;
  is_active: boolean | null;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentProvider {
  id: string;
  name: string | null;
  code: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Region {
  id: string;
  name: string;
  code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface District {
  id: string;
  name: string | null;
  code?: string | null;
  region_id?: string | null;
  region?: Region | null;
  latitude?: number | null;
  longitude?: number | null;
  population?: number | null;
  neighborhoods?: Neighborhood[];
  created_at?: string;
  updated_at?: string;
}

export interface Neighborhood {
  id: string;
  name: string | null;
  district_id: string;
  district?: District | null;
  sector?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string;
  updated_at?: string;
}

export type CrimeScope = 'APPLICATION' | 'CRIMINAL_CODE';

export interface Crime {
  id: string;
  article: string | null;
  title: string | null;
  category: string | null;
  gravity: CrimeGravity | null;
  description: string | null;
  sort_order?: number;
  scope?: CrimeScope;
  created_at?: string;
  updated_at?: string;
}

export type CrimeMethodFieldType =
  'STRING' | 'NUMBER' | 'URL' | 'DATE' | 'PHONE' | 'TEXT' | 'SELECT';

export interface CrimeMethodField {
  id?: string;
  key?: string;
  label: string;
  field_type: CrimeMethodFieldType;
  options?: string[] | null;
  placeholder?: string | null;
  is_required?: boolean;
  show_in_excel?: boolean;
  excel_header?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface CrimeMethod {
  id: string;
  name: string;
  group_name: string;
  code?: string | null;
  description?: string | null;
  sort_order?: number;
  is_active?: boolean;
  crimes?: Crime[];
  /** Server hisoblagan xarita toifalari (statistikadagi hisoblagichlar bilan bir xil qoida) */
  crime_categories?: Array<'fraud' | 'theft' | 'other'>;
  fields?: CrimeMethodField[];
  created_at?: string;
  updated_at?: string;
}

export interface OccupationCategory {
  id: string;
  name: string;
  code?: string | null;
  /** Lucide ikonka nomi (masalan, "Landmark") yoki yuklangan SVG (`svg:<id>`) */
  icon?: string | null;
  sort_order?: number;
  is_active?: boolean;
  occupations?: Occupation[];
  created_at?: string;
  updated_at?: string;
}

export interface Occupation {
  id: string;
  category_id: string;
  name: string;
  code?: string | null;
  /** Lucide ikonka nomi; null — toifa ikonkasi ishlatiladi */
  icon?: string | null;
  sort_order?: number;
  is_active?: boolean;
  category?: OccupationCategory | null;
  created_at?: string;
  updated_at?: string;
}

export interface Workplace {
  id: string;
  name: string;
  district_id?: string | null;
  district?: District | null;
  neighborhood_id?: string | null;
  neighborhood?: Neighborhood | null;
  occupation_category_id?: string | null;
  occupation_category?: OccupationCategory | null;
  occupations?: Occupation[];
  address?: string | null;
  inn?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DetectionSource {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export type DetectedCrimeQualification = 'PRE_INVESTIGATION' | 'CRIMINAL' | 'ADMINISTRATIVE';

export type SuspectCrimeRole =
  'TASHKILOTCHI' | 'ADMIN' | 'IJROCHI' | 'VOSITACHI' | 'KARTA_EGASI' | 'BOSHQA';

export type DetentionStatus = 'USHLANGAN' | 'QIDIRUVDA' | 'TILXATDA' | 'OZODLIKDA' | 'ANIQLANMOQDA';

export type EvidenceType =
  | 'PHONE'
  | 'LAPTOP_PC'
  | 'SIM_CARD'
  | 'STORAGE_MEDIA'
  | 'CRYPTO_WALLET'
  | 'BANK_CARD'
  | 'SCREENSHOT_VIDEO'
  | 'DOCUMENT'
  | 'CASH'
  | 'OTHER';

export interface DetectedCrimeSuspect {
  id?: string;
  detected_crime_id?: string;
  citizen_id: string;
  citizen?: Citizen | null;
  role_in_crime: SuspectCrimeRole;
  detention_status: DetentionStatus;
  is_repeat_offender?: boolean;
  notes?: string | null;
}

export interface DetectedCrimeEvidence {
  id?: string;
  detected_crime_id?: string;
  evidence_type: EvidenceType;
  title: string;
  identifier_value?: string | null;
  seized_at?: string | null;
  seized_from_citizen_id?: string | null;
  seized_from_citizen?: Citizen | null;
  file_key?: string | null;
  file_name?: string | null;
  notes?: string | null;
}

export interface DetectedCrimeStatusItem {
  id: string;
  name: string;
  code: string;
  color: string;
  is_default: boolean;
  is_final: boolean;
  sort_order: number;
  is_active: boolean;
}

export type DetectedCrimeMeasureType =
  | 'CARD_BLOCKED'
  | 'CHANNEL_BLOCKED'
  | 'DEVICE_SEIZED'
  | 'EXPERTISE_ORDERED'
  | 'SUSPECT_DETAINED'
  | 'SENT_TO_INVESTIGATION'
  | 'SENT_TO_COURT'
  | 'DAMAGE_RECOVERED'
  | 'TRANSFERRED_AGENCY'
  | 'OTHER';

export interface DetectedCrimeMeasure {
  id: string;
  measure_type: DetectedCrimeMeasureType;
  title: string;
  date?: string | null;
  reference_number?: string | null;
  notes?: string | null;
}

export interface InvestigatingOrgan {
  id: string;
  name: string;
  short_name?: string | null;
  district_id?: string | null;
  district?: District | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Investigator {
  id: string;
  full_name: string;
  position?: string | null;
  rank?: string | null;
  phone_number?: string | null;
  investigating_organ_id?: string | null;
  investigating_organ?: InvestigatingOrgan | null;
  district_id?: string | null;
  district?: District | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface PreviousDecisionNumberEntry {
  number: string;
  replaced_by: string;
  replaced_at: string;
}

export interface DetectedCrimeStatFlags {
  in_mahalla?: boolean;
  public_place?: boolean;
  special?: boolean;
  nat_guard_type?: string | null;
  nat_guard_name?: string | null;
  special_object_jiem?: string | null;
  iib_flag?: boolean;
  is_cyber?: boolean;
  market_area?: string | null;
  iio_flag?: boolean;
  rejected_organ?: string | null;
}

export type DetectedCrimeImportAction = 'NEW' | 'UPDATE_JI' | 'UPDATE_META' | 'UNCHANGED' | 'ERROR';

export interface DetectedCrimeImportOrphanError {
  sheet: string;
  rowNumber: number;
  crimeRef: string | null;
  message: string;
}

export interface DetectedCrimeImportPreviewRow {
  rowNumber: number;
  linkCode?: string | null;
  externalStatId: string | null;
  jiNumber: string | null;
  oldJiNumber: string | null;
  matchedCaseNumber: string | null;
  matchedId: string | null;
  matchReason: string | null;
  articleLabel: string | null;
  districtName: string | null;
  neighborhoodName: string | null;
  sector: number | null;
  committedAt: string | null;
  initiatedAt: string | null;
  organName: string | null;
  investigatorName: string | null;
  cardStatus: string | null;
  isSolved: boolean | null;
  suspectsCount?: number;
  cluesCount?: number;
  measuresCount?: number;
  evidencesCount?: number;
  action: DetectedCrimeImportAction;
  changes: string[];
  errors: string[];
  warnings?: string[];
}

export interface DetectedCrimeImportPreviewResponse {
  totalRows: number;
  newCount: number;
  updateJiCount: number;
  updateMetaCount: number;
  unchangedCount: number;
  errorCount: number;
  warningCount?: number;
  orphanErrorsCount?: number;
  detectedHeaderRow: number;
  rows: DetectedCrimeImportPreviewRow[];
  orphanErrors?: DetectedCrimeImportOrphanError[];
}

export interface DetectedCrimeImportCommitResponse {
  totalRows: number;
  createdCount: number;
  updatedJiCount: number;
  updatedMetaCount: number;
  unchangedCount: number;
  failedCount: number;
  linkedSuspectsCount?: number;
  linkedCluesCount?: number;
  linkedMeasuresCount?: number;
  linkedEvidencesCount?: number;
  jiUpdates: Array<{
    id: string;
    case_number: string | null;
    old_ji_number: string | null;
    new_ji_number: string;
    match_reason: string | null;
  }>;
  errors: Array<{
    rowNumber: number;
    jiNumber: string | null;
    messages: string[];
  }>;
}

export interface DetectedCrime {
  id: string;
  case_number: string | null;
  external_stat_id?: string | null;
  account_type?: string | null;
  title: string;
  description?: string | null;
  report_number?: string | null;
  report_date?: string | null;
  kusp_number?: string | null;
  detected_at: string;
  committed_at?: string | null;
  committed_time_note?: string | null;
  registered_at?: string | null;
  qualification_type: DetectedCrimeQualification;
  crime_id?: string | null;
  crime?: Crime | null;
  crime_part?: string | null;
  crime_band?: string | null;
  is_attempt_jk25?: boolean;
  crime_gravity?: CrimeGravity | null;
  crime_category_label?: string | null;
  crime_method_id?: string | null;
  crime_method?: CrimeMethod | null;
  mjtk_article?: string | null;
  detection_source_id?: string | null;
  detection_source?: DetectionSource | null;
  district_id?: string | null;
  district?: District | null;
  neighborhood_id?: string | null;
  neighborhood?: Neighborhood | null;
  sector?: number | null;
  cyber_district_id?: string | null;
  cyber_district?: District | null;
  investigating_organ_id?: string | null;
  investigating_organ?: InvestigatingOrgan | null;
  investigator_id?: string | null;
  investigator?: Investigator | null;
  card_approval_status?: string | null;
  investigation_result?: string | null;
  is_solved?: boolean | null;
  stat_flags?: DetectedCrimeStatFlags | null;
  platform?: string | null;
  channel_or_source_url?: string | null;
  suspect_tree?: SuspectTreeNode[] | null;
  estimated_damage?: number | null;
  officer_notes?: string | null;
  crime_status_id?: string | null;
  crime_status?: DetectedCrimeStatusItem | null;
  measures?: DetectedCrimeMeasure[] | null;
  status_id?: string | null;
  application_status?: ApplicationStatusItem | null;
  decision_number?: string | null;
  previous_decision_numbers?: PreviousDecisionNumberEntry[];
  decision_date?: string | null;
  decision_note?: string | null;
  deadline_at?: string | null;
  sla_days?: number | null;
  extended_until?: string | null;
  extension_reason?: string | null;
  prosecutor_approval_number?: string | null;
  closed_at?: string | null;
  detected_by_id?: string | null;
  detected_by?: UserViewItem | null;
  created_by?: UserViewItem | null;
  suspects?: DetectedCrimeSuspect[];
  evidences?: DetectedCrimeEvidence[];
  transfers?: Transfer[];
  damages?: ApplicationDamage[];
  created_at?: string;
  updated_at?: string;
}

export interface ApplicationSource {
  id: string;
  name: string;
  code?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AwarenessStatus {
  id: string;
  name: string;
  code?: string | null;
  is_informed: boolean;
  source_channel?: string | null;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ExternalSystem {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  color?: string | null;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ApplicationExternalSystem {
  id: string;
  application_id: string;
  external_system_id: string;
  external_system?: ExternalSystem | null;
  external_number?: string | null;
  entered_at?: string | null;
  entered_by_id?: string | null;
  note?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface RejectionReason {
  id: string;
  name: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface UserViewItem {
  id: string;
  username: string;
  role: string;
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  assigned_districts?: { id: string; name: string | null }[];
  created_at?: string;
  updated_at?: string;
}

export interface Citizen {
  id: string;
  full_name: string | null;
  passport: string | null;
  pinfl: string | null;
  phone_number: string | null;
  birth_date?: string | null;
  gender?: 'male' | 'female' | null;
  address: string | null;
  district_id?: string | null;
  district?: District | null;
  neighborhood_id?: string | null;
  neighborhood?: Neighborhood | null;
  occupation_category_id?: string | null;
  occupation_category?: OccupationCategory | null;
  occupation_id?: string | null;
  occupation?: Occupation | null;
  workplace_id?: string | null;
  workplace?: Workplace | null;
  work_position?: string | null;
  cards?: Card[];
  phones?: PhoneRecord[];
  digital_identifiers?: DigitalIdentifierRecord[];
  applications?: Application[];
  cards_count?: number;
  phones_count?: number;
  applications_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface PhoneRecord {
  id: string;
  phone_number: string;
  formatted_number?: string | null;
  operator?: string | null;
  citizen_id?: string | null;
  citizen?: Citizen | null;
  is_primary?: boolean;
  label?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface DigitalIdentifierRecord {
  id: string;
  type: string;
  type_label?: string | null;
  raw_value: string;
  normalized_value: string;
  citizen_id?: string | null;
  citizen?: Citizen | null;
  notes?: string | null;
  created_at?: string;
}

export type CardType = 'UZCARD' | 'HUMO' | 'VISA' | 'MASTERCARD' | 'UNIONPAY' | 'VIRTUAL' | 'OTHER';
export type CardStatus = 'ACTIVE' | 'BLOCKED' | 'EXPIRED' | 'ARRESTED';
export type CardPhoneLinkType = 'SMS_INFORMING' | 'MOBILE_BANKING' | 'CONTACT' | 'OTHER';

export interface CardPhoneLink {
  id: string;
  card_id: string;
  phone_id: string;
  is_active: boolean;
  link_type: CardPhoneLinkType;
  note?: string | null;
  phone?: PhoneRecord | null;
  created_at?: string;
  updated_at?: string;
}

export interface InlineCitizenPayload {
  full_name?: string | null;
  passport?: string | null;
  pinfl?: string | null;
  phone_number?: string | null;
  birth_date?: string | null;
  gender?: 'male' | 'female' | null;
  address?: string | null;
  district_id?: string | null;
  neighborhood_id?: string | null;
  occupation_category_id?: string | null;
  occupation_id?: string | null;
  workplace_id?: string | null;
  work_position?: string | null;
}

export interface Card {
  id: string;
  card_number: string | null;
  masked_number: string | null;
  expire_date: string | null;
  full_name?: string | null;
  card_type?: CardType | null;
  account_number?: string | null;
  bank_branch?: string | null;
  issued_date?: string | null;
  card_status?: CardStatus | null;
  notes?: string | null;
  citizen_id: string | null;
  citizen?: Citizen | null;
  bank_id: string | null;
  bank?: Bank | null;
  card_phones?: CardPhoneLink[];
  created_at?: string;
  updated_at?: string;
}

export type TransferCustomFieldType =
  | 'TEXT'
  | 'STRING'
  | 'NUMBER'
  | 'BOOLEAN'
  | 'DATE'
  | 'IMAGES'
  | 'FILES'
  | 'SELECT'
  | 'CARD'
  | 'CITIZEN'
  | 'BANK'
  | 'PAYMENT_PROVIDER';

export interface TransferCustomField {
  id?: string;
  transfer_id?: string | null;
  label: string | null;
  key: string | null;
  type: TransferCustomFieldType | null;
  value: unknown;
  card_id?: string | null;
  card?: Card | null;
  citizen_id?: string | null;
  citizen?: Citizen | null;
  bank_id?: string | null;
  bank?: Bank | null;
  payment_provider_id?: string | null;
  payment_provider?: PaymentProvider | null;
  order?: number | null;
}

export type TransferDestinationType =
  'CARD' | 'CRYPTO' | 'CASH' | 'PLATFORM' | 'BANK_ACCOUNT' | 'OTHER';

export interface TransferChannel {
  id: string;
  name: string;
  code: string;
  category: TransferDestinationType;
  color: string;
  icon: string;
  presets: string[];
  platform_label: string | null;
  platform_placeholder: string | null;
  value_label: string | null;
  value_placeholder: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Transfer {
  id: string;
  transaction_id: string | null;
  /** POS-terminal kodi (master jadval: payment_terminals) */
  terminal_code?: string | null;
  /** Merchant kodi (master jadval: merchants) */
  merchant_code?: string | null;
  amount: number | null;
  currency: string | null;
  status: TransferStatus | null;
  transfer_date?: string | null;
  transfer_time?: string | null;
  application_id: string | null;
  payment_provider_id: string | null;
  payment_provider?: PaymentProvider | null;
  sender_card_id: string | null;
  sender_card?: Card | null;
  receiver_card_id: string | null;
  receiver_card?: Card | null;
  card_id: string | null;
  card?: Card | null;
  destination_type?: TransferDestinationType;
  receiver_identifier_id?: string | null;
  receiver_identifier?: {
    id: string;
    type: string;
    type_label?: string | null;
    raw_value: string;
  } | null;
  destination_label?: string | null;
  destination_details?: Record<string, unknown> | null;
  is_transit?: boolean;
  parent_transfer_id?: string | null;
  custom_fields?: TransferCustomField[];
  created_at?: string;
  updated_at?: string;
}

export interface SuspectFieldItem {
  id: string;
  field_key: string;
  field_label?: string;
  value: string;
  note?: string;
}

export interface SuspectFieldConfig {
  id: string;
  key: string;
  label: string;
  category?: string | null;
  icon?: string | null;
  description?: string | null;
  sample_value?: string | null;
  sort_order?: number;
  is_active?: boolean;
  is_linkable?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SuspectTreeNode {
  id: string;
  label: string;
  value?: string;
  children?: SuspectTreeNode[];
}

export interface ApplicationCustomField {
  id?: string;
  application_id?: string | null;
  label: string | null;
  key: string | null;
  entity_role?: EntityLinkRole | null;
  type: CustomFieldType | null;
  value: unknown;
  citizen_id?: string | null;
  citizen?: Citizen | null;
  card_id?: string | null;
  card?: Card | null;
  crime_id?: string | null;
  crime?: Crime | null;
  crime_method_id?: string | null;
  crime_method?: CrimeMethod | null;
  district_id?: string | null;
  district?: District | null;
  transfer_id?: string | null;
  transfer?: Transfer | null;
  inline_citizen?: Record<string, unknown>;
  inline_card?: Record<string, unknown>;
  inline_crime?: Record<string, unknown>;
  inline_district?: Record<string, unknown>;
  inline_transfer?: Record<string, unknown>;
  client_key?: string;
  order?: number | null;
}

export type ApplicationDamageType =
  'ONLINE_CREDIT' | 'INSTALLMENT' | 'GOODS_SERVICE' | 'CASH_OTHER' | 'OTHER';

export const APPLICATION_DAMAGE_TYPE_LABELS: Record<ApplicationDamageType, string> = {
  ONLINE_CREDIT: 'Onlayn kredit / Mikroqarz',
  INSTALLMENT: "Nasiya / Bo'lib to'lash",
  GOODS_SERVICE: 'Tovar / Xizmat / Akkaunt aldovi',
  CASH_OTHER: 'Naqd pul / Hisob raqam',
  OTHER: 'Boshqa moddiy zarar',
};

export interface ApplicationDamage {
  id: string;
  application_id: string;
  damage_type: ApplicationDamageType;
  organization_name?: string | null;
  bank_id?: string | null;
  bank?: Bank | null;
  payment_provider_id?: string | null;
  payment_provider?: PaymentProvider | null;
  amount: number | string;
  currency: string;
  contract_number?: string | null;
  damage_date?: string | null;
  description?: string | null;
  recipient_info?: string | null;
  order?: number;
}

export type ApplicationRowColor = string;

export interface ApplicationRowColorItem {
  id: string;
  code: string;
  name: string;
  meaning: string;
  hex_color: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Application {
  id: string;
  application_number: string | null;
  description: string | null;
  officer_notes?: string | null;
  status: ApplicationStatus | null;
  status_id?: string | null;
  application_status?: ApplicationStatusItem | null;
  date: string | null;
  deadline_at?: string | null;
  sla_days?: number | null;
  extended_until?: string | null;
  extension_reason?: string | null;
  prosecutor_approval_number?: string | null;
  prosecutor_approval_date?: string | null;
  decision_number?: string | null;
  decision_date?: string | null;
  decision_note?: string | null;
  closed_at?: string | null;
  repeat_type?: ApplicationRepeatType;
  parent_application_id?: string | null;
  parent_application?: Pick<
    Application,
    'id' | 'application_number' | 'date' | 'repeat_type' | 'repeat_sequence'
  > | null;
  root_application_id?: string | null;
  root_application?: Pick<
    Application,
    'id' | 'application_number' | 'date' | 'repeat_type' | 'repeat_sequence'
  > | null;
  repeat_sequence?: number;
  repeat_reason?: string | null;
  is_review_terminated?: boolean;
  termination_note?: string | null;
  chain_count?: number;
  status_history?: ApplicationStatusHistoryItem[];
  citizen_id?: string | null;
  citizen?: Citizen | null;
  district_id?: string | null;
  district?: District | null;
  crime_id?: string | null;
  crime?: Crime | null;
  crime_method_id?: string | null;
  crime_method?: CrimeMethod | null;
  card_id?: string | null;
  card?: Card | null;
  transfer_id?: string | null;
  transfer?: Transfer | null;
  source_id?: string | null;
  source?: ApplicationSource | null;
  awareness_status_id?: string | null;
  awareness_status?: AwarenessStatus | null;
  awareness_note?: string | null;
  rejection_reason_id?: string | null;
  rejection_reason?: RejectionReason | null;
  criminal_case_id?: string | null;
  criminal_case?: Pick<
    CriminalCase,
    | 'id'
    | 'external_stat_id'
    | 'case_number'
    | 'crime_article_raw'
    | 'crime_part'
    | 'crime_band'
    | 'initiated_at'
    | 'is_solved'
    | 'crime'
    | 'district'
    | 'investigating_organ'
    | 'investigator'
  > | null;
  workplace_id?: string | null;
  workplace?: Workplace | null;
  work_position?: string | null;
  created_by_id?: string | null;
  created_by?: UserViewItem | null;
  row_color?: ApplicationRowColor | null;
  row_color_by?: string | null;
  row_color_updated_at?: string | null;
  is_deleted?: boolean;
  suspect_tree?: SuspectTreeNode[] | null;
  custom_fields?: ApplicationCustomField[];
  damages?: ApplicationDamage[];
  external_systems?: ApplicationExternalSystem[];
  documents?: {
    id: string;
    title: string;
    file_name: string;
    file_key: string;
    file_url: string;
    file_type?: string;
    size?: number;
    version?: number;
    doc_key?: string | null;
    created_at?: string;
    updated_at?: string;
  }[];
  created_at?: string;
  updated_at?: string;
  relations_summary?: {
    total: number;
    cards: number;
    citizens: number;
    suspects?: number;
    has_fraud_card_link: boolean;
    has_cross_role_collision?: boolean;
    detected_crimes_count?: number;
  };
}

export type ApplicationRepeatType = 'PRIMARY' | 'REPEAT' | 'DUPLICATE' | 'SUPPLEMENTAL';

export interface ApplicationChainItem {
  id: string;
  application_number: string | null;
  date: string | null;
  repeat_type: ApplicationRepeatType;
  repeat_sequence: number;
  repeat_reason: string | null;
  is_review_terminated: boolean;
  termination_note: string | null;
  parent_application_id: string | null;
  status: string | null;
  status_name: string;
  status_color: string;
  district_name: string | null;
  source_name: string | null;
  decision_date: string | null;
  citizen_name: string | null;
  transfer_amount: number;
  transfer_currency: string;
}

export interface ApplicationChainResponse {
  root_application_id: string;
  current_application_id: string;
  total: number;
  items: ApplicationChainItem[];
}

export interface CitizenPreviousApplication {
  id: string;
  application_number: string | null;
  date: string | null;
  repeat_type: ApplicationRepeatType;
  repeat_sequence: number;
  root_application_id: string | null;
  status_name: string;
  status_color: string;
  district_id: string | null;
  district_name: string | null;
  crime_id: string | null;
  crime_name: string | null;
  crime_method_id: string | null;
  source_name: string | null;
  description: string | null;
}

export interface ApplicationRelationsSummary {
  total: number;
  cards: number;
  citizens: number;
  suspects?: number;
  has_fraud_card_link: boolean;
  has_cross_role_collision?: boolean;
  detected_crimes_count?: number;
}

export interface LinkedApplicationInfo {
  id: string;
  application_number: string;
  status: string | null;
  status_label: string;
  status_color: string;
  date: string | null;
  district_name?: string | null;
  crime_article?: string | null;
  repeat_type?: ApplicationRepeatType;
  citizen_name: string;
  citizen_phone?: string | null;
  role_in_that_app?: string;
  is_cross_role?: boolean;
  transfer_amount?: number | null;
  currency?: string;
  payment_provider?: string | null;
  description?: string | null;
}

export interface UnifiedMatchReason {
  kind: 'CARD' | 'PHONE' | 'IDENTIFIER' | 'CITIZEN' | 'CROSS_ROLE' | 'MULTI_HOP';
  label: string;
  value: string;
  danger: boolean;
  is_cross_role?: boolean;
}

export interface UnifiedLinkedApplication extends LinkedApplicationInfo {
  district_name?: string | null;
  crime_article?: string | null;
  match_reasons: UnifiedMatchReason[];
  is_cross_role: boolean;
  has_fraud_match: boolean;
}

export interface ApplicantRepeatApplicationItem extends LinkedApplicationInfo {
  repeat_type?: ApplicationRepeatType;
  district_name?: string | null;
  crime_article?: string | null;
}

export interface DetectedCrimeLinkItem {
  id: string;
  case_number: string | null;
  title: string;
  detected_at: string | null;
  district_name: string | null;
  crime_article: string | null;
  status_label: string | null;
  matched_by: string[];
  target_route: string;
}

export interface CardRelationItem {
  card: {
    id: string;
    card_number: string | null;
    masked_number: string | null;
    full_name?: string | null;
    bank_name?: string | null;
    citizen_id?: string | null;
    citizen_name?: string | null;
  };
  role_in_current_app: 'RECEIVER' | 'SUSPECT' | 'TRANSIT' | 'SENDER' | 'RELATED';
  linked_applications: LinkedApplicationInfo[];
}

export interface CitizenRelationItem {
  citizen: {
    id: string;
    full_name: string | null;
    phone_number?: string | null;
    passport?: string | null;
    pinfl?: string | null;
  };
  role_in_current_app?: EntityLinkRole;
  is_cross_role?: boolean;
  match_reasons: string[];
  linked_applications: LinkedApplicationInfo[];
}

export interface ApplicationRelationsData {
  application: {
    id: string;
    application_number: string;
    description: string | null;
    status: string | null;
    application_status?: ApplicationStatusItem | null;
    date: string | null;
    citizen?: Citizen | null;
    transfer?: Transfer | null;
    transfers?: Transfer[];
    suspect_tree?: SuspectTreeNode[] | null;
  };
  stats: {
    total_linked_applications: number;
    total_linked_loss: number;
    current_app_loss: number;
    grand_total_loss: number;
    total_cards_count: number;
    total_citizens_count: number;
    total_suspects_count?: number;
    total_multi_hop_count?: number;
    detected_crimes_count?: number;
    total_detected_crimes_count?: number;
    total_probable_matches_count?: number;
    applicant_repeats_count?: number;
    has_fraud_card_link: boolean;
    has_cross_role_collision?: boolean;
  };
  linked_applications?: UnifiedLinkedApplication[];
  applicant_repeat_applications?: ApplicantRepeatApplicationItem[];
  card_relations: CardRelationItem[];
  citizen_relations: CitizenRelationItem[];
  suspect_relations?: {
    field_path: string;
    value: string;
    matched_with: string;
    linked_applications: LinkedApplicationInfo[];
  }[];
  clue_relations?: {
    id: string;
    entity_type: 'phone' | 'identifier';
    label: string;
    value: string;
    operator?: string | null;
    role_in_current_app: string;
    owner_citizen?: {
      id: string;
      full_name: string;
    } | null;
    target_route: string;
    linked_applications: DossierApplicationItem[];
  }[];
  multi_hop_chains?: MultiHopChainItem[];
  probable_matches?: ProbableMatchItem[];
  detected_crime_relations?: DetectedCrimeLinkItem[];
  network_graph?: INetworkGraph;
  graph?: IGraphData;
}

export type EntityLinkRole = 'VICTIM' | 'SUSPECT' | 'DROPPER' | 'TRANSIT' | 'WITNESS' | 'RELATED';

export interface INetworkNode {
  id: string;
  entityId: string;
  nodeType: 'CITIZEN' | 'CARD' | 'PHONE' | 'IDENTIFIER' | 'APPLICATION';
  label: string;
  sublabel?: string;
  role: 'VICTIM' | 'SUSPECT' | 'DROPPER' | 'TRANSIT' | 'MIXED' | 'APPLICATION' | 'NEUTRAL';
  riskScore: number;
  appsCount: number;
  amount?: number;
  isCenter?: boolean;
  targetRoute: string;
}

export interface INetworkEdge {
  id: string;
  from: string;
  to: string;
  relationType: 'OWNERSHIP' | 'TRANSFER' | 'SUSPECT_CLUE' | 'VICTIM_LINK' | 'PROBABLE_MATCH';
  label: string;
  amount?: number;
  isDashed?: boolean;
}

export interface INetworkGraph {
  nodes: INetworkNode[];
  edges: INetworkEdge[];
}

export interface DossierApplicationItem {
  id: string;
  application_number: string;
  description: string | null;
  officer_notes?: string | null;
  status: string | null;
  status_label: string;
  status_color: string;
  date: string | null;
  district_id?: string | null;
  district_name?: string | null;
  crime_article?: string | null;
  crime_method?: string | null;
  victim_name?: string | null;
  victim_phone?: string | null;
  role_in_app: EntityLinkRole;
  link_source: string;
  match_reasons: string[];
  transfer_amount: number | null;
  currency: string;
  payment_provider?: string | null;
  can_edit: boolean;
}

export interface MultiHopChainItem {
  target_application: DossierApplicationItem;
  hops_count: number;
  chain_steps: string[];
  intermediate_entities: {
    type: string;
    label: string;
    route: string;
  }[];
}

export interface ProbableMatchItem {
  id: string;
  match_type: 'CARD_OWNER_NAME' | 'MASKED_CARD_DIGITS' | 'SIMILAR_CITIZEN_NAME';
  confidence: number;
  title: string;
  subtitle: string;
  reason: string;
  target_entity_type: 'card' | 'citizen';
  target_entity_id: string;
  target_route: string;
  linked_apps_count: number;
  total_amount: number;
  confirm_action: {
    action_type: 'BIND_CARD_TO_CITIZEN' | 'LINK_CITIZEN_TO_CARD';
    citizen_id: string;
    card_id: string;
  };
}

export interface CoOccurringClueItem {
  id: string;
  entity_type: 'card' | 'phone' | 'identifier' | 'citizen';
  type_label: string;
  value: string;
  owner_name?: string | null;
  shared_apps_count: number;
  role: string;
  target_route: string;
}

export interface DossierMicroStats {
  totalApplications: number;
  victimAppsCount: number;
  suspectOrDropperAppsCount: number;
  witnessAppsCount: number;
  isCrossRoleCollision: boolean;
  totalLossInLinkedApps: number;
  totalIncomingAmount: number;
  totalOutgoingAmount: number;
  netFlowAmount: number;
  transactionsCount: number;
  avgTransactionAmount: number;
  maxTransactionAmount: number;
  firstSeenDate: string | null;
  lastSeenDate: string | null;
  activeSpanDays: number;
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  riskLabel: string;
  hourlyDistribution: { slot: string; count: number; amount: number }[];
  byDistrict: { name: string; count: number; loss: number }[];
  byPaymentProvider: { name: string; count: number; amount: number }[];
  byCrime: { article: string; title: string | null; count: number }[];
}

export interface DossierTransferItem {
  id: string;
  transaction_id: string | null;
  direction: 'INCOMING' | 'OUTGOING' | 'INTERNAL';
  amount: number;
  currency: string;
  transfer_date: string | null;
  transfer_time: string | null;
  payment_provider: string | null;
  sender_card_id: string | null;
  sender_card_number: string | null;
  sender_owner_name: string | null;
  receiver_card_id: string | null;
  receiver_card_number: string | null;
  receiver_owner_name: string | null;
  destination_type?: string | null;
  destination_label?: string | null;
  receiver_identifier_id?: string | null;
  application_id: string | null;
  application_number: string | null;
  images: string[];
}

export interface GlobalSearchResultItem {
  id: string;
  category: 'citizens' | 'cards' | 'phones' | 'identifiers' | 'applications' | 'transfers';
  title: string;
  subtitle: string;
  badgeLabel: string;
  badgeVariant: 'danger' | 'warning' | 'info' | 'success' | 'neutral';
  appsCount: number;
  totalAmount: number;
  riskScore: number;
  targetRoute: string;
}

export interface GlobalSearchResponse {
  query: string;
  totalCount: number;
  items: GlobalSearchResultItem[];
  countsByCategory: Record<string, number>;
}

export interface LiveRadarResponse {
  found: boolean;
  entityType?: 'card' | 'phone' | 'identifier' | 'citizen';
  entityId?: string;
  title?: string;
  subtitle?: string;
  targetRoute?: string;
  ownerCitizen?: {
    id: string;
    fullName: string;
    phone?: string | null;
  } | null;
  appsCount: number;
  suspectCount: number;
  victimCount: number;
  detectedCrimesCount?: number;
  detectedCrimes?: {
    id: string;
    case_number: string | null;
    title: string;
    matched_by: string;
  }[];
  totalLoss: number;
  riskLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  recentApplications: {
    id: string;
    application_number: string;
    role: string;
    date: string | null;
    amount: number | null;
  }[];
}

export interface FullDossierResponse {
  entityType: 'citizen' | 'card' | 'phone' | 'identifier';
  canMutate: boolean;
  citizen?: Citizen | null;
  card?: (Card & { inferred_bank_name?: string }) | null;
  phone?: PhoneRecord | null;
  identifier?: DigitalIdentifierRecord | null;
  ownedCards: Card[];
  ownedPhones: PhoneRecord[];
  ownedIdentifiers: DigitalIdentifierRecord[];
  cardPhones?: CardPhoneLink[];
  criminalCases?: Array<{
    id: string;
    case_number: string | null;
    external_stat_id: string | null;
    role: string;
    crime_article: string | null;
    district_name: string | null;
    procedural_stage: CriminalCaseProceduralStage | null;
    is_solved: boolean;
    damage_amount: number | null;
    damage_currency: string | null;
    victim_full_name: string | null;
    initiated_at: string | null;
    has_data_quality_warning: boolean;
  }>;
  stats: DossierMicroStats;
  directApplications: DossierApplicationItem[];
  multiHopChains: MultiHopChainItem[];
  probableMatches: ProbableMatchItem[];
  transfers: DossierTransferItem[];
  coOccurringClues: CoOccurringClueItem[];
  evidenceFiles: {
    url: string;
    title: string;
    application_id: string;
    application_number: string;
    is_image: boolean;
  }[];
  networkGraph: INetworkGraph;
  financialGraph: IGraphData;
}

export type GraphCardRole =
  | 'MULE_DROPPER'
  | 'TRANSIT'
  | 'VICTIM_SOURCE'
  | 'COMPROMISED_VICTIM'
  | 'ATM_TERMINAL'
  | 'CRYPTO_CASHOUT'
  | 'PLATFORM_CASHOUT'
  | 'BANK_ACCOUNT_OUT';

export interface IGraphNode {
  id: string;
  cardNumber: string;
  maskedCard: string;
  bankName: string;
  totalIn: number;
  totalOut: number;
  netFlow: number;
  inDegree: number;
  outDegree: number;
  reportsCount: number;
  reportIds: string[];
  riskScore: number;
  role: GraphCardRole;
  isBlacklisted: boolean;
  isUnknownDestination?: boolean;
  isCluster?: boolean;
  clusterCount?: number;
  clusterVictimIds?: string[];
  ownerName?: string;
  pinfl?: string;
  passport?: string;
  phone?: string;
  destinationType?: string;
  identifierId?: string;
  linkedApplications?: LinkedApplicationInfo[];
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  radius?: number;
}

export interface IGraphEdge {
  id: string;
  from: string;
  to: string;
  amount: number;
  displayAmount?: number;
  currency?: string;
  paymentProvider?: string;
  transactionsCount: number;
  lastDate: string;
  applicationNumber?: string;
  applicationId?: string;
  isUnknownDestination?: boolean;
}

export interface IGraphSummary {
  totalCards: number;
  totalFlowAmount: number;
  droppersCount: number;
  transitCount: number;
  blacklistedCount: number;
}

export interface IGraphData {
  nodes: IGraphNode[];
  edges: IGraphEdge[];
  summary: IGraphSummary;
}

// =============================================================================
// QO'ZG'ATILGAN JINOYATLAR (1-Shakl / Criminal Cases)
// =============================================================================

export interface PreviousCaseNumberEntry {
  number: string;
  replaced_by: string;
  replaced_at: string;
}

export interface CriminalCaseStatFlags {
  in_mahalla?: string | null;
  public_place?: string | null;
  special_flag?: string | null;
  ng_area_type?: string | null;
  ng_area_name?: string | null;
  special_object_jiem?: string | null;
  iib_flag?: string | null;
  cyber_flag?: string | null;
  market_area?: string | null;
  iio_flag?: string | null;
}

export type CriminalCaseProceduralStage =
  'SENT_TO_COURT' | 'TERMINATED' | 'WANTED' | 'IN_INVESTIGATION' | 'SUSPENDED_UNKNOWN';

export type CriminalCasePlatform =
  'TELEGRAM' | 'INSTAGRAM' | 'OLX' | 'BANK_APP' | 'SMS_CALL' | 'GAME' | 'WEBSITE' | 'OTHER';

export interface CriminalCaseLinkedCard {
  id: string;
  card_id: string;
  role: 'VICTIM' | 'SUSPECT' | 'TRANSIT' | 'UNKNOWN';
  source: 'FABULA' | 'MANUAL';
  card?: Card | null;
}

export interface CriminalCaseLinkedPhone {
  id: string;
  phone_id: string;
  role: 'VICTIM' | 'SUSPECT' | 'TRANSIT' | 'UNKNOWN';
  source: 'FABULA' | 'MANUAL';
  phone?: {
    id: string;
    phone_number: string;
    formatted_number?: string | null;
    operator?: string | null;
  } | null;
}

export interface CriminalCase {
  id: string;
  external_stat_id?: string | null;
  account_type?: string | null;
  case_number?: string | null;
  previous_case_numbers?: PreviousCaseNumberEntry[];
  is_attempt_jk25?: string | null;
  crime_id?: string | null;
  crime?: Crime | null;
  crime_article_raw?: string | null;
  crime_part?: string | null;
  crime_band?: string | null;
  committed_at?: string | null;
  committed_time_note?: string | null;
  decision_label?: string | null;
  initiated_at?: string | null;
  registered_at?: string | null;
  region_name?: string | null;
  district_id?: string | null;
  district?: District | null;
  neighborhood_id?: string | null;
  neighborhood?: Neighborhood | null;
  cyber_district_id?: string | null;
  cyber_district?: District | null;
  sector?: string | null;
  card_approval_status?: string | null;
  investigation_result?: string | null;
  crime_gravity?: string | null;
  classification?: string | null;
  investigating_organ_id?: string | null;
  investigating_organ?: InvestigatingOrgan | null;
  investigator_id?: string | null;
  investigator?: Investigator | null;
  investigator_raw?: string | null;
  fabula?: string | null;
  extracted_card_numbers?: string[];
  extracted_phone_numbers?: string[];
  stat_flags?: CriminalCaseStatFlags | null;
  refusal_organ?: string | null;
  is_solved: boolean;
  solved_raw?: string | null;
  procedural_stage?: CriminalCaseProceduralStage | null;
  damage_amount?: string | number | null;
  damage_currency?: string | null;
  crime_method_id?: string | null;
  crime_method?: CrimeMethod | null;
  platform?: CriminalCasePlatform | null;
  appeal_channel?: string | null;
  appeal_number_raw?: string | null;
  victim_full_name?: string | null;
  victim_birth_date?: string | null;
  /** Jabrlanuvchi master fuqaro yozuvi (faqat ishonchli moslashda; ro'yxatda faqat id) */
  victim_citizen_id?: string | null;
  victim_citizen?: { id: string; full_name: string | null } | null;
  has_data_quality_warning?: boolean;
  data_quality_notes?: string | null;
  officer_notes?: string | null;
  suspect_tree?: SuspectTreeNode[] | null;
  transfers?: Transfer[];
  damages?: ApplicationDamage[];
  created_by_id?: string | null;
  created_by?: UserViewItem | null;
  updated_by_id?: string | null;
  updated_by?: UserViewItem | null;
  last_imported_at?: string | null;
  applications?: Application[];
  case_cards?: CriminalCaseLinkedCard[];
  case_phones?: CriminalCaseLinkedPhone[];
  linked_applications_count?: number;
  /** Faqat ro'yxat javobida: fabulaning dastlabki 200 belgisi */
  fabula_preview?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CriminalCaseImportChangedItem {
  id: string;
  external_stat_id: string | null;
  old_case_number: string;
  new_case_number: string;
  synced_applications_count: number;
}

export interface CriminalCaseImportPreviewArticle {
  key: string;
  label: string;
  count: number;
}

export interface CriminalCaseImportPreviewResult {
  detectedHeaderRow: number;
  totalRows: number;
  articles: CriminalCaseImportPreviewArticle[];
}

export interface CriminalCaseImportResult {
  detectedHeaderRow: number;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  detectedCreatedCount?: number;
  detectedUpdatedCount?: number;
  createdDetectedIds?: string[];
  /** Bir xil stat ID boshqa jadvalda mavjudligi sababli o'tkazib yuborilgan qatorlar */
  crossTableConflictCount?: number;
  caseNumberChangedCount: number;
  skippedCount: number;
  errorCount: number;
  changedCases: CriminalCaseImportChangedItem[];
  errors: Array<{ rowNumber: number; external_stat_id: string | null; message: string }>;
}

export interface CriminalCaseSuggestedApplication {
  application: Application;
  score: number;
  match_reasons: string[];
}

export interface CriminalCaseStats {
  totalCases: number;
  linkedCases: number;
  unlinkedCases: number;
  solvedCases: number;
  totalDamageUzs?: number;
  casesWithDamageCount?: number;
  dataQualityWarningsCount?: number;
  totalApplicationsInPeriod: number;
  applicationsLinkedToCriminalCase: number;
  applicationsLinkedPercent: number;
  byArticle?: Array<{
    crime_id: string | null;
    article: string;
    count: number;
    solved: number;
    linked: number;
    total_damage: number;
    parts: Array<{ part: string; count: number }>;
  }>;
  byProceduralStage?: Array<{
    stage: string;
    count: number;
  }>;
  byCrimeMethod?: Array<{
    crime_method_id: string | null;
    name: string;
    count: number;
    total_damage: number;
  }>;
  byPlatform?: Array<{
    platform: string;
    count: number;
  }>;
  byDistrict: Array<{
    district_id: string | null;
    district_name: string;
    total: number;
    linked: number;
    unlinked: number;
    solved: number;
    total_damage?: number;
  }>;
}
