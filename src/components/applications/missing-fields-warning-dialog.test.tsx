import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Citizen, Crime, CrimeMethod, District } from '@/types/models';

import {
  type CitizenWarningFormState,
  getMissingRecommendedFields,
  getMissingRequiredFrontendFields,
  isRecommendedFieldFilled,
  isRequiredFrontendField,
  type MissingFieldsCheckInput,
  MissingFieldsWarningDialog,
  type MissingRecommendedFieldKey,
} from './missing-fields-warning-dialog';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const emptyCheckInput: MissingFieldsCheckInput = {
  sourceId: null,
  applicationNumber: '',
  gender: '',
  phoneNumber: '',
  passport: '',
  pinfl: '',
  citizenDistrictId: null,
  citizenMahallaId: null,
  citizenAddress: '',
  selectedDistrictId: null,
  districtName: '',
  selectedCrimeId: null,
  crimeArticle: '',
  selectedCrimeMethodId: null,
  hasDamageAmount: false,
  damageStatus: null,
};

const fullCheckInput: MissingFieldsCheckInput = {
  sourceId: 'src-102',
  applicationNumber: '124/2026',
  gender: 'male',
  phoneNumber: '+998991234567',
  passport: 'AA1234567',
  pinfl: '30101901234567',
  citizenDistrictId: 'dist-qarshi',
  citizenMahallaId: 'mah-1',
  citizenAddress: 'MUSTAQILLIK KOCHASI 12-UY',
  selectedDistrictId: 'dist-qarshi',
  districtName: 'Qarshi shahri',
  selectedCrimeId: 'crime-168',
  crimeArticle: 'Firibgarlik',
  selectedCrimeMethodId: 'method-apk',
  hasDamageAmount: true,
  damageStatus: null,
};

describe('getMissingRecommendedFields, getMissingRequiredFrontendFields & isRecommendedFieldFilled', () => {
  it('identifies the exact 6 frontend-required fields (excluding applicationNumber) and 13 total recommended fields', () => {
    expect(getMissingRecommendedFields(emptyCheckInput)).toEqual([
      'source',
      'applicationNumber',
      'gender',
      'phone',
      'passport',
      'pinfl',
      'citizenDistrict',
      'citizenMahalla',
      'citizenAddress',
      'targetDistrict',
      'crime',
      'crimeMethod',
      'damage',
    ]);

    expect(getMissingRequiredFrontendFields(emptyCheckInput)).toEqual([
      'source',
      'gender',
      'citizenDistrict',
      'citizenMahalla',
      'targetDistrict',
      'damage',
    ]);

    expect(isRequiredFrontendField('damage')).toBe(true);
    expect(isRequiredFrontendField('source')).toBe(true);
    expect(isRequiredFrontendField('applicationNumber')).toBe(false);
    expect(isRequiredFrontendField('gender')).toBe(true);
    expect(isRequiredFrontendField('citizenDistrict')).toBe(true);
    expect(isRequiredFrontendField('citizenMahalla')).toBe(true);
    expect(isRequiredFrontendField('targetDistrict')).toBe(true);
    expect(isRequiredFrontendField('passport')).toBe(false);
    expect(isRequiredFrontendField('phone')).toBe(false);
    expect(isRequiredFrontendField('crime')).toBe(false);
  });

  it('returns empty array when all recommended fields are filled', () => {
    expect(getMissingRecommendedFields(fullCheckInput)).toEqual([]);
    expect(getMissingRequiredFrontendFields(fullCheckInput)).toEqual([]);
  });

  it('treats whitespace-only strings and incomplete phone numbers (<9 digits) as unfilled', () => {
    const partial: MissingFieldsCheckInput = {
      ...fullCheckInput,
      applicationNumber: '   ',
      phoneNumber: '+99899123',
      passport: '  ',
      pinfl: '\t',
      citizenAddress: '   ',
    };

    expect(getMissingRecommendedFields(partial)).toEqual([
      'applicationNumber',
      'phone',
      'passport',
      'pinfl',
      'citizenAddress',
    ]);
    expect(getMissingRequiredFrontendFields(partial)).toEqual([]);
    expect(isRecommendedFieldFilled('phone', { ...fullCheckInput, phoneNumber: '991234567' })).toBe(
      true,
    );
  });
});

