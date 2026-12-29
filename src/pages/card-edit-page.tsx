import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CardNumberWarning } from '@/components/cards/card-number-warning';
import { CardPhonesSection } from '@/components/cards/card-phones-section';
import {
  type CitizenEditorValue,
  CitizenInlineEditor,
  citizenToEditorValue,
  hasAnyCitizenField,
} from '@/components/cards/citizen-inline-editor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card as UICard, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntitySearchSelect } from '@/components/ui/entity-search-select';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { banksApi, cardsApi } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { formatDossierCard } from '@/lib/dossier-navigation';
import { getErrorMessage } from '@/lib/error';
import { listReturnPath } from '@/lib/list-return';
import { queryKeys } from '@/lib/query-keys';
import { banksSelectQueryOptions, districtsSelectQueryOptions } from '@/lib/reference-queries';
import type { Card, CardStatus, CardType } from '@/types/models';

export function CardEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const {
    data: card,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['card-edit', id],
    queryFn: () => cardsApi.getOne(id!),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <span className="text-xs font-medium">Karta ma‘lumotlari yuklanmoqda...</span>
      </div>
    );
  }

  if (isError || !card) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-center">
        <ShieldAlert className="h-10 w-10 text-destructive" />
        <p className="text-sm font-semibold text-foreground">
          {getErrorMessage(error) || 'Karta topilmadi'}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate(listReturnPath('/cards'))}>
            Kartalar ro‘yxatiga qaytish
          </Button>
          <Button size="sm" onClick={() => refetch()}>
            Qayta urinish
          </Button>
        </div>
      </div>
    );
  }

  return <CardEditForm key={card.id} card={card} />;
}

