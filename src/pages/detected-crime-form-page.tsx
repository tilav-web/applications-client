import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Gavel,
  HardDrive,
  Loader2,
  Paperclip,
  Plus,
  Radar,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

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
import { EntitySearchSelect } from '@/components/ui/entity-search-select';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { WatchHitBadge } from '@/components/watch-notes/watch-hit-badge';
import { useDebounce } from '@/hooks/use-debounce';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { citizensApi, detectedCrimesApi, detectionSourcesApi, filesApi } from '@/lib/api';
import { changedDateFieldPayload, toTashkentDateInput } from '@/lib/date';
import { invalidateDetectedCrimeQueries } from '@/lib/detected-crime-cache';
import { getErrorMessage } from '@/lib/error';
import { listReturnPath } from '@/lib/list-return';
import { detectedCrimeStatusesActiveQueryOptions } from '@/lib/reference-queries';
import { isCrossScriptMatch } from '@/lib/transliterate';
import type {
  Citizen,
  DetectedCrime,
  DetectedCrimeEvidence,
  DetectedCrimeMeasure,
  DetectedCrimeMeasureType,
  DetectedCrimeQualification,
  DetentionStatus,
  EvidenceType,
  SuspectCrimeRole,
} from '@/types/models';

interface SuspectDraft {
  citizen_id: string;
  citizen_name: string;
  citizen_passport?: string | null;
  citizen_phone?: string | null;
  role_in_crime: SuspectCrimeRole;
  detention_status: DetentionStatus;
  is_repeat_offender: boolean;
  repeat_info?: string;
  notes: string;
}

/** Ashyoviy dalil qiymati qaysi iz turi (server ham shunday ajratadi) */
function evidenceTraceType(type: EvidenceType, value: string): string | null {
  if (type === 'BANK_CARD') return 'card_number';
  if (type === 'CRYPTO_WALLET') return 'crypto_wallet';
  if (type !== 'PHONE' && type !== 'SIM_CARD') return null;
  return value.replace(/\D/g, '').length === 15 ? 'imei' : 'phone_number';
}

function EvidenceWatchBadge({ type, value }: { type: EvidenceType; value: string }) {
  const traceType = evidenceTraceType(type, value);
  return traceType && <WatchHitBadge type={traceType} value={value} />;
}

const EVIDENCE_TYPE_OPTIONS: Array<{ value: EvidenceType; label: string }> = [
  { value: 'PHONE', label: 'Mobil telefon (IMEI)' },
  { value: 'LAPTOP_PC', label: 'Noutbuk / Kompyuter' },
  { value: 'SIM_CARD', label: 'SIM-karta' },
  { value: 'STORAGE_MEDIA', label: 'Fleshka / Qattiq disk' },
  { value: 'CRYPTO_WALLET', label: 'Kripto-hamyon / Birja akkaunti' },
  { value: 'BANK_CARD', label: 'Plastik karta' },
  { value: 'SCREENSHOT_VIDEO', label: 'Skrinshot / Video / Kanal yozuvi' },
  { value: 'DOCUMENT', label: 'Hujjat / Bayonnoma' },
  { value: 'CASH', label: 'Naqd pul mablag‘i' },
  { value: 'OTHER', label: 'Boshqa dalil' },
];

const MEASURE_PRESETS: Array<{ type: DetectedCrimeMeasureType; label: string }> = [
  { type: 'CARD_BLOCKED', label: 'Karta / bank hisobi bloklandi' },
  { type: 'CHANNEL_BLOCKED', label: 'Telegram kanal / bot / sayt bloklashga yuborildi' },
  { type: 'DEVICE_SEIZED', label: 'Telefon / kompyuter olib qo‘yildi' },
  { type: 'EXPERTISE_ORDERED', label: 'Ekspertiza tayinlandi' },
  { type: 'SUSPECT_DETAINED', label: 'Gumonlanuvchi ushlandi' },
  { type: 'SENT_TO_INVESTIGATION', label: 'Tergovga yuborildi (JI qo‘zg‘atildi)' },
  { type: 'SENT_TO_COURT', label: 'Sudga yuborildi (MJTK / JK)' },
  { type: 'DAMAGE_RECOVERED', label: 'Zarar qoplandi' },
  { type: 'TRANSFERRED_AGENCY', label: 'Boshqa organga o‘tkazildi' },
  { type: 'OTHER', label: 'Boshqa operativ chora' },
];

