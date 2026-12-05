import type {
  ApplicationDamageType,
  CrimeGravity,
  CustomFieldType,
  EntityLinkRole,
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
    payment_provider_id?: string;
    payment_provider_name?: string;
    sender_card_id?: string;
    sender_card_number?: string;
    sender_card_full_name?: string;
    sender_bank_name?: string;
    receiver_card_id?: string;
    receiver_card_number?: string;
    receiver_card_full_name?: string;
    receiver_bank_name?: string;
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
  transferId: string | null;
  transactionId?: string;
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
  isTransit?: boolean;
  parentClientId?: string | null;
  parentTransferId?: string | null;
  senderManuallyEdited?: boolean;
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
