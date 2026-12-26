import { Building2, CheckCircle2, Loader2, MapPin, Plus, Sparkles, User, X } from 'lucide-react';
import { memo, type RefObject } from 'react';

import { Badge } from '@/components/ui/badge';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { FemaleIcon, MaleIcon } from '@/components/ui/gender-icons';
import { Input } from '@/components/ui/input';
import { MahallaSearchSelect } from '@/components/ui/mahalla-search-select';
import { PhoneInput } from '@/components/ui/phone-input';
import { WatchHitBadge } from '@/components/watch-notes/watch-hit-badge';
import { formatDateDMY } from '@/lib/date';
import { isCrossScriptMatch } from '@/lib/transliterate';
import type { Citizen, District, Neighborhood } from '@/types/models';

export interface CitizenFormState {
  full_name: string;
  passport: string;
  phone_number: string;
  pinfl: string;
  address: string;
  birth_date: string;
  gender: '' | 'male' | 'female';
}

export interface QuickLocationOpenPayload {
  open: true;
  initialRegionId?: string | null;
  initialDistrictId?: string | null;
  initialDistrictQuery?: string;
  initialNeighborhoodQuery?: string;
}

interface CitizenProfileSectionProps {
  applicationNumber: string;
  onApplicationNumberChange: (val: string) => void;
  selectedCitizenId: string | null;
  isEditMode: boolean;
  onUnlinkCitizen: () => void;
  citizenPopoverRef: RefObject<HTMLDivElement | null>;
  citizenForm: CitizenFormState;
  onCitizenFormChange: (next: CitizenFormState) => void;
  showRequiredRed: boolean;
  showCitizenPopover: boolean;
  onShowCitizenPopoverChange: (open: boolean) => void;
  allDistricts: District[];
  citizenDistrictId: string | null;
  onCitizenDistrictChange: (districtId: string | null) => void;
  allCitizenMahallas: Neighborhood[];
  citizenMahallaId: string | null;
  onCitizenMahallaChange: (mahallaId: string | null) => void;
  isLoadingCitizenMahallas: boolean;
  canWrite: boolean;
  onOpenQuickLocation: (payload: QuickLocationOpenPayload) => void;
  matchedCitizens: Citizen[];
  isSearchingCitizens: boolean;
  debouncedCitizenFullName: string;
  onSelectCitizen: (c: Citizen) => void;
}

