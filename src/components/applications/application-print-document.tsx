import { createPortal } from 'react-dom';

import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import {
  DEFAULT_HEAD_TITLE,
  formatLetterDate,
  joinParts,
  money,
  shortName,
  sumByCurrency,
} from '@/lib/print-format';
import { type Application, APPLICATION_DAMAGE_TYPE_LABELS } from '@/types/models';

export interface PrintTransferRow {
  amount: number | null;
  currency: string;
  transferDate: string | null;
  transferTime: string | null;
  senderCardNumber: string | null;
  senderBankName: string | null;
  receiverCardNumber: string | null;
  receiverFullName: string | null;
  receiverBankName: string | null;
  providerName: string | null;
  destinationLabel: string | null;
}

interface ApplicationPrintDocumentProps {
  app: Application;
  /** Faqat birlamchi (tranzit bo'lmagan) o'tkazmalar */
  transfers: PrintTransferRow[];
  headTitle?: string;
}

/**
 * Arizaning fuqaro yozgandek rasmiy A4 ko'rinishi. Ekranda ko'rinmaydi —
 * faqat chop etishda (`.print-document`, index.css) chiqadi.
 */
export function ApplicationPrintDocument({
  app,
  transfers,
  headTitle = DEFAULT_HEAD_TITLE,
}: ApplicationPrintDocumentProps) {
  const citizen = app.citizen;
  const fullName = citizen?.full_name?.trim() || '';
  const address = joinParts(
    citizen?.district?.name,
    citizen?.neighborhood?.name ? `${citizen.neighborhood.name} MFY` : null,
    citizen?.address,
  );
  const workplace = joinParts(
    app.workplace?.name || citizen?.workplace?.name,
    app.work_position || citizen?.work_position,
  );
  const occupation = citizen?.occupation?.name || citizen?.occupation_category?.name || '';
  const paragraphs = (app.description || '')
    .split(/\n\s*\n|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const damages = app.damages ?? [];
  const total = sumByCurrency([...transfers, ...damages]);
  const registeredAt = app.created_at || app.date;
  const createdBy = app.created_by
    ? `${app.created_by.last_name || ''} ${app.created_by.first_name || ''}`.trim() ||
      app.created_by.username
    : null;

  return createPortal(
    <div className="print-document" data-testid="application-print-document">
      <div className="pd-addressee">
        <p>{headTitle}</p>
        <p className="pd-from">{fullName ? `fuqaro ${fullName}dan` : 'fuqaro ______________dan'}</p>
        {address && <p className="pd-meta">Yashash manzili: {address}</p>}
        {citizen?.phone_number && <p className="pd-meta">Telefon: {citizen.phone_number}</p>}
        {(citizen?.passport || citizen?.birth_date) && (
          <p className="pd-meta">
            {citizen?.passport && `Pasport: ${citizen.passport}`}
            {citizen?.passport && citizen?.birth_date && ', '}
            {citizen?.birth_date && `tug‘ilgan sana: ${formatDateDMY(citizen.birth_date)}`}
          </p>
        )}
        {(workplace || occupation) && (
          <p className="pd-meta">Ish joyi: {workplace || occupation}</p>
        )}
      </div>

      <h1 className="pd-title">ARIZA</h1>

      <div className="pd-body">
        {paragraphs.length > 0 ? (
          paragraphs.map((p, i) => <p key={i}>{p}</p>)
        ) : (
          <p>Murojaat mazmuni kiritilmagan.</p>
        )}
      </div>

      {transfers.length > 0 && (
        <>
          <p className="pd-section-title">Pul o‘tkazmalari:</p>
          <table>
            <thead>
              <tr>
                <th style={{ width: '7mm' }}>№</th>
                <th>Sana</th>
                <th>Qaysi kartadan</th>
                <th>Qayerga (oluvchi)</th>
                <th>Summa</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t, i) => (
                <tr key={i}>
                  <td className="pd-num">{i + 1}</td>
                  <td>
                    {formatDateDMY(t.transferDate, '—')}
                    {t.transferTime ? ` ${t.transferTime.slice(0, 5)}` : ''}
                  </td>
                  <td>{joinParts(t.senderCardNumber, t.senderBankName) || '—'}</td>
                  <td>
                    {joinParts(
                      t.receiverCardNumber || t.destinationLabel,
                      t.receiverFullName,
                      t.receiverBankName || t.providerName,
                    ) || '—'}
                  </td>
                  <td className="pd-num">{money(t.amount, t.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {damages.length > 0 && (
        <>
          <p className="pd-section-title">Boshqa moddiy zararlar:</p>
          <table>
            <thead>
              <tr>
                <th style={{ width: '7mm' }}>№</th>
                <th>Turi</th>
                <th>Tashkilot / izoh</th>
                <th>Sana</th>
                <th>Summa</th>
              </tr>
            </thead>
            <tbody>
              {damages.map((d, i) => (
                <tr key={d.id}>
                  <td className="pd-num">{i + 1}</td>
                  <td>{APPLICATION_DAMAGE_TYPE_LABELS[d.damage_type] || d.damage_type}</td>
                  <td>
                    {joinParts(
                      d.organization_name || d.bank?.name || d.payment_provider?.name,
                      d.contract_number ? `shartnoma № ${d.contract_number}` : null,
                      d.description,
                    ) || '—'}
                  </td>
                  <td>{formatDateDMY(d.damage_date, '—')}</td>
                  <td className="pd-num">{money(d.amount, d.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {total && <p className="pd-section-title">Jami yetkazilgan moddiy zarar: {total}.</p>}

      <div className="pd-body">
        <p>Yuqoridagi holat yuzasidan tegishli chora ko‘rishingizni so‘rayman.</p>
      </div>

      <div className="pd-sign">
        <span>{formatLetterDate(app.date || app.created_at)}</span>
        <span>
          <span className="pd-sign-line" />
          {shortName(fullName)}
        </span>
      </div>

      <div className="pd-registry">
        <p>
          <b>Ro‘yxatga olindi:</b> № {app.application_number || '—'},{' '}
          {formatDateTimeDMY(registeredAt)}
        </p>
        {app.source?.name && <p>Murojaat manbai: {app.source.name}</p>}
        {app.district?.name && <p>Yo‘naltirilgan hudud: {app.district.name}</p>}
        {createdBy && (
          <p>
            Qabul qildi: {createdBy} <span className="pd-sign-line" style={{ width: '30mm' }} />
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
