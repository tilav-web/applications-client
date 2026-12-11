import type { CitizenEditorValue } from '@/components/cards/citizen-inline-editor';
import type {
  ApplicationDamageType,
  CardPhoneLinkType,
  CrimeGravity,
  CustomFieldType,
  EntityLinkRole,
  InlineCitizenPayload,
  TransferCustomField,
  TransferDestinationType,
} from '@/types/models';

export interface AppCustomFieldState {
  clientId: string;
  type: CustomFieldType;
  label: string;
  key: string;
  entity_role?: EntityLinkRole | null;
  value: unknown;
  order: number;
  citizen_id?: string | null;
  card_id?: string | null;
  crime_id?: string | null;
  district_id?: string | null;
  transfer_id?: string | null;
  inline_citizen?: {
    full_name: string;
    passport: string;
    phone_number: string;
    pinfl?: string;
    birth_date?: string;
    gender?: 'male' | 'female' | '';
    address?: string;
    district_id?: string | null;
    district_name?: string;
    neighborhood_id?: string | null;
    neighborhood_name?: string;
  };
  inline_card?: {
    card_number: string;
    expire_date?: string;
    full_name?: string;
    bank_name?: string;
    bank_mfo?: string;
    owner_citizen_id?: string | null;
    owner?: InlineCitizenPayload;
    detach_owner?: boolean;
    phone_number?: string;
    phone_link_type?: CardPhoneLinkType;
    phone_owner_citizen_id?: string | null;
    phone_owner?: InlineCitizenPayload;
    phone_detach_owner?: boolean;
  };
  inline_crime?: {
    article: string;
    title?: string;
    clause?: string;
    gravity?: CrimeGravity;
  };
  inline_district?: {
    name: string;
    code?: string;
  };
  inline_transfer?: {
    amount: string | number;
    currency: string;
    transaction_id?: string;
    terminal_code?: string;
    merchant_code?: string;
    payment_provider_id?: string;
    payment_provider_name?: string;
    sender_card_id?: string;
    sender_card_number?: string;
    sender_card_full_name?: string;
    sender_bank_name?: string;
    sender_owner_citizen_id?: string | null;
    sender_owner?: InlineCitizenPayload;
    sender_detach_owner?: boolean;
    sender_phone_number?: string;
    sender_phone_link_type?: CardPhoneLinkType;
    sender_phone_owner_citizen_id?: string | null;
    sender_phone_owner?: InlineCitizenPayload;
    sender_phone_detach_owner?: boolean;
    receiver_card_id?: string;
    receiver_card_number?: string;
    receiver_card_full_name?: string;
    receiver_bank_name?: string;
    receiver_owner_citizen_id?: string | null;
    receiver_owner?: InlineCitizenPayload;
    receiver_detach_owner?: boolean;
    receiver_phone_number?: string;
    receiver_phone_link_type?: CardPhoneLinkType;
    receiver_phone_owner_citizen_id?: string | null;
    receiver_phone_owner?: InlineCitizenPayload;
    receiver_phone_detach_owner?: boolean;
    destination_type?: TransferDestinationType;
    destination_platform?: string;
    destination_value?: string;
    destination_label?: string;
    transfer_date?: string;
    transfer_time?: string;
    is_transit?: boolean;
    parent_transfer_id?: string | null;
    parent_client_key?: string | null;
    transfer_custom_fields?: TransferCustomField[];
  };
  client_key?: string;
  isUploading?: boolean;
}

export interface FinancialTransferEntry {
  clientId: string;
  victimCardId: string | null;
  victimCardNumber: string;
  victimCardFullName: string;
  victimBankName: string;
  victimCardOwner?: CitizenEditorValue | null;
  victimCardPhone?: string;
  victimCardPhoneLinkType?: CardPhoneLinkType;
  victimCardPhoneOwner?: CitizenEditorValue | null;
  transferId: string | null;
  transactionId?: string;
  terminalId?: string;
  merchantId?: string;
  amount: string;
  currency: string;
  providerId: string | null;
  providerName: string;
  transferDate: string; // YYYY-MM-DD
  transferTime: string; // HH:MM
  destinationType?: TransferDestinationType;
  destinationPlatform?: string;
  destinationValue?: string;
  destinationLabel?: string;
  receiverCardId: string | null;
  receiverCardNumber: string;
  receiverCardFullName: string;
  receiverBankName: string;
  receiverCardOwner?: CitizenEditorValue | null;
  receiverCardPhone?: string;
  receiverCardPhoneLinkType?: CardPhoneLinkType;
  receiverCardPhoneOwner?: CitizenEditorValue | null;
  isTransit?: boolean;
  parentClientId?: string | null;
  parentTransferId?: string | null;
  senderManuallyEdited?: boolean;
  senderGroupKey?: string;
  /** Qabul qiluvchi tomonini (to'liq bo'lmagan karta/qiymat uchun) qatorlar orasida bog'lash kaliti. */
  receiverGroupKey?: string;
}

export interface NonCardDamageEntry {
  clientId: string;
  damageType: ApplicationDamageType;
  organizationName: string;
  amount: string;
  currency: string;
  contractNumber: string;
  damageDate: string;
  description: string;
  recipientInfo?: string;
}