describe('MissingFieldsWarningDialog component', () => {
  let container: HTMLDivElement | null = null;
  let root: ReturnType<typeof createRoot> | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    container = null;
    document.body.innerHTML = '';
  });

  const sampleDistricts: District[] = [
    {
      id: 'dist-qarshi',
      name: 'Qarshi shahri',
      region_id: 'reg-qash',
      region: { id: 'reg-qash', name: 'Qashqadaryo viloyati', code: 'QASHQADARYO' },
    },
  ];

  const sampleCrimes: Crime[] = [
    {
      id: 'crime-168',
      article: 'Firibgarlik',
      title: 'Firibgarlik',
      category: null,
      gravity: null,
      description: null,
    },
  ];

  const sampleMethods: Record<string, CrimeMethod[]> = {
    Messengerlar: [
      {
        id: 'method-apk',
        name: 'Telegram APK yuborish',
        group_name: 'Messengerlar',
        fields: [
          {
            key: 'apk_name',
            label: 'APK fayl nomi',
            field_type: 'STRING',
            is_required: true,
          },
        ],
      },
    ],
  };

  it('marks unfilled required fields with "Majburiy *" and blocks submit until all 6 required fields are filled', () => {
    const onConfirmSubmit = vi.fn();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root!.render(
        <MissingFieldsWarningDialog
          open={true}
          onOpenChange={vi.fn()}
          missingFields={[
            'source',
            'applicationNumber',
            'gender',
            'citizenDistrict',
            'citizenMahalla',
            'targetDistrict',
            'damage',
          ]}
          hasDamageAmount={false}
          damageStatus={null}
          onDamageStatusChange={vi.fn()}
          onEnterDamage={vi.fn()}
          isSubmitting={false}
          onConfirmSubmit={onConfirmSubmit}
          sourceId={null}
          onSourceChange={vi.fn()}
          allApplicationSources={[{ id: 'src-102', name: '102 Tizimi' }]}
          applicationNumber=""
          onApplicationNumberChange={vi.fn()}
          selectedCitizenId={null}
          onSelectCitizen={vi.fn()}
          onUnlinkCitizen={vi.fn()}
          matchedCitizens={[]}
          isSearchingCitizens={false}
          citizenForm={{
            full_name: 'ALIYEV VALI',
            passport: 'AA1234567',
            phone_number: '+998991234567',
            pinfl: '30101901234567',
            address: 'QARSHI SH.',
            birth_date: '',
            gender: '',
          }}
          onCitizenFormChange={vi.fn()}
          citizenDistrictId={null}
          onCitizenDistrictChange={vi.fn()}
          citizenMahallaId={null}
          onCitizenMahallaChange={vi.fn()}
          allDistricts={sampleDistricts}
          allCitizenMahallas={[]}
          isLoadingCitizenMahallas={false}
          canWrite={true}
          selectedDistrictId={null}
          districtName=""
          onTargetDistrictChange={vi.fn()}
          selectedCrimeId="crime-168"
          crimeArticle="Firibgarlik"
          onCrimeChange={vi.fn()}
          sortedCrimes={sampleCrimes}
          allCrimes={sampleCrimes}
          selectedCrimeMethodId="method-apk"
          onCrimeMethodChange={vi.fn()}
          groupedCrimeMethods={sampleMethods}
          selectedCrimeMethod={null}
          activeMethodFields={[]}
          methodFieldValues={{}}
          onMethodFieldValueChange={vi.fn()}
        />,
      );
    });

    const dialogEl = document.body.querySelector('[data-slot="dialog-content"]');
    expect(dialogEl).not.toBeNull();

    const bodyText = document.body.textContent || '';
    expect(bodyText).toContain('Majburiy qoldi: 6 ta');
    expect(bodyText).toContain('Majburiy *');

    const sourceWrapper = document.body.querySelector(
      '[data-missing-field="source"]',
    ) as HTMLElement;
    expect(sourceWrapper.textContent).toContain('Majburiy *');
    expect(sourceWrapper.querySelector('#warning-source-select')).not.toBeNull();

    // applicationNumber is optional — MUST NOT be marked as required
    const appNumWrapper = document.body.querySelector(
      '[data-missing-field="applicationNumber"]',
    ) as HTMLElement;
    expect(appNumWrapper.textContent).not.toContain('Majburiy *');

    // Clicking submit while 5 required fields are empty MUST NOT call onConfirmSubmit
    const submitBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('Majburiy maydonlarni to‘ldiring (6)'),
    );
    expect(submitBtn).toBeDefined();
    act(() => {
      submitBtn!.click();
    });
    expect(onConfirmSubmit).not.toHaveBeenCalled();
  });

  it('allows immediate "To‘ldirmasdan yaratish" when all 6 required fields are already filled and ONLY optional fields are missing', () => {
    const onConfirmSubmit = vi.fn();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root!.render(
        <MissingFieldsWarningDialog
          open={true}
          onOpenChange={vi.fn()}
          missingFields={['passport', 'phone']}
          hasDamageAmount={true}
          damageStatus={null}
          onDamageStatusChange={vi.fn()}
          onEnterDamage={vi.fn()}
          isSubmitting={false}
          onConfirmSubmit={onConfirmSubmit}
          sourceId="src-102"
          onSourceChange={vi.fn()}
          allApplicationSources={[{ id: 'src-102', name: '102 Tizimi' }]}
          applicationNumber="555/2026"
          onApplicationNumberChange={vi.fn()}
          selectedCitizenId={null}
          onSelectCitizen={vi.fn()}
          onUnlinkCitizen={vi.fn()}
          matchedCitizens={[]}
          isSearchingCitizens={false}
          citizenForm={{
            full_name: 'ALIYEV VALI',
            passport: '',
            phone_number: '',
            pinfl: '30101901234567',
            address: 'QARSHI SH.',
            birth_date: '',
            gender: 'male',
          }}
          onCitizenFormChange={vi.fn()}
          citizenDistrictId="dist-qarshi"
          onCitizenDistrictChange={vi.fn()}
          citizenMahallaId="mah-1"
          onCitizenMahallaChange={vi.fn()}
          allDistricts={sampleDistricts}
          allCitizenMahallas={[]}
          isLoadingCitizenMahallas={false}
          canWrite={true}
          selectedDistrictId="dist-qarshi"
          districtName="Qarshi shahri"
          onTargetDistrictChange={vi.fn()}
          selectedCrimeId="crime-168"
          crimeArticle="Firibgarlik"
          onCrimeChange={vi.fn()}
          sortedCrimes={sampleCrimes}
          allCrimes={sampleCrimes}
          selectedCrimeMethodId="method-apk"
          onCrimeMethodChange={vi.fn()}
          groupedCrimeMethods={sampleMethods}
          selectedCrimeMethod={null}
          activeMethodFields={[]}
          methodFieldValues={{}}
          onMethodFieldValueChange={vi.fn()}
        />,
      );
    });

    const bodyText = document.body.textContent || '';
    expect(bodyText).not.toContain('Majburiy qoldi');
    expect(bodyText).toContain('Pasport seriya va raqami');
    expect(bodyText).toContain('Telefon raqami');

    const skipSubmitBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('To‘ldirmasdan yaratish'),
    );
    expect(skipSubmitBtn).toBeDefined();
    act(() => {
      skipSubmitBtn!.click();
    });
    expect(onConfirmSubmit).toHaveBeenCalledTimes(1);
  });

  it('clears red state as required fields are filled inside dialog, supports citizen autocomplete (AGENTS.md 1.B), and enables submit', () => {
    const onConfirmSubmit = vi.fn();
    const matchedCitizen: Citizen = {
      id: 'cit-existing-99',
      full_name: 'Karimov Jasur',
      passport: 'AD7654321',
      pinfl: '30505951234567',
      phone_number: '+998901112233',
      gender: 'male',
      birth_date: null,
      address: 'QARSHI SH. NAVOIY 5',
      district_id: 'dist-qarshi',
      neighborhood_id: 'mah-1',
    };

    function StatefulHarness() {
      const [missingFields] = useState<MissingRecommendedFieldKey[]>([
        'source',
        'applicationNumber',
        'gender',
        'passport',
        'crimeMethod',
        'damage',
      ]);
      const [damageStatus, setDamageStatus] = useState<'NONE' | 'UNKNOWN' | null>(null);
      const [sourceId, setSourceId] = useState<string | null>(null);
      const [appNum, setAppNum] = useState('');
      const [selectedCitizenId, setSelectedCitizenId] = useState<string | null>(null);
      const [citizenForm, setCitizenForm] = useState<CitizenWarningFormState>({
        full_name: 'Karimov Jasur',
        passport: '',
        phone_number: '+998901112233',
        pinfl: '30505951234567',
        address: 'QARSHI SH. NAVOIY 5',
        birth_date: '',
        gender: '',
      });
      const [crimeMethodId, setCrimeMethodId] = useState<string | null>(null);
      const [methodVals, setMethodVals] = useState<Record<string, string>>({});

      const selectedMethod = crimeMethodId === 'method-apk' ? sampleMethods.Messengerlar[0] : null;

      return (
        <MissingFieldsWarningDialog
          open={true}
          onOpenChange={vi.fn()}
          missingFields={missingFields}
          hasDamageAmount={false}
          damageStatus={damageStatus}
          onDamageStatusChange={setDamageStatus}
          onEnterDamage={vi.fn()}
          isSubmitting={false}
          onConfirmSubmit={onConfirmSubmit}
          sourceId={sourceId}
          onSourceChange={setSourceId}
          allApplicationSources={[{ id: 'src-102', name: '102 Tizimi' }]}
          applicationNumber={appNum}
          onApplicationNumberChange={setAppNum}
          selectedCitizenId={selectedCitizenId}
          onSelectCitizen={(c) => {
            setSelectedCitizenId(c.id);
            setCitizenForm({
              full_name: c.full_name || '',
              passport: c.passport || '',
              phone_number: c.phone_number || '',
              pinfl: c.pinfl || '',
              address: c.address || '',
              birth_date: '',
              gender: (c.gender as 'male' | 'female') || '',
            });
          }}
          onUnlinkCitizen={() => setSelectedCitizenId(null)}
          matchedCitizens={[matchedCitizen]}
          isSearchingCitizens={false}
          citizenForm={citizenForm}
          onCitizenFormChange={setCitizenForm}
          citizenDistrictId="dist-qarshi"
          onCitizenDistrictChange={vi.fn()}
          citizenMahallaId="mah-1"
          onCitizenMahallaChange={vi.fn()}
          allDistricts={sampleDistricts}
          allCitizenMahallas={[]}
          isLoadingCitizenMahallas={false}
          canWrite={true}
          selectedDistrictId="dist-qarshi"
          districtName="Qarshi shahri"
          onTargetDistrictChange={vi.fn()}
          selectedCrimeId="crime-168"
          crimeArticle="Firibgarlik"
          onCrimeChange={vi.fn()}
          sortedCrimes={sampleCrimes}
          allCrimes={sampleCrimes}
          selectedCrimeMethodId={crimeMethodId}
          onCrimeMethodChange={setCrimeMethodId}
          groupedCrimeMethods={sampleMethods}
          selectedCrimeMethod={selectedMethod}
          activeMethodFields={selectedMethod?.fields || []}
          methodFieldValues={methodVals}
          onMethodFieldValueChange={(k, v) => setMethodVals((prev) => ({ ...prev, [k]: v }))}
        />
      );
    }

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root!.render(<StatefulHarness />);
    });

    // Initially 3 required fields missing: source, gender, damage (applicationNumber is optional!)
    expect(document.body.textContent).toContain('Majburiy qoldi: 3 ta');

    // Select matched citizen -> fills gender (+ passport)
    const matchBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('AD7654321'),
    );
    act(() => {
      matchBtn!.click();
    });
    expect(document.body.textContent).toContain('Majburiy qoldi: 2 ta');

    // Fill source ONLY (leaving optional applicationNumber and crimeMethod empty!)
    const sourceSelect = document.body.querySelector('#warning-source-select') as HTMLSelectElement;

    act(() => {
      sourceSelect.value = 'src-102';
      sourceSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(document.body.textContent).toContain('Majburiy qoldi: 1 ta');
    const unknownBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent === 'Summasi noma’lum',
    );
    act(() => {
      unknownBtn!.click();
    });

    // All 6 required fields are now filled even with applicationNumber empty!
    expect(document.body.textContent).not.toContain('Majburiy qoldi');
    expect(sourceSelect.className).not.toContain('border-danger');

    const submitBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('Shu holatda saqlash va yaratish'),
    );
    expect(submitBtn).toBeDefined();
    act(() => {
      submitBtn!.click();
    });
    expect(onConfirmSubmit).toHaveBeenCalledTimes(1);
  });
});