/**
 * Aniqlangan jinoyatning faqat o'ziga xos maydonlari tahrirlanadi. Modda, hudud, fabula, zarar
 * kabi umumiy ma'lumotlar jinoyat ishida saqlanadi va shu yerda faqat ko'rsatiladi.
 */
export function DetectedCrimeFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    data: item,
    isError,
    error,
    isFetchedAfterMount,
  } = useQuery({
    queryKey: ['detected-crime', id],
    queryFn: () => detectedCrimesApi.getOne(id as string),
    enabled: Boolean(id),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (isError && !item) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3 text-center">
        <p className="text-sm font-bold text-foreground">Ma’lumot topilmadi</p>
        <p className="text-xs text-muted-foreground">{getErrorMessage(error)}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate(listReturnPath('/detected-crimes'))}
        >
          Ro‘yxatga qaytish
        </Button>
      </div>
    );
  }

  // Forma boshlang'ich qiymatlari yangi ma'lumotdan olinsin, eski keshdan emas
  if (!item || !isFetchedAfterMount) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Forma yuklanmoqda...</p>
      </div>
    );
  }

  return <DetectedCrimeEditForm key={item.id} item={item} />;
}

function DetectedCrimeEditForm({ item }: { item: DetectedCrime }) {
  const id = item.id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [reportNumber, setReportNumber] = useState(item.report_number || '');
  const [reportDate, setReportDate] = useState(() => toTashkentDateInput(item.report_date));
  const [kuspNumber, setKuspNumber] = useState(item.kusp_number || '');
  const [detectedAt, setDetectedAt] = useState(() => toTashkentDateInput(item.detected_at));
  const [detectedById, setDetectedById] = useState(
    item.detected_by_id || item.detected_by?.id || '',
  );
  const [qualificationType, setQualificationType] = useState<DetectedCrimeQualification>(
    item.qualification_type || 'PRE_INVESTIGATION',
  );
  const [mjtkArticle, setMjtkArticle] = useState(item.mjtk_article || '');
  const [detectionSourceId, setDetectionSourceId] = useState(item.detection_source_id || '');
  const [channelUrl, setChannelUrl] = useState(item.channel_or_source_url || '');
  const [crimeStatusId, setCrimeStatusId] = useState(item.crime_status_id || '');
  const [measures, setMeasures] = useState<DetectedCrimeMeasure[]>(() =>
    Array.isArray(item.measures) ? item.measures : [],
  );
  const [decisionNote, setDecisionNote] = useState(item.decision_note || '');
  const [suspects, setSuspects] = useState<SuspectDraft[]>(() =>
    (item.suspects || []).map((s) => ({
      citizen_id: s.citizen_id,
      citizen_name: s.citizen?.full_name?.trim() || 'Fuqaro',
      citizen_passport: s.citizen?.passport,
      citizen_phone: s.citizen?.phone_number,
      role_in_crime: s.role_in_crime,
      detention_status: s.detention_status,
      is_repeat_offender: Boolean(s.is_repeat_offender),
      notes: s.notes || '',
    })),
  );
  const [evidences, setEvidences] = useState<DetectedCrimeEvidence[]>(() => item.evidences || []);
  const [citizenSearch, setCitizenSearch] = useState('');
  const debouncedCitizenSearch = useDebounce(citizenSearch, 250);
  const [showNewCitizenForm, setShowNewCitizenForm] = useState(false);
  const [newCitizen, setNewCitizen] = useState({ full_name: '', passport: '', phone_number: '' });
  const [creatingCitizen, setCreatingCitizen] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  const { data: sources } = useQuery({
    queryKey: ['detection-sources-active'],
    queryFn: () => detectionSourcesApi.getAll(),
    staleTime: 10 * 60_000,
  });
  const { data: crimeStatuses } = useQuery(detectedCrimeStatusesActiveQueryOptions());
  const { data: officers } = useQuery({
    queryKey: ['dc-officers-list'],
    queryFn: () => detectedCrimesApi.getOfficers(),
    staleTime: 5 * 60_000,
  });
  const { data: matchedCitizensRes } = useQuery({
    queryKey: ['citizens-search-dc', debouncedCitizenSearch],
    queryFn: () => citizensApi.getAll({ page: 1, limit: 8, search: debouncedCitizenSearch }),
    enabled: debouncedCitizenSearch.trim().length >= 2,
  });

  const officerOptions = (officers || []).map((u) => ({ id: u.id, label: u.full_name }));
  const caseNumber = item.decision_number || item.case_number || 'Raqamsiz';

  const handleAddSuspect = async (c: Citizen) => {
    if (suspects.some((s) => s.citizen_id === c.id)) {
      toast.info('Bu fuqaro allaqachon ro‘yxatga qo‘shilgan');
      return;
    }
    const name = c.full_name?.trim() || 'Fuqaro';
    let isRepeat = false;
    let repeatInfo = '';
    try {
      const check = await detectedCrimesApi.checkCitizenRepeat(c.id, id);
      if (check.isRepeat) {
        isRepeat = true;
        const articles = check.items
          .map((i) => i.article || i.title)
          .slice(0, 2)
          .join(', ');
        repeatInfo = `Ilgari ${check.count} ta aniqlangan holatda qayd etilgan (${articles})`;
        toast.warning(`Takroriy shaxs aniqlandi: ${name}`, { description: repeatInfo });
      }
    } catch {
      // ignore check error
    }

    setSuspects((prev) => [
      ...prev,
      {
        citizen_id: c.id,
        citizen_name: name,
        citizen_passport: c.passport,
        citizen_phone: c.phone_number,
        role_in_crime: 'IJROCHI',
        detention_status: 'ANIQLANMOQDA',
        is_repeat_offender: isRepeat,
        repeat_info: repeatInfo,
        notes: '',
      },
    ]);
    setCitizenSearch('');
  };

  const handleCreateAndAttachCitizen = async () => {
    if (!newCitizen.full_name.trim()) {
      toast.error('Fuqaroning F.I.SH. ni kiriting');
      return;
    }
    setCreatingCitizen(true);
    try {
      const created = await citizensApi.create({
        full_name: newCitizen.full_name.trim(),
        passport: newCitizen.passport.trim().toUpperCase() || undefined,
        phone_number: newCitizen.phone_number.trim() || undefined,
      });
      await handleAddSuspect(created);
      setNewCitizen({
        full_name: '',
        passport: '',
        phone_number: '',
      });
      setShowNewCitizenForm(false);
      toast.success('Yangi fuqaro bazaga qo‘shildi va gumonlanuvchi sifatida biriktirildi');
    } catch (err) {
      toast.error('Fuqaro qo‘shishda xatolik', { description: getErrorMessage(err) });
    } finally {
      setCreatingCitizen(false);
    }
  };

  const saveMut = useMutation({
    mutationFn: () =>
      // Server faqat shu maydonlarni qabul qiladi
      detectedCrimesApi.update(id, {
        report_number: reportNumber.trim() || null,
        report_date: changedDateFieldPayload(reportDate, toTashkentDateInput(item.report_date)),
        kusp_number: kuspNumber.trim() || null,
        detected_at:
          changedDateFieldPayload(detectedAt, toTashkentDateInput(item.detected_at)) || undefined,
        qualification_type: qualificationType,
        mjtk_article: mjtkArticle.trim() || null,
        detection_source_id: detectionSourceId || null,
        channel_or_source_url: channelUrl.trim() || null,
        crime_status_id: crimeStatusId || null,
        measures: measures.filter((m) => m.title.trim()),
        decision_note: decisionNote.trim() || null,
        detected_by_id: detectedById || null,
        suspects: suspects.map((s) => ({
          citizen_id: s.citizen_id,
          role_in_crime: s.role_in_crime,
          detention_status: s.detention_status,
          is_repeat_offender: s.is_repeat_offender,
          notes: s.notes || null,
        })),
        evidences: evidences
          .filter((e) => e.title.trim())
          .map((e) => ({
            evidence_type: e.evidence_type,
            title: e.title.trim(),
            identifier_value: e.identifier_value?.trim() || null,
            seized_from_citizen_id: e.seized_from_citizen_id || null,
            seized_at: e.seized_at || null,
            file_key: e.file_key || null,
            file_name: e.file_name || null,
            notes: e.notes?.trim() || null,
          })),
      }),
    onSuccess: () => {
      void invalidateDetectedCrimeQueries(queryClient, { id });
      toast.success('Ma’lumotlar yangilandi');
      navigate(`/detected-crimes/${id}`);
    },
    onError: (err) => {
      toast.error('Saqlashda xatolik', { description: getErrorMessage(err) });
    },
  });

  useAgentPageController(
    {
      page_id: 'detected_crime_edit',
      title: 'Aniqlangan jinoyatni tahrirlash',
      available_actions: ['save', 'cancel'],
    },
    {
      onSave: () => {
        saveMut.mutate();
        return true;
      },
      onCancel: () => {
        navigate(`/detected-crimes/${id}`);
        return true;
      },
    },
  );

  return (
    <div className="w-full space-y-6 pb-24">
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">
            Jinoyat ishi (ma’lumotlari shu yerda o‘zgartirilmaydi)
          </p>
          <p className="text-sm font-bold text-foreground">
            <span className="font-mono text-primary">№ {caseNumber}</span> {item.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {item.district?.name || 'Tuman ko‘rsatilmagan'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
            <Link to={`/criminal-cases/${item.criminal_case_id}`}>
              <Gavel className="h-3.5 w-3.5 text-primary" />
              Jinoyat ishini ochish
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="text-xs">
            <Link to={`/criminal-cases/${item.criminal_case_id}/edit`}>Ishni tahrirlash</Link>
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border shadow-xl rounded-2xl overflow-hidden divide-y divide-border/60">
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-border pb-3">
            <div className="p-1.5 rounded-lg bg-danger/15 text-danger">
              <FileText className="h-4 w-4" />
            </div>
            <h1 className="text-sm font-bold uppercase tracking-wider text-foreground">
              1. Qayd ma’lumotlari
            </h1>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Qayd sanasi
              </label>
              <Input
                type="date"
                value={detectedAt}
                onChange={(e) => setDetectedAt(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Bildirgi (raport) raqami
              </label>
              <Input
                placeholder="№ 124/2026"
                value={reportNumber}
                onChange={(e) => setReportNumber(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Bildirgi sanasi
              </label>
              <Input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                KUSP / E-material №
              </label>
              <Input
                placeholder="KUSP raqami..."
                value={kuspNumber}
                onChange={(e) => setKuspNumber(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Huquqiy malaka turi
              </label>
              <select
                value={qualificationType}
                onChange={(e) => setQualificationType(e.target.value as DetectedCrimeQualification)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-xs font-semibold shadow-2xs focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
              >
                <option value="PRE_INVESTIGATION">Tergovga qadar tekshiruvda</option>
                <option value="CRIMINAL">Jinoyat (JK)</option>
                <option value="ADMINISTRATIVE">Ma’muriy (MJTK)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                MJTK moddasi (ma’muriy bo‘lsa)
              </label>
              <Input
                placeholder="MJTK 189-m."
                value={mjtkArticle}
                onChange={(e) => setMjtkArticle(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Aniqlash manbasi
              </label>
              <select
                value={detectionSourceId}
                onChange={(e) => setDetectionSourceId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-xs font-semibold shadow-2xs focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
              >
                <option value="">— Tanlang —</option>
                {(sources || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Kanal / manba havolasi
              </label>
              <Input
                placeholder="t.me/..."
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Holati
              </label>
              <select
                value={crimeStatusId}
                onChange={(e) => setCrimeStatusId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-xs font-semibold shadow-2xs focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
              >
                <option value="">— Tanlanmagan —</option>
                {(crimeStatuses || []).map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Aniqlagan xodim
              </label>
              <EntitySearchSelect
                options={officerOptions}
                value={detectedById || null}
                onChange={(v) => setDetectedById(v || '')}
                placeholder="Tanlanmagan"
                searchPlaceholder="Xodim F.I.SH..."
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 h-4">
                Qaror bo‘yicha izoh
              </label>
              <Input
                placeholder="Sud qarori, jarima yoki protsessual izoh..."
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                className="h-10 text-xs bg-background shadow-2xs"
              />
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* 2-QISM: KO'RILGAN CHORALAR (OPERATIV VA PROTSESSUAL AMALLAR)    */}
        {/* ================================================================= */}
        <div className="p-5 sm:p-6 space-y-4 bg-sky-50/45 dark:bg-sky-950/15 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/70 dark:border-sky-800/40 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                2. Ko‘rilgan Choralar va Operativ Amallar ({measures.length})
              </h2>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Tezkor qo‘shish uchun tugmalardan birini bosing:
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MEASURE_PRESETS.map((preset) => (
              <Button
                key={preset.type}
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setMeasures((prev) => [
                    ...prev,
                    {
                      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      measure_type: preset.type,
                      title: preset.label,
                      date: new Date().toISOString().slice(0, 10),
                      reference_number: '',
                      notes: '',
                    },
                  ])
                }
                className="h-7 text-[11px] bg-white dark:bg-background hover:bg-sky-100/60 gap-1 cursor-pointer"
              >
                <Plus className="h-3 w-3 text-primary" />
                {preset.label}
              </Button>
            ))}
          </div>

          {measures.length > 0 && (
            <div className="space-y-2.5 pt-1">
              {measures.map((m, idx) => (
                <div
                  key={m.id || idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-border/80 bg-white dark:bg-background p-3 shadow-2xs"
                >
                  <Input
                    placeholder="Chora nomi..."
                    value={m.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMeasures((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, title: val } : row)),
                      );
                    }}
                    className="sm:col-span-4 h-9 text-xs font-medium"
                  />
                  <Input
                    type="date"
                    value={m.date || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMeasures((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, date: val } : row)),
                      );
                    }}
                    className="sm:col-span-2 h-9 text-xs"
                  />
                  <Input
                    placeholder="Xat / Bayonnoma №"
                    value={m.reference_number || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMeasures((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, reference_number: val } : row)),
                      );
                    }}
                    className="sm:col-span-2 h-9 text-xs font-mono"
                  />
                  <Input
                    placeholder="Natija / Izoh (masalan: 8600... karta bloklandi)"
                    value={m.notes || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMeasures((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, notes: val } : row)),
                      );
                    }}
                    className="sm:col-span-3 h-9 text-xs"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-destructive cursor-pointer"
                      onClick={() => setMeasures((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* 3-QISM: GUMONLANUVCHILAR / HUQUQBUZARLAR (FUQAROLAR BAZASI)       */}
        {/* ================================================================= */}
        <div className="p-5 sm:p-6 space-y-4 bg-info/4 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-info/24 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-info/15 text-info">
                <UserPlus className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                3. Gumonlanuvchilar / Huquqbuzarlar ({suspects.length})
              </h2>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowNewCitizenForm((v) => !v)}
              className="h-8 text-xs gap-1.5 bg-background cursor-pointer"
            >
              {showNewCitizenForm ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {showNewCitizenForm ? 'Yopish' : 'Yangi fuqaro yaratib biriktirish'}
            </Button>
          </div>

          <div className="space-y-3 pt-1">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Fuqarolar bazasidan qidirish (F.I.O., pasport, JSHSHIR, telefon)..."
                value={citizenSearch}
                onChange={(e) => setCitizenSearch(e.target.value)}
                className="pl-9 h-10 text-xs bg-background"
              />
              {debouncedCitizenSearch.trim().length >= 2 &&
                (matchedCitizensRes?.items?.length || 0) > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-popover border border-border rounded-xl shadow-xl p-1.5 max-h-60 overflow-y-auto">
                    {matchedCitizensRes!.items.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => void handleAddSuspect(c)}
                        className="px-3 py-2 rounded-lg hover:bg-muted cursor-pointer flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold">
                            {c.full_name?.trim() || 'Ismsiz fuqaro'}
                          </span>
                          {isCrossScriptMatch(debouncedCitizenSearch, c.full_name) && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-warning/10 text-warning border-warning/30">
                              Bazada mavjud (boshqa alifboda)
                            </span>
                          )}
                          {c.passport && (
                            <span className="ml-1 font-mono text-[11px] text-primary">
                              {c.passport}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">{c.phone_number}</span>
                      </div>
                    ))}
                  </div>
                )}
            </div>

            {showNewCitizenForm && (
              <div className="rounded-xl border border-info/24 bg-background p-4 space-y-3">
                <div className="text-xs font-bold text-foreground">
                  Yangi fuqaro profilini yaratish (bazaga qo‘shiladi va shu ishga biriktiriladi)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <Input
                    placeholder="To‘liq F.I.SH. *"
                    value={newCitizen.full_name}
                    onChange={(e) => setNewCitizen((p) => ({ ...p, full_name: e.target.value }))}
                    className="h-9 text-xs uppercase sm:col-span-2"
                  />
                  <Input
                    placeholder="Pasport (AA1234567)"
                    value={newCitizen.passport}
                    onChange={(e) =>
                      setNewCitizen((p) => ({ ...p, passport: e.target.value.toUpperCase() }))
                    }
                    className="h-9 text-xs font-mono uppercase"
                  />
                  <Input
                    placeholder="Telefon (+998...)"
                    value={newCitizen.phone_number}
                    onChange={(e) => setNewCitizen((p) => ({ ...p, phone_number: e.target.value }))}
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <WatchHitBadge type="passport" value={newCitizen.passport} />
                  <WatchHitBadge type="phone_number" value={newCitizen.phone_number} />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowNewCitizenForm(false)}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Bekor qilish
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={creatingCitizen}
                    loading={creatingCitizen}
                    onClick={() => void handleCreateAndAttachCitizen()}
                    className="h-8 text-xs gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Yaratish va Biriktirish
                  </Button>
                </div>
              </div>
            )}

            {suspects.length > 0 ? (
              <div className="space-y-2.5">
                {suspects.map((s, idx) => (
                  <div
                    key={s.citizen_id}
                    className="rounded-xl border border-border/80 bg-background p-3.5 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-success/10 text-success border-success/30 text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Bazadagi fuqaro
                        </Badge>
                        <span className="text-xs font-bold">{s.citizen_name}</span>
                        {s.citizen_passport && (
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {s.citizen_passport}
                          </Badge>
                        )}
                        {s.citizen_phone && (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {s.citizen_phone}
                          </span>
                        )}
                        {s.is_repeat_offender && (
                          <Badge className="bg-danger/15 text-danger border-danger/30 text-[10px] gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Takroriy shaxs
                          </Badge>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive cursor-pointer"
                        onClick={() => setSuspects((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    {s.repeat_info && (
                      <div className="text-[11px] text-danger font-medium">{s.repeat_info}</div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={s.role_in_crime}
                        onChange={(e) => {
                          const val = e.target.value as SuspectCrimeRole;
                          setSuspects((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, role_in_crime: val } : row,
                            ),
                          );
                        }}
                        className="h-9 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
                      >
                        <option value="TASHKILOTCHI">Tashkilotchi</option>
                        <option value="ADMIN">Kanal / Guruh admini</option>
                        <option value="IJROCHI">Ijrochi / Tarqatuvchi</option>
                        <option value="VOSITACHI">Vositachi</option>
                        <option value="KARTA_EGASI">Karta / Hamyon egasi</option>
                        <option value="BOSHQA">Boshqa rol</option>
                      </select>

                      <select
                        value={s.detention_status}
                        onChange={(e) => {
                          const val = e.target.value as DetentionStatus;
                          setSuspects((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, detention_status: val } : row,
                            ),
                          );
                        }}
                        className="h-9 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
                      >
                        <option value="ANIQLANMOQDA">Aniqlanmoqda</option>
                        <option value="USHLANGAN">Ushlangan (JPK 221-m.)</option>
                        <option value="TILXATDA">Tilxat / Garovda</option>
                        <option value="QIDIRUVDA">Qidiruvda</option>
                        <option value="OZODLIKDA">Ozodlikda</option>
                      </select>

                      <Input
                        placeholder="Izoh (ixtiyoriy)..."
                        value={s.notes}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSuspects((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, notes: val } : row)),
                          );
                        }}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground italic py-1">
                Hali gumonlanuvchilar biriktirilmagan. Yuqoridagi qidiruv orqali bazadan tanlang
                yoki yangi fuqaro qo‘shing.
              </div>
            )}
          </div>
        </div>

        {/* ================================================================= */}
        {/* 4-QISM: OLIB QO'YILGAN ASHYOVIY VA RAQAMLI DALILLAR               */}
        {/* ================================================================= */}
        <div className="p-5 sm:p-6 space-y-4 bg-success/4 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-success/24 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-success/15 text-success">
                <HardDrive className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                4. Olib Qo‘yilgan Ashyoviy va Raqamli Dalillar ({evidences.length})
              </h2>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setEvidences((prev) => [
                  ...prev,
                  { evidence_type: 'PHONE', title: '', identifier_value: '', notes: '' },
                ])
              }
              className="h-8 text-xs gap-1.5 bg-background cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Dalil qo‘shish
            </Button>
          </div>

          <div className="space-y-2.5 pt-1">
            {evidences.length === 0 ? (
              <div className="text-xs text-muted-foreground italic">
                Telefon (IMEI), noutbuk, SIM-karta, kripto-hamyon yoki skrinshot/video dalillarni
                qo‘shing.
              </div>
            ) : (
              evidences.map((ev, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-xl border border-border/80 p-3 bg-background shadow-2xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <select
                      value={ev.evidence_type}
                      onChange={(e) => {
                        const val = e.target.value as EvidenceType;
                        setEvidences((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, evidence_type: val } : r)),
                        );
                      }}
                      className="sm:col-span-3 h-9 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
                    >
                      {EVIDENCE_TYPE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Nomi (masalan: Redmi Note 10S, Telegram skrinshot)"
                      value={ev.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEvidences((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, title: val } : r)),
                        );
                      }}
                      className="sm:col-span-4 h-9 text-xs"
                    />
                    <Input
                      placeholder="IMEI / Seriya / Karta / Hamyon"
                      value={ev.identifier_value || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEvidences((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, identifier_value: val } : r)),
                        );
                      }}
                      className="sm:col-span-4 h-9 text-xs font-mono"
                    />
                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-destructive cursor-pointer"
                        onClick={() => setEvidences((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
                    <div className="flex items-center gap-2">
                      <EvidenceWatchBadge
                        type={ev.evidence_type}
                        value={ev.identifier_value || ''}
                      />
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md border border-input bg-muted/30 hover:bg-muted cursor-pointer">
                        <Upload className="h-3 w-3 text-primary" />
                        {uploadingIdx === idx
                          ? 'Yuklanmoqda...'
                          : ev.file_key
                            ? 'Faylni almashtirish'
                            : 'Skrinshot / Fayl biriktirish'}
                        <input
                          type="file"
                          className="hidden"
                          disabled={uploadingIdx === idx}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingIdx(idx);
                            try {
                              const uploaded = await filesApi.uploadSingle(file, 'detected-crimes');
                              setEvidences((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        file_key: uploaded.key,
                                        file_name: uploaded.original_name || file.name,
                                        title: r.title.trim() ? r.title : file.name,
                                      }
                                    : r,
                                ),
                              );
                              toast.success('Dalil fayli yuklandi');
                            } catch (err) {
                              toast.error('Fayl yuklashda xato', {
                                description: getErrorMessage(err),
                              });
                            } finally {
                              setUploadingIdx(null);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      {ev.file_key && (
                        <a
                          href={filesApi.getViewUrl({ key: ev.file_key })}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                        >
                          <Paperclip className="h-3 w-3" />
                          {ev.file_name || 'Biriktirilgan fayl'}
                        </a>
                      )}
                    </div>
                    <Input
                      placeholder="Dalil bo‘yicha izoh (ixtiyoriy)..."
                      value={ev.notes || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEvidences((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, notes: val } : r)),
                        );
                      }}
                      className="h-8 text-[11px] max-w-xs"
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-30 pt-2">
        <div className="px-4 py-3.5 rounded-xl border border-border bg-card shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/10 text-danger border border-danger/20">
              <Radar className="h-5 w-5" />
            </div>
            <span className="font-mono text-sm font-bold text-foreground">
              Aniqlangan jinoyat № {caseNumber}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCancelModalOpen(true)}
              disabled={saveMut.isPending}
              className="h-10 text-xs font-semibold px-4 gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-muted-foreground" />
              Bekor qilish
            </Button>
            <Button
              type="button"
              disabled={saveMut.isPending}
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate()}
              className="h-10 text-xs font-bold px-6 gap-2 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              Saqlash
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-bold">
              <RotateCcw className="h-5 w-5 text-muted-foreground" />
              <span>Tahrirlashni bekor qilish</span>
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm leading-relaxed pt-1">
              Formadan chiqmoqchimisiz? Kiritilgan o‘zgarishlar saqlanmaydi.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setIsCancelModalOpen(false)}
              className="text-xs h-10 px-4 cursor-pointer"
            >
              Yo‘q, davom etish
            </Button>
            <Button
              onClick={() => {
                setIsCancelModalOpen(false);
                navigate(`/detected-crimes/${id}`);
              }}
              className="text-xs h-10 px-5 font-semibold cursor-pointer gap-2"
            >
              <RotateCcw className="h-4 w-4" />
              Ha, bekor qilinsin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
