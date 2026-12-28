import {
  AlertOctagon,
  AlertTriangle,
  Banknote,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  MapPin,
  Plus,
  Radio,
  Save,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useMemo } from 'react';

import { DamageStatusButtons } from '@/components/applications/damage-choice-block';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { FemaleIcon, MaleIcon } from '@/components/ui/gender-icons';
import { Input } from '@/components/ui/input';
import { MahallaSearchSelect } from '@/components/ui/mahalla-search-select';
import { PhoneInput } from '@/components/ui/phone-input';
import { toast } from '@/components/ui/sonner';
import { formatPhoneDisplay } from '@/lib/formatters';
import type {
  ApplicationSource,
  Citizen,
  Crime,
  CrimeMethod,
  CrimeMethodField,
  DamageStatus,
  District,
  Neighborhood,
} from '@/types/models';

export type MissingRecommendedFieldKey =
  | 'source'
  | 'applicationNumber'
  | 'gender'
  | 'phone'
  | 'passport'
  | 'pinfl'
  | 'citizenDistrict'
  | 'citizenMahalla'
  | 'citizenAddress'
  | 'targetDistrict'
  | 'crime'
  | 'crimeMethod'
  | 'damage';

/**
 * Faqat frontend darajasida majburiy (required) bo'lgan 6 ta maydon.
 * Ushbu maydonlar to'ldirilmaguncha yangi ariza saqlanmaydi va qizil rangda ko'rsatiladi.
 * Ariza raqami ixtiyoriy (tavsiya etiladigan) maydon sifatida qoldirilgan.
 */
export const REQUIRED_FRONTEND_FIELD_KEYS: ReadonlySet<MissingRecommendedFieldKey> = new Set([
  'source',
  'gender',
  'citizenDistrict',
  'citizenMahalla',
  'targetDistrict',
  'damage',
]);

export const MISSING_FIELD_LABELS: Record<MissingRecommendedFieldKey, string> = {
  source: 'Murojaat manbasi',
  applicationNumber: 'Ariza raqami',
  gender: 'Jinsi',
  phone: 'Telefon raqami',
  passport: 'Pasport seriya va raqami',
  pinfl: 'JSHSHIR (PINFL)',
  citizenDistrict: 'Yashash tumani',
  citizenMahalla: 'Yashash mahallasi',
  citizenAddress: 'Aniq yashash manzili',
  targetDistrict: 'Ariza yo‘naltirilgan tuman',
  crime: 'Jinoyat turi',
  crimeMethod: 'Jinoyat sodir etish usuli',
  damage: 'Zarar',
};

export function isRequiredFrontendField(key: MissingRecommendedFieldKey): boolean {
  return REQUIRED_FRONTEND_FIELD_KEYS.has(key);
}

export interface MissingFieldsCheckInput {
  sourceId: string | null;
  applicationNumber: string;
  gender: 'male' | 'female' | '';
  phoneNumber: string;
  passport: string;
  pinfl: string;
  citizenDistrictId: string | null;
  citizenMahallaId: string | null;
  citizenAddress: string;
  selectedDistrictId: string | null;
  districtName?: string;
  selectedCrimeId: string | null;
  crimeArticle?: string;
  selectedCrimeMethodId: string | null;
  hasDamageAmount: boolean;
  damageStatus: DamageStatus | null;
}

export function isRecommendedFieldFilled(
  key: MissingRecommendedFieldKey,
  input: MissingFieldsCheckInput,
): boolean {
  switch (key) {
    case 'source':
      return Boolean(input.sourceId);
    case 'applicationNumber':
      return Boolean(input.applicationNumber.trim());
    case 'gender':
      return input.gender === 'male' || input.gender === 'female';
    case 'phone':
      return formatPhoneDisplay(input.phoneNumber).replace(/\D/g, '').length >= 9;
    case 'passport':
      return Boolean(input.passport.trim());
    case 'pinfl':
      return Boolean(input.pinfl.trim());
    case 'citizenDistrict':
      return Boolean(input.citizenDistrictId);
    case 'citizenMahalla':
      return Boolean(input.citizenMahallaId);
    case 'citizenAddress':
      return Boolean(input.citizenAddress.trim());
    case 'targetDistrict':
      return Boolean(input.selectedDistrictId || (input.districtName || '').trim());
    case 'crime':
      return Boolean(input.selectedCrimeId || (input.crimeArticle || '').trim());
    case 'crimeMethod':
      return Boolean(input.selectedCrimeMethodId);
    case 'damage':
      return input.hasDamageAmount || input.damageStatus !== null;
  }
}