function CardEditForm({ card }: { card: Card }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const id = card.id;

  const [copied, setCopied] = useState(false);

  // Karta rekvizitlari (hech bir maydon majburiy emas)
  const [cardNumber, setCardNumber] = useState(card.card_number || '');
  const [expireDate, setExpireDate] = useState(card.expire_date || '');
  const [fullNameOnCard, setFullNameOnCard] = useState(card.full_name || '');
  const [bankId, setBankId] = useState<string | null>(card.bank_id || null);
  const [cardType, setCardType] = useState<CardType | ''>(card.card_type || '');
  const [cardStatus, setCardStatus] = useState<CardStatus | ''>(card.card_status || '');
  const [accountNumber, setAccountNumber] = useState(card.account_number || '');
  const [bankBranch, setBankBranch] = useState(card.bank_branch || '');
  const [issuedDate, setIssuedDate] = useState(card.issued_date || '');
  const [notes, setNotes] = useState(card.notes || '');

  // Karta egasi (Fuqaro)
  const [ownerState, setOwnerState] = useState<CitizenEditorValue>(() =>
    citizenToEditorValue(card.citizen || null),
  );

  const { data: banksRes, isFetching: banksLoading } = useQuery(banksSelectQueryOptions());
  const banks = useMemo(() => banksRes?.items || [], [banksRes]);

  const { data: districtsRes } = useQuery(districtsSelectQueryOptions());
  const districts = useMemo(() => districtsRes?.items || [], [districtsRes]);

  const hydrateFromCard = (c: Card) => {
    setCardNumber(c.card_number || '');
    setExpireDate(c.expire_date || '');
    setFullNameOnCard(c.full_name || '');
    setBankId(c.bank_id || null);
    setCardType(c.card_type || '');
    setCardStatus(c.card_status || '');
    setAccountNumber(c.account_number || '');
    setBankBranch(c.bank_branch || '');
    setIssuedDate(c.issued_date || '');
    setNotes(c.notes || '');
    setOwnerState(citizenToEditorValue(c.citizen || null));
  };

  const bankOptions = useMemo(
    () =>
      banks.map((b) => ({
        id: b.id,
        label: b.name || 'Nomsiz bank',
        sublabel: b.mfo ? `MFO: ${b.mfo}` : undefined,
      })),
    [banks],
  );

  const createBankMutation = useMutation({
    mutationFn: (name: string) => banksApi.create({ name }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.references.banksSelect });
      setBankId(created.id);
      toast.success(`"${created.name}" banki qo‘shildi va tanlandi`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const saveCardMutation = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Karta ID topilmadi');
      const ownerPayload =
        !ownerState.detach && hasAnyCitizenField(ownerState.fields) ? ownerState.fields : undefined;

      return cardsApi.update(id, {
        card_number: cardNumber.replace(/\D/g, '') || null,
        expire_date: expireDate.trim() || null,
        full_name: fullNameOnCard.trim() || null,
        bank_id: bankId || null,
        card_type: (cardType || null) as CardType | null,
        card_status: (cardStatus || null) as CardStatus | null,
        account_number: accountNumber.replace(/\D/g, '') || null,
        bank_branch: bankBranch.trim() || null,
        issued_date: issuedDate.trim() || null,
        notes: notes.trim() || null,
        citizen_id: ownerState.detach ? null : ownerState.citizenId,
        detach_citizen: ownerState.detach,
        owner: ownerPayload,
      });
    },
    onSuccess: (updated) => {
      toast.success('Karta va egasi ma‘lumotlari saqlandi');
      queryClient.setQueryData(['card-edit', id], updated);
      hydrateFromCard(updated);
      void queryClient.invalidateQueries({ queryKey: ['cards'] });
      void queryClient.invalidateQueries({ queryKey: ['card-dossier', id] });
      void queryClient.invalidateQueries({ queryKey: ['citizens'] });
      void queryClient.invalidateQueries({ queryKey: ['financial-flow-graph'] });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const displayCard = formatDossierCard(card.card_number, card.masked_number);

  useAgentPageController(
    {
      page_id: 'card_edit',
      title: `Karta ${displayCard} tahrirlash`,
      available_actions: ['fill_form', 'save', 'cancel'],
    },
    {
      onSave: () => {
        saveCardMutation.mutate();
        return true;
      },
      onCancel: () => {
        navigate(listReturnPath('/cards'));
        return true;
      },
      onFillFields: (prefill) => {
        const applied: string[] = [];
        if (prefill.full_name) {
          setFullNameOnCard(prefill.full_name);
          applied.push('Karta egasi');
        }
        if (prefill.expire_date) {
          setExpireDate(prefill.expire_date);
          applied.push('Amal qilish muddati');
        }
        if (prefill.notes) {
          setNotes(prefill.notes);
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
    <div className="w-full max-w-6xl mx-auto space-y-5 pb-10">
      {/* 1. Yuqori boshqaruv paneli */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/80 p-3.5 rounded-md shadow-2xs sticky top-0 z-20 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(listReturnPath('/cards'))}
            className="h-8 px-2.5 gap-1.5 text-xs shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kartalar</span>
          </Button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-mono text-base sm:text-lg font-extrabold tracking-wide text-foreground truncate">
                {displayCard}
              </h1>
              <button
                type="button"
                onClick={() => {
                  void copyTextToClipboard(
                    (card.card_number || displayCard).replace(/\s+/g, ''),
                  ).then((ok) => {
                    if (ok) {
                      setCopied(true);
                      toast.success('Karta raqami nusxalandi');
                      setTimeout(() => setCopied(false), 1800);
                    }
                  });
                }}
                className="text-muted-foreground hover:text-foreground p-1 rounded cursor-pointer"
                title="Karta raqamini nusxalash"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              {card.card_status && (
                <Badge
                  variant="outline"
                  className={
                    card.card_status === 'ACTIVE'
                      ? 'bg-success/10 text-success border-success/30 text-[10px]'
                      : card.card_status === 'ARRESTED' || card.card_status === 'BLOCKED'
                        ? 'bg-danger/10 text-danger border-danger/30 text-[10px]'
                        : 'bg-warning/10 text-warning border-warning/30 text-[10px]'
                  }
                >
                  {card.card_status === 'ACTIVE'
                    ? 'Faol'
                    : card.card_status === 'BLOCKED'
                      ? 'Bloklangan'
                      : card.card_status === 'ARRESTED'
                        ? 'Xatlangan'
                        : 'Muddati o‘tgan'}
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Karta bo‘yicha aniqlangan har qanday ma‘lumotni bosqichma-bosqich kiritib saqlang
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(`/cards/${card.id}`)}
            className="h-8 px-3 text-xs gap-1.5 cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5 text-primary" />
            <span>360° Dosye</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={saveCardMutation.isPending}
            onClick={() => saveCardMutation.mutate()}
            className="h-8 px-4 text-xs gap-1.5 shadow-sm shadow-primary/20 cursor-pointer"
          >
            {saveCardMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Saqlash</span>
          </Button>
        </div>
      </div>

      {/* 2. 1-BO'LIM: KARTA REKVIZITLARI */}
      <UICard className="border-border/80 bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/60">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            1. Karta Rekvizitlari va Bank Ma‘lumotlari
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                16 xonali karta raqami
              </label>
              <Input
                value={cardNumber}
                onChange={(e) =>
                  setCardNumber(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 22))
                }
                placeholder="8600 1234 5678 9012"
                className="h-9 text-xs font-mono font-semibold"
              />
              <CardNumberWarning value={cardNumber} />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Amal qilish muddati (MM/YY)
              </label>
              <Input
                value={expireDate}
                onChange={(e) => setExpireDate(e.target.value.slice(0, 10))}
                placeholder="12/28"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Ochilgan sana
              </label>
              <Input
                type="date"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1 mb-1">
                <Building2 className="h-3 w-3" />
                Emitent bank
              </label>
              <EntitySearchSelect
                options={bankOptions}
                value={bankId}
                onChange={(nextId) => setBankId(nextId)}
                placeholder="Bankni tanlang..."
                searchPlaceholder="Bank nomi yoki MFO..."
                isLoading={banksLoading}
                isCreating={createBankMutation.isPending}
                onQuickCreate={(q) => createBankMutation.mutate(q)}
                quickCreateLabel="bank sifatida qo‘shish"
                size="sm"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Karta turi (To‘lov tizimi)
              </label>
              <select
                value={cardType}
                onChange={(e) => setCardType(e.target.value as CardType | '')}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Belgilanmagan</option>
                <option value="UZCARD">Uzcard</option>
                <option value="HUMO">Humo</option>
                <option value="VISA">Visa</option>
                <option value="MASTERCARD">Mastercard</option>
                <option value="UNIONPAY">UnionPay</option>
                <option value="VIRTUAL">Virtual karta</option>
                <option value="OTHER">Boshqa</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Karta holati
              </label>
              <select
                value={cardStatus}
                onChange={(e) => setCardStatus(e.target.value as CardStatus | '')}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Belgilanmagan</option>
                <option value="ACTIVE">Faol (Active)</option>
                <option value="BLOCKED">Bloklangan</option>
                <option value="ARRESTED">Xatlangan (Arrested)</option>
                <option value="EXPIRED">Muddati o‘tgan</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                20 xonali bank hisob raqami (Tranzit / 22618...)
              </label>
              <Input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 25))}
                placeholder="22618000..."
                className="h-9 text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Bank filiali / MFO
              </label>
              <Input
                value={bankBranch}
                onChange={(e) => setBankBranch(e.target.value)}
                placeholder="Qarshi filiali (MFO 00450)"
                className="h-9 text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Karta yuzasidagi ism (Emboss)
              </label>
              <Input
                value={fullNameOnCard}
                onChange={(e) => setFullNameOnCard(e.target.value)}
                placeholder="KARIMOV JASUR"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Karta bo‘yicha qo‘shimcha ma‘lumotlar / operativ izoh
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Sanksiya javobi, bankdan olingan tafsilotlar, qo‘shimcha eslatmalar..."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring resize-y"
            />
          </div>
        </CardContent>
      </UICard>

      {/* 3. 2-BO'LIM: KARTA EGASI (FUQARO PROFILI) */}
      <UICard className="border-border/80 bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/60">
          <CardTitle className="text-sm font-bold">2. Karta Egasi (Fuqaro Profili)</CardTitle>
          <p className="text-[11px] text-muted-foreground">
            Bazadagi mavjud fuqaroni qidirib biriktiring yoki hozircha ma‘lum bo‘lgan istalgan
            maydonlarni (masalan, faqat ism-sharif va yoshi) kiriting — keyinchalik manzil yoki
            pasport aniqlanganda shu profildan to‘ldirib ketasiz.
          </p>
        </CardHeader>
        <CardContent className="pt-4">
          <CitizenInlineEditor
            value={ownerState}
            onChange={setOwnerState}
            districts={districts}
            title="Karta egasi"
          />

          <div className="mt-4 pt-3 border-t border-border/60 flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={saveCardMutation.isPending}
              onClick={() => saveCardMutation.mutate()}
              className="gap-1.5 cursor-pointer"
            >
              {saveCardMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Karta va egasi ma‘lumotlarini saqlash</span>
            </Button>
          </div>
        </CardContent>
      </UICard>

      {/* 4. 3-BO'LIM: KARTAGA BOG'LANGAN TELEFON RAQAMLAR VA TELEFON EGALARI */}
      <CardPhonesSection
        card={card}
        districts={districts}
        onCardUpdated={(updated) => {
          queryClient.setQueryData(['card-edit', id], updated);
        }}
      />
    </div>
  );
}

export default CardEditPage;
