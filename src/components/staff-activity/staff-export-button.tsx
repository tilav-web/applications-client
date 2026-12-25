import { useMutation } from '@tanstack/react-query';
import { FileSpreadsheet } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { formatLocalDateISO } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';

export function StaffExportButton({
  load,
  fileName,
  disabled,
}: {
  load: () => Promise<Blob>;
  fileName: string;
  disabled?: boolean;
}) {
  const exportMut = useMutation({
    mutationFn: load,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName}_${formatLocalDateISO()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (err) => toast.error('Excel yuklanmadi', { description: getErrorMessage(err) }),
  });
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      loading={exportMut.isPending}
      onClick={() => exportMut.mutate()}
      className="h-9 cursor-pointer gap-1.5 text-xs"
    >
      <FileSpreadsheet className="h-4 w-4" />
      Excel
    </Button>
  );
}
