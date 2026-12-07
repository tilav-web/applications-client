import { useQuery } from '@tanstack/react-query';
import { CreditCard, Phone, RotateCcw, Save, UserCheck } from 'lucide-react';
import { useState } from 'react';

import {
  type CitizenEditorValue,
  CitizenInlineEditor,
  hasAnyCitizenField,
} from '@/components/cards/citizen-inline-editor';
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
import { PhoneInput } from '@/components/ui/phone-input';
import { toast } from '@/components/ui/sonner';
import { districtsApi } from '@/lib/api';
import { formatCardNumberDisplay, formatPhoneDisplay } from '@/lib/formatters';
import type { CardPhoneLinkType, District } from '@/types/models';

const EMPTY_DISTRICTS: District[] = [];

export const EMPTY_CITIZEN_EDITOR_VALUE: CitizenEditorValue = {
  citizenId: null,
  detach: false,
  fields: {},
};

export function isOwnerValueFilled(val?: CitizenEditorValue | null): boolean {
  if (!val || val.detach) return false;
  return Boolean(val.citizenId || hasAnyCitizenField(val.fields));
}

export function getOwnerSummaryLabel(val?: CitizenEditorValue | null): string {
  if (!val || val.detach) return '';
  const parts: string[] = [];
  if (val.fields.full_name?.trim()) parts.push(val.fields.full_name.trim());
  if (val.fields.passport?.trim()) parts.push(val.fields.passport.trim());
  if (val.fields.pinfl?.trim()) parts.push(`JShShIR: ${val.fields.pinfl.trim()}`);
  if (parts.length > 0) return parts.join(' · ');
  if (val.citizenId) return 'Bazadagi fuqaro';
  if (hasAnyCitizenField(val.fields)) return 'Qisman ma‘lumot kiritilgan';
  return '';
}

export interface TransferPartyOwnerDialogSaveResult {
  owner: CitizenEditorValue;
  phoneNumber?: string;
  phoneLinkType?: CardPhoneLinkType;
}

export interface TransferPartyOwnerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'card-owner' | 'phone-owner';
  roleLabel: string;
  cardNumber?: string;
  cardFullNameHint?: string;
  phoneNumber?: string;
  phoneLinkType?: CardPhoneLinkType;
  initialOwner?: CitizenEditorValue | null;
  cardOwnerPreset?: CitizenEditorValue | null;
  applicantPreset?: CitizenEditorValue | null;
  districts?: District[];
  onSave: (result: TransferPartyOwnerDialogSaveResult) => void;
}

interface DialogBodyProps {
  mode: 'card-owner' | 'phone-owner';
  roleLabel: string;
  cardNumber?: string;
  cardFullNameHint?: string;
  initialPhoneNumber?: string;
  initialPhoneLinkType?: CardPhoneLinkType;
  initialOwner?: CitizenEditorValue | null;
  cardOwnerPreset?: CitizenEditorValue | null;
  applicantPreset?: CitizenEditorValue | null;
  districts: District[];
  onClose: () => void;
  onSave: (result: TransferPartyOwnerDialogSaveResult) => void;
}