export function getMissingRecommendedFields(
  input: MissingFieldsCheckInput,
): MissingRecommendedFieldKey[] {
  const orderedKeys: MissingRecommendedFieldKey[] = [
    'source',
    'applicationNumber',
    'gender',
    'phone',
    'passport',
    'pinfl',
    'citizenDistrict',
    'citizenMahalla',
    'citizenAddress',
    'targetDistrict',
    'crime',
    'crimeMethod',
    'damage',
  ];

  return orderedKeys.filter((key) => !isRecommendedFieldFilled(key, input));
}

export function getMissingRequiredFrontendFields(
  input: MissingFieldsCheckInput,
): MissingRecommendedFieldKey[] {
  return getMissingRecommendedFields(input).filter((key) => isRequiredFrontendField(key));
}

export interface CitizenWarningFormState {
  full_name: string;
  passport: string;
  phone_number: string;
  pinfl: string;
  address: string;
  birth_date: string;
  gender: 'male' | 'female' | '';
}

export interface MissingFieldsWarningDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  missingFields: MissingRecommendedFieldKey[];
  isSubmitting: boolean;
  onConfirmSubmit: () => void;

  // 1. Asosiy ariza rekvizitlari
  sourceId: string | null;
  onSourceChange: (sourceId: string | null) => void;
  allApplicationSources: ApplicationSource[];
  applicationNumber: string;
  onApplicationNumberChange: (val: string) => void;

  // 2. Fuqaro va yashash ma'lumotlari (AGENTS.md 1.A & 1.B)
  selectedCitizenId: string | null;
  onSelectCitizen: (citizen: Citizen) => void;
  onUnlinkCitizen: () => void;
  matchedCitizens: Citizen[];
  isSearchingCitizens: boolean;
  citizenForm: CitizenWarningFormState;
  onCitizenFormChange: (next: CitizenWarningFormState) => void;
  citizenDistrictId: string | null;
  onCitizenDistrictChange: (districtId: string | null) => void;
  citizenMahallaId: string | null;
  onCitizenMahallaChange: (mahallaId: string | null) => void;
  allDistricts: District[];
  allCitizenMahallas: Neighborhood[];
  isLoadingCitizenMahallas: boolean;
  canWrite: boolean;
  onOpenQuickLocation?: (params: {
    initialRegionId?: string | null;
    initialDistrictId?: string | null;
    initialDistrictQuery?: string;
    initialNeighborhoodQuery?: string;
  }) => void;

  // 3. Yo'naltirilgan tuman va jinoyat turlari (AGENTS.md 1.A)
  selectedDistrictId: string | null;
  districtName: string;
  onTargetDistrictChange: (districtId: string | null, district?: District) => void;
  selectedCrimeId: string | null;
  crimeArticle: string;
  onCrimeChange: (crimeId: string | null) => void;
  sortedCrimes: Crime[];
  allCrimes: Crime[];
  selectedCrimeMethodId: string | null;
  onCrimeMethodChange: (methodId: string | null) => void;
  groupedCrimeMethods: Record<string, CrimeMethod[]>;
  selectedCrimeMethod: CrimeMethod | null;
  activeMethodFields: CrimeMethodField[];
  methodFieldValues: Record<string, string>;
  onMethodFieldValueChange: (fieldKey: string, value: string) => void;

  // 4. Zarar
  hasDamageAmount: boolean;
  damageStatus: DamageStatus | null;
  onDamageStatusChange: (status: DamageStatus | null) => void;
  /** Dialogni yopib, zarar bo'limini ochadi */
  onEnterDamage: () => void;
}

