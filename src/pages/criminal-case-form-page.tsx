import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Gavel, Loader2, RotateCcw, Save, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { FinancialTransfersSection } from '@/components/applications/financial-transfers-section';
import { NonCardDamagesSection } from '@/components/applications/non-card-damages-section';
import { SuspectTreeBuilder } from '@/components/applications/suspect-tree-builder';
import { useEntityEvidenceState } from '@/components/applications/use-entity-evidence-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAgentPageController } from '@/lib/agent/page-registry';
import {
  criminalCasesApi,
  investigatingOrgansApi,
  investigatorsApi,
  neighborhoodsApi,
  type SaveCriminalCasePayload,
} from '@/lib/api';
import { invalidateCriminalCaseQueries } from '@/lib/criminal-case-cache';
import { changedDateFieldPayload, toTashkentDateInput } from '@/lib/date';
import { listReturnPath } from '@/lib/list-return';
import {
  criminalCodeCrimesSelectQueryOptions,
  districtsSelectQueryOptions,
} from '@/lib/reference-queries';
import type { CriminalCase } from '@/types/models';

const toDateInput = toTashkentDateInput;

interface FormState {
  external_stat_id: string;
  case_number: string;
  account_type: string;
  crime_id: string;
  crime_part: string;
  crime_band: string;
  committed_at: string;
  initiated_at: string;
  registered_at: string;
  region_name: string;
  district_id: string;
  neighborhood_id: string;
  cyber_district_id: string;
  sector: string;
  card_approval_status: string;
  investigation_result: string;
  crime_gravity: string;
  classification: string;
  investigating_organ_id: string;
  investigator_id: string;
  is_solved: boolean;
  fabula: string;
  officer_notes: string;
}

function buildInitialState(cc?: CriminalCase | null): FormState {
  return {
    external_stat_id: cc?.external_stat_id || '',
    case_number: cc?.case_number || '',
    account_type: cc?.account_type || 'Асосий',
    crime_id: cc?.crime_id || '',
    crime_part: cc?.crime_part || '',
    crime_band: cc?.crime_band || '',
    committed_at: toDateInput(cc?.committed_at),
    initiated_at: toDateInput(cc?.initiated_at),
    registered_at: toDateInput(cc?.registered_at),
    region_name: cc?.region_name || 'Қашқадарё вилояти',
    district_id: cc?.district_id || '',
    neighborhood_id: cc?.neighborhood_id || '',
    cyber_district_id: cc?.cyber_district_id || '',
    sector: cc?.sector || '',
    card_approval_status: cc?.card_approval_status || '',
    investigation_result: cc?.investigation_result || '',
    crime_gravity: cc?.crime_gravity || '',
    classification: cc?.classification || '',
    investigating_organ_id: cc?.investigating_organ_id || '',
    investigator_id: cc?.investigator_id || '',
    is_solved: Boolean(cc?.is_solved),
    fabula: cc?.fabula || '',
    officer_notes: cc?.officer_notes || '',
  };
}

