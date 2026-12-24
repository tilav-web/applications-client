import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Application } from '@/types/models';

import { ApplicationPrintDocument } from './application-print-document';

const app = {
  id: 'a1',
  application_number: 'M0110250/2026-19234',
  description: 'Telegram akkauntim buzib olindi.\nTanishlarimdan qarz so‘rashgan.',
  status: null,
  date: '2026-12-24T07:45:00Z',
  created_at: '2026-12-24T07:45:00Z',
  citizen: {
    id: 'c1',
    full_name: 'Ergashev Sanjar Togaymurodovich',
    passport: 'AB1234567',
    pinfl: null,
    phone_number: '+998901234567',
    address: 'Navoiy ko‘chasi 15-uy',
    district: { id: 'd1', name: 'Yakkabog‘ tumani' },
    work_position: 'Yakkabog‘ tuman tibbiyot birlashmasi',
  },
  source: { id: 's1', name: '102-112 xizmati' },
  created_by: { id: 'u1', first_name: 'Baxtiyor', last_name: 'Jo‘raev', username: 'bj' },
  damages: [],
} as unknown as Application;

describe('ApplicationPrintDocument', () => {
  it('renders the application as a formal letter with transfers and registry stamp', () => {
    render(
      <ApplicationPrintDocument
        app={app}
        transfers={[
          {
            amount: 70000,
            currency: 'UZS',
            transferDate: '2026-12-23',
            transferTime: '14:05:00',
            senderCardNumber: '8600 1234 5678 9012',
            senderBankName: 'NBU',
            receiverCardNumber: '9860 0000 1111 2222',
            receiverFullName: 'Aliyev Vali',
            receiverBankName: null,
            providerName: 'Click',
            destinationLabel: null,
          },
        ]}
      />,
    );

    const doc = screen.getByTestId('application-print-document');
    expect(doc.parentElement).toBe(document.body);
    expect(doc).toHaveTextContent('Qashqadaryo viloyati IIB boshlig‘i polkovnik A.S.Ismoilovga');
    expect(doc).toHaveTextContent('fuqaro Ergashev Sanjar Togaymurodovichdan');
    expect(doc).toHaveTextContent('Ish joyi: Yakkabog‘ tuman tibbiyot birlashmasi');
    expect(screen.getByRole('heading', { name: 'ARIZA' })).toBeInTheDocument();
    expect(screen.getByText('Telegram akkauntim buzib olindi.')).toBeInTheDocument();
    expect(doc).toHaveTextContent('9860 0000 1111 2222, Aliyev Vali, Click');
    expect(doc).toHaveTextContent('Jami yetkazilgan moddiy zarar: 70 000 UZS.');
    expect(doc).toHaveTextContent('«24» dekabr 2026 yil');
    expect(doc).toHaveTextContent('S.Ergashev');
    expect(doc).toHaveTextContent('№ M0110250/2026-19234');
    expect(doc).toHaveTextContent('Qabul qildi: Jo‘raev Baxtiyor');
  });
});
