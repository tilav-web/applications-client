import { formatDateDMY } from '@/lib/date';
import { joinParts, money, type PrintTransferRow } from '@/lib/print-format';
import { APPLICATION_DAMAGE_TYPE_LABELS, type ApplicationDamage } from '@/types/models';

/** Rasmiy hujjatdagi pul o'tkazmalari jadvali (bo'sh bo'lsa chizilmaydi) */
export function PrintTransfersTable({
  rows,
  title = 'Pul o‘tkazmalari:',
}: {
  rows: PrintTransferRow[];
  title?: string;
}) {
  if (rows.length === 0) return null;
  return (
    <>
      <p className="pd-section-title">{title}</p>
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
          {rows.map((t, i) => (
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
  );
}

/** Kartasiz moddiy zararlar jadvali (bo'sh bo'lsa chizilmaydi) */
export function PrintDamagesTable({
  damages,
  title = 'Boshqa moddiy zararlar:',
}: {
  damages: ApplicationDamage[];
  title?: string;
}) {
  if (damages.length === 0) return null;
  return (
    <>
      <p className="pd-section-title">{title}</p>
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
  );
}
