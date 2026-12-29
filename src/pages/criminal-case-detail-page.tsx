import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit2,
  ExternalLink,
  FileText,
  Gavel,
  Globe,
  History,
  Layers,
  Link2,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Printer,
  Radar,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Unlink,
  User,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { EntityFinancialEvidenceCards } from '@/components/applications/entity-financial-evidence-cards';
import { EntityHistorySection } from '@/components/audit/entity-history-section';
import {
  formatCriminalCaseDamage,
  PLATFORM_LABELS,
  PROCEDURAL_STAGE_META,
} from '@/components/criminal-cases/criminal-case-badges';
import { LinkApplicationsDialog } from '@/components/criminal-cases/link-applications-dialog';
import { CaseSolvedDialog } from '@/components/detected-crimes/case-solved-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { WatchMatchStrip } from '@/components/watch-notes/watch-match-strip';
import { useCaseSolved } from '@/hooks/use-case-solved';
import { useF2EditShortcut } from '@/hooks/use-f2-edit-shortcut';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { criminalCasesApi } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { invalidateCriminalCaseQueries } from '@/lib/criminal-case-cache';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import { listReturnPath } from '@/lib/list-return';
import { useAuthStore } from '@/store';

function formatDate(iso?: string | null, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return withTime ? formatDateTimeDMY(d) : formatDateDMY(d);
}

