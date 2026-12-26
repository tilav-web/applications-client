import {
  AtSign,
  Bitcoin,
  Car,
  CreditCard,
  FileText,
  Fingerprint,
  Globe,
  IdCard,
  Landmark,
  type LucideIcon,
  Mail,
  Network,
  Phone,
  Send,
  Smartphone,
  User,
} from 'lucide-react';

import type { WatchRole } from '@/lib/api';
import { formatCardNumberDisplay } from '@/lib/formatters';

export interface TraceTypeMeta {
  type: string;
  label: string;
  icon: LucideIcon;
  placeholder?: string;
}

/** Eng ko'p ishlatiladiganlari birinchi: menyu ham shu tartibda chiqadi */
export const TRACE_TYPES: readonly TraceTypeMeta[] = [
  { type: 'card_number', label: 'Karta', icon: CreditCard, placeholder: '16 ta raqam' },
  { type: 'phone_number', label: 'Telefon', icon: Phone, placeholder: '90 000 00 00' },
  { type: 'person', label: 'Shaxs', icon: User, placeholder: 'F.I.Sh.' },
  { type: 'pinfl', label: 'JSHSHIR', icon: IdCard, placeholder: '14 ta raqam' },
  { type: 'passport', label: 'Pasport', icon: IdCard, placeholder: 'AA0000000' },
  { type: 'telegram_username', label: 'Telegram nik', icon: Send, placeholder: '@nik' },
  { type: 'telegram_id', label: 'Telegram ID', icon: Send, placeholder: 'Raqamli ID' },
  { type: 'telegram_bot', label: 'Telegram bot', icon: Send, placeholder: '@bot' },
  { type: 'telegram_channel', label: 'Telegram kanal', icon: Send, placeholder: '@kanal' },
  { type: 'whatsapp_number', label: 'WhatsApp', icon: Phone, placeholder: '+998...' },
  { type: 'instagram_username', label: 'Instagram', icon: AtSign, placeholder: '@nik' },
  { type: 'tiktok_username', label: 'TikTok', icon: AtSign, placeholder: '@nik' },
  { type: 'olx_account', label: 'OLX / savdo sahifasi', icon: Globe, placeholder: 'Havola' },
  { type: 'website_domain', label: 'Sayt', icon: Globe, placeholder: 'sayt.uz' },
  { type: 'bank_account', label: 'Hisob raqami', icon: Landmark, placeholder: '20 ta raqam' },
  { type: 'crypto_wallet', label: 'Kripto-hamyon', icon: Bitcoin },
  { type: 'exchange_uid', label: 'Birja UID', icon: Bitcoin },
  { type: 'ip_address', label: 'IP manzil', icon: Network, placeholder: '0.0.0.0' },
  { type: 'imei', label: 'IMEI', icon: Smartphone, placeholder: '15 ta raqam' },
  { type: 'apk_file', label: 'APK / ilova', icon: Smartphone },
  { type: 'email', label: 'Email', icon: Mail },
  { type: 'car_plate', label: 'Avtoraqam', icon: Car, placeholder: '70 A 000 AA' },
  { type: 'other_info', label: 'Boshqa ma’lumot', icon: FileText },
];

const BY_TYPE = new Map(TRACE_TYPES.map((t) => [t.type, t]));

/** Admin qo'shgan turlar uchun nom ma'lumotnomadan keladi */
export function traceMeta(type: string, customLabel?: string): TraceTypeMeta {
  return BY_TYPE.get(type) ?? { type, label: customLabel ?? type, icon: Fingerprint };
}

const MONEY_TYPES = new Set(['card_number', 'bank_account', 'crypto_wallet', 'phone_number']);
export const canTransfer = (type: string): boolean => MONEY_TYPES.has(type);

