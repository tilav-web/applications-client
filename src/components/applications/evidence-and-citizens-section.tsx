import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Download,
  Edit2,
  ExternalLink,
  File as FileIcon,
  FileUp,
  Loader2,
  MapPin,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
  UserPlus,
  X,
} from 'lucide-react';
import { memo, type RefObject, useState } from 'react';

import { LiveRadarBadge } from '@/components/intelligence/live-radar-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { FemaleIcon, MaleIcon } from '@/components/ui/gender-icons';
import { Input } from '@/components/ui/input';
import { MahallaSearchSelect } from '@/components/ui/mahalla-search-select';
import { PhoneInput } from '@/components/ui/phone-input';
import { QuickLocationDialog } from '@/components/ui/quick-location-dialog';
import { useDebounce } from '@/hooks/use-debounce';
import { usePermissions } from '@/hooks/use-permissions';
import {
  citizensApi,
  documentsApi,
  getFileDownloadUrl,
  getFileViewUrl,
  neighborhoodsApi,
  type UploadedFile,
} from '@/lib/api';
import { isCrossScriptMatch } from '@/lib/transliterate';
import type { Citizen, CustomFieldType, District, EntityLinkRole } from '@/types/models';

import type { AppCustomFieldState } from './application-form.types';

const EXTRA_CITIZEN_ROLE_OPTIONS: Array<{
  value: EntityLinkRole;
  label: string;
  defaultText: string;
  danger?: boolean;
}> = [
  {
    value: 'SUSPECT',
    label: 'Gumonlanuvchi / Firibgar / Sherik',
    defaultText: 'Gumonlanuvchi',
    danger: true,
  },
  { value: 'DROPPER', label: 'Dropper (Karta egasi)', defaultText: 'Dropper', danger: true },
  {
    value: 'TRANSIT',
    label: 'Tranzit / Vositachi',
    defaultText: 'Tranzit / Vositachi',
    danger: true,
  },
  { value: 'WITNESS', label: 'Guvoh', defaultText: 'Guvoh' },
  { value: 'VICTIM', label: 'Qo‘shimcha jabrlanuvchi', defaultText: 'Qo‘shimcha jabrlanuvchi' },
  { value: 'RELATED', label: 'Boshqa aloqador shaxs', defaultText: 'Aloqador shaxs' },
];

function inferUiExtraCitizenRole(cf: AppCustomFieldState): EntityLinkRole {
  if (cf.entity_role) return cf.entity_role;
  const l = (cf.label || '').toLowerCase();
  if (l.includes('dropper') || l.includes('karta egasi')) return 'DROPPER';
  if (l.includes('tranzit') || l.includes('vositachi')) return 'TRANSIT';
  if (l.includes('guvoh')) return 'WITNESS';
  if (l.includes('jabrlanuvchi')) return 'VICTIM';
  if (l.includes('gumon') || l.includes('firibgar') || l.includes('sherik')) return 'SUSPECT';
  return 'SUSPECT';
}