function FieldStatusPill({ filled, required = false }: { filled: boolean; required?: boolean }) {
  if (filled) {
    return (
      <Badge className="bg-success/10 text-success border-success/30 gap-1 text-[10px] py-0 px-1.5 font-semibold">
        <CheckCircle2 className="h-3 w-3" />
        Kiritildi
      </Badge>
    );
  }
  if (required) {
    return (
      <Badge
        variant="outline"
        className="border-danger bg-danger/15 text-danger text-[10px] py-0 px-1.5 font-bold"
      >
        Majburiy *
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-warning/40 bg-warning/10 text-warning text-[10px] py-0 px-1.5 font-medium"
    >
      Kiritilmagan
    </Badge>
  );
}

export function MissingFieldsWarningDialog({
  open,
  onOpenChange,
  missingFields,
  isSubmitting,
  onConfirmSubmit,
  sourceId,
  onSourceChange,
  allApplicationSources,
  applicationNumber,
  onApplicationNumberChange,
  selectedCitizenId,
  onSelectCitizen,
  onUnlinkCitizen,
  matchedCitizens,
  isSearchingCitizens,
  citizenForm,
  onCitizenFormChange,
  citizenDistrictId,
  onCitizenDistrictChange,
  citizenMahallaId,
  onCitizenMahallaChange,
  allDistricts,
  allCitizenMahallas,
  isLoadingCitizenMahallas,
  canWrite,
  onOpenQuickLocation,
  selectedDistrictId,
  districtName,
  onTargetDistrictChange,
  selectedCrimeId,
  crimeArticle,
  onCrimeChange,
  sortedCrimes,
  allCrimes,
  selectedCrimeMethodId,
  onCrimeMethodChange,
  groupedCrimeMethods,
  selectedCrimeMethod,
  activeMethodFields,
  methodFieldValues,
  onMethodFieldValueChange,
  hasDamageAmount,
  damageStatus,
  onDamageStatusChange,
  onEnterDamage,
}: MissingFieldsWarningDialogProps) {
  const missingSet = useMemo(() => new Set(missingFields), [missingFields]);

  const checkInput: MissingFieldsCheckInput = {
    sourceId,
    applicationNumber,
    gender: citizenForm.gender,
    phoneNumber: citizenForm.phone_number,
    passport: citizenForm.passport,
    pinfl: citizenForm.pinfl,
    citizenDistrictId,
    citizenMahallaId,
    citizenAddress: citizenForm.address,
    selectedDistrictId,
    districtName,
    selectedCrimeId,
    crimeArticle,
    selectedCrimeMethodId,
    hasDamageAmount,
    damageStatus,
  };

  const unfilledRequiredKeys = getMissingRequiredFrontendFields(checkInput);
  const hasUnfilledRequired = unfilledRequiredKeys.length > 0;

  const filledCount = missingFields.filter((key) =>
    isRecommendedFieldFilled(key, checkInput),
  ).length;
  const totalMissingCount = missingFields.length;
  const allNowFilled = totalMissingCount > 0 && filledCount === totalMissingCount;

  const isSourceFilled = isRecommendedFieldFilled('source', checkInput);
  const isAppNumFilled = isRecommendedFieldFilled('applicationNumber', checkInput);
  const isGenderFilled = isRecommendedFieldFilled('gender', checkInput);
  const isCitizenDistrictFilled = isRecommendedFieldFilled('citizenDistrict', checkInput);
  const isCitizenMahallaFilled = isRecommendedFieldFilled('citizenMahalla', checkInput);
  const isTargetDistrictFilled = isRecommendedFieldFilled('targetDistrict', checkInput);

  const hasHeaderGroup = missingSet.has('source') || missingSet.has('applicationNumber');
  const hasCitizenGroup =
    missingSet.has('gender') ||
    missingSet.has('phone') ||
    missingSet.has('passport') ||
    missingSet.has('pinfl') ||
    missingSet.has('citizenDistrict') ||
    missingSet.has('citizenMahalla') ||
    missingSet.has('citizenAddress');
  const hasIncidentGroup =
    missingSet.has('targetDistrict') || missingSet.has('crime') || missingSet.has('crimeMethod');

  const currentCitizenDistrict = useMemo(
    () => allDistricts.find((d) => d.id === citizenDistrictId) || null,
    [allDistricts, citizenDistrictId],
  );

  const showCitizenAutocomplete =
    !selectedCitizenId &&
    matchedCitizens.length > 0 &&
    (missingSet.has('phone') || missingSet.has('passport') || missingSet.has('pinfl'));

  const handleSubmitAttempt = () => {
    if (unfilledRequiredKeys.length > 0) {
      const missingNames = unfilledRequiredKeys.map((k) => MISSING_FIELD_LABELS[k]).join(', ');
      toast.error('Majburiy ma’lumotlar to‘ldirilmagan!', {
        description: `Quyidagi qizil rangdagi maydonlarni to‘ldiring: ${missingNames}`,
      });
      const firstKey = unfilledRequiredKeys[0];
      const targetEl = document.querySelector<HTMLElement>(`[data-missing-field="${firstKey}"]`);
      if (targetEl) {
        if (typeof targetEl.scrollIntoView === 'function') {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        const focusable = targetEl.querySelector<HTMLElement>('select, input, button');
        focusable?.focus();
      }
      return;
    }

    onConfirmSubmit();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isSubmitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="w-[94vw] max-w-[94vw] sm:w-[88vw] sm:max-w-[88vw] lg:w-[85vw] lg:max-w-[85vw] max-h-[92vh] overflow-y-auto">
        <DialogHeader className="space-y-2 pr-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="flex items-center gap-2.5 text-base sm:text-lg font-bold text-foreground">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  hasUnfilledRequired
                    ? 'bg-danger/15 text-danger border-danger/40'
                    : 'bg-warning/15 text-warning border-warning/30'
                }`}
              >
                {hasUnfilledRequired ? (
                  <AlertOctagon className="h-5 w-5" />
                ) : (
                  <AlertTriangle className="h-5 w-5" />
                )}
              </span>
              <span>
                {hasUnfilledRequired
                  ? 'Majburiy va muhim ma’lumotlar to‘ldirilmagan'
                  : 'Ba’zi qo‘shimcha ma’lumotlar to‘ldirilmagan'}
              </span>
            </DialogTitle>

            <div className="flex items-center gap-2">
              {hasUnfilledRequired && (
                <Badge
                  variant="outline"
                  className="border-danger bg-danger/15 text-danger font-mono text-xs px-2.5 py-0.5 font-bold"
                >
                  Majburiy qoldi: {unfilledRequiredKeys.length} ta
                </Badge>
              )}
              <Badge
                variant="outline"
                className={
                  allNowFilled
                    ? 'border-success/40 bg-success/10 text-success font-mono text-xs px-2.5 py-0.5'
                    : 'border-warning/40 bg-warning/10 text-warning font-mono text-xs px-2.5 py-0.5'
                }
              >
                {filledCount} / {totalMissingCount} to‘ldirildi
              </Badge>
            </div>
          </div>

          <DialogDescription
            className={`text-xs sm:text-sm leading-relaxed ${
              hasUnfilledRequired ? 'text-danger font-medium' : 'text-muted-foreground'
            }`}
          >
            {hasUnfilledRequired
              ? 'Qizil rang bilan belgilangan majburiy (*) ma’lumotlarni kiritish shart! Qolgan tavsiyaviy maydonlarni esa ixtiyoriy ravishda to‘ldirishingiz mumkin.'
              : 'Barcha majburiy maydonlar to‘ldirilgan. Quyidagi ixtiyoriy ma’lumotlarni to‘ldirib yoki to‘ldirmasdan ham arizani saqlab yuborishingiz mumkin.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* 1-GURUH: MANBA VA ARIZA RAQAMI */}
          {hasHeaderGroup && (
            <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2">
                <FileText className="h-4 w-4 text-primary shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Ariza rekvizitlari va manbasi
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {missingSet.has('source') && (
                  <div data-missing-field="source" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="warning-source-select"
                        className={`text-xs font-semibold flex items-center gap-1.5 ${
                          !isSourceFilled ? 'text-danger ' : 'text-foreground'
                        }`}
                      >
                        <Radio
                          className={`h-3.5 w-3.5 ${
                            !isSourceFilled ? 'text-danger' : 'text-primary'
                          }`}
                        />
                        <span>
                          Murojaat manbasi <span className="text-danger">*</span>
                        </span>
                      </label>
                      <FieldStatusPill filled={isSourceFilled} required />
                    </div>
                    <select
                      id="warning-source-select"
                      value={sourceId || ''}
                      onChange={(e) => onSourceChange(e.target.value || null)}
                      className={`h-10 w-full rounded-md border px-3 py-2 text-xs font-semibold shadow-xs focus:outline-none focus:ring-2 cursor-pointer transition-colors ${
                        !isSourceFilled
                          ? 'border-danger bg-danger/5 text-danger ring-2 ring-danger/20 focus:ring-danger'
                          : 'border-input bg-background text-foreground focus:ring-ring'
                      }`}
                    >
                      <option value="">-- MANBANI TANLANG --</option>
                      {allApplicationSources.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.name}
                        </option>
                      ))}
                    </select>
                    {!isSourceFilled && (
                      <p className="text-[11px] font-semibold text-danger">
                        Murojaat manbasini tanlash majburiy
                      </p>
                    )}
                  </div>
                )}

                {missingSet.has('applicationNumber') && (
                  <div data-missing-field="applicationNumber" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="warning-app-number-input"
                        className="text-xs font-semibold text-foreground"
                      >
                        Ariza raqami
                      </label>
                      <FieldStatusPill filled={isAppNumFilled} />
                    </div>
                    <div className="flex items-center gap-2 h-10 bg-background border border-input rounded-md px-3 shadow-xs transition-colors focus-within:ring-2 focus-within:ring-ring">
                      <span className="text-xs font-bold font-mono text-primary">№</span>
                      <Input
                        id="warning-app-number-input"
                        value={applicationNumber}
                        onChange={(e) => onApplicationNumberChange(e.target.value.toUpperCase())}
                        placeholder="ARIZA RAQAMI (IXTIYORIY)"
                        className="h-8 w-full border-0 p-0 text-xs font-mono font-bold focus-visible:ring-0 bg-transparent uppercase text-foreground placeholder:text-muted-foreground/60"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2-GURUH: FUQARO SHAXSIY VA YASHASH MA'LUMOTLARI */}
          {hasCitizenGroup && (
            <div className="rounded-xl border border-danger/24 bg-danger/5 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/21 pb-2">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-danger shrink-0" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Fuqaro shaxsiy va yashash ma’lumotlari
                  </h3>
                </div>

                {selectedCitizenId && (
                  <Badge className="bg-success/10 text-success border-success/30 gap-1.5 text-[11px] py-0.5 px-2">
                    <CheckCircle2 className="h-3 w-3" />
                    Bazadagi fuqaro biriktirildi
                    <button
                      type="button"
                      onClick={onUnlinkCitizen}
                      className="ml-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Bog‘lanishni bekor qilish"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
              </div>

              {(missingSet.has('gender') ||
                missingSet.has('phone') ||
                missingSet.has('passport') ||
                missingSet.has('pinfl')) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
                  {missingSet.has('gender') && (
                    <div data-missing-field="gender" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            !isGenderFilled ? 'text-danger ' : 'text-foreground'
                          }`}
                        >
                          Jinsi <span className="text-danger">*</span>
                        </span>
                        <FieldStatusPill filled={isGenderFilled} required />
                      </div>
                      <div className="grid grid-cols-2 gap-2 h-10">
                        <button
                          type="button"
                          onClick={() =>
                            onCitizenFormChange({
                              ...citizenForm,
                              gender: citizenForm.gender === 'male' ? '' : 'male',
                            })
                          }
                          className={`h-full flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                            citizenForm.gender === 'male'
                              ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                              : !isGenderFilled
                                ? 'border-danger bg-danger/6 text-danger ring-2 ring-danger/20 hover:bg-danger/10'
                                : 'bg-background hover:bg-muted text-foreground border-input'
                          }`}
                        >
                          <MaleIcon className="h-3.5 w-3.5" /> Erkak
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onCitizenFormChange({
                              ...citizenForm,
                              gender: citizenForm.gender === 'female' ? '' : 'female',
                            })
                          }
                          className={`h-full flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                            citizenForm.gender === 'female'
                              ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                              : !isGenderFilled
                                ? 'border-danger bg-danger/6 text-danger ring-2 ring-danger/20 hover:bg-danger/10'
                                : 'bg-background hover:bg-muted text-foreground border-input'
                          }`}
                        >
                          <FemaleIcon className="h-3.5 w-3.5" /> Ayol
                        </button>
                      </div>
                      {!isGenderFilled && (
                        <p className="text-[11px] font-semibold text-danger">
                          Jinsini tanlash majburiy
                        </p>
                      )}
                    </div>
                  )}

                  {missingSet.has('phone') && (
                    <div data-missing-field="phone" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Telefon raqami
                        </span>
                        <FieldStatusPill filled={isRecommendedFieldFilled('phone', checkInput)} />
                      </div>
                      <PhoneInput
                        value={citizenForm.phone_number}
                        onChange={(val) =>
                          onCitizenFormChange({ ...citizenForm, phone_number: val })
                        }
                      />
                    </div>
                  )}

                  {missingSet.has('passport') && (
                    <div data-missing-field="passport" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="warning-passport-input"
                          className="text-xs font-semibold text-foreground"
                        >
                          Pasport seriya va raqami
                        </label>
                        <FieldStatusPill
                          filled={isRecommendedFieldFilled('passport', checkInput)}
                        />
                      </div>
                      <Input
                        id="warning-passport-input"
                        placeholder="AA1234567"
                        value={citizenForm.passport}
                        onChange={(e) =>
                          onCitizenFormChange({
                            ...citizenForm,
                            passport: e.target.value.toUpperCase(),
                          })
                        }
                        className="h-10 text-xs font-mono uppercase font-bold bg-background"
                      />
                    </div>
                  )}

                  {missingSet.has('pinfl') && (
                    <div data-missing-field="pinfl" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="warning-pinfl-input"
                          className="text-xs font-semibold text-foreground"
                        >
                          JSHSHIR (PINFL - 14 ta raqam)
                        </label>
                        <FieldStatusPill filled={isRecommendedFieldFilled('pinfl', checkInput)} />
                      </div>
                      <Input
                        id="warning-pinfl-input"
                        placeholder="30101901234567"
                        maxLength={14}
                        value={citizenForm.pinfl}
                        onChange={(e) =>
                          onCitizenFormChange({
                            ...citizenForm,
                            pinfl: e.target.value.replace(/\D/g, '').slice(0, 14),
                          })
                        }
                        className="h-10 text-xs font-mono uppercase bg-background"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* AGENTS.md 1.B: Fuqaro bazada topilsa jonli biriktirish taklifi */}
              {showCitizenAutocomplete && (
                <div className="rounded-xl border border-primary/30 bg-popover text-popover-foreground p-2.5 space-y-1.5 shadow-sm">
                  <div className="text-[11px] font-semibold text-muted-foreground px-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-primary">
                      <Sparkles className="h-3.5 w-3.5" />
                      Bazada mos kelgan fuqarolar ({matchedCitizens.length} ta topildi — tanlab
                      biriktirishingiz mumkin):
                    </span>
                    {isSearchingCitizens && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    )}
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {matchedCitizens.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCitizen(c)}
                        className="w-full p-2 rounded-lg hover:bg-muted/80 cursor-pointer transition flex items-center justify-between gap-3 text-xs border border-transparent hover:border-primary/25 text-left"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-foreground">
                              {c.full_name?.trim() || 'Ismsiz fuqaro'}
                            </span>
                            {c.passport && (
                              <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 bg-primary/10 text-primary rounded">
                                {c.passport}
                              </span>
                            )}
                          </div>
                          {c.address && (
                            <p className="text-[11px] text-muted-foreground truncate">
                              {c.address}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0 font-mono text-[11px] text-muted-foreground">
                          {c.phone_number || 'Tel yo‘q'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(missingSet.has('citizenDistrict') ||
                missingSet.has('citizenMahalla') ||
                missingSet.has('citizenAddress')) && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                  {missingSet.has('citizenDistrict') && (
                    <div data-missing-field="citizenDistrict" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold flex items-center gap-1.5 ${
                            !isCitizenDistrictFilled ? 'text-danger ' : 'text-foreground'
                          }`}
                        >
                          <MapPin
                            className={`h-3.5 w-3.5 ${
                              !isCitizenDistrictFilled ? 'text-danger' : 'text-primary'
                            }`}
                          />
                          <span>
                            Yashash tumani <span className="text-danger">*</span>
                          </span>
                        </span>
                        <FieldStatusPill filled={isCitizenDistrictFilled} required />
                      </div>
                      <DistrictSearchSelect
                        districts={allDistricts}
                        value={citizenDistrictId}
                        onChange={(dId) => {
                          onCitizenDistrictChange(dId);
                          onCitizenMahallaChange(null);
                        }}
                        groupedByRegion
                        inlineDropdown
                        invalid={!isCitizenDistrictFilled}
                        onQuickAdd={
                          canWrite && onOpenQuickLocation
                            ? (q) => onOpenQuickLocation({ initialDistrictQuery: q })
                            : undefined
                        }
                        placeholder="-- TUMANNI TANLANG --"
                        searchPlaceholder="Tuman yoki viloyat nomini qidiring..."
                      />
                      {!isCitizenDistrictFilled && (
                        <p className="text-[11px] font-semibold text-danger">
                          Yashash tumanini tanlash majburiy
                        </p>
                      )}
                    </div>
                  )}

                  {missingSet.has('citizenMahalla') && (
                    <div data-missing-field="citizenMahalla" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold flex items-center gap-1.5 min-w-0 ${
                            !isCitizenMahallaFilled ? 'text-danger ' : 'text-foreground'
                          }`}
                        >
                          <Building2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              !isCitizenMahallaFilled ? 'text-danger' : 'text-primary'
                            }`}
                          />
                          <span className="truncate">
                            Yashash mahallasi
                            {!missingSet.has('citizenDistrict') && currentCitizenDistrict?.name
                              ? ` (${currentCitizenDistrict.name})`
                              : ''}{' '}
                            <span className="text-danger">*</span>
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canWrite && onOpenQuickLocation && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenQuickLocation({
                                  initialRegionId: currentCitizenDistrict?.region_id || null,
                                  initialDistrictId: citizenDistrictId || null,
                                })
                              }
                              className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              Qo‘shish
                            </button>
                          )}
                          <FieldStatusPill filled={isCitizenMahallaFilled} required />
                        </div>
                      </div>
                      <MahallaSearchSelect
                        mahallas={allCitizenMahallas}
                        value={citizenMahallaId}
                        disabled={!citizenDistrictId}
                        isLoading={isLoadingCitizenMahallas}
                        inlineDropdown
                        invalid={!isCitizenMahallaFilled}
                        onChange={(mId) => onCitizenMahallaChange(mId)}
                        onQuickAdd={
                          canWrite && onOpenQuickLocation
                            ? (q) =>
                                onOpenQuickLocation({
                                  initialRegionId: currentCitizenDistrict?.region_id || null,
                                  initialDistrictId: citizenDistrictId || null,
                                  initialNeighborhoodQuery: q,
                                })
                            : undefined
                        }
                        placeholder="-- MAHALLANI TANLANG --"
                        disabledPlaceholder="AVVAL TUMANNI TANLANG..."
                        searchPlaceholder="Mahalla nomini qidiring..."
                      />
                      {!isCitizenMahallaFilled && (
                        <p className="text-[11px] font-semibold text-danger">
                          Yashash mahallasini tanlash majburiy
                        </p>
                      )}
                    </div>
                  )}

                  {missingSet.has('citizenAddress') && (
                    <div
                      data-missing-field="citizenAddress"
                      className="space-y-1.5 md:col-span-2 lg:col-span-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="warning-citizen-address-input"
                          className="text-xs font-semibold text-foreground truncate"
                        >
                          Aniq yashash manzili (ko‘cha, uy, xonadon)
                        </label>
                        <FieldStatusPill
                          filled={isRecommendedFieldFilled('citizenAddress', checkInput)}
                        />
                      </div>
                      <Input
                        id="warning-citizen-address-input"
                        placeholder="A. Temur ko'chasi, 9-MAVZE, 12-UY, 45-XONADON..."
                        value={citizenForm.address}
                        onChange={(e) =>
                          onCitizenFormChange({
                            ...citizenForm,
                            address: e.target.value.toUpperCase(),
                          })
                        }
                        className="h-10 text-xs uppercase bg-background"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3-GURUH: ARIZA YO'NALTIRILGAN TUMAN VA JINOYAT TURLARI */}
          {hasIncidentGroup && (
            <div className="rounded-xl border border-orange-200/70 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-950/15 p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-orange-200/60 dark:border-orange-900/40 pb-2">
                <MapPin className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Yo‘naltirilgan tuman va jinoyat turlari
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                {missingSet.has('targetDistrict') && (
                  <div data-missing-field="targetDistrict" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold flex items-center gap-1.5 ${
                          !isTargetDistrictFilled ? 'text-danger ' : 'text-foreground'
                        }`}
                      >
                        <MapPin
                          className={`h-3.5 w-3.5 ${
                            !isTargetDistrictFilled ? 'text-danger' : 'text-primary'
                          }`}
                        />
                        <span>
                          Ariza yo‘naltirilgan tuman <span className="text-danger">*</span>
                        </span>
                      </span>
                      <FieldStatusPill filled={isTargetDistrictFilled} required />
                    </div>
                    <DistrictSearchSelect
                      districts={allDistricts}
                      value={selectedDistrictId}
                      onChange={(dId, found) => onTargetDistrictChange(dId, found)}
                      onlyRegionCode="QASHQADARYO"
                      inlineDropdown
                      invalid={!isTargetDistrictFilled}
                      placeholder="-- TUMANNI TANLANG --"
                      searchPlaceholder="Qashqadaryo tumanini qidiring..."
                    />
                    {!isTargetDistrictFilled && (
                      <p className="text-[11px] font-semibold text-danger">
                        Ariza yo‘naltirilgan tumanni tanlash majburiy
                      </p>
                    )}
                  </div>
                )}

                {missingSet.has('crime') && (
                  <div data-missing-field="crime" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="warning-crime-select"
                        className="text-xs font-semibold text-foreground flex items-center gap-1.5"
                      >
                        <BookmarkCheck className="h-3.5 w-3.5 text-primary" />
                        Jinoyat turi
                      </label>
                      <FieldStatusPill filled={isRecommendedFieldFilled('crime', checkInput)} />
                    </div>
                    <select
                      id="warning-crime-select"
                      value={selectedCrimeId || ''}
                      onChange={(e) => onCrimeChange(e.target.value || null)}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold uppercase shadow-xs focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                    >
                      <option value="">-- JINOYAT TURINI TANLANG --</option>
                      {sortedCrimes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {(c.article || c.title || '').toUpperCase()}
                        </option>
                      ))}
                      {selectedCrimeId && !allCrimes.some((c) => c.id === selectedCrimeId) && (
                        <option value={selectedCrimeId}>
                          {crimeArticle.toUpperCase() || 'BIRIKTIRILGAN JINOYAT TURI'}
                        </option>
                      )}
                    </select>
                  </div>
                )}

                {missingSet.has('crimeMethod') && (
                  <div
                    data-missing-field="crimeMethod"
                    className="space-y-1.5 md:col-span-2 lg:col-span-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="warning-crime-method-select"
                        className="text-xs font-semibold text-foreground flex items-center gap-1.5"
                      >
                        <Layers className="h-3.5 w-3.5 text-primary" />
                        Jinoyat sodir etish usuli
                      </label>
                      <FieldStatusPill
                        filled={isRecommendedFieldFilled('crimeMethod', checkInput)}
                      />
                    </div>
                    <select
                      id="warning-crime-method-select"
                      value={selectedCrimeMethodId || ''}
                      onChange={(e) => onCrimeMethodChange(e.target.value || null)}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                    >
                      <option value="">-- JINOYAT SODIR ETISH USULINI TANLANG --</option>
                      {Object.entries(groupedCrimeMethods).map(([groupName, methods]) => (
                        <optgroup
                          key={groupName}
                          label={groupName}
                          className="font-bold text-foreground"
                        >
                          {methods.map((m) => (
                            <option key={m.id} value={m.id} className="font-normal py-1">
                              {m.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {missingSet.has('crimeMethod') && activeMethodFields.length > 0 && (
                <div className="p-3 rounded-lg border border-primary/25 bg-background/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-primary">
                      Usul bo‘yicha qo‘shimcha ma’lumotlar ({selectedCrimeMethod?.name})
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {activeMethodFields.length} ta maydon
                    </Badge>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeMethodFields.map((mf) => {
                      const fieldKey = mf.key || mf.label;
                      const val = methodFieldValues[fieldKey] || '';
                      return (
                        <div
                          key={fieldKey}
                          className={`space-y-1 ${
                            mf.field_type === 'TEXT' ? 'sm:col-span-2 lg:col-span-3' : ''
                          }`}
                        >
                          <label className="text-xs font-medium text-foreground">
                            {mf.label}
                            {mf.is_required && <span className="text-danger ml-0.5">*</span>}
                          </label>
                          {mf.field_type === 'SELECT' &&
                          Array.isArray(mf.options) &&
                          mf.options.length > 0 ? (
                            <select
                              value={val}
                              onChange={(e) => onMethodFieldValueChange(fieldKey, e.target.value)}
                              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                            >
                              <option value="">-- Tanlang --</option>
                              {mf.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : mf.field_type === 'TEXT' ? (
                            <textarea
                              rows={2}
                              value={val}
                              placeholder={mf.placeholder || ''}
                              onChange={(e) => onMethodFieldValueChange(fieldKey, e.target.value)}
                              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                            />
                          ) : (
                            <Input
                              type={
                                mf.field_type === 'NUMBER'
                                  ? 'number'
                                  : mf.field_type === 'DATE'
                                    ? 'date'
                                    : mf.field_type === 'URL'
                                      ? 'url'
                                      : 'text'
                              }
                              value={val}
                              placeholder={mf.placeholder || ''}
                              onChange={(e) => onMethodFieldValueChange(fieldKey, e.target.value)}
                              className="h-9 text-xs bg-background"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          {/* 4-GURUH: ZARAR */}
          {missingSet.has('damage') && (
            <div
              data-missing-field="damage"
              className={`rounded-xl border p-4 space-y-3 ${
                isRecommendedFieldFilled('damage', checkInput)
                  ? 'border-border/80 bg-muted/20'
                  : 'border-danger/40 bg-danger/5'
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                  <Banknote className="h-4 w-4 text-primary shrink-0" />
                  Zarar
                </h3>
                <FieldStatusPill filled={isRecommendedFieldFilled('damage', checkInput)} required />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onEnterDamage}
                  className="h-8 text-xs cursor-pointer"
                >
                  Zararni kiritish
                </Button>
                <DamageStatusButtons value={damageStatus} onChange={onDamageStatusChange} />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="sm:justify-between items-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="h-10 text-xs font-semibold px-4 cursor-pointer w-full sm:w-auto"
          >
            Formaga qaytish
          </Button>

          <Button
            type="button"
            onClick={handleSubmitAttempt}
            disabled={isSubmitting}
            className={`h-10 text-xs font-bold px-6 gap-2 shadow-md cursor-pointer w-full sm:w-auto ${
              hasUnfilledRequired
                ? 'bg-danger hover:bg-danger/85 text-danger-foreground shadow-danger/20'
                : 'bg-primary hover:bg-primary/90 text-primary-foreground'
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Yaratilmoqda...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>
                  {hasUnfilledRequired
                    ? `Majburiy maydonlarni to‘ldiring (${unfilledRequiredKeys.length})`
                    : filledCount === 0
                      ? 'To‘ldirmasdan yaratish'
                      : allNowFilled
                        ? 'Arizani saqlash va yaratish'
                        : 'Shu holatda saqlash va yaratish'}
                </span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
