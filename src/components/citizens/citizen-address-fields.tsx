import { useQuery } from '@tanstack/react-query';
import { useId, useMemo, useState } from 'react';

import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { Input } from '@/components/ui/input';
import { MahallaSearchSelect } from '@/components/ui/mahalla-search-select';
import { QuickLocationDialog } from '@/components/ui/quick-location-dialog';
import { usePermissions } from '@/hooks/use-permissions';
import { neighborhoodsApi } from '@/lib/api';
import {
  districtsSelectQueryOptions,
  REFERENCE_STALE_TIME_MS,
  regionsSelectQueryOptions,
} from '@/lib/reference-queries';
import type { District, Neighborhood, Region } from '@/types/models';

export interface CitizenAddressValue {
  district_id?: string | null;
  neighborhood_id?: string | null;
  address?: string | null;
}

interface CitizenAddressFieldsProps {
  value: CitizenAddressValue;
  onChange: (patch: CitizenAddressValue) => void;
}

const EMPTY_REGIONS: Region[] = [];
const EMPTY_DISTRICTS: District[] = [];
const EMPTY_MAHALLAS: Neighborhood[] = [];

/** Viloyat -> tuman -> mahalla (bazadagi yagona yozuvlardan) va ko'cha/uy */
export function CitizenAddressFields({ value, onChange }: CitizenAddressFieldsProps) {
  const { canWrite } = usePermissions();
  const id = useId();
  const [pickedRegionId, setPickedRegionId] = useState('');
  const [quickAdd, setQuickAdd] = useState<{ district?: string; mahalla?: string } | null>(null);

  const { data: regionsData } = useQuery(regionsSelectQueryOptions());
  const { data: districtsData } = useQuery(districtsSelectQueryOptions());
  const regions = regionsData?.items ?? EMPTY_REGIONS;
  const districts = districtsData?.items ?? EMPTY_DISTRICTS;

  const districtId = value.district_id || null;
  const { data: mahallasData, isLoading: mahallasLoading } = useQuery({
    // Ariza formasi bilan bir xil kalit: yangi mahalla qo'shilganda ikkalasi ham yangilanadi
    queryKey: ['citizen-neighborhoods', districtId],
    queryFn: () => neighborhoodsApi.getAll({ district_id: districtId!, limit: 200 }),
    enabled: Boolean(districtId),
    staleTime: REFERENCE_STALE_TIME_MS,
  });

  // Tuman tanlangan bo'lsa viloyat undan olinadi
  const districtRegionId = useMemo(() => {
    const d = districts.find((x) => x.id === districtId);
    return d?.region_id || d?.region?.id || '';
  }, [districts, districtId]);
  const regionId = districtRegionId || pickedRegionId;

  const regionDistricts = useMemo(
    () =>
      regionId ? districts.filter((d) => (d.region_id || d.region?.id) === regionId) : districts,
    [districts, regionId],
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-region`} className="block text-xs font-semibold text-foreground">
            Viloyat
          </label>
          <select
            id={`${id}-region`}
            value={regionId}
            onChange={(e) => {
              setPickedRegionId(e.target.value);
              if (districtId) onChange({ district_id: null, neighborhood_id: null });
            }}
            className="w-full h-10 px-3 text-xs font-semibold uppercase rounded-md border border-input bg-background text-foreground shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">-- Viloyatni tanlang --</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-foreground">Tuman / shahar</span>
          <DistrictSearchSelect
            districts={regionDistricts}
            value={districtId}
            onChange={(next, district) => {
              if (next === districtId) return;
              // Tuman tozalansa ham tanlangan viloyat joyida qoladi
              setPickedRegionId(district?.region_id || district?.region?.id || regionId);
              onChange({ district_id: next, neighborhood_id: null });
            }}
            groupedByRegion={!regionId}
            inlineDropdown
            onQuickAdd={canWrite ? (q) => setQuickAdd({ district: q }) : undefined}
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-foreground">Mahalla (MFY)</span>
          <MahallaSearchSelect
            mahallas={mahallasData?.items ?? EMPTY_MAHALLAS}
            value={value.neighborhood_id || null}
            onChange={(next) => onChange({ neighborhood_id: next })}
            isLoading={mahallasLoading}
            disabled={!districtId}
            inlineDropdown
            onQuickAdd={canWrite ? (q) => setQuickAdd({ mahalla: q }) : undefined}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${id}-address`} className="block text-xs font-semibold text-foreground">
          Ko‘cha, uy, xonadon
        </label>
        <Input
          id={`${id}-address`}
          placeholder="Masalan: Navoiy ko‘chasi, 12-uy"
          value={value.address || ''}
          onChange={(e) => onChange({ address: e.target.value })}
          className="h-10 text-xs sm:text-sm"
        />
      </div>

      {canWrite && (
        <QuickLocationDialog
          open={quickAdd !== null}
          onOpenChange={(open) => {
            if (!open) setQuickAdd(null);
          }}
          initialRegionId={regionId || null}
          initialDistrictId={quickAdd?.mahalla !== undefined ? districtId : null}
          initialDistrictQuery={quickAdd?.district}
          initialNeighborhoodQuery={quickAdd?.mahalla}
          onCreated={({ region, district, neighborhood }) => {
            setPickedRegionId(region.id);
            onChange({ district_id: district.id, neighborhood_id: neighborhood?.id ?? null });
          }}
        />
      )}
    </div>
  );
}