/** Kiritilgan matnning turini taxmin qiladi; hodim uni o'zgartira oladi. */
export function detectTraceType(raw: string): string {
  const text = raw.trim();
  const compact = text.replace(/[\s()-]+/g, '');
  const digits = compact.replace(/^\+/, '');

  if (/^[\d*xX•]{16}$/.test(compact) && /^\d{4}/.test(compact)) return 'card_number';
  if (/^\d+$/.test(digits)) {
    if (compact.startsWith('+') || digits.length === 9 || /^998\d{9}$/.test(digits)) {
      return 'phone_number';
    }
    if (digits.length === 14) return 'pinfl';
    if (digits.length === 15) return 'imei';
    if (digits.length === 20) return 'bank_account';
    if (digits.length === 7 || digits.length === 11 || digits.length === 12) return 'phone_number';
    return digits.length === 8 || digits.length === 10 ? 'telegram_id' : 'other_info';
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(compact)) return 'ip_address';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return 'email';
  if (/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i.test(text)) return 'telegram_username';
  if (/^(https?:\/\/)?(www\.)?instagram\.com\//i.test(text)) return 'instagram_username';
  if (/^(https?:\/\/)?(www\.)?tiktok\.com\//i.test(text)) return 'tiktok_username';
  if (/^(https?:\/\/)?(www\.)?olx\./i.test(text)) return 'olx_account';
  if (/^@\w{2,}$/.test(text)) return /bot$/i.test(text) ? 'telegram_bot' : 'telegram_username';
  if (/\.apk$/i.test(text)) return 'apk_file';
  if (/^(0x[0-9a-f]{40}|T[1-9A-HJ-NP-Za-km-z]{33}|bc1[a-z0-9]{20,60})$/i.test(compact)) {
    return 'crypto_wallet';
  }
  if (/^[A-Z]{2}\d{7}$/i.test(compact)) return 'passport';
  if (/^\d{2}([A-Z]\d{3}[A-Z]{2}|\d{3}[A-Z]{3})$/i.test(compact)) return 'car_plate';
  if (/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(text)) return 'website_domain';
  if (/^[\p{L}'‘’ʻʼ`.-]+(\s+[\p{L}'‘’ʻʼ`.-]+)+$/u.test(text)) return 'person';
  return 'other_info';
}

export function formatTraceValue(type: string, value: string): string {
  if (type === 'card_number') return formatCardNumberDisplay(value);
  if (type === 'phone_number' || type === 'whatsapp_number') {
    const digits = value.replace(/\D/g, '');
    const full = digits.length === 9 ? `998${digits}` : digits;
    const m = /^998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(full);
    return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : value;
  }
  return value;
}

export const ROLE_ORDER: readonly WatchRole[] = ['SUSPICIOUS', 'SUSPECT', 'FRAUDSTER', 'VICTIM'];

export const ROLE_META: Record<WatchRole, { label: string; className: string }> = {
  SUSPICIOUS: { label: 'Shubhali', className: 'border-warning/40 bg-warning/15 text-warning' },
  SUSPECT: { label: 'Gumonlanuvchi', className: 'border-danger/40 bg-danger/10 text-danger' },
  FRAUDSTER: { label: 'Firibgar', className: 'border-danger/40 bg-danger/15 text-danger' },
  VICTIM: { label: 'Jabrlanuvchi', className: 'border-info/40 bg-info/10 text-info' },
};

/** Bir necha rol bo'lsa rangni eng xavflisi belgilaydi; roli yozilmagan iz — shubhali */
export function worstRole(roles: ReadonlyArray<WatchRole | null>): WatchRole {
  const known = roles.map((r) => r ?? 'SUSPICIOUS');
  const order: WatchRole[] = ['FRAUDSTER', 'SUSPECT', 'SUSPICIOUS', 'VICTIM'];
  return order.find((r) => known.includes(r)) ?? 'SUSPICIOUS';
}

/** Tugunning ota izga munosabati: "egasi", "pul o'tgan" va h.k. */
export function relationLabel(
  item: { type: string; relation: string },
  parentType: string | null,
  customLabel?: string,
): string {
  if (item.relation === 'TRANSFER_OUT') return 'Pul o‘tgan';
  if (item.relation === 'TRANSFER_IN') return 'Pul kelgan';
  if (item.type === 'person' && parentType && parentType !== 'person') return 'Egasi';
  return traceMeta(item.type, customLabel).label;
}
