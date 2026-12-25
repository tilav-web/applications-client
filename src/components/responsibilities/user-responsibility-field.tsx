import { useQuery } from '@tanstack/react-query';

import { responsibilitiesApi, type ResponsibilityItem } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { EMPTY_RESPONSIBILITIES } from '@/lib/responsibilities';

import { ResponsibilityEditor } from './responsibility-editor';

interface Props {
  /** null — yangi hodim yaratilmoqda */
  userId: string | null;
  /** null — admin hali hech narsani o'zgartirmagan */
  draft: ResponsibilityItem[] | null;
  onChange: (next: ResponsibilityItem[]) => void;
}

/** Hodim oynasidagi mas'uliyat bo'limi (admin tomoni, lazy yuklanadi) */
export function UserResponsibilityField({ userId, draft, onChange }: Props) {
  const { data, isLoading, isError } = useQuery({
    queryKey: queryKeys.responsibilities.user(userId ?? 'new'),
    queryFn: () => responsibilitiesApi.getForUser(userId!),
    enabled: Boolean(userId),
    // Hodim o'zi ham o'zgartira oladi — oyna har ochilganda yangi holat kerak
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  if (userId && isLoading) return <div className="h-48 animate-pulse rounded-lg bg-muted/40" />;
  if (userId && isError) {
    return (
      <p className="text-xs text-danger">
        Mas’uliyatlar yuklanmadi, shuning uchun hozir o‘zgartirib bo‘lmaydi. Oynani qayta oching.
      </p>
    );
  }
  return (
    <ResponsibilityEditor
      value={draft ?? data?.items ?? EMPTY_RESPONSIBILITIES}
      onChange={onChange}
    />
  );
}