function TransferPartyOwnerDialogBody({
  mode,
  roleLabel,
  cardNumber,
  cardFullNameHint,
  initialPhoneNumber,
  initialPhoneLinkType,
  initialOwner,
  cardOwnerPreset,
  applicantPreset,
  districts,
  onClose,
  onSave,
}: DialogBodyProps) {
  const isPhoneMode = mode === 'phone-owner';

  const [phoneVal, setPhoneVal] = useState(initialPhoneNumber || '');
  const [linkType, setLinkType] = useState<CardPhoneLinkType>(
    initialPhoneLinkType || 'SMS_INFORMING',
  );
  const [ownerState, setOwnerState] = useState<CitizenEditorValue>(() => {
    if (initialOwner && (initialOwner.citizenId || hasAnyCitizenField(initialOwner.fields))) {
      return {
        citizenId: initialOwner.citizenId,
        detach: Boolean(initialOwner.detach),
        fields: { ...initialOwner.fields },
      };
    }
    if (!isPhoneMode && cardFullNameHint?.trim()) {
      return {
        citizenId: null,
        detach: false,
        fields: { full_name: cardFullNameHint.trim() },
      };
    }
    return {
      citizenId: null,
      detach: false,
      fields: {},
    };
  });

  const canUseCardOwnerPreset = isPhoneMode && isOwnerValueFilled(cardOwnerPreset);
  const canUseApplicantPreset = isOwnerValueFilled(applicantPreset);

  const handleApplyCardOwner = () => {
    if (!cardOwnerPreset) return;
    setOwnerState({
      citizenId: cardOwnerPreset.citizenId,
      detach: false,
      fields: { ...cardOwnerPreset.fields },
    });
    toast.info('Karta egasi ma‘lumotlari telefon egasiga ko‘chirildi');
  };

  const handleApplyApplicant = () => {
    if (!applicantPreset) return;
    setOwnerState({
      citizenId: applicantPreset.citizenId,
      detach: false,
      fields: { ...applicantPreset.fields },
    });
    toast.info('Arizachi ma‘lumotlari biriktirildi');
  };

  const handleClear = () => {
    setOwnerState({
      citizenId: null,
      detach: Boolean(initialOwner?.citizenId),
      fields: {},
    });
  };

  const handleConfirm = () => {
    onSave({
      owner: ownerState,
      ...(isPhoneMode ? { phoneNumber: phoneVal, phoneLinkType: linkType } : {}),
    });
    onClose();
  };

  const formattedCard = cardNumber ? formatCardNumberDisplay(cardNumber) : '';
  const formattedPhone = phoneVal ? `+998 ${formatPhoneDisplay(phoneVal)}` : '';

  return (
    <>
      <DialogHeader className="border-b border-border/60 pb-3">
        <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
          {isPhoneMode ? (
            <Phone className="h-4 w-4 text-primary shrink-0" />
          ) : (
            <CreditCard className="h-4 w-4 text-primary shrink-0" />
          )}
          <span>
            {isPhoneMode ? 'Telefon raqam egasi ma‘lumotlari' : 'Karta raqami egasi ma‘lumotlari'}
          </span>
          <Badge variant="outline" className="text-[10.5px] font-semibold">
            {roleLabel}
          </Badge>
          {!isPhoneMode && formattedCard && (
            <Badge variant="secondary" className="font-mono text-[11px] font-bold">
              {formattedCard}
            </Badge>
          )}
          {isPhoneMode && formattedPhone && (
            <Badge variant="secondary" className="font-mono text-[11px] font-bold">
              {formattedPhone}
            </Badge>
          )}
        </DialogTitle>
        <DialogDescription className="text-xs">
          {isPhoneMode
            ? 'Ushbu telefon raqamiga tegishli fuqaroni bazadan topib biriktiring yoki ma‘lumotlarini kiriting. Hech bir maydon majburiy emas.'
            : 'Ushbu plastik karta egasini bazadan topib biriktiring yoki aniqlangan ma‘lumotlarini kiriting. Hech bir maydon majburiy emas.'}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4 py-1">
        {isPhoneMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg border border-border/70 bg-muted/20">
            <div>
              <label className="text-[11px] font-semibold text-foreground block mb-1">
                Kartaga bog‘langan telefon raqam
              </label>
              <PhoneInput value={phoneVal} onChange={setPhoneVal} className="h-9" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-foreground block mb-1">
                Bog‘lanish turi
              </label>
              <select
                value={linkType}
                onChange={(e) => setLinkType(e.target.value as CardPhoneLinkType)}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer"
              >
                <option value="SMS_INFORMING">SMS-xabarnoma</option>
                <option value="MOBILE_BANKING">Mobil ilova (Payme/Click/Bank)</option>
                <option value="CONTACT">Aloqa raqami</option>
                <option value="OTHER">Boshqa</option>
              </select>
            </div>
          </div>
        )}

        {(canUseCardOwnerPreset || canUseApplicantPreset) && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60">
            <span className="text-[11px] text-blue-800 dark:text-blue-200">
              Tezkor to‘ldirish: mavjud shaxs ma‘lumotlarini nusxalash
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {canUseCardOwnerPreset && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApplyCardOwner}
                  className="h-7 px-2 text-[11px] gap-1 border-blue-300 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-200 cursor-pointer"
                >
                  <UserCheck className="h-3 w-3" />
                  Karta egasining o‘zi
                </Button>
              )}
              {canUseApplicantPreset && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApplyApplicant}
                  className="h-7 px-2 text-[11px] gap-1 border-blue-300 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-200 cursor-pointer"
                >
                  <UserCheck className="h-3 w-3" />
                  Arizachining o‘zi
                </Button>
              )}
            </div>
          </div>
        )}

        <CitizenInlineEditor
          value={ownerState}
          onChange={setOwnerState}
          districts={districts}
          title={isPhoneMode ? 'Telefon egasi (Fuqaro)' : 'Karta egasi (Fuqaro)'}
          inlineDropdown
          compact
        />
      </div>

      <DialogFooter className="border-t border-border/60 pt-3 flex-row items-center justify-between sm:justify-between gap-2">
        <div>
          {(ownerState.citizenId || hasAnyCitizenField(ownerState.fields)) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-destructive gap-1 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Tozalash
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 text-xs cursor-pointer"
          >
            Bekor qilish
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            className="h-8 text-xs gap-1.5 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            Saqlash
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

export function TransferPartyOwnerDialog({
  open,
  onOpenChange,
  mode,
  roleLabel,
  cardNumber,
  cardFullNameHint,
  phoneNumber,
  phoneLinkType,
  initialOwner,
  cardOwnerPreset,
  applicantPreset,
  districts,
  onSave,
}: TransferPartyOwnerDialogProps) {
  const shouldFetchDistricts = open && !districts;
  const { data: districtsData } = useQuery({
    queryKey: ['districts-autocomplete'],
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    enabled: shouldFetchDistricts,
    staleTime: 10 * 60_000,
  });

  const effectiveDistricts = districts ?? districtsData?.items ?? EMPTY_DISTRICTS;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        {open && (
          <TransferPartyOwnerDialogBody
            mode={mode}
            roleLabel={roleLabel}
            cardNumber={cardNumber}
            cardFullNameHint={cardFullNameHint}
            initialPhoneNumber={phoneNumber}
            initialPhoneLinkType={phoneLinkType}
            initialOwner={initialOwner}
            cardOwnerPreset={cardOwnerPreset}
            applicantPreset={applicantPreset}
            districts={effectiveDistricts}
            onClose={() => onOpenChange(false)}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
