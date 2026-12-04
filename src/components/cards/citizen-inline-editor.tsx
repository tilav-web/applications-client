import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Loader2, Search, Unlink, User, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { Input } from '@/components/ui/input';
import { MahallaSearchSelect } from '@/components/ui/mahalla-search-select';
import { PhoneInput } from '@/components/ui/phone-input';
import { useDebounce } from '@/hooks/use-debounce';
import { citizensApi, neighborhoodsApi } from '@/lib/api';
import { isCrossScriptMatch } from '@/lib/transliterate';
import { cn } from '@/lib/utils';
import type { Citizen, District, InlineCitizenPayload } from '@/types/models';

export interface CitizenEditorValue {
  citizenId: string | null;
  detach: boolean;
  fields: InlineCitizenPayload;
}

export function citizenToEditorValue(citizen?: Citizen | null): CitizenEditorValue {
  if (!citizen) {
    return {
      citizenId: null,
      detach: false,
      fields: {},
    };
  }
  return {
    citizenId: citizen.id,
    detach: false,
    fields: {
      full_name: citizen.full_name || '',
      birth_date: citizen.birth_date || '',
      birth_year: citizen.birth_year ?? null,
      gender: citizen.gender ?? null,
      passport: citizen.passport || '',
      pinfl: citizen.pinfl || '',
      phone_number: citizen.phone_number || '',
      district_id: citizen.district_id || null,
      neighborhood_id: citizen.neighborhood_id || null,
      address: citizen.address || '',
      work_position: citizen.work_position || '',
    },
  };
}

export function hasAnyCitizenField(fields?: InlineCitizenPayload | null): boolean {
  if (!fields) return false;
  return Boolean(
    fields.full_name?.trim() ||
    fields.passport?.trim() ||
    fields.pinfl?.trim() ||
    fields.phone_number?.trim() ||
    fields.birth_date?.trim() ||
    (fields.birth_year !== undefined && fields.birth_year !== null) ||
    fields.gender ||
    fields.address?.trim() ||
    fields.district_id ||
    fields.neighborhood_id ||
    fields.work_position?.trim(),
  );
}

interface CitizenInlineEditorProps {
  value: CitizenEditorValue;
  onChange: (next: CitizenEditorValue) => void;
  districts: District[];
  title?: string;
  inlineDropdown?: boolean;
  compact?: boolean;
  disabled?: boolean;
}

const CURRENT_YEAR = new Date().getFullYear();

