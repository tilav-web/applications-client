import { useQuery } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import {
  regionalSummariesApi,
  type RegionalSummaryItem,
  type RegionalSummaryVersion,
} from '@/lib/api';
import { formatDateTimeDMY } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';

import { formatFileSize, saveBlob } from './summary-utils';

interface SummaryVersionsDialogProps {
  summary: RegionalSummaryItem;
  onClose: () => void;
}

export function SummaryVersionsDialog({ summary, onClose }: SummaryVersionsDialogProps) {
  const [downloading, setDownloading] = useState<number | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: queryKeys.regionalSummaries.versions(summary.id),
    queryFn: () => regionalSummariesApi.getVersions(summary.id),
    staleTime: 15_000,
  });

  const handleDownload = async (v: RegionalSummaryVersion) => {
    setDownloading(v.version);
    try {
      const blob = await regionalSummariesApi.downloadVersion(summary.id, v.version);
      const base = summary.file_name.replace(/\.docx$/i, '') || 'svodka';
      saveBlob(blob, `${base}_v${v.version}.docx`);
    } catch {
      toast.error('Versiyani yuklab olishda xatolik');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Versiyalar tarixi</DialogTitle>
          <DialogDescription className="truncate">{summary.title}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : isError ? (
          <p className="py-6 text-center text-sm text-destructive">Versiyalarni yuklab bo‘lmadi</p>
        ) : (
          <div className="max-h-[50vh] overflow-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Versiya</th>
                  <th className="px-3 py-2">Sana</th>
                  <th className="px-3 py-2">Muharrir</th>
                  <th className="px-3 py-2">Hajmi</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {(data ?? []).map((v) => (
                  <tr key={v.version} className="border-t">
                    <td className="px-3 py-2 font-medium">
                      v{v.version}
                      {v.is_current && (
                        <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          joriy
                        </span>
                      )}
                      {v.source === 'upload' && (
                        <span className="ml-1.5 text-[10px] text-muted-foreground">
                          (yuklangan)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{formatDateTimeDMY(v.created_at)}</td>
                    <td className="px-3 py-2">{v.edited_by_name || '—'}</td>
                    <td className="px-3 py-2">{formatFileSize(v.size)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 text-xs"
                        disabled={downloading === v.version}
                        onClick={() => void handleDownload(v)}
                      >
                        {downloading === v.version ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        Yuklab olish
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
