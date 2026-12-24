import { createPortal } from 'react-dom';

import { PrintDamagesTable, PrintTransfersTable } from '@/components/print/print-tables';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import {
  DEFAULT_HEAD_TITLE,
  formatLetterDate,
  joinParts,
  money,
  sumByCurrency,
  transferToPrintRow,
} from '@/lib/print-format';
import type {
  DetectedCrime,
  DetentionStatus,
  EvidenceType,
  SuspectCrimeRole,
  UserViewItem,
} from '@/types/models';

const ROLE_LABELS: Record<SuspectCrimeRole, string> = {
  TASHKILOTCHI: 'Tashkilotchi',
  ADMIN: 'Kanal / guruh admini',
  IJROCHI: 'Ijrochi / tarqatuvchi',
  VOSITACHI: 'Vositachi',
  KARTA_EGASI: 'Karta / hamyon egasi',
  BOSHQA: 'Boshqa',
};

const DETENTION_LABELS: Record<DetentionStatus, string> = {
  ANIQLANMOQDA: 'Aniqlanmoqda',
  USHLANGAN: 'Ushlangan',
  TILXATDA: 'Tilxat / garovda',
  QIDIRUVDA: 'Qidiruvda',
  OZODLIKDA: 'Ozodlikda',
};

const EVIDENCE_LABELS: Record<EvidenceType, string> = {
  PHONE: 'Mobil telefon',
  LAPTOP_PC: 'Noutbuk / kompyuter',
  SIM_CARD: 'SIM-karta',
  STORAGE_MEDIA: 'Xotira qurilmasi',
  CRYPTO_WALLET: 'Kripto-hamyon',
  BANK_CARD: 'Plastik karta',
  SCREENSHOT_VIDEO: 'Skrinshot / video',
  DOCUMENT: 'Hujjat',
  CASH: 'Naqd pul',
  OTHER: 'Boshqa',
};

function userName(u?: UserViewItem | null): string {
  if (!u) return '';
  return `${u.last_name || ''} ${u.first_name || ''}`.trim() || u.username;
}

interface DetectedCrimePrintDocumentProps {
  item: DetectedCrime;
  /** Sahifadagi bilan bir xil: "JK 168 2-qism a-band" yoki MJTK moddasi */
  articleLabel: string | null;
  qualificationLabel: string;
  headTitle?: string;
}

/**
 * Aniqlangan kiberjinoyat bo'yicha xodimning rahbarga BILDIRGISI (rasmiy A4).
 * Tuzilishi serverdagi "official-detected-crime-raport" Word shabloniga mos.
 */