function CriminalCaseFormInner({ initialData }: { initialData?: CriminalCase | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEdit = Boolean(initialData?.id);

  const [form, setForm] = useState<FormState>(() => buildInitialState(initialData));
  const evidenceState = useEntityEvidenceState();

  useEffect(() => {
    if (initialData) {
      evidenceState.hydrateFromEntity(initialData);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData?.id]);

  const { data: districtsRes } = useQuery(districtsSelectQueryOptions());
  const districts = districtsRes?.items || [];

  const { data: neighborhoodsRes } = useQuery({
    queryKey: ['neighborhoods-by-district', form.district_id],
    queryFn: () => neighborhoodsApi.getAll({ district_id: form.district_id, limit: 500 }),
    enabled: Boolean(form.district_id),
    staleTime: 5 * 60_000,
  });
  const neighborhoods = neighborhoodsRes?.items || [];

  const { data: crimesRes } = useQuery(criminalCodeCrimesSelectQueryOptions());
  const crimes = crimesRes?.items || [];

  const { data: organs = [] } = useQuery({
    queryKey: ['investigating-organs-all'],
    queryFn: () => investigatingOrgansApi.getAll(),
    staleTime: 5 * 60 * 1000,
  });

  const { data: investigators = [] } = useQuery({
    queryKey: ['investigators-all'],
    queryFn: () => investigatorsApi.getAll(),
    staleTime: 5 * 60 * 1000,
  });

  const saveMutation = useMutation({
    mutationFn: (payload: SaveCriminalCasePayload) =>
      isEdit ? criminalCasesApi.update(initialData!.id, payload) : criminalCasesApi.create(payload),
    onSuccess: (saved) => {
      toast.success(
        isEdit ? 'Jinoyat ishi ma’lumotlari yangilandi' : 'Yangi jinoyat ishi yaratildi',
      );
      invalidateCriminalCaseQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ['criminal-case', saved.id] });
      navigate(`/criminal-cases/${saved.id}`);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Saqlashda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'district_id' ? { neighborhood_id: '' } : {}),
    }));
  };

  const submitCriminalCase = (): boolean => {
    if (!form.case_number.trim() && !form.external_stat_id.trim()) {
      toast.error('Kamida ЖИ рақами yoki Hisob ID kiritilishi shart');
      return false;
    }

    const originalDates = {
      committed_at: toDateInput(initialData?.committed_at),
      initiated_at: toDateInput(initialData?.initiated_at),
      registered_at: toDateInput(initialData?.registered_at),
    };

    // Bazada bo'sh maydon formada standart qiymat bilan ko'rinadi: hodim tegmagan bo'lsa yuborilmaydi
    const loaded = buildInitialState(initialData);
    const unlessDefaulted = <K extends 'account_type' | 'region_name' | 'is_solved', V>(
      key: K,
      value: V,
    ): V | undefined => (isEdit && form[key] === loaded[key] ? undefined : value);

    const payload: SaveCriminalCasePayload = {
      external_stat_id: form.external_stat_id.trim() || null,
      case_number: form.case_number.trim() || null,
      account_type: unlessDefaulted('account_type', form.account_type.trim() || null),
      crime_id: form.crime_id || null,
      crime_part: form.crime_part.trim() || null,
      crime_band: form.crime_band.trim() || null,
      // Faqat o'zgartirilgan sanalar yuboriladi (import qilingan vaqt qismi yo'qolmasin)
      committed_at: changedDateFieldPayload(form.committed_at, originalDates.committed_at),
      initiated_at: changedDateFieldPayload(form.initiated_at, originalDates.initiated_at),
      registered_at: changedDateFieldPayload(form.registered_at, originalDates.registered_at),
      region_name: unlessDefaulted('region_name', form.region_name.trim() || null),
      district_id: form.district_id || null,
      neighborhood_id: form.neighborhood_id || null,
      cyber_district_id: form.cyber_district_id || null,
      sector: form.sector.trim() || null,
      card_approval_status: form.card_approval_status.trim() || null,
      investigation_result: form.investigation_result.trim() || null,
      crime_gravity: form.crime_gravity.trim() || null,
      classification: form.classification.trim() || null,
      investigating_organ_id: form.investigating_organ_id || null,
      investigator_id: form.investigator_id || null,
      is_solved: unlessDefaulted('is_solved', form.is_solved),
      fabula: form.fabula.trim() || null,
      officer_notes: form.officer_notes.trim() || null,
      ...evidenceState.buildEvidencePayload(),
    };

    saveMutation.mutate(payload);
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCriminalCase();
  };

  useAgentPageController(
    {
      page_id: isEdit ? 'criminal_case_edit' : 'criminal_case_create',
      title: isEdit ? 'Jinoyat ishini tahrirlash' : 'Yangi jinoyat ishi',
      available_actions: ['fill_form', 'save', 'cancel'],
    },
    {
      onSave: () => submitCriminalCase(),
      onCancel: () => {
        navigate(isEdit ? `/criminal-cases/${initialData!.id}` : listReturnPath('/criminal-cases'));
        return true;
      },
      onFillFields: (prefill) => {
        const applied: string[] = [];
        if (prefill.case_number) {
          setField('case_number', prefill.case_number);
          applied.push('ЖИ raqami');
        }
        if (prefill.fabula) {
          setField('fabula', prefill.fabula);
          applied.push('Fabula');
        }
        if (prefill.officer_notes) {
          setField('officer_notes', prefill.officer_notes);
          applied.push('Izoh');
        }
        return {
          appliedCount: applied.length,
          summary: applied.length > 0 ? `To‘ldirildi: ${applied.join(', ')}` : '',
        };
      },
    },
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            navigate(
              isEdit ? `/criminal-cases/${initialData!.id}` : listReturnPath('/criminal-cases'),
            )
          }
          className="gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Orqaga</span>
        </Button>

        <Button type="submit" disabled={saveMutation.isPending} className="gap-2">
          {saveMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saqlanmoqda...</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>{isEdit ? 'O‘zgarishlarni saqlash' : 'Saqlash'}</span>
            </>
          )}
        </Button>
      </div>

      <Card className="border-border/80 bg-card/80">
        <CardHeader className="p-5 pb-3 border-b border-border/40">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Gavel className="h-4 w-4 text-primary" />
            <span>
              {isEdit
                ? `Qo‘zg‘atilgan jinoyat ishini tahrirlash (ЖИ № ${initialData?.case_number || ''})`
                : 'Yangi qo‘zg‘atilgan jinoyat ishi kiritish'}
            </span>
          </CardTitle>
        </CardHeader>

        <CardContent className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cc-case-number" className="text-xs font-medium text-foreground">
                ЖИ рақами *
              </label>
              <Input
                id="cc-case-number"
                value={form.case_number}
                onChange={(e) => setField('case_number', e.target.value)}
                placeholder="M0011/2026-232 yoki ID998740"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-ext-id" className="text-xs font-medium text-foreground">
                Hisob (tizim) ID (ixtiyoriy)
              </label>
              <Input
                id="cc-ext-id"
                value={form.external_stat_id}
                onChange={(e) => setField('external_stat_id', e.target.value)}
                placeholder="5877663"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-account" className="text-xs font-medium text-foreground">
                Hisob turi
              </label>
              <Input
                id="cc-account"
                value={form.account_type}
                onChange={(e) => setField('account_type', e.target.value)}
                placeholder="Асосий"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cc-crime" className="text-xs font-medium text-foreground">
                JK Moddasi
              </label>
              <select
                id="cc-crime"
                value={form.crime_id}
                onChange={(e) => setField('crime_id', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Tanlang...</option>
                {crimes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.article} {c.title && c.title !== c.article ? `— ${c.title}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-part" className="text-xs font-medium text-foreground">
                Qismi
              </label>
              <Input
                id="cc-part"
                value={form.crime_part}
                onChange={(e) => setField('crime_part', e.target.value)}
                placeholder="3-қисми"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-band" className="text-xs font-medium text-foreground">
                Bandi
              </label>
              <Input
                id="cc-band"
                value={form.crime_band}
                onChange={(e) => setField('crime_band', e.target.value)}
                placeholder="г"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cc-committed" className="text-xs font-medium text-foreground">
                Sodir etilgan sana
              </label>
              <Input
                id="cc-committed"
                type="date"
                value={form.committed_at}
                onChange={(e) => setField('committed_at', e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-initiated" className="text-xs font-medium text-foreground">
                Qo‘zg‘atilgan sana
              </label>
              <Input
                id="cc-initiated"
                type="date"
                value={form.initiated_at}
                onChange={(e) => setField('initiated_at', e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-registered" className="text-xs font-medium text-foreground">
                Ro‘yxatga olingan sana
              </label>
              <Input
                id="cc-registered"
                type="date"
                value={form.registered_at}
                onChange={(e) => setField('registered_at', e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cc-district" className="text-xs font-medium text-foreground">
                Tuman / Shahar
              </label>
              <select
                id="cc-district"
                value={form.district_id}
                onChange={(e) => setField('district_id', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Tanlang...</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-neighborhood" className="text-xs font-medium text-foreground">
                Mahalla (MFY)
              </label>
              <select
                id="cc-neighborhood"
                value={form.neighborhood_id}
                disabled={!form.district_id}
                onChange={(e) => setField('neighborhood_id', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
              >
                <option value="">Tanlang...</option>
                {neighborhoods.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-cyber-district" className="text-xs font-medium text-foreground">
                Kiber jinoyat tumani
              </label>
              <select
                id="cc-cyber-district"
                value={form.cyber_district_id}
                onChange={(e) => setField('cyber_district_id', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Tanlang...</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-sector" className="text-xs font-medium text-foreground">
                Sektor
              </label>
              <Input
                id="cc-sector"
                value={form.sector}
                onChange={(e) => setField('sector', e.target.value)}
                placeholder="1, 2, 3, 4"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cc-organ" className="text-xs font-medium text-foreground">
                Tergov organi
              </label>
              <select
                id="cc-organ"
                value={form.investigating_organ_id}
                onChange={(e) => setField('investigating_organ_id', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Tanlang...</option>
                {organs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-investigator" className="text-xs font-medium text-foreground">
                Tergovchi / Surishtiruvchi
              </label>
              <select
                id="cc-investigator"
                value={form.investigator_id}
                onChange={(e) => setField('investigator_id', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Tanlang...</option>
                {investigators.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.full_name} {inv.position ? `(${inv.position})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cc-gravity" className="text-xs font-medium text-foreground">
                Og‘irlik tavsifi
              </label>
              <Input
                id="cc-gravity"
                value={form.crime_gravity}
                onChange={(e) => setField('crime_gravity', e.target.value)}
                placeholder="Оғир"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-card-status" className="text-xs font-medium text-foreground">
                Kartochka statusi
              </label>
              <Input
                id="cc-card-status"
                value={form.card_approval_status}
                onChange={(e) => setField('card_approval_status', e.target.value)}
                placeholder="Раҳбар тасдиқлаган"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cc-solved" className="text-xs font-medium text-foreground">
                Aniqlangan (fosh etilgan)
              </label>
              <label className="flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm cursor-pointer">
                <input
                  id="cc-solved"
                  type="checkbox"
                  checked={form.is_solved}
                  onChange={(e) => setField('is_solved', e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Jinoyat aniqlangan (Ҳа)</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cc-fabula" className="text-xs font-medium text-foreground">
              Жиноят матни (Fabula)
            </label>
            <textarea
              id="cc-fabula"
              rows={5}
              value={form.fabula}
              onChange={(e) => setField('fabula', e.target.value)}
              placeholder="Jinoyat holatlari, jabrlanuvchi va karta ma’lumotlari..."
              className="flex min-h-[110px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cc-notes" className="text-xs font-medium text-foreground">
              Hodim izohi (re-importda saqlanib qoladi)
            </label>
            <textarea
              id="cc-notes"
              rows={2}
              value={form.officer_notes}
              onChange={(e) => setField('officer_notes', e.target.value)}
              placeholder="Qo‘shimcha eslatma..."
              className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </CardContent>
      </Card>

      {/* 2. RAQAMLI IZLAR (Telegram ID, Username, Havola, Telefon, ...) */}
      <Card className="border-border/80 bg-card/80 overflow-hidden">
        <CardHeader className="p-5 pb-3 border-b border-border/40 bg-danger/5">
          <CardTitle className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-danger" />
            <span>2. Raqamli Izlar va Gumonlanuvchi Identifikatorlari</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          <SuspectTreeBuilder
            value={evidenceState.suspectTree}
            onChange={evidenceState.setSuspectTree}
          />
        </CardContent>
      </Card>

      {/* 3. BANK PLASTIK KARTALARI & PUL O'TKAZMALARI */}
      <Card className="border-border/80 bg-card/80 overflow-hidden">
        <FinancialTransfersSection
          hasFinancialLoss={evidenceState.hasFinancialLoss}
          setHasFinancialLoss={evidenceState.setHasFinancialLoss}
          transferContainerRef={evidenceState.transferContainerRef}
          financialTransfers={evidenceState.financialTransfers}
          activeTransferPopover={evidenceState.activeTransferPopover}
          setActiveTransferPopover={evidenceState.setActiveTransferPopover}
          filteredVictimCards={evidenceState.filteredVictimCards}
          filteredReceiverCards={evidenceState.filteredReceiverCards}
          allBanks={evidenceState.allBanks}
          allProviders={evidenceState.allProviders}
          allDistricts={evidenceState.allDistricts}
          onUpdateTransferEntry={evidenceState.handleUpdateTransferEntry}
          onAddTransferEntry={evidenceState.handleAddTransferEntry}
          onMutateTransfers={evidenceState.handleMutateTransfers}
          onAddTransitStep={evidenceState.handleAddTransitStep}
          onSyncTransitSenderFromParent={evidenceState.handleSyncTransitSenderFromParent}
          onRemoveTransferEntry={evidenceState.handleRemoveTransferEntry}
          onFillApplicantName={() => {}}
        />
      </Card>

      {/* 4. KARTASIZ MODDIY ZARAR */}
      <Card className="border-border/80 bg-card/80 overflow-hidden">
        <NonCardDamagesSection
          hasNonCardDamage={evidenceState.hasNonCardDamage}
          setHasNonCardDamage={evidenceState.setHasNonCardDamage}
          nonCardDamages={evidenceState.nonCardDamages}
          allBanks={evidenceState.allBanks}
          allProviders={evidenceState.allProviders}
          onUpdateDamageEntry={evidenceState.handleUpdateDamageEntry}
          onAddDamageEntry={evidenceState.handleAddDamageEntry}
          onRemoveDamageEntry={evidenceState.handleRemoveDamageEntry}
        />
      </Card>

      {/* YAKUNIY STICKY SAQLASH VA BEKOR QILISH PANELI */}
      <div className="sticky bottom-0 z-30 -mx-1 pt-2 bg-gradient-to-t from-background via-background/95 to-transparent">
        <div className="w-full px-4 py-3.5 sm:px-5 rounded-xl border border-border bg-white/95 dark:bg-card/95 backdrop-blur-xl shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
              <Gavel className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-foreground tracking-tight">
                  Jinoyat ishi {form.case_number ? `№ ${form.case_number}` : '(Yangi)'}
                </span>
                <Badge
                  variant="outline"
                  className="text-[10px] font-mono uppercase px-2 py-0 border-primary/40 text-primary font-bold"
                >
                  {form.is_solved ? 'Aniqlangan' : 'Tergovda'}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Barcha rekvizitlar, raqamli izlar, pul o‘tkazmalari va zararlar saqlanadi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigate(
                  isEdit ? `/criminal-cases/${initialData!.id}` : listReturnPath('/criminal-cases'),
                )
              }
              disabled={saveMutation.isPending}
              className="h-10 text-xs font-semibold px-4 gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-muted-foreground" />
              Bekor qilish
            </Button>
            <Button
              type="submit"
              disabled={saveMutation.isPending}
              className="h-10 text-xs font-semibold px-5 gap-2 cursor-pointer"
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saqlanmoqda...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isEdit ? 'O‘zgarishlarni saqlash' : 'Saqlash'}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

export function CriminalCaseFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);

  const { data: existing, isLoading } = useQuery({
    queryKey: ['criminal-case', id],
    queryFn: () => criminalCasesApi.getById(id!),
    enabled: isEdit,
  });

  if (isEdit && isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <span>Yuklanmoqda...</span>
      </div>
    );
  }

  return <CriminalCaseFormInner key={existing?.id || 'new'} initialData={existing} />;
}
