import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit2,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Radio,
  Trash2,
  User,
  UserCheck,
} from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card as UICard, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { toast } from '@/components/ui/sonner';
import { cardsApi } from '@/lib/api';
import { formatDossierPhone } from '@/lib/dossier-navigation';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import type { Card, CardPhoneLink, CardPhoneLinkType, District } from '@/types/models';

import {
  type CitizenEditorValue,
  CitizenInlineEditor,
  citizenToEditorValue,
  hasAnyCitizenField,
} from './citizen-inline-editor';

const LINK_TYPE_LABELS: Record<CardPhoneLinkType, string> = {
  SMS_INFORMING: 'SMS-xabarnoma',
  MOBILE_BANKING: 'Mobil ilova (Payme/Click/Bank)',
  CONTACT: 'Aloqa raqami',
  OTHER: 'Boshqa',
};

interface CardPhonesSectionProps {
  card: Card;
  districts: District[];
  onCardUpdated: (updated: Card) => void;
}

const CURRENT_YEAR = new Date().getFullYear();

export const CardPhonesSection: React.FC<CardPhonesSectionProps> = ({
  card,
  districts,
  onCardUpdated,
}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const cardPhones = card.card_phones || [];

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<CardPhoneLink | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CardPhoneLink | null>(null);

  // Dialog form state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [linkType, setLinkType] = useState<CardPhoneLinkType>('SMS_INFORMING');
  const [isActive, setIsActive] = useState(true);
  const [note, setNote] = useState('');
  const [ownerState, setOwnerState] = useState<CitizenEditorValue>({
    citizenId: null,
    detach: false,
    fields: {},
  });

  const invalidateCardQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['card-edit', card.id] });
    void queryClient.invalidateQueries({ queryKey: ['card-dossier', card.id] });
    void queryClient.invalidateQueries({ queryKey: ['cards'] });
  };

  const openAddDialog = () => {
    setEditingLink(null);
    setPhoneNumber('');
    setLinkType('SMS_INFORMING');
    // Agar kartada hali faol raqam bo'lmasa — default faol qilib qo'yamiz
    setIsActive(!cardPhones.some((cp) => cp.is_active));
    setNote('');
    setOwnerState({ citizenId: null, detach: false, fields: {} });
    setDialogOpen(true);
  };

  const openEditDialog = (cp: CardPhoneLink) => {
    setEditingLink(cp);
    setPhoneNumber(cp.phone?.phone_number || '');
    setLinkType(cp.link_type || 'SMS_INFORMING');
    setIsActive(Boolean(cp.is_active));
    setNote(cp.note || '');
    setOwnerState(citizenToEditorValue(cp.phone?.citizen || null));
    setDialogOpen(true);
  };

  const savePhoneMutation = useMutation({
    mutationFn: async () => {
      const ownerPayload = hasAnyCitizenField(ownerState.fields) ? ownerState.fields : undefined;

      if (editingLink) {
        return cardsApi.updatePhone(card.id, editingLink.id, {
          link_type: linkType,
          is_active: isActive,
          note: note.trim() || null,
          owner_citizen_id: ownerState.detach ? null : ownerState.citizenId,
          detach_owner: ownerState.detach,
          owner: ownerState.detach ? undefined : ownerPayload,
        });
      }

      const digits = phoneNumber.replace(/\D/g, '');
      if (digits.length < 7) {
        throw new Error("Telefon raqamini to'liq kiriting (kamida 7 ta raqam)");
      }
      return cardsApi.attachPhone(card.id, {
        phone_number: digits,
        link_type: linkType,
        is_active: isActive,
        note: note.trim() || null,
        owner_citizen_id: ownerState.detach ? null : ownerState.citizenId,
        detach_owner: ownerState.detach,
        owner: ownerState.detach ? undefined : ownerPayload,
      });
    },
    onSuccess: (updatedCard) => {
      toast.success(
        editingLink
          ? 'Telefon raqami va egasi ma‘lumotlari yangilandi'
          : 'Telefon raqami kartaga muvaffaqiyatli bog‘landi',
      );
      setDialogOpen(false);
      onCardUpdated(updatedCard);
      invalidateCardQueries();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const setActiveMutation = useMutation({
    mutationFn: (cp: CardPhoneLink) => cardsApi.updatePhone(card.id, cp.id, { is_active: true }),
    onSuccess: (updatedCard) => {
      toast.success('Hozirgi faol telefon raqami yangilandi');
      onCardUpdated(updatedCard);
      invalidateCardQueries();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const removeMutation = useMutation({
    mutationFn: (cp: CardPhoneLink) => cardsApi.removePhone(card.id, cp.id),
    onSuccess: (updatedCard) => {
      toast.success('Telefon raqami kartadan ajratildi');
      setDeleteTarget(null);
      onCardUpdated(updatedCard);
      invalidateCardQueries();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const handleUseCardOwner = () => {
    if (!card.citizen) return;
    setOwnerState(citizenToEditorValue(card.citizen));
    toast.info('Karta egasi telefon egasi sifatida tanlandi');
  };

  return (
    <>
      <UICard className="border-border/80 bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary" />
              Kartaga Bog‘langan Telefon Raqamlar ({cardPhones.length})
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              1 ta kartaga bir nechta telefon raqam (SMS-xabarnoma, mobil ilova, avvalgi raqamlar)
              qo‘shish mumkin. Hozirgisi aniq <strong>Faol</strong> sifatida ajralib turadi va har
              bir raqamga alohida egasi (Fuqaro) bog‘lanadi.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={openAddDialog}
            className="gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Telefon qo‘shish</span>
          </Button>
        </CardHeader>

        <CardContent className="pt-4">
          {cardPhones.length === 0 ? (
            <div className="border border-dashed border-border rounded-md p-6 text-center space-y-2 bg-muted/20">
              <Phone className="h-7 w-7 text-muted-foreground/50 mx-auto" />
              <div className="text-xs font-medium text-foreground">
                Ushbu kartaga hali telefon raqami bog‘lanmagan
              </div>
              <p className="text-[11px] text-muted-foreground max-w-md mx-auto">
                SMS-xabarnoma yoki mobil ilovaga ulangan telefon raqamini hamda o‘sha raqamning
                egasini (Fuqaro) qo‘shib qo‘yishingiz mumkin.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openAddDialog}
                className="gap-1.5 mt-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Birinchi telefon raqamini qo‘shish
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {cardPhones.map((cp) => {
                const phone = cp.phone;
                const phoneOwner = phone?.citizen || null;
                const isSameAsCardOwner = Boolean(
                  phoneOwner?.id && card.citizen_id && phoneOwner.id === card.citizen_id,
                );
                const isDifferentFromCardOwner = Boolean(
                  phoneOwner?.id && card.citizen_id && phoneOwner.id !== card.citizen_id,
                );
                const ownerAge = phoneOwner?.birth_year
                  ? `${CURRENT_YEAR - phoneOwner.birth_year} yosh (${phoneOwner.birth_year})`
                  : null;
                const ownerLocation = [
                  phoneOwner?.district?.name,
                  phoneOwner?.neighborhood?.name,
                  phoneOwner?.address,
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <div
                    key={cp.id}
                    className={cn(
                      'border rounded-md p-3.5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3',
                      cp.is_active
                        ? 'border-emerald-300 bg-emerald-50/45 dark:border-emerald-800/80 dark:bg-emerald-950/25 shadow-2xs'
                        : 'border-border/80 bg-background hover:border-border',
                    )}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      {/* 1-qator: Telefon raqami + Faol/Nofaol badge + Operator + Turi */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">
                          {formatDossierPhone(phone?.formatted_number || phone?.phone_number)}
                        </span>

                        {cp.is_active ? (
                          <Badge className="bg-emerald-600 text-white border-0 text-[10px] font-bold gap-1 px-2 py-0.5 shadow-none">
                            <Radio className="h-2.5 w-2.5 animate-pulse" />
                            Faol (Hozirgi)
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-muted-foreground border-border px-2 py-0.5"
                          >
                            Nofaol (Tarixiy)
                          </Badge>
                        )}

                        <Badge variant="secondary" className="text-[10px] font-medium">
                          {LINK_TYPE_LABELS[cp.link_type] || cp.link_type}
                        </Badge>

                        {phone?.operator && phone.operator !== 'Nomaʼlum' && (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            {phone.operator}
                          </Badge>
                        )}
                      </div>

                      {/* 2-qator: Telefon egasi (Citizen) */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {phoneOwner ? (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/citizens/${phoneOwner.id}`)}
                              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
                            >
                              <User className="h-3.5 w-3.5 shrink-0" />
                              <span>Telefon egasi: {phoneOwner.full_name || 'Ismsiz fuqaro'}</span>
                              <ExternalLink className="h-3 w-3 opacity-70" />
                            </button>

                            {isDifferentFromCardOwner && (
                              <Badge className="bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 text-[10px] shadow-none">
                                Karta egasidan farqli shaxs
                              </Badge>
                            )}

                            {isSameAsCardOwner && (
                              <Badge className="bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 text-[10px] shadow-none">
                                Karta egasining o‘zi
                              </Badge>
                            )}

                            {ownerAge && (
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {ownerAge}
                              </span>
                            )}

                            {ownerLocation && (
                              <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0" />
                                {ownerLocation}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] text-muted-foreground italic">
                            Telefon egasi hali kiritilmagan — “Tahrirlash” orqali qo‘shing
                          </span>
                        )}
                      </div>

                      {cp.note && (
                        <p className="text-[11px] text-muted-foreground">Izoh: {cp.note}</p>
                      )}
                    </div>

                    {/* Amallar */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!cp.is_active && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={setActiveMutation.isPending}
                          onClick={() => setActiveMutation.mutate(cp)}
                          className="h-8 px-2.5 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Faol qilish</span>
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDialog(cp)}
                        className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span>Tahrirlash</span>
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(cp)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                        title="Kartadan ajratish"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </UICard>

      {/* Telefon qo'shish / tahrirlash dialogi */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Phone className="h-4 w-4 text-primary" />
              {editingLink ? 'Bog‘langan telefonni tahrirlash' : 'Kartaga telefon raqam qo‘shish'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Telefon raqam yagona bazada saqlanadi. Telefon egasining ma‘lumotlaridan faqat aniq
              bo‘lganlarini kiritishingiz kifoya.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* 1. Telefon raqami va holati */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-foreground block mb-1">
                  Telefon raqami {!editingLink && <span className="text-destructive">*</span>}
                </label>
                <PhoneInput
                  disabled={Boolean(editingLink)}
                  value={phoneNumber}
                  onChange={setPhoneNumber}
                  className="h-9"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-foreground block mb-1">
                  Bog‘lanish turi
                </label>
                <select
                  value={linkType}
                  onChange={(e) => setLinkType(e.target.value as CardPhoneLinkType)}
                  className="w-full h-9 px-2.5 text-xs rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="SMS_INFORMING">SMS-xabarnoma</option>
                  <option value="MOBILE_BANKING">Mobil ilova (Payme/Click/Bank)</option>
                  <option value="CONTACT">Aloqa raqami</option>
                  <option value="OTHER">Boshqa</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-md border border-border bg-muted/30">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs font-semibold text-foreground">
                  Hozirgi faol (Active) raqam sifatida belgilash
                </span>
              </label>
              <span className="text-[10.5px] text-muted-foreground">
                Yoqilsa, avvalgi faol raqam avtomatik nofaol bo‘ladi
              </span>
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Qisqa izoh (ixtiyoriy)
              </label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Masalan: Bank javobida ko‘rsatilgan, 2026-yil noyabrdan ulangan..."
                className="h-9 text-xs"
              />
            </div>

            {/* 2. Telefon egasi (Citizen) */}
            <div className="pt-3 border-t border-border space-y-2.5">
              {card.citizen && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60">
                  <span className="text-[11px] text-blue-800 dark:text-blue-200 truncate">
                    Telefon ham karta egasi (<strong>{card.citizen.full_name}</strong>) ga
                    tegishlimi?
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUseCardOwner}
                    className="h-7 px-2 text-[11px] gap-1 shrink-0 border-blue-300 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-200 cursor-pointer"
                  >
                    <UserCheck className="h-3 w-3" />
                    Karta egasining o‘zi
                  </Button>
                </div>
              )}

              <CitizenInlineEditor
                value={ownerState}
                onChange={setOwnerState}
                districts={districts}
                title="Telefon raqamining egasi (Fuqaro)"
                inlineDropdown
                compact
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDialogOpen(false)}
              className="cursor-pointer"
            >
              Bekor qilish
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savePhoneMutation.isPending}
              onClick={() => savePhoneMutation.mutate()}
              className="gap-1.5 cursor-pointer"
            >
              {savePhoneMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{editingLink ? 'O‘zgarishlarni saqlash' : 'Qo‘shish va bog‘lash'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ajratishni tasdiqlash */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Telefon raqamini kartadan ajratish"
        description={`"${formatDossierPhone(deleteTarget?.phone?.formatted_number || deleteTarget?.phone?.phone_number)}" raqami ushbu kartadan ajratiladi. Telefon raqam va uning egasi bazada saqlanib qoladi.`}
        confirmText="Ajratish"
        variant="destructive"
        isLoading={removeMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) removeMutation.mutate(deleteTarget);
        }}
      />
    </>
  );
};