export function DetectedCrimePrintDocument({
  item,
  articleLabel,
  qualificationLabel,
  headTitle = DEFAULT_HEAD_TITLE,
}: DetectedCrimePrintDocumentProps) {
  const place = joinParts(
    item.district?.name,
    item.neighborhood?.name ? `${item.neighborhood.name} MFY` : null,
  );
  const transfers = (item.transfers ?? []).filter((t) => !t.is_transit).map(transferToPrintRow);
  const damages = item.damages ?? [];
  const suspects = item.suspects ?? [];
  const evidences = item.evidences ?? [];
  const measures = Array.isArray(item.measures) ? item.measures : [];
  const paragraphs = (item.description || '')
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const evidenceTotal = sumByCurrency([...transfers, ...damages]);
  const damageText =
    evidenceTotal || (item.estimated_damage ? money(item.estimated_damage, 'UZS') : '');
  const signer = item.detected_by || item.created_by;
  const investigator = item.investigator
    ? [item.investigator.position, item.investigator.rank, item.investigator.full_name]
        .filter(Boolean)
        .join(' ')
    : '';

  const intro = [
    `${formatDateDMY(item.detected_at)} kuni`,
    item.detection_source?.name ? `${item.detection_source.name} natijasida` : null,
    place ? `${place} hududida` : null,
    'quyidagi kiberjinoyat aniqlanganligini ma’lum qilaman.',
  ]
    .filter(Boolean)
    .join(' ');

  const facts: Array<[string, string | null | undefined]> = [
    ['Malakasi', joinParts(articleLabel, qualificationLabel)],
    ['Jinoyat turi', item.crime?.title || item.title],
    [
      'Ish / KUSP raqami',
      joinParts(item.case_number, item.kusp_number ? `KUSP ${item.kusp_number}` : null),
    ],
    [
      'Sodir etilgan vaqt',
      item.committed_at
        ? joinParts(formatDateTimeDMY(item.committed_at), item.committed_time_note)
        : item.committed_time_note,
    ],
    ['Sodir etish usuli', item.crime_method?.name],
    ['Platforma / manba', joinParts(item.platform, item.channel_or_source_url)],
    ['Moddiy zarar', damageText],
  ];

  return createPortal(
    <div className="print-document" data-testid="detected-crime-print-document">
      <div className="pd-addressee">
        <p>{headTitle}</p>
      </div>

      <h1 className="pd-title">BILDIRGI</h1>
      <p className="pd-subtitle">aniqlangan kiberjinoyat to‘g‘risida</p>

      <div className="pd-body">
        <p>{intro}</p>
      </div>

      <table className="pd-facts">
        <tbody>
          {facts
            .filter(([, v]) => v && v.trim())
            .map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}:</th>
                <td>{value}</td>
              </tr>
            ))}
        </tbody>
      </table>

      <p className="pd-section-title">Holat fabulasi:</p>
      <div className="pd-body">
        {paragraphs.length > 0 ? (
          paragraphs.map((p, i) => <p key={i}>{p}</p>)
        ) : (
          <p>Fabula kiritilmagan.</p>
        )}
      </div>

      {suspects.length > 0 && (
        <>
          <p className="pd-section-title">Gumonlanuvchi shaxslar:</p>
          <table>
            <thead>
              <tr>
                <th style={{ width: '7mm' }}>№</th>
                <th>F.I.Sh.</th>
                <th>Tug‘ilgan sana, manzili</th>
                <th>Roli</th>
                <th>Holati</th>
              </tr>
            </thead>
            <tbody>
              {suspects.map((s, i) => (
                <tr key={s.id || s.citizen_id}>
                  <td className="pd-num">{i + 1}</td>
                  <td>
                    {s.citizen?.full_name || '—'}
                    {s.is_repeat_offender ? ' (takroriy)' : ''}
                  </td>
                  <td>
                    {joinParts(
                      s.citizen?.birth_date ? formatDateDMY(s.citizen.birth_date) : null,
                      s.citizen?.address,
                    ) || '—'}
                  </td>
                  <td>{ROLE_LABELS[s.role_in_crime] || s.role_in_crime}</td>
                  <td>{DETENTION_LABELS[s.detention_status] || s.detention_status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {evidences.length > 0 && (
        <>
          <p className="pd-section-title">Olingan ashyoviy dalillar:</p>
          <table>
            <thead>
              <tr>
                <th style={{ width: '7mm' }}>№</th>
                <th>Turi</th>
                <th>Nomi</th>
                <th>Identifikator</th>
                <th>Kimdan, qachon</th>
              </tr>
            </thead>
            <tbody>
              {evidences.map((e, i) => (
                <tr key={e.id || i}>
                  <td className="pd-num">{i + 1}</td>
                  <td>{EVIDENCE_LABELS[e.evidence_type] || e.evidence_type}</td>
                  <td>{e.title || '—'}</td>
                  <td>{e.identifier_value || '—'}</td>
                  <td>
                    {joinParts(
                      e.seized_from_citizen?.full_name,
                      e.seized_at ? formatDateDMY(e.seized_at) : null,
                    ) || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <PrintTransfersTable rows={transfers} />
      <PrintDamagesTable damages={damages} />

      {measures.length > 0 && (
        <>
          <p className="pd-section-title">Ko‘rilgan choralar:</p>
          <ol className="pd-list">
            {measures.map((m) => (
              <li key={m.id}>
                {joinParts(
                  m.title,
                  m.date ? formatDateDMY(m.date) : null,
                  m.reference_number ? `№ ${m.reference_number}` : null,
                  m.notes,
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      {(item.investigating_organ?.name || investigator) && (
        <p className="pd-section-title pd-plain">
          <b>Tergov organi va mas’ul:</b> {joinParts(item.investigating_organ?.name, investigator)}
        </p>
      )}

      <div className="pd-sign">
        <span>{formatLetterDate(item.detected_at)}</span>
        <span>
          <span className="pd-sign-line" />
          {userName(signer)}
        </span>
      </div>

      <div className="pd-registry">
        <p>
          <b>Ro‘yxatga olindi:</b> {item.case_number ? `№ ${item.case_number}, ` : ''}
          {formatDateTimeDMY(item.registered_at || item.created_at)}
        </p>
        {item.crime_status?.name && <p>Holati: {item.crime_status.name}</p>}
        {item.decision_number && (
          <p>
            Qaror: № {item.decision_number}
            {item.decision_date ? `, ${formatDateDMY(item.decision_date)}` : ''}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
