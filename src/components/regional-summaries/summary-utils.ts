import { MAX_SUMMARY_FILE_BYTES } from '@/lib/api';

export function validateSummaryFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.docx')) {
    return 'Faqat .docx formatidagi Word fayllari qabul qilinadi';
  }
  if (file.size > MAX_SUMMARY_FILE_BYTES) {
    return 'Fayl hajmi 25 MB dan oshmasligi kerak';
  }
  if (file.size === 0) {
    return 'Fayl bo‘sh';
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function saveBlob(blob: Blob, fileName: string): void {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}