function formatCard(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

const STAT_FLAG_LABELS: Record<string, string> = {
  in_mahalla: 'Mahalla hududida',
  public_place: 'Jamoat joyi',
  special_flag: 'Maxsus',
  ng_area_type: 'Milliy gvardiya hudud turi',
  ng_area_name: 'Milliy gvardiya hudud nomi',
  special_object_jiem: 'Maxsus ob’ekt / JIEM',
  iib_flag: 'IIB',
  cyber_flag: 'Kiber',
  market_area: 'Bozor hududi',
  iio_flag: 'IIO',
};

export function CriminalCaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canWrite = user?.role !== 'BOSS';
  useF2EditShortcut(Boolean(canWrite && id), () => navigate(`/criminal-cases/${id}/edit`));

  const [isLinkDialogOpen, setIsLinkDialogOpen] = useState(false);
  const [isUndoOpen, setIsUndoOpen] = useState(false);
  const solvedMutation = useCaseSolved(() => setIsUndoOpen(false));

  const {
    data: cc,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['criminal-case', id],
    queryFn: () => criminalCasesApi.getById(id!),
    enabled: Boolean(id),
  });

  const unlinkMutation = useMutation({
    mutationFn: (applicationId: string) => criminalCasesApi.unlinkApplication(id!, applicationId),
    onSuccess: () => {
      toast.success('Ariza jinoyat ishidan uzildi');
      queryClient.invalidateQueries({ queryKey: ['criminal-case', id] });
      queryClient.invalidateQueries({ queryKey: ['criminal-case-suggestions', id] });
      invalidateCriminalCaseQueries(queryClient, { includeApplications: true });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Arizani uzishda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  useAgentPageController(
    {
      page_id: 'criminal_case_detail',
      title: 'Jinoyat ishi tafsilotlari',
      available_actions: ['refresh', 'open_edit', 'scroll'],
    },
    {
      onRefresh: () => {
        void refetch();
        return true;
      },
      onOpenEdit: () => {
        if (!id || !canWrite) return false;
        navigate(`/criminal-cases/${id}/edit`);
        return true;
      },
    },
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <span>Jinoyat ishi ma’lumotlari yuklanmoqda...</span>
      </div>
    );
  }

  if (isError || !cc) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-3 text-center">
        <ShieldAlert className="h-10 w-10 text-danger/70" />
        <p className="text-base font-bold">Qo‘zg‘atilgan jinoyat ishi topilmadi</p>
        <Button
          variant="outline"
          onClick={() => navigate(listReturnPath('/criminal-cases'))}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Ro‘yxatga qaytish
        </Button>
      </div>
    );
  }

  const applications = cc.applications || [];
  const prevNumbers = cc.previous_case_numbers || [];
  const extractedCards = cc.extracted_card_numbers || [];
  const linkedCards = cc.case_cards || [];
  const linkedPhones = cc.case_phones || [];
  const stageMeta = cc.procedural_stage ? PROCEDURAL_STAGE_META[cc.procedural_stage] : null;
  const damageText = formatCriminalCaseDamage(cc.damage_amount, cc.damage_currency);
  const platformLabel = cc.platform ? PLATFORM_LABELS[cc.platform] || cc.platform : null;
  const statFlagEntries = Object.entries(cc.stat_flags || {}).filter(([, v]) => Boolean(v));
  const articleFull = [
    cc.crime?.article || cc.crime_article_raw,
    cc.crime_part,
    cc.crime_band ? `${cc.crime_band}-band` : null,
  ]
    .filter(Boolean)
    .join(' ');

  const copyText = (txt: string, label: string) => {
    void copyTextToClipboard(txt).then((ok) => {
      if (ok) toast.success(`${label} nusxalandi`);
      else toast.error('Nusxalab bo‘lmadi');
    });
  };

  return (
    <div className="space-y-5">
      <WatchMatchStrip kind="CRIMINAL_CASE" recordId={id!} />
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-nav-to={listReturnPath('/criminal-cases')}
          onClick={() => navigate(listReturnPath('/criminal-cases'))}
          className="h-9 gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Ro‘yxatga qaytish</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            title="Jinoyat ishi ma’lumotlarini chop etish yoki PDF saqlash"
            className="h-9 gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-primary" />
            <span>Chop etish</span>
          </Button>
          {cc.detected_crime && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-nav-to={`/detected-crimes/${cc.detected_crime.id}`}
              onClick={() => navigate(`/detected-crimes/${cc.detected_crime!.id}`)}
              className="h-9 gap-1.5"
            >
              <Radar className="h-3.5 w-3.5 text-danger" />
              <span>Aniqlangan yozuvni ochish</span>
            </Button>
          )}
          {canWrite && (
            <>
              {cc.is_solved ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsUndoOpen(true)}
                  className="h-9 gap-1.5"
                >
                  <ShieldOff className="h-3.5 w-3.5 text-warning" />
                  <span>Aniqlangandan qaytarish</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  loading={solvedMutation.isPending}
                  disabled={solvedMutation.isPending}
                  onClick={() =>
                    solvedMutation.mutate({
                      payload: { mode: 'ids', ids: [cc.id] },
                      solved: true,
                    })
                  }
                  className="h-9 gap-1.5"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Aniqlangan qilish</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => setIsLinkDialogOpen(true)}
                className="h-9 gap-1.5 bg-success hover:bg-success/85 text-success-foreground"
              >
                <Plus className="h-4 w-4" />
                <span>Ariza biriktirish</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-nav-to={`/criminal-cases/${cc.id}/edit`}
                onClick={() => navigate(`/criminal-cases/${cc.id}/edit`)}
                className="h-9 gap-1.5"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Tahrirlash</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Main Header Banner */}
      <Card className="border-border/80 bg-card/80">
        <CardContent className="p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Gavel className="h-5 w-5 text-primary" />
                <h1 className="text-xl sm:text-2xl font-extrabold font-mono tracking-tight">
                  ЖИ № {cc.case_number || 'Raqamsiz'}
                </h1>
                {cc.external_stat_id && (
                  <Badge variant="outline" className="font-mono text-xs">
                    Hisob ID: {cc.external_stat_id}
                  </Badge>
                )}
                {stageMeta ? (
                  <Badge variant="outline" className={`gap-1 ${stageMeta.badgeClass}`}>
                    {cc.is_solved && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {stageMeta.label}
                  </Badge>
                ) : cc.is_solved ? (
                  <Badge className="bg-info/15 text-info border-info/30 gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Aniqlangan
                  </Badge>
                ) : (
                  <Badge variant="secondary">Aniqlanmagan</Badge>
                )}
                {damageText && (
                  <Badge className="bg-warning/15 text-warning border-warning/30 gap-1 font-mono font-bold">
                    <Banknote className="h-3.5 w-3.5" />
                    {damageText}
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {articleFull && (
                  <span>
                    JK moddasi: <strong className="text-foreground">{articleFull}</strong>
                  </span>
                )}
                {cc.district?.name && (
                  <span>
                    Hudud: <strong className="text-foreground">{cc.district.name}</strong>
                    {cc.neighborhood?.name ? ` (${cc.neighborhood.name})` : ''}
                  </span>
                )}
                {cc.initiated_at && (
                  <span>
                    Qo‘zg‘atilgan:{' '}
                    <strong className="text-foreground font-mono">
                      {formatDate(cc.initiated_at)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            <Badge
              className={
                applications.length > 0
                  ? 'bg-success/15 text-success border-success/30 px-3 py-1 text-xs font-semibold gap-1.5'
                  : 'bg-warning/10 text-warning border-warning/40 px-3 py-1 text-xs font-semibold gap-1.5'
              }
              variant="outline"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>
                {applications.length > 0
                  ? `${applications.length} ta ariza biriktirilgan`
                  : 'Hali ariza biriktirilmagan'}
              </span>
            </Badge>
          </div>

          {/* Data quality warning */}
          {cc.has_data_quality_warning && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>Ma’lumot sifati ogohlantirishi:</strong>{' '}
                {cc.data_quality_notes ||
                  'Ushbu jinoyat ishida takroriy karta anomaliyasi aniqlandi.'}
              </span>
            </div>
          )}

          {/* Structured Fabula Insights Bar */}
          {(cc.victim_full_name ||
            cc.crime_method?.name ||
            platformLabel ||
            cc.appeal_channel ||
            cc.appeal_number_raw) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {cc.victim_full_name && (
                <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                    <User className="h-3 w-3" />
                    <span>Jabrlanuvchi (fabuladan)</span>
                  </div>
                  <div className="font-semibold text-foreground mt-0.5 truncate">
                    {cc.victim_citizen?.id ? (
                      <Link
                        to={`/citizens/${cc.victim_citizen.id}`}
                        className="text-primary hover:underline"
                        title="Fuqaro profiliga o'tish (bazadagi ma'lumot biriktirilgan)"
                      >
                        {cc.victim_citizen.full_name || cc.victim_full_name}
                      </Link>
                    ) : (
                      cc.victim_full_name
                    )}
                  </div>
                  {cc.victim_birth_date && (
                    <div className="text-[10px] text-muted-foreground font-mono">
                      Tug‘ilgan: {formatDate(cc.victim_birth_date)}
                    </div>
                  )}
                </div>
              )}
              {cc.crime_method?.name && (
                <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                    <Layers className="h-3 w-3" />
                    <span>Kiber-jinoyat usuli</span>
                  </div>
                  <div className="font-semibold text-foreground mt-0.5 line-clamp-2">
                    {cc.crime_method.name}
                  </div>
                </div>
              )}
              {platformLabel && (
                <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                    <Globe className="h-3 w-3" />
                    <span>Platforma</span>
                  </div>
                  <div className="font-semibold text-foreground mt-0.5">{platformLabel}</div>
                </div>
              )}
              {(cc.appeal_channel || cc.appeal_number_raw) && (
                <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                    <Phone className="h-3 w-3" />
                    <span>Murojaat kanali</span>
                  </div>
                  <div className="font-semibold text-foreground mt-0.5 font-mono">
                    {[
                      cc.appeal_channel ? `${cc.appeal_channel} tarmog‘i` : null,
                      cc.appeal_number_raw,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Previous case numbers history */}
          {prevNumbers.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs">
              <History className="h-4 w-4 text-warning shrink-0" />
              <span className="font-semibold text-warning">ЖИ рақами tarixi:</span>
              {prevNumbers.map((entry, idx) => (
                <Badge key={idx} variant="outline" className="font-mono text-[11px]">
                  {entry.number} → {entry.replaced_by} ({formatDate(entry.replaced_at)})
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* LINKED APPLICATIONS SECTION (1 -> N) */}
      <Card className="border-success/30 bg-card/80 shadow-xs">
        <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="h-4 w-4 text-success" />
              <span>Qaysi arizalar bo‘yicha qo‘zg‘atilgan ({applications.length} ta)</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Ushbu jinoyat ishiga asos bo‘lgan fuqarolar murojaatlari ro‘yxati (1 → N bog‘lanish)
            </CardDescription>
          </div>
          {canWrite && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsLinkDialogOpen(true)}
              className="gap-1.5 border-success/40 text-success hover:bg-success/10"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Ariza biriktirish</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="p-5">
          {applications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center space-y-2.5">
              <Link2 className="h-8 w-8 text-muted-foreground/30" />
              <p className="text-sm font-medium text-foreground">
                Hali birorta ariza biriktirilmagan
              </p>
              <p className="text-xs text-muted-foreground max-w-md">
                «Ariza biriktirish» tugmasini bosing — tizim karta raqami, jabrlanuvchi F.I.O va
                tuman bo‘yicha mos arizalarni avtomatik tavsiya qiladi.
              </p>
              {canWrite && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsLinkDialogOpen(true)}
                  className="mt-1 gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Mos arizalarni ko‘rish va biriktirish</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {applications.map((app) => {
                const cardNum =
                  app.card?.card_number ||
                  app.transfer?.sender_card?.card_number ||
                  app.transfer?.receiver_card?.card_number;

                return (
                  <div
                    key={app.id}
                    data-nav-to={`/applications/${app.id}`}
                    onClick={() => navigate(`/applications/${app.id}`)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/60 p-3.5 hover:border-primary/40 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-nav-to={`/applications/${app.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/applications/${app.id}`);
                          }}
                          className="font-mono text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Ariza № {app.application_number || 'Raqamsiz'}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                        <span className="text-xs font-semibold text-foreground">
                          {app.citizen?.full_name || 'Fuqaro ko‘rsatilmagan'}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {formatDate(app.date)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {app.district?.name && (
                          <Badge variant="outline" className="text-[10px]">
                            {app.district.name}
                          </Badge>
                        )}
                        {app.application_status?.name && (
                          <Badge variant="secondary" className="text-[10px]">
                            {app.application_status.name}
                          </Badge>
                        )}
                        {cardNum && (
                          <span className="font-mono text-foreground/80">
                            Karta: {formatCard(cardNum)}
                          </span>
                        )}
                        {app.decision_number && (
                          <span className="font-mono">Qaror №: {app.decision_number}</span>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      data-nav-stop="true"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-nav-to={`/applications/${app.id}`}
                        onClick={() => navigate(`/applications/${app.id}`)}
                        className="h-8 text-xs gap-1"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Arizani ochish</span>
                      </Button>
                      {canWrite && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={unlinkMutation.isPending}
                          onClick={() => unlinkMutation.mutate(app.id)}
                          className="h-8 text-xs gap-1 text-danger hover:text-danger/80 hover:bg-danger/10"
                          title="Arizani ushbu jinoyat ishidan uzish"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                          <span>Uzish</span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* FABULA + EXTRACTED CARDS */}
      <Card className="border-border/80 bg-card/80">
        <CardHeader className="p-5 pb-3 border-b border-border/40">
          <CardTitle className="text-base font-bold">Жиноят матни (Fabula — asl yozuvda)</CardTitle>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          <div className="whitespace-pre-wrap rounded-xl border border-border/60 bg-muted/30 p-4 text-sm leading-relaxed text-foreground">
            {cc.fabula || 'Jinoyat matni kiritilmagan'}
          </div>

          {(linkedCards.length > 0 || extractedCards.length > 0) && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-primary" />
                Master bazaga bog‘langan 16 xonali kartalar (
                {linkedCards.length || extractedCards.length} ta):
              </p>
              <div className="flex flex-wrap gap-2">
                {linkedCards.length > 0
                  ? linkedCards.map((lc) => {
                      const num = lc.card?.card_number || '';
                      const roleLabel =
                        lc.role === 'VICTIM'
                          ? 'Jabrlanuvchi'
                          : lc.role === 'SUSPECT'
                            ? 'Gumonlanuvchi'
                            : null;
                      return (
                        <div
                          key={lc.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-mono"
                        >
                          <button
                            type="button"
                            data-nav-to={`/cards/${lc.card_id}`}
                            onClick={() => navigate(`/cards/${lc.card_id}`)}
                            className="font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                            title="Karta 360° dosyesini ochish"
                          >
                            <span>{formatCard(num)}</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                          {roleLabel && (
                            <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                              {roleLabel}
                            </Badge>
                          )}
                          <button
                            type="button"
                            onClick={() => copyText(num, 'Karta raqami')}
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                            title="Nusxalash"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })
                  : extractedCards.map((card) => (
                      <button
                        key={card}
                        type="button"
                        onClick={() => copyText(card, 'Karta raqami')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 px-2.5 py-1 text-xs font-mono font-semibold text-primary transition cursor-pointer"
                        title="Nusxalash"
                      >
                        <span>{formatCard(card)}</span>
                        <Copy className="h-3 w-3 opacity-70" />
                      </button>
                    ))}
              </div>
            </div>
          )}

          {linkedPhones.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-primary" />
                Bog‘langan telefon raqamlari ({linkedPhones.length} ta):
              </p>
              <div className="flex flex-wrap gap-2">
                {linkedPhones.map((lp) => {
                  const display = lp.phone?.formatted_number || lp.phone?.phone_number || '';
                  return (
                    <button
                      key={lp.id}
                      type="button"
                      onClick={() => copyText(display, 'Telefon raqami')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:border-primary/50 hover:bg-primary/5 px-2.5 py-1 text-xs font-mono font-semibold transition cursor-pointer"
                    >
                      <span>{display}</span>
                      {lp.phone?.operator && (
                        <span className="text-[10px] font-sans text-muted-foreground">
                          ({lp.phone.operator})
                        </span>
                      )}
                      <Copy className="h-3 w-3 opacity-70" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 1-SHAKL DETAILS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Investigation & Legal */}
        <Card className="border-border/80 bg-card/80">
          <CardHeader className="p-5 pb-3 border-b border-border/40">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-primary" />
              <span>Tergov va Huquqiy Rekvizitlar</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-muted-foreground">Hisob turi</dt>
                <dd className="font-semibold mt-0.5">{cc.account_type || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">JK 25-modda (suiqasd)</dt>
                <dd className="font-semibold mt-0.5">{cc.is_attempt_jk25 || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Qo‘zg‘atish / Rad etish</dt>
                <dd className="font-semibold mt-0.5">{cc.decision_label || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Kartochka statusi</dt>
                <dd className="font-semibold mt-0.5">{cc.card_approval_status || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tergov natijasi</dt>
                <dd className="font-semibold mt-0.5">{cc.investigation_result || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Og‘irlik tavsifi</dt>
                <dd className="font-semibold mt-0.5">{cc.crime_gravity || '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Tasnifi</dt>
                <dd className="font-semibold mt-0.5">{cc.classification || '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Tergov organi</dt>
                <dd className="font-semibold mt-0.5">{cc.investigating_organ?.name || '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Tergovchi / Surishtiruvchi</dt>
                <dd className="font-semibold mt-0.5">
                  {cc.investigator?.full_name || cc.investigator_raw || '—'}
                  {cc.investigator?.position ? ` (${cc.investigator.position})` : ''}
                </dd>
              </div>
              {cc.refusal_organ && (
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Qo‘zg‘atishni rad qilgan organ</dt>
                  <dd className="font-semibold mt-0.5">{cc.refusal_organ}</dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        {/* Right: Geography, Dates, Stat Flags & Audit */}
        <Card className="border-border/80 bg-card/80">
          <CardHeader className="p-5 pb-3 border-b border-border/40">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              <span>Hudud, Sanalar va Statistik Belgilar</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-muted-foreground">Viloyat</dt>
                <dd className="font-semibold mt-0.5">{cc.region_name || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tuman / Shahar</dt>
                <dd className="font-semibold mt-0.5">{cc.district?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mahalla (MFY)</dt>
                <dd className="font-semibold mt-0.5">{cc.neighborhood?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sektor</dt>
                <dd className="font-semibold mt-0.5">{cc.sector || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Kiber jinoyat tumani</dt>
                <dd className="font-semibold mt-0.5">{cc.cyber_district?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sodir etilgan vaqti / soati</dt>
                <dd className="font-semibold mt-0.5 font-mono">
                  {formatDate(cc.committed_at)}
                  {cc.committed_time_note ? ` (${cc.committed_time_note})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Qo‘zg‘atilgan vaqti</dt>
                <dd className="font-semibold mt-0.5 font-mono">{formatDate(cc.initiated_at)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ro‘yxatga olingan sana</dt>
                <dd className="font-semibold mt-0.5 font-mono">
                  {formatDate(cc.registered_at, true)}
                </dd>
              </div>
            </dl>

            {statFlagEntries.length > 0 && (
              <div className="border-t border-border/50 pt-3">
                <p className="text-[11px] font-semibold text-muted-foreground mb-2">
                  Statistik belgilar:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {statFlagEntries.map(([key, val]) => (
                    <Badge key={key} variant="outline" className="text-[11px] font-normal">
                      {STAT_FLAG_LABELS[key] || key}:{' '}
                      <strong className="ml-1">{String(val)}</strong>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {cc.officer_notes && (
              <div className="border-t border-border/50 pt-3 text-xs">
                <p className="text-muted-foreground mb-1">Hodim izohi:</p>
                <p className="rounded-lg bg-muted/40 p-2.5 text-foreground">{cc.officer_notes}</p>
              </div>
            )}

            <div className="border-t border-border/50 pt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Kiritildi: {formatDate(cc.created_at, true)}
              </span>
              {cc.created_by && (
                <span>
                  Muallif:{' '}
                  <strong className="text-foreground">
                    {cc.created_by.first_name || cc.created_by.username}
                  </strong>
                </span>
              )}
              {cc.last_imported_at && (
                <span>Oxirgi import: {formatDate(cc.last_imported_at, true)}</span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <EntityFinancialEvidenceCards
        transfers={cc.transfers}
        damages={cc.damages}
        suspectTree={cc.suspect_tree}
        showSuspectTree
      />

      <EntityHistorySection entityType="criminal_case" entityId={cc.id} />

      <CaseSolvedDialog
        open={isUndoOpen}
        onOpenChange={setIsUndoOpen}
        count={1}
        isLoading={solvedMutation.isPending}
        onConfirm={() =>
          solvedMutation.mutate({ payload: { mode: 'ids', ids: [cc.id] }, solved: false })
        }
      />

      {/* Link Applications Dialog */}
      <LinkApplicationsDialog
        open={isLinkDialogOpen}
        onOpenChange={setIsLinkDialogOpen}
        criminalCaseId={cc.id}
        caseNumber={cc.case_number}
        alreadyLinkedIds={applications.map((a) => a.id)}
        onLinked={() => {
          refetch();
          invalidateCriminalCaseQueries(queryClient, { includeApplications: true });
        }}
      />
    </div>
  );
}
