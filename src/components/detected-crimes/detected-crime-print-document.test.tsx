import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { DetectedCrime } from '@/types/models';

import { DetectedCrimePrintDocument } from './detected-crime-print-document';

const item = {
  id: 'dc1',
  case_number: 'DC-2026-0042',
  kusp_number: '1234',
  title: 'Telegram orqali firibgarlik',
  description: 'Telegram kanal orqali soxta kredit taklif qilingan.',
  detected_at: '2026-12-20T10:00:00Z',
  qualification_type: 'CRIMINAL',
  crime: { id: 'c1', article: '168', title: 'Firibgarlik' },
  crime_method: { id: 'm1', name: 'Soxta kredit e’loni' },
  detection_source: { id: 's1', name: 'Tezkor monitoring' },
  district: { id: 'd1', name: 'Qarshi sh.' },
  platform: 'Telegram',
  channel_or_source_url: 't.me/fake_credit',
  estimated_damage: 5000000,
  investigating_organ: { id: 'o1', name: 'Qarshi sh. IIO TB', is_active: true },
  investigator: {
    id: 'i1',
    full_name: 'Karimov Jasur',
    position: 'tergovchi',
    rank: 'kapitan',
    is_active: true,
  },
  detected_by: {
    id: 'u1',
    username: 'op',
    role: 'OFFICER',
    first_name: 'Aziz',
    last_name: 'Rahimov',
  },
  suspects: [
    {
      citizen_id: 'cz1',
      citizen: {
        id: 'cz1',
        full_name: 'Toshev Bobur',
        birth_date: '1999-03-02',
        address: 'Qarshi sh.',
      },
      role_in_crime: 'ADMIN',
      detention_status: 'USHLANGAN',
      is_repeat_offender: true,
    },
  ],
  evidences: [{ id: 'e1', evidence_type: 'PHONE', title: 'iPhone 13', identifier_value: '3567' }],
  measures: [{ id: 'm1', measure_type: 'CHANNEL_BLOCKED', title: 'Kanal bloklashga yuborildi' }],
  transfers: [],
  damages: [],
} as unknown as DetectedCrime;

describe('DetectedCrimePrintDocument', () => {
  it('renders the detected crime as an officer report addressed to the head', () => {
    render(
      <DetectedCrimePrintDocument
        item={item}
        articleLabel="168 2-qism"
        qualificationLabel="Jinoyat (JK)"
      />,
    );

    const doc = screen.getByTestId('detected-crime-print-document');
    expect(doc.parentElement).toBe(document.body);
    expect(doc).toHaveTextContent('Qashqadaryo viloyati IIB boshlig‘i polkovnik A.S.Ismoilovga');
    expect(screen.getByRole('heading', { name: 'BILDIRGI' })).toBeInTheDocument();
    expect(doc).toHaveTextContent(
      '20.12.2026 kuni Tezkor monitoring natijasida Qarshi sh. hududida quyidagi kiberjinoyat',
    );
    expect(doc).toHaveTextContent('Malakasi:168 2-qism, Jinoyat (JK)');
    expect(doc).toHaveTextContent('Platforma / manba:Telegram, t.me/fake_credit');
    expect(doc).toHaveTextContent('Moddiy zarar:5 000 000 UZS');
    expect(doc).toHaveTextContent('Toshev Bobur (takroriy)');
    expect(doc).toHaveTextContent('Kanal / guruh admini');
    expect(doc).toHaveTextContent('Ushlangan');
    expect(doc).toHaveTextContent('Mobil telefon');
    expect(doc).toHaveTextContent('Kanal bloklashga yuborildi');
    expect(doc).toHaveTextContent('Qarshi sh. IIO TB, tergovchi kapitan Karimov Jasur');
    expect(doc).toHaveTextContent('Rahimov Aziz');
    expect(doc).toHaveTextContent('№ DC-2026-0042');
  });
});