function ExtraCitizenAutocompleteInput({
  value,
  citizenId,
  onChangeName,
  onPickCitizen,
  onClearCitizenId,
}: {
  value: string;
  citizenId?: string | null;
  onChangeName: (name: string) => void;
  onPickCitizen: (c: Citizen) => void;
  onClearCitizenId: () => void;
}) {
  const [open, setOpen] = useState(false);
  const debounced = useDebounce(value.trim(), 300);
  const { data } = useQuery({
    queryKey: ['extra-citizen-autocomplete', debounced],
    queryFn: () => citizensApi.getAll({ search: debounced, limit: 8 }),
    enabled: open && !citizenId && debounced.length >= 3,
    staleTime: 20_000,
  });
  const matches = data?.items || [];

  return (
    <div className="space-y-1 relative">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-semibold text-muted-foreground">
          To‘liq F.I.SH. (Familiya Ism Otasining ismi) *
        </label>
        {citizenId && (
          <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1 text-[10px] py-0">
            <CheckCircle2 className="h-2.5 w-2.5" />
            Bazadagi fuqaro
            <button
              type="button"
              onClick={onClearCitizenId}
              className="ml-0.5 hover:text-foreground cursor-pointer"
              title="Profil bogʻlanishini bekor qilish"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </Badge>
        )}
      </div>
      <Input
        placeholder="FAMILIYA ISM OTASINING ISMI (yoki bazadan qidiring)"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
        onChange={(e) => {
          onChangeName(e.target.value.toUpperCase());
          setOpen(true);
        }}
        className="h-9 text-xs uppercase font-medium"
      />
      {open && !citizenId && matches.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-popover border border-border shadow-xl rounded-xl p-1.5 max-h-48 overflow-y-auto">
          <div className="text-[10px] font-semibold text-muted-foreground px-2 py-1 border-b border-border/50 mb-1">
            Bazada mavjud fuqarolar (dublikatsiz biriktirish):
          </div>
          {matches.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onPickCitizen(c);
                setOpen(false);
              }}
              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-muted text-xs flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold text-foreground truncate">
                  {c.full_name || 'Ism kiritilmagan'}
                </span>
                {isCrossScriptMatch(debounced, c.full_name) && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 shrink-0">
                    Bazada mavjud (boshqa alifboda)
                  </span>
                )}
              </div>
              <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                {[c.phone_number, c.passport].filter(Boolean).join(' · ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const formatFileSize = (bytes?: number) => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function CustomCitizenMahallaSelect({
  districtId,
  mahallaId,
  onSelect,
  onQuickAdd,
}: {
  districtId: string | null;
  mahallaId: string | null;
  onSelect: (id: string | null, name: string) => void;
  onQuickAdd?: (searchQuery: string) => void;
}) {
  const { data: mahallasData, isLoading } = useQuery({
    queryKey: ['custom-citizen-neighborhoods-select', districtId],
    queryFn: () => neighborhoodsApi.getAll({ district_id: districtId!, limit: 200 }),
    enabled: Boolean(districtId),
  });

  const items = mahallasData?.items || [];

  return (
    <MahallaSearchSelect
      mahallas={items}
      value={mahallaId}
      disabled={!districtId}
      isLoading={isLoading}
      size="sm"
      onChange={(mId, mahalla) => {
        onSelect(mId, mahalla?.name || '');
      }}
      onQuickAdd={onQuickAdd}
      placeholder="-- MAHALLANI TANLANG --"
      disabledPlaceholder="AVVAL TUMANNI TANLANG..."
      searchPlaceholder="Mahalla nomini qidiring..."
    />
  );
}

interface ApplicationDocSummary {
  id: string;
  title?: string | null;
  file_name: string;
  size: number;
  version?: number | null;
}

interface EvidenceAndCitizensSectionProps {
  applicationId?: string;
  excludeAppId?: string;
  evidenceFiles: UploadedFile[];
  isUploadingEvidence: boolean;
  isDraggingEvidence: boolean;
  setIsDraggingEvidence: (val: boolean) => void;
  evidenceInputRef: RefObject<HTMLInputElement | null>;
  onUploadEvidenceFiles: (files: FileList | null) => void;
  onRemoveEvidenceFile: (index: number) => void;
  appDocuments: ApplicationDocSummary[];
  wordFileInputRef: RefObject<HTMLInputElement | null>;
  isUploadingWord: boolean;
  onOpenWordUploadDialog: (file: File) => void;
  onOpenTemplateModal: (initialTemplateId?: string) => void;
  onEditDocument: (docId: string) => void;
  onRequestDeleteDocument: (doc: { id: string; title: string }) => void;
  customFields: AppCustomFieldState[];
  allDistricts: District[];
  onAddCustomFieldItem: (type: CustomFieldType, defaultLabel: string) => void;
  onRemoveCustomFieldItem: (clientId: string) => void;
  onUpdateCustomFieldItem: (
    clientId: string,
    updater: (prev: AppCustomFieldState) => AppCustomFieldState,
  ) => void;
}

export const EvidenceAndCitizensSection = memo(function EvidenceAndCitizensSection({
  applicationId,
  excludeAppId,
  evidenceFiles,
  isUploadingEvidence,
  isDraggingEvidence,
  setIsDraggingEvidence,
  evidenceInputRef,
  onUploadEvidenceFiles,
  onRemoveEvidenceFile,
  appDocuments,
  wordFileInputRef,
  isUploadingWord,
  onOpenWordUploadDialog,
  onOpenTemplateModal,
  onEditDocument,
  onRequestDeleteDocument,
  customFields,
  allDistricts,
  onAddCustomFieldItem,
  onRemoveCustomFieldItem,
  onUpdateCustomFieldItem,
}: EvidenceAndCitizensSectionProps) {
  const { canWrite } = usePermissions();
  const [quickLocTarget, setQuickLocTarget] = useState<{
    open: boolean;
    clientId: string;
    initialRegionId?: string | null;
    initialDistrictId?: string | null;
    initialDistrictQuery?: string;
    initialNeighborhoodQuery?: string;
  }>({ open: false, clientId: '' });
  const citizenFields = customFields.filter((cf) => cf.type === 'CITIZEN');

  return (
    <div className="p-5 sm:p-6 space-y-6 bg-amber-50 dark:bg-amber-950/20 transition-colors">
      <div className="flex items-center gap-2.5 border-b border-amber-200/70 dark:border-amber-800/40 pb-3">
        <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
          <Paperclip className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
            4. Isbotlar, Kvitansiyalar va Qo‘shimcha Subyektlar
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Tergov dalillari (chek skrinshotlari, PDF ko‘chirmalar) va ishga aloqador boshqa
            shaxslar
          </p>
        </div>
      </div>

      {/* A. YAGONA MINIO FAYL VA ISBOTLAR YUKLASH ZONASI */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <UploadCloud className="h-4 w-4 text-primary" />
            Ishga oid fayl va skrinshotlar ({evidenceFiles.length} ta ilova)
          </span>
          <input
            ref={evidenceInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => onUploadEvidenceFiles(e.target.files)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => evidenceInputRef.current?.click()}
            disabled={isUploadingEvidence}
            className="h-8 text-xs gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
          >
            {isUploadingEvidence ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Yuklanmoqda...</span>
              </>
            ) : (
              <>
                <FileUp className="h-3.5 w-3.5" />
                <span>+ Fayl tanlash</span>
              </>
            )}
          </Button>
        </div>

        {/* DRAG & DROP ZONE */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingEvidence(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDraggingEvidence(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingEvidence(false);
            onUploadEvidenceFiles(e.dataTransfer.files);
          }}
          onClick={() => evidenceInputRef.current?.click()}
          className={`p-6 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition text-center ${
            isDraggingEvidence
              ? 'border-primary bg-primary/10'
              : 'border-border/80 hover:border-primary/50 bg-muted/10'
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {isUploadingEvidence ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <UploadCloud className="h-5 w-5" />
            )}
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-foreground">
              Fayllarni shu yerga tashlang yoki bosing
            </p>
            <p className="text-[11px] text-muted-foreground">
              PNG, JPG, PDF, DOCX, MP3, MP4 formatdagi kvitansiya, audio yoki skrinshotlar
            </p>
          </div>
        </div>

        {/* YUKLANGAN FAYLLAR GRIDI */}
        {evidenceFiles.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
            {evidenceFiles.map((f, idx) => {
              const previewUrl = getFileViewUrl(f);
              const downloadUrl = getFileDownloadUrl(f);
              const isImg =
                f.mimetype?.startsWith('image/') ||
                f.url?.match(/\.(jpg|jpeg|png|webp|gif)$/i) ||
                f.original_name?.match(/\.(jpg|jpeg|png|webp|gif)$/i) ||
                f.key?.match(/\.(jpg|jpeg|png|webp|gif)$/i);

              return (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl border border-border bg-card shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    {isImg ? (
                      <div className="h-10 w-10 shrink-0 rounded-lg overflow-hidden border border-border/80 bg-muted/30 flex items-center justify-center">
                        <img
                          src={previewUrl}
                          alt={f.original_name || 'Isbot'}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="h-10 w-10 shrink-0 rounded-lg border border-border/80 bg-muted/30 flex items-center justify-center text-primary">
                        <FileIcon className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {f.original_name || 'Fayl'}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {formatFileSize(f.size)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={downloadUrl || previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition"
                      title="Ochish / Yuklab olish"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onRemoveEvidenceFile(idx)}
                      className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition"
                      title="O‘chirish"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* B. RASMIY WORD HUJJATLARI (.DOCX / ONLYOFFICE) — faqat saqlangan arizani tahrirlashda */}
      {Boolean(applicationId) && (
        <div className="pt-4 border-t border-border/40 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 font-serif font-black text-xs">
                W
              </div>
              <div>
                <span className="text-xs font-bold text-foreground">
                  Rasmiy Word Hujjatlari ({appDocuments.length} ta hujjat)
                </span>
                <p className="text-[11px] text-muted-foreground">
                  Tergov hujjati yoki blank. Kompyuterdan Word yuklash yoki yangi Word yaratib
                  tizimda ONLYOFFICE orqali tahrirlash
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <input
                ref={wordFileInputRef}
                type="file"
                accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onOpenWordUploadDialog(file);
                    e.target.value = '';
                  }
                }}
              />

              <Button
                type="button"
                size="sm"
                onClick={() => onOpenTemplateModal()}
                className="h-8 text-xs gap-1.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs"
                title="Rasmiy tergov shablonlari (Tushuntirish xati, Bayonnoma, Sanksiya) asosida avtomatik to‘ldirib yaratish"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Shablondan yaratish</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => wordFileInputRef.current?.click()}
                disabled={isUploadingWord}
                className="h-8 text-xs gap-1.5 border-border font-medium cursor-pointer"
                title="Kompyuterdan mavjud Word (.docx / .doc) faylini yuklash"
              >
                {isUploadingWord ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="h-3.5 w-3.5 text-blue-600" />
                )}
                <span>Kompyuterdan yuklash</span>
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => onOpenTemplateModal('blank')}
                className="h-8 text-xs gap-1.5 font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-2xs"
                title="Yangi bo‘sh Word blank yaratish va ONLYOFFICE da tahrirlash"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Yangi Word</span>
              </Button>
            </div>
          </div>

          {/* YUKLANGAN WORD HUJJATLARI GRIDI */}
          {appDocuments.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
              {appDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="p-3 rounded-xl border border-border/80 bg-card hover:border-blue-400 transition shadow-2xs flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#185abd] text-white font-serif font-black text-xs shadow-2xs">
                      W
                    </div>
                    <div className="min-w-0">
                      <p
                        className="text-xs font-semibold text-foreground truncate"
                        title={doc.title || doc.file_name}
                      >
                        {doc.title || doc.file_name}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {(doc.size / 1024).toFixed(1)} KB &bull; v{doc.version || 1}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onEditDocument(doc.id)}
                      className="h-7 px-2 text-[11px] font-semibold bg-[#185abd] hover:bg-[#12448f] text-white gap-1 cursor-pointer"
                      title="ONLYOFFICE muharririda ochish va tahrirlash"
                    >
                      <Edit2 className="h-3 w-3" />
                      <span>Tahrirlash</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        window.open(
                          documentsApi.getFileUrl(doc.id),
                          '_blank',
                          'noopener,noreferrer',
                        );
                      }}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Yuklab olish"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        onRequestDeleteDocument({ id: doc.id, title: doc.title || doc.file_name })
                      }
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="O‘chirish"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-border/80 bg-muted/10 text-center space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Hozircha biriktirilgan Word hujjati yo‘q
              </p>
              <p className="text-[11px] text-muted-foreground">
                Yuqoridagi tugmalar orqali kompyuterdan Word faylni yuklashingiz yoki yangi bo‘sh
                Word yaratib OnlyOffice&apos;da to‘ldirishingiz mumkin.
              </p>
            </div>
          )}
        </div>
      )}

      {/* C. QO'SHIMCHA FUQAROLAR */}
      <div className="pt-4 border-t border-border/40 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-foreground">
              Ishga aloqador qo‘shimcha fuqarolar ({citizenFields.length})
            </span>
            <p className="text-[11px] text-muted-foreground">
              Gumonlanuvchilar, guvohlar, sheriklar yoki boshqa aloqador shaxslarni kiritish
            </p>
          </div>
        </div>

        {/* QO'SHILGAN FUQAROLAR KARTOCHKALARI */}
        {citizenFields.length > 0 && (
          <div className="space-y-4 pt-1">
            {citizenFields.map((cf) => {
              const citDistId = cf.inline_citizen?.district_id || null;
              const citMahId = cf.inline_citizen?.neighborhood_id || null;
              const currentRole = inferUiExtraCitizenRole(cf);
              const isFraudRole =
                currentRole === 'SUSPECT' || currentRole === 'DROPPER' || currentRole === 'TRANSIT';

              return (
                <div
                  key={cf.clientId}
                  className={`p-4 rounded-xl border bg-card shadow-sm space-y-3.5 ${
                    isFraudRole ? 'border-rose-500/35' : 'border-border'
                  }`}
                >
                  {/* Karta sarlavhasi: Aniq Protsessual Rol + Izoh + O'chirish */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-border/40 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                          isFraudRole
                            ? 'bg-rose-500/10 text-rose-600 border-rose-500/25'
                            : 'bg-primary/10 text-primary border-primary/20'
                        }`}
                      >
                        <UserPlus className="h-4 w-4" />
                      </div>
                      <select
                        value={currentRole}
                        onChange={(e) => {
                          const nextRole = e.target.value as EntityLinkRole;
                          const opt = EXTRA_CITIZEN_ROLE_OPTIONS.find((o) => o.value === nextRole);
                          onUpdateCustomFieldItem(cf.clientId, (f) => ({
                            ...f,
                            entity_role: nextRole,
                            label: opt?.defaultText || f.label || nextRole,
                          }));
                        }}
                        className={`h-9 rounded-md border px-2.5 text-xs font-bold shadow-xs focus:outline-none focus:ring-1 cursor-pointer ${
                          isFraudRole
                            ? 'border-rose-500/40 bg-rose-500/8 text-rose-700 dark:text-rose-300 focus:ring-rose-500'
                            : 'border-input bg-background text-foreground focus:ring-primary'
                        }`}
                      >
                        {EXTRA_CITIZEN_ROLE_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-popover text-popover-foreground"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <Input
                        placeholder="Qo‘shimcha rol izohi (ixtiyoriy, masalan: Karta egasi)"
                        value={cf.label}
                        onChange={(e) =>
                          onUpdateCustomFieldItem(cf.clientId, (f) => ({
                            ...f,
                            entity_role: f.entity_role || currentRole,
                            label: e.target.value,
                          }))
                        }
                        className="h-9 text-xs flex-1 min-w-[180px]"
                      />
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveCustomFieldItem(cf.clientId)}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 shrink-0 self-end sm:self-center"
                      title="Fuqaroni ro‘yxatdan o‘chirish"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* FUQARO ANKETASI */}
                  <div className="space-y-3">
                    {/* 1-Qator: F.I.SH + Bazadan avto-qidiruv */}
                    <ExtraCitizenAutocompleteInput
                      value={cf.inline_citizen?.full_name || ''}
                      citizenId={cf.citizen_id}
                      onChangeName={(val) =>
                        onUpdateCustomFieldItem(cf.clientId, (f) => ({
                          ...f,
                          entity_role: f.entity_role || currentRole,
                          inline_citizen: {
                            ...(f.inline_citizen || {
                              full_name: '',
                              passport: '',
                              phone_number: '',
                            }),
                            full_name: val,
                          },
                        }))
                      }
                      onPickCitizen={(c) =>
                        onUpdateCustomFieldItem(cf.clientId, (f) => ({
                          ...f,
                          entity_role: f.entity_role || currentRole,
                          citizen_id: c.id,
                          inline_citizen: {
                            full_name: c.full_name || '',
                            passport: c.passport || '',
                            phone_number: c.phone_number || '',
                            pinfl: c.pinfl || '',
                            birth_date: c.birth_date ? String(c.birth_date).slice(0, 10) : '',
                            gender: (c.gender as 'male' | 'female') || '',
                            address: c.address || '',
                            district_id: c.district_id || c.district?.id || null,
                            district_name: c.district?.name || '',
                            neighborhood_id: c.neighborhood_id || c.neighborhood?.id || null,
                            neighborhood_name: c.neighborhood?.name || '',
                          },
                        }))
                      }
                      onClearCitizenId={() =>
                        onUpdateCustomFieldItem(cf.clientId, (f) => ({
                          ...f,
                          citizen_id: null,
                        }))
                      }
                    />

                    {/* 2-Qator: Tug'ilgan sana, Jinsi */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-muted-foreground">
                          Tug‘ilgan Sana
                        </label>
                        <Input
                          type="date"
                          value={cf.inline_citizen?.birth_date || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateCustomFieldItem(cf.clientId, (f) => ({
                              ...f,
                              inline_citizen: {
                                ...(f.inline_citizen || {
                                  full_name: '',
                                  passport: '',
                                  phone_number: '',
                                }),
                                birth_date: val,
                              },
                            }));
                          }}
                          className="h-9 text-xs cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-muted-foreground">
                          Jinsi
                        </label>
                        <div className="grid grid-cols-2 gap-2 h-9">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCustomFieldItem(cf.clientId, (f) => ({
                                ...f,
                                inline_citizen: {
                                  ...(f.inline_citizen || {
                                    full_name: '',
                                    passport: '',
                                    phone_number: '',
                                  }),
                                  gender: f.inline_citizen?.gender === 'male' ? '' : 'male',
                                },
                              }));
                            }}
                            className={`h-full flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                              cf.inline_citizen?.gender === 'male'
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-background hover:bg-muted text-foreground border-input'
                            }`}
                          >
                            <MaleIcon className="h-3.5 w-3.5" /> Erkak
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCustomFieldItem(cf.clientId, (f) => ({
                                ...f,
                                inline_citizen: {
                                  ...(f.inline_citizen || {
                                    full_name: '',
                                    passport: '',
                                    phone_number: '',
                                  }),
                                  gender: f.inline_citizen?.gender === 'female' ? '' : 'female',
                                },
                              }));
                            }}
                            className={`h-full flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                              cf.inline_citizen?.gender === 'female'
                                ? 'bg-pink-600 text-white border-pink-600'
                                : 'bg-background hover:bg-muted text-foreground border-input'
                            }`}
                          >
                            <FemaleIcon className="h-3.5 w-3.5" /> Ayol
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 3-Qator: Telefon, Pasport, JSHSHIR (+ Jonli Radar) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <label className="text-[11px] font-semibold text-muted-foreground">
                            Telefon raqami
                          </label>
                          {cf.inline_citizen?.phone_number && (
                            <LiveRadarBadge
                              type="phone_number"
                              value={cf.inline_citizen.phone_number}
                              excludeAppId={excludeAppId}
                            />
                          )}
                        </div>
                        <PhoneInput
                          value={cf.inline_citizen?.phone_number}
                          onChange={(val) => {
                            onUpdateCustomFieldItem(cf.clientId, (f) => ({
                              ...f,
                              inline_citizen: {
                                ...(f.inline_citizen || {
                                  full_name: '',
                                  passport: '',
                                  phone_number: '',
                                }),
                                phone_number: val,
                              },
                            }));
                          }}
                          className="h-9"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <label className="text-[11px] font-semibold text-muted-foreground">
                            Pasport seriya & raqam
                          </label>
                          {cf.inline_citizen?.passport && (
                            <LiveRadarBadge
                              type="passport"
                              value={cf.inline_citizen.passport}
                              excludeAppId={excludeAppId}
                            />
                          )}
                        </div>
                        <Input
                          placeholder="AA1234567"
                          value={cf.inline_citizen?.passport || ''}
                          onChange={(e) => {
                            const val = e.target.value
                              .toUpperCase()
                              .replace(/[^A-Z0-9]/g, '')
                              .slice(0, 9);
                            onUpdateCustomFieldItem(cf.clientId, (f) => ({
                              ...f,
                              inline_citizen: {
                                ...(f.inline_citizen || {
                                  full_name: '',
                                  passport: '',
                                  phone_number: '',
                                }),
                                passport: val,
                              },
                            }));
                          }}
                          className="h-9 text-xs font-mono font-bold uppercase"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <label className="text-[11px] font-semibold text-muted-foreground">
                            JSHSHIR (PINFL - 14 ta raqam)
                          </label>
                          {cf.inline_citizen?.pinfl && (
                            <LiveRadarBadge
                              type="pinfl"
                              value={cf.inline_citizen.pinfl}
                              excludeAppId={excludeAppId}
                            />
                          )}
                        </div>
                        <Input
                          placeholder="14 TALIK RAQAM"
                          value={cf.inline_citizen?.pinfl || ''}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 14);
                            onUpdateCustomFieldItem(cf.clientId, (f) => ({
                              ...f,
                              inline_citizen: {
                                ...(f.inline_citizen || {
                                  full_name: '',
                                  passport: '',
                                  phone_number: '',
                                }),
                                pinfl: val,
                              },
                            }));
                          }}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    </div>

                    {/* 3-Qator: Yashash Tumani va Yashash Mahallasi */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Yashash Tumani */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-primary" />
                            Yashash Tumani
                          </label>
                          {citDistId && (
                            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 gap-1 text-[10px] py-0 px-1.5">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Tanlandi
                            </Badge>
                          )}
                        </div>
                        <DistrictSearchSelect
                          districts={allDistricts}
                          value={citDistId}
                          onChange={(dId, found) => {
                            onUpdateCustomFieldItem(cf.clientId, (f) => ({
                              ...f,
                              inline_citizen: {
                                ...(f.inline_citizen || {
                                  full_name: '',
                                  passport: '',
                                  phone_number: '',
                                }),
                                district_id: dId,
                                district_name: found?.name || '',
                                neighborhood_id: null,
                                neighborhood_name: '',
                              },
                            }));
                          }}
                          groupedByRegion
                          onQuickAdd={
                            canWrite
                              ? (q) =>
                                  setQuickLocTarget({
                                    open: true,
                                    clientId: cf.clientId,
                                    initialDistrictQuery: q,
                                  })
                              : undefined
                          }
                          size="sm"
                          placeholder="-- TUMANNI TANLANG --"
                          searchPlaceholder="Tuman yoki viloyat nomini qidiring..."
                        />
                      </div>

                      {/* Yashash Mahallasi */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Building2 className="h-3 w-3 text-primary" />
                            Yashash Mahallasi
                          </label>
                          <div className="flex items-center gap-2">
                            {citMahId && (
                              <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 gap-1 text-[10px] py-0 px-1.5">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                Tanlandi
                              </Badge>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => {
                                  const currentDist = allDistricts.find((d) => d.id === citDistId);
                                  setQuickLocTarget({
                                    open: true,
                                    clientId: cf.clientId,
                                    initialRegionId: currentDist?.region_id || null,
                                    initialDistrictId: citDistId || null,
                                  });
                                }}
                                className="text-[10px] font-semibold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                              >
                                <Plus className="h-2.5 w-2.5" />
                                Qo‘shish
                              </button>
                            )}
                          </div>
                        </div>
                        <CustomCitizenMahallaSelect
                          districtId={citDistId}
                          mahallaId={citMahId}
                          onSelect={(mId, mName) => {
                            onUpdateCustomFieldItem(cf.clientId, (f) => ({
                              ...f,
                              inline_citizen: {
                                ...(f.inline_citizen || {
                                  full_name: '',
                                  passport: '',
                                  phone_number: '',
                                }),
                                neighborhood_id: mId,
                                neighborhood_name: mName,
                              },
                            }));
                          }}
                          onQuickAdd={
                            canWrite
                              ? (q) => {
                                  const currentDist = allDistricts.find((d) => d.id === citDistId);
                                  setQuickLocTarget({
                                    open: true,
                                    clientId: cf.clientId,
                                    initialRegionId: currentDist?.region_id || null,
                                    initialDistrictId: citDistId || null,
                                    initialNeighborhoodQuery: q,
                                  });
                                }
                              : undefined
                          }
                        />
                      </div>
                    </div>

                    {/* 4-Qator: Aniq yashash manzili */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">
                        Aniq yashash manzili (Ko‘cha, uy, xonadon...)
                      </label>
                      <Input
                        placeholder="VILOYAT, TUMAN, KO‘CHA, UY..."
                        value={cf.inline_citizen?.address || ''}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          onUpdateCustomFieldItem(cf.clientId, (f) => ({
                            ...f,
                            inline_citizen: {
                              ...(f.inline_citizen || {
                                full_name: '',
                                passport: '',
                                phone_number: '',
                              }),
                              address: val,
                            },
                          }));
                        }}
                        className="h-9 text-xs uppercase"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* PASTDAGI UZUN TUGMA (HUDDI KARTA KABI) */}
        <Button
          type="button"
          variant="outline"
          onClick={() => onAddCustomFieldItem('CITIZEN', '')}
          className="w-full h-11 border-dashed border-2 border-primary/40 hover:border-primary hover:bg-primary/5 text-primary text-xs font-semibold gap-2 shadow-sm rounded-xl transition-all"
        >
          <UserPlus className="h-4 w-4" />
          <span>Fuqaro qo‘shish</span>
        </Button>
      </div>

      <QuickLocationDialog
        open={quickLocTarget.open}
        onOpenChange={(open) => setQuickLocTarget((prev) => ({ ...prev, open }))}
        initialRegionId={quickLocTarget.initialRegionId}
        initialDistrictId={quickLocTarget.initialDistrictId}
        initialDistrictQuery={quickLocTarget.initialDistrictQuery}
        initialNeighborhoodQuery={quickLocTarget.initialNeighborhoodQuery}
        onCreated={({ district, neighborhood }) => {
          if (!quickLocTarget.clientId) return;
          onUpdateCustomFieldItem(quickLocTarget.clientId, (f) => ({
            ...f,
            inline_citizen: {
              ...(f.inline_citizen || {
                full_name: '',
                passport: '',
                phone_number: '',
              }),
              district_id: district.id,
              district_name: district.name || '',
              neighborhood_id: neighborhood ? neighborhood.id : null,
              neighborhood_name: neighborhood?.name || '',
            },
          }));
        }}
      />
    </div>
  );
});