export const CitizenInlineEditor: React.FC<CitizenInlineEditorProps> = ({
  value,
  onChange,
  districts,
  title = 'Fuqaro ma‘lumotlari',
  inlineDropdown = false,
  compact = false,
  disabled = false,
}) => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const debouncedSearch = useDebounce(searchQuery, 280);

  const { data: searchRes, isFetching: isSearching } = useQuery({
    queryKey: ['citizens-inline-search', debouncedSearch],
    queryFn: () => citizensApi.getAll({ search: debouncedSearch.trim(), limit: 15 }),
    enabled: searchOpen && debouncedSearch.trim().length >= 2,
    staleTime: 15_000,
  });

  const selectedDistrictId = value.fields.district_id || null;
  const { data: mahallasRes, isFetching: mahallasLoading } = useQuery({
    queryKey: ['neighborhoods-by-district', selectedDistrictId],
    queryFn: () => neighborhoodsApi.getAll({ district_id: selectedDistrictId!, limit: 500 }),
    enabled: Boolean(selectedDistrictId),
    staleTime: 60_000,
  });
  const mahallas = mahallasRes?.items || [];

  const searchMatches = searchRes?.items || [];

  const computedAge = useMemo(() => {
    const yr =
      value.fields.birth_year ??
      (value.fields.birth_date ? Number(String(value.fields.birth_date).slice(0, 4)) : null);
    if (!yr || !Number.isFinite(yr) || yr < 1900 || yr > CURRENT_YEAR) return '';
    return String(CURRENT_YEAR - yr);
  }, [value.fields.birth_year, value.fields.birth_date]);

  const patchFields = (patch: Partial<InlineCitizenPayload>) => {
    onChange({
      ...value,
      detach: false,
      fields: {
        ...value.fields,
        ...patch,
      },
    });
  };

  const handleSelectExisting = (cit: Citizen) => {
    onChange(citizenToEditorValue(cit));
    setSearchQuery('');
    setSearchOpen(false);
  };

  const handleDetach = () => {
    onChange({
      citizenId: null,
      detach: true,
      fields: {},
    });
  };

  const handleAgeChange = (rawAge: string) => {
    const digits = rawAge.replace(/\D/g, '');
    if (!digits) {
      patchFields({ birth_year: null });
      return;
    }
    const age = Number(digits);
    if (age >= 1 && age <= 120) {
      patchFields({ birth_year: CURRENT_YEAR - age });
    }
  };

  const handleBirthYearChange = (rawYear: string) => {
    const digits = rawYear.replace(/\D/g, '').slice(0, 4);
    if (!digits) {
      patchFields({ birth_year: null });
      return;
    }
    const yr = Number(digits);
    if (digits.length === 4 && yr >= 1900 && yr <= CURRENT_YEAR) {
      patchFields({ birth_year: yr });
    } else if (digits.length < 4) {
      patchFields({ birth_year: yr });
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Mavjud fuqaroni bazadan qidirib biriktirish (AGENTS.md 1.B) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-primary" />
            {title}
          </span>
          {value.citizenId ? (
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 text-[10.5px] gap-1 shadow-none">
              <CheckCircle2 className="h-3 w-3" />
              Bazadagi fuqaro biriktirildi
            </Badge>
          ) : hasAnyCitizenField(value.fields) ? (
            <Badge
              variant="outline"
              className="text-[10.5px] border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300"
            >
              Yangi fuqaro profili yaratiladi
            </Badge>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              (Hech bir maydon majburiy emas)
            </span>
          )}
        </div>

        {value.citizenId && !disabled && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/citizens/${value.citizenId}`)}
              className="h-7 px-2 text-[11px] gap-1 text-primary cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
              Profil
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDetach}
              className="h-7 px-2 text-[11px] gap-1 text-muted-foreground hover:text-destructive cursor-pointer"
            >
              <Unlink className="h-3 w-3" />
              Ajratish
            </Button>
          </div>
        )}
      </div>

      {/* Bazadan qidiruv satri */}
      {!disabled && (
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Mavjud fuqaroni qidirish (F.I.O, pasport, JShShIR yoki telefon)..."
            className="h-8 pl-8 pr-8 text-xs bg-background"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Tozalash"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {searchOpen && debouncedSearch.trim().length >= 2 && (
            <div
              className={cn(
                'mt-1 w-full bg-popover border border-border rounded-md shadow-lg max-h-52 overflow-y-auto z-50',
                inlineDropdown ? 'relative' : 'absolute left-0 top-full',
              )}
            >
              {isSearching ? (
                <div className="p-3 text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  Qidirilmoqda...
                </div>
              ) : searchMatches.length === 0 ? (
                <div className="p-3 text-xs text-muted-foreground text-center">
                  Bazadan mos fuqaro topilmadi — pastdagi maydonlarga yangi ma‘lumotlarni kiriting.
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {searchMatches.map((cit) => (
                    <button
                      key={cit.id}
                      type="button"
                      onClick={() => handleSelectExisting(cit)}
                      className="w-full text-left px-3 py-2 hover:bg-primary/8 transition-colors cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {cit.full_name || 'Ismsiz fuqaro'}
                          </span>
                          {isCrossScriptMatch(debouncedSearch, cit.full_name) && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 shrink-0">
                              Bazada mavjud (boshqa alifboda)
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-muted-foreground flex flex-wrap items-center gap-x-2">
                          {cit.passport && <span className="font-mono">{cit.passport}</span>}
                          {cit.pinfl && <span className="font-mono">JShShIR: {cit.pinfl}</span>}
                          {cit.phone_number && (
                            <span className="font-mono">{cit.phone_number}</span>
                          )}
                          {cit.district?.name && <span>{cit.district.name}</span>}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-primary shrink-0">
                        Tanlash
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Qisman to'ldiriladigan maydonlar (ixtiyoriy — hech biri majburiy emas) */}
      <div
        className={cn(
          'grid gap-3',
          compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
        )}
      >
        <div className={compact ? 'sm:col-span-2' : 'sm:col-span-2'}>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            F.I.O (To‘liq ism-sharifi)
          </label>
          <Input
            disabled={disabled}
            value={value.fields.full_name || ''}
            onChange={(e) => patchFields({ full_name: e.target.value })}
            placeholder="Masalan: Karimov Jasur"
            className="h-9 text-xs"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Yoshi (taxminiy)
          </label>
          <Input
            disabled={disabled}
            type="number"
            min={1}
            max={120}
            value={computedAge}
            onChange={(e) => handleAgeChange(e.target.value)}
            placeholder="Masalan: 28"
            className="h-9 text-xs font-mono"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Tug‘ilgan yili
          </label>
          <Input
            disabled={disabled}
            type="number"
            min={1900}
            max={CURRENT_YEAR}
            value={value.fields.birth_year ?? ''}
            onChange={(e) => handleBirthYearChange(e.target.value)}
            placeholder="Masalan: 1998"
            className="h-9 text-xs font-mono"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Aniq tug‘ilgan sana
          </label>
          <Input
            disabled={disabled}
            type="date"
            value={value.fields.birth_date || ''}
            onChange={(e) => {
              const dt = e.target.value;
              const yr = dt ? Number(dt.slice(0, 4)) : (value.fields.birth_year ?? null);
              patchFields({
                birth_date: dt || null,
                birth_year: yr && yr >= 1900 && yr <= 2100 ? yr : null,
              });
            }}
            className="h-9 text-xs font-mono"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">Jinsi</label>
          <select
            disabled={disabled}
            value={value.fields.gender || ''}
            onChange={(e) =>
              patchFields({
                gender: (e.target.value || null) as 'male' | 'female' | null,
              })
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="">Belgilanmagan</option>
            <option value="male">Erkak</option>
            <option value="female">Ayol</option>
          </select>
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Pasport seriya / raqam
          </label>
          <Input
            disabled={disabled}
            value={value.fields.passport || ''}
            onChange={(e) => patchFields({ passport: e.target.value.toUpperCase().slice(0, 9) })}
            placeholder="AC1234567"
            maxLength={9}
            className="h-9 text-xs font-mono uppercase"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            JShShIR (PINFL)
          </label>
          <Input
            disabled={disabled}
            value={value.fields.pinfl || ''}
            onChange={(e) => patchFields({ pinfl: e.target.value.replace(/\D/g, '').slice(0, 14) })}
            placeholder="14 ta raqam"
            maxLength={14}
            className="h-9 text-xs font-mono"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Yashash tumani / shahri
          </label>
          <DistrictSearchSelect
            districts={districts}
            value={selectedDistrictId}
            onChange={(distId) =>
              patchFields({
                district_id: distId,
                neighborhood_id: null,
              })
            }
            groupedByRegion
            inlineDropdown={inlineDropdown}
            disabled={disabled}
            size="sm"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Mahalla (MFY)
          </label>
          <MahallaSearchSelect
            mahallas={mahallas}
            value={value.fields.neighborhood_id || null}
            onChange={(mId) => patchFields({ neighborhood_id: mId })}
            isLoading={mahallasLoading}
            disabled={disabled || !selectedDistrictId}
            inlineDropdown={inlineDropdown}
            size="sm"
          />
        </div>

        <div className={compact ? 'sm:col-span-2' : 'sm:col-span-2'}>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Aniq yashash manzili (ko‘cha, uy)
          </label>
          <Input
            disabled={disabled}
            value={value.fields.address || ''}
            onChange={(e) => patchFields({ address: e.target.value })}
            placeholder="Ko‘cha nomi, uy / xonadon raqami..."
            className="h-9 text-xs"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Shaxsiy aloqa telefoni
          </label>
          <PhoneInput
            disabled={disabled}
            value={value.fields.phone_number || ''}
            onChange={(val) => patchFields({ phone_number: val })}
            className="h-9"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Ish joyi / lavozimi
          </label>
          <Input
            disabled={disabled}
            value={value.fields.work_position || ''}
            onChange={(e) => patchFields({ work_position: e.target.value })}
            placeholder="Masalan: Talaba, tadbirkor..."
            className="h-9 text-xs"
          />
        </div>
      </div>
    </div>
  );
};
