import { describe, expect, it } from 'vitest';

import { resolveOfflineBrowserIntent } from './offline-fallback';

describe('resolveOfflineBrowserIntent (strict non-guessing offline mode)', () => {
  it('returns null for out-of-domain, greeting, and multi-filter queries instead of guessing overview', () => {
    expect(resolveOfflineBrowserIntent('Ertaga Toshkentda ob-havo qanday?', '/')).toBeNull();
    expect(resolveOfflineBrowserIntent('Salom, yaxshimisiz?', '/')).toBeNull();
    expect(resolveOfflineBrowserIntent('Arizalar sahifasini och', '/')).toBeNull();
    expect(
      resolveOfflineBrowserIntent(
        "Qarshi shahrida 168-modda bo'yicha Click orqali 50 mln dan ko'p arizalar",
        '/applications',
      ),
    ).toBeNull();
    expect(
      resolveOfflineBrowserIntent("Agrobank orqali 5 mln dan 30 mln gacha pul o'tkazmalari", '/'),
    ).toBeNull();
    expect(
      resolveOfflineBrowserIntent(
        'Chiroqchi tumanida 169-modda fosh etilmagan jinoyat ishlari',
        '/',
      ),
    ).toBeNull();
    expect(
      resolveOfflineBrowserIntent('Qarshi 168', '/', { toolId: 'agent.chain', params: {} }),
    ).toBeNull();
  });

  it('matches exact card numbers, phone numbers, and current-page analysis cleanly', () => {
    expect(resolveOfflineBrowserIntent('8600 1234 5678 9012 kartani tekshir', '/')).toEqual({
      toolId: 'intel.analyze_entity',
      params: {
        question: '8600 1234 5678 9012 kartani tekshir',
        query: '8600123456789012',
        entity_type: 'card',
      },
    });

    expect(resolveOfflineBrowserIntent('+998 90 123 45 67 haqida malumot', '/')).toEqual({
      toolId: 'intel.analyze_entity',
      params: {
        question: '+998 90 123 45 67 haqida malumot',
        query: '998901234567',
        entity_type: 'phone',
      },
    });

    expect(
      resolveOfflineBrowserIntent('Bu arizani tahlil qilib ber', '/applications/app-123'),
    ).toEqual({
      toolId: 'intel.analyze_current_page',
      params: { question: 'Bu arizani tahlil qilib ber', route: '/applications/app-123' },
    });
  });

  it('matches explicit SLA, audit, criminal-cases, and overview queries without guessing', () => {
    expect(resolveOfflineBrowserIntent("Muddati o'tgan arizalar nechta?", '/')?.toolId).toBe(
      'analytics.sla_urgent',
    );
    expect(resolveOfflineBrowserIntent('Bugungi audit holati qanday?', '/')?.toolId).toBe(
      'audit.security_summary',
    );
    expect(resolveOfflineBrowserIntent('Jinoyat ishlari statistikasi qanday?', '/')?.toolId).toBe(
      'analytics.criminal_cases',
    );
    expect(resolveOfflineBrowserIntent('Bugun nechta ariza tushdi?', '/')).toEqual({
      toolId: 'analytics.overview',
      params: { question: 'Bugun nechta ariza tushdi?', period: 'today' },
    });
    expect(resolveOfflineBrowserIntent('Umumiy statistika qanday?', '/')).toEqual({
      toolId: 'analytics.overview',
      params: { question: 'Umumiy statistika qanday?', period: 'month' },
    });
    expect(resolveOfflineBrowserIntent('Bugungi holat qanday?', '/')?.toolId).toBe(
      'analytics.daily_brief',
    );
    expect(resolveOfflineBrowserIntent("APK bo'yicha arizalar bormi?", '/')).toEqual({
      toolId: 'analytics.topic_brief',
      params: { question: "APK bo'yicha arizalar bormi?", topic: 'APK', period: 'all' },
    });
    expect(resolveOfflineBrowserIntent('APK bilan jabrlangan fuqarolar bormi bugun?', '/')).toEqual(
      {
        toolId: 'analytics.topic_brief',
        params: {
          question: 'APK bilan jabrlangan fuqarolar bormi bugun?',
          topic: 'APK',
          period: 'today',
        },
      },
    );
  });
});