export const CitizenProfileSection = memo(function CitizenProfileSection({
  applicationNumber,
  onApplicationNumberChange,
  selectedCitizenId,
  isEditMode,
  onUnlinkCitizen,
  citizenPopoverRef,
  citizenForm,
  onCitizenFormChange,
  showRequiredRed,
  showCitizenPopover,
  onShowCitizenPopoverChange,
  allDistricts,
  citizenDistrictId,
  onCitizenDistrictChange,
  allCitizenMahallas,
  citizenMahallaId,
  onCitizenMahallaChange,
  isLoadingCitizenMahallas,
  canWrite,
  onOpenQuickLocation,
  matchedCitizens,
  isSearchingCitizens,
  debouncedCitizenFullName,
  onSelectCitizen,
}: CitizenProfileSectionProps) {
  return (
    <div
      data-agent-section="citizen"
      className="p-5 sm:p-6 space-y-4 bg-danger/10 transition-colors"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-danger/24 pb-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-danger/15 text-danger">
              <User className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-foreground whitespace-nowrap">
              1. Arizachi Shaxsiy Ma‘lumotlar
            </h2>
          </div>

          <div className="flex flex-col gap-1 min-w-[260px] sm:w-80">
            <div className="flex items-center gap-2 bg-background border border-input rounded-lg px-3 py-1.5 shadow-sm transition-colors">
              <span className="text-xs font-bold font-mono text-primary">№</span>
              <Input
                id="application-number-input"
                value={applicationNumber}
                onChange={(e) => onApplicationNumberChange(e.target.value.toUpperCase())}
                placeholder="ARIZA RAQAMI (IXTIYORIY)"
                className="h-7 w-full border-0 p-0 text-xs font-mono font-bold focus-visible:ring-0 bg-transparent uppercase text-foreground placeholder:text-muted-foreground/60"
              />
            </div>
          </div>
        </div>

        {selectedCitizenId ? (
          <Badge
            className={`${
              isEditMode
                ? 'bg-info/10 text-info border-info/30'
                : 'bg-success/10 text-success border-success/30'
            } gap-1.5 text-xs py-1 px-2.5 shrink-0`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {isEditMode ? 'Biriktirilgan fuqaro (tahrirlanmoqda)' : 'Bazadagi fuqaro biriktirildi'}
            <button
              type="button"
              onClick={onUnlinkCitizen}
              className="ml-1 text-muted-foreground hover:text-foreground cursor-pointer"
              title="Bog‘lanishni bekor qilish / Boshqa fuqaro tanlash"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="text-[11px] text-muted-foreground shrink-0 border-dashed"
          >
            Yangi fuqaro sifatida qayd etiladi
          </Badge>
        )}
      </div>

      <div ref={citizenPopoverRef} className="relative space-y-4 pt-1">
        {/* 1-Qator: To'liq F.I.SH. */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">
            To‘liq F.I.SH. (Familiya Ism Otasining ismi) *
          </label>
          <Input
            placeholder="FAMILIYA ISM OTASINING ISMI (Masalan: ALIYEV VALIJON KARIMOVICH)"
            value={citizenForm.full_name}
            onFocus={() => {
              if (!selectedCitizenId) onShowCitizenPopoverChange(true);
            }}
            onChange={(e) => {
              onCitizenFormChange({ ...citizenForm, full_name: e.target.value });
              if (!selectedCitizenId) onShowCitizenPopoverChange(true);
            }}
            className="h-10 text-xs uppercase font-medium"
          />
        </div>

        {/* 2-Qator: Tug‘ilgan sana, Jinsi, Telefon raqami */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center justify-between">
              <span>Tug‘ilgan Sana</span>
              <span className="text-[10px] text-muted-foreground font-normal">Ixtiyoriy</span>
            </label>
            <Input
              type="date"
              value={citizenForm.birth_date}
              onChange={(e) => {
                onCitizenFormChange({ ...citizenForm, birth_date: e.target.value });
              }}
              className="h-10 text-xs font-medium cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <label
              className={`text-xs font-semibold flex items-center justify-between ${
                showRequiredRed && !citizenForm.gender ? 'text-danger ' : 'text-foreground'
              }`}
            >
              <span>
                Jinsi <span className="text-danger">*</span>
              </span>
            </label>
            <div className="grid grid-cols-2 gap-2 h-10">
              <button
                type="button"
                onClick={() => {
                  onCitizenFormChange({
                    ...citizenForm,
                    gender: citizenForm.gender === 'male' ? '' : 'male',
                  });
                }}
                className={`h-full flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  citizenForm.gender === 'male'
                    ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                    : showRequiredRed && !citizenForm.gender
                      ? 'border-danger bg-danger/5 text-danger ring-1 ring-danger/25 hover:bg-danger/9'
                      : 'bg-background hover:bg-muted text-foreground border-input'
                }`}
              >
                <MaleIcon className="h-3.5 w-3.5" /> Erkak
              </button>
              <button
                type="button"
                onClick={() => {
                  onCitizenFormChange({
                    ...citizenForm,
                    gender: citizenForm.gender === 'female' ? '' : 'female',
                  });
                }}
                className={`h-full flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  citizenForm.gender === 'female'
                    ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                    : showRequiredRed && !citizenForm.gender
                      ? 'border-danger bg-danger/5 text-danger ring-1 ring-danger/25 hover:bg-danger/9'
                      : 'bg-background hover:bg-muted text-foreground border-input'
                }`}
              >
                <FemaleIcon className="h-3.5 w-3.5" /> Ayol
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">Telefon Raqami</label>
              <WatchHitBadge type="phone_number" value={citizenForm.phone_number} />
            </div>
            <PhoneInput
              value={citizenForm.phone_number}
              onFocus={() => {
                if (!selectedCitizenId) onShowCitizenPopoverChange(true);
              }}
              onChange={(val) => {
                onCitizenFormChange({ ...citizenForm, phone_number: val });
                if (!selectedCitizenId) onShowCitizenPopoverChange(true);
              }}
            />
          </div>
        </div>

        {/* 3-Qator: Pasport ma'lumotlari, JSHSHIR (PINFL) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">
                Pasport Seriya & Raqam (Qidiruv)
              </label>
              <span className="flex items-center gap-2">
                <WatchHitBadge type="passport" value={citizenForm.passport} />
                <span className="text-[10px] text-muted-foreground font-normal">Ixtiyoriy</span>
              </span>
            </div>
            <Input
              placeholder="AA1234567"
              value={citizenForm.passport}
              onFocus={() => {
                if (!selectedCitizenId) onShowCitizenPopoverChange(true);
              }}
              onChange={(e) => {
                onCitizenFormChange({
                  ...citizenForm,
                  passport: e.target.value.toUpperCase(),
                });
                if (!selectedCitizenId) onShowCitizenPopoverChange(true);
              }}
              className="h-10 text-xs font-mono uppercase font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">
                JSHSHIR (PINFL - 14 ta raqam)
              </label>
              <span className="flex items-center gap-2">
                <WatchHitBadge type="pinfl" value={citizenForm.pinfl} />
                <span className="text-[10px] text-muted-foreground font-normal">Ixtiyoriy</span>
              </span>
            </div>
            <Input
              placeholder="30101901234567"
              value={citizenForm.pinfl}
              onFocus={() => {
                if (!selectedCitizenId) onShowCitizenPopoverChange(true);
              }}
              onChange={(e) => {
                onCitizenFormChange({ ...citizenForm, pinfl: e.target.value.toUpperCase() });
                if (!selectedCitizenId) onShowCitizenPopoverChange(true);
              }}
              className="h-10 text-xs font-mono uppercase"
            />
          </div>
        </div>

        {/* Tuman va Mahalla */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  showRequiredRed && !citizenDistrictId ? 'text-danger ' : 'text-foreground'
                }`}
              >
                <MapPin
                  className={`h-3.5 w-3.5 ${
                    showRequiredRed && !citizenDistrictId ? 'text-danger' : 'text-primary'
                  }`}
                />
                <span>
                  Yashash Tumani <span className="text-danger">*</span>
                </span>
              </label>
              {citizenDistrictId && (
                <Badge className="bg-success/10 text-success border-success/30 gap-1 text-[10px]">
                  <CheckCircle2 className="h-3 w-3" />
                  Tanlandi
                </Badge>
              )}
            </div>
            <DistrictSearchSelect
              districts={allDistricts}
              value={citizenDistrictId}
              onChange={onCitizenDistrictChange}
              groupedByRegion
              invalid={showRequiredRed && !citizenDistrictId}
              onQuickAdd={
                canWrite
                  ? (q) =>
                      onOpenQuickLocation({
                        open: true,
                        initialDistrictQuery: q,
                      })
                  : undefined
              }
              placeholder="-- TUMANNI TANLANG --"
              searchPlaceholder="Tuman yoki viloyat nomini qidiring..."
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  showRequiredRed && !citizenMahallaId ? 'text-danger ' : 'text-foreground'
                }`}
              >
                <Building2
                  className={`h-3.5 w-3.5 ${
                    showRequiredRed && !citizenMahallaId ? 'text-danger' : 'text-primary'
                  }`}
                />
                <span>
                  Yashash Mahallasi <span className="text-danger">*</span>
                </span>
              </label>
              <div className="flex items-center gap-2">
                {citizenMahallaId && (
                  <Badge className="bg-success/10 text-success border-success/30 gap-1 text-[10px]">
                    <CheckCircle2 className="h-3 w-3" />
                    Tanlandi
                  </Badge>
                )}
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      const currentDist = allDistricts.find((d) => d.id === citizenDistrictId);
                      onOpenQuickLocation({
                        open: true,
                        initialRegionId: currentDist?.region_id || null,
                        initialDistrictId: citizenDistrictId || null,
                      });
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Qo‘shish
                  </button>
                )}
              </div>
            </div>
            <MahallaSearchSelect
              mahallas={allCitizenMahallas}
              value={citizenMahallaId}
              disabled={!citizenDistrictId}
              isLoading={isLoadingCitizenMahallas}
              invalid={showRequiredRed && !citizenMahallaId}
              onChange={onCitizenMahallaChange}
              onQuickAdd={
                canWrite
                  ? (q) => {
                      const currentDist = allDistricts.find((d) => d.id === citizenDistrictId);
                      onOpenQuickLocation({
                        open: true,
                        initialRegionId: currentDist?.region_id || null,
                        initialDistrictId: citizenDistrictId || null,
                        initialNeighborhoodQuery: q,
                      });
                    }
                  : undefined
              }
              placeholder="-- MAHALLANI TANLANG --"
              disabledPlaceholder="AVVAL TUMANNI TANLANG..."
              searchPlaceholder="Mahalla nomini qidiring..."
            />
          </div>
        </div>

        {/* Doimiy yashash manzili */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">
            Aniq Yashash Manzili (Ko‘cha, uy, xonadon)
          </label>
          <Input
            placeholder="A. Temur ko'chasi, 9-MAVZE, 12-UY, 45-XONADON..."
            value={citizenForm.address}
            onChange={(e) =>
              onCitizenFormChange({ ...citizenForm, address: e.target.value.toUpperCase() })
            }
            className="h-10 text-xs uppercase"
          />
        </div>

        {/* Fuqaro Jonli Avtokomplit Popoveri */}
        {showCitizenPopover && !selectedCitizenId && matchedCitizens.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-popover text-popover-foreground border border-border shadow-2xl rounded-xl p-2 max-h-60 overflow-y-auto animate-in fade-in-50">
            <div className="text-[11px] font-semibold text-muted-foreground px-2 py-1.5 flex items-center justify-between border-b border-border/50 mb-1">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Bazada mos kelgan fuqarolar ({matchedCitizens.length} ta topildi):
              </span>
              {isSearchingCitizens && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
            </div>
            {matchedCitizens.map((c) => (
              <div
                key={c.id}
                onClick={() => onSelectCitizen(c)}
                className="p-2.5 rounded-lg hover:bg-muted/80 cursor-pointer transition flex items-center justify-between gap-3 text-xs border border-transparent hover:border-primary/20 mb-1"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-foreground">
                      {c.full_name?.trim() || 'Ismsiz fuqaro'}
                    </span>
                    {isCrossScriptMatch(debouncedCitizenFullName, c.full_name) ? (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-warning/10 text-warning border-warning/30">
                        Bazada mavjud (boshqa alifboda)
                      </span>
                    ) : null}
                    {c.gender ? (
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                          c.gender === 'male'
                            ? 'bg-info/10 text-info border-info/20'
                            : 'bg-pink-500/10 text-pink-500 border-pink-500/20'
                        }`}
                      >
                        {c.gender === 'male' ? 'Erkak' : 'Ayol'}
                      </span>
                    ) : null}
                    {c.birth_date ? (
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {formatDateDMY(c.birth_date)}
                      </span>
                    ) : null}
                    {c.passport ? (
                      <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 bg-primary/10 text-primary rounded">
                        {c.passport}
                      </span>
                    ) : null}
                  </div>
                  {c.address ? (
                    <p className="text-[11px] text-muted-foreground truncate max-w-md">
                      {c.address}
                    </p>
                  ) : null}
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-muted-foreground text-[11px] block">
                    {c.phone_number || 'Tel yo‘q'}
                  </span>
                  {c.pinfl ? (
                    <span className="font-mono text-[10px] text-muted-foreground/70 block">
                      JSHSHIR: {c.pinfl}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
