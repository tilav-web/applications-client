import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Scale } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { criminalCasesApi } from '@/lib/api';
import { formatDateDMY } from '@/lib/date';

/** Fuqaro jabrlanuvchi sifatida bog'langan jinoyat ishlari (criminal_cases.victim_citizen_id). */
export function CitizenVictimCasesCard({ citizenId }: { citizenId: string }) {
  const navigate = useNavigate();
  const { data: items } = useQuery({
    queryKey: ['citizen-victim-cases', citizenId],
    queryFn: () => criminalCasesApi.getByVictimCitizen(citizenId),
    enabled: Boolean(citizenId),
    staleTime: 60_000,
  });

  if (!items || items.length === 0) return null;

  return (
    <Card className="border-sky-500/35 bg-sky-500/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-bold flex items-center gap-2 text-sky-600">
          <Scale className="h-4 w-4" />
          Jabrlanuvchi sifatidagi jinoyat ishlari ({items.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            data-nav-to={`/criminal-cases/${item.id}`}
            onClick={() => navigate(`/criminal-cases/${item.id}`)}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/20 bg-background/80 px-3 py-2 hover:bg-muted/50 cursor-pointer transition-colors"
          >
            <div className="min-w-0 text-xs">
              <div className="flex items-center gap-2 font-bold">
                <span className="font-mono text-primary">{item.case_number || '—'}</span>
                <ExternalLink className="h-3 w-3 text-muted-foreground shrink-0" />
              </div>
              <div className="text-[11px] text-muted-foreground">
                {item.initiated_at ? formatDateDMY(item.initiated_at) : '—'} •{' '}
                {item.crime_article_raw || 'Modda ko‘rsatilmagan'} • {item.district_name || '—'}
              </div>
            </div>
            <Badge variant={item.is_solved ? 'secondary' : 'outline'} className="text-[10px]">
              {item.is_solved ? 'Fosh etilgan' : 'Fosh etilmagan'}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
