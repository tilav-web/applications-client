import { apiClient } from '../axios';

// 9. MinIO Files API
export interface UploadedFile {
  url: string;
  proxy_url: string;
  key: string;
  filename: string;
  original_name: string;
  size: number;
  mimetype: string;
}

export const filesApi = {
  getViewUrl: getFileViewUrl,
  getDownloadUrl: getFileDownloadUrl,
  uploadSingle: async (file: File, folder = 'attachments') => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<UploadedFile>(
      `/files/upload?folder=${encodeURIComponent(folder)}`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
    return res.data;
  },
  uploadMultiple: async (files: File[], folder = 'attachments') => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    const res = await apiClient.post<UploadedFile[]>(
      `/files/upload-multiple?folder=${encodeURIComponent(folder)}`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
    return res.data;
  },
};

function sanitizeSafeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'blob:'
    ) {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

export function getFileViewUrl(
  file?: UploadedFile | { key?: string; proxy_url?: string; url?: string } | null,
): string {
  if (!file) return '';
  if (file.key) {
    return `/files/view?key=${encodeURIComponent(file.key)}`;
  }
  if (file.proxy_url) {
    try {
      const parsed = new URL(file.proxy_url, window.location.origin);
      if (parsed.pathname.includes('/files/')) {
        return `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      if (file.proxy_url.includes('/files/view')) {
        const idx = file.proxy_url.indexOf('/files/view');
        return sanitizeSafeUrl(file.proxy_url.substring(idx));
      }
    }
    return sanitizeSafeUrl(file.proxy_url);
  }
  if (file.url) {
    if (file.url.includes('/uvd-attachments/')) {
      const idx = file.url.indexOf('/uvd-attachments/');
      return sanitizeSafeUrl(file.url.substring(idx));
    }
    return sanitizeSafeUrl(file.url);
  }
  return '';
}

export function getFileDownloadUrl(
  file?: UploadedFile | { key?: string; proxy_url?: string; url?: string } | null,
): string {
  if (!file) return '';
  if (file.key) {
    return `/files/download?key=${encodeURIComponent(file.key)}`;
  }
  const viewUrl = getFileViewUrl(file);
  return viewUrl ? viewUrl.replace('/files/view', '/files/download') : '';
}

// ============================================================================
// SHABLON TURLARI (5 XIL TEMPLATE SCOPE)
// ============================================================================
export type TemplateScope =
  | 'UNIVERSAL_SINGLE'
  | 'APPLICATION_SINGLE'
  | 'DETECTED_CRIME_SINGLE'
  | 'DETECTED_CRIME_BULK'
  | 'APPLICATION_BULK';

export interface TemplateScopeMetaItem {
  value: TemplateScope;
  label: string;
  shortLabel: string;
  description: string;
  isBulk: boolean;
  badgeClass: string;
}

export const TEMPLATE_SCOPE_OPTIONS: readonly TemplateScopeMetaItem[] = [
  {
    value: 'UNIVERSAL_SINGLE',
    label: '1. Umumiy (Ariza + Jinoyat, 1 talik)',
    shortLabel: 'Umumiy • 1 talik',
    description:
      'Ham bitta ariza, ham bitta aniqlangan jinoyat uchun ishlaydigan universal shablon',
    isBulk: false,
    badgeClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
  },
  {
    value: 'APPLICATION_SINGLE',
    label: '2. Faqat arizalar uchun (1 talik)',
    shortLabel: 'Ariza • 1 talik',
    description: 'Bitta fuqaro arizasidan yaratilib ONLYOFFICE da tahrirlanadigan hujjat shabloni',
    isBulk: false,
    badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30',
  },
  {
    value: 'DETECTED_CRIME_SINGLE',
    label: '3. Faqat aniqlangan jinoyatlar uchun (1 talik)',
    shortLabel: 'Jinoyat • 1 talik',
    description:
      'Bitta aniqlangan jinoyat kartochkasidan yaratilib ONLYOFFICE da ochiladigan shablon',
    isBulk: false,
    badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
  },
  {
    value: 'DETECTED_CRIME_BULK',
    label: '4. Bir nechta aniqlangan jinoyatlar (Yig‘ma)',
    shortLabel: 'Ko‘p jinoyatlar • Yig‘ma',
    description:
      '10–500 ta tanlangan aniqlangan jinoyatdan bitta yig‘ma tahliliy .docx jadval/hisobot',
    isBulk: true,
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
  {
    value: 'APPLICATION_BULK',
    label: '5. Bir nechta arizalar uchun (Yig‘ma)',
    shortLabel: 'Ko‘p arizalar • Yig‘ma',
    description:
      '10–500 ta tanlangan arizadan tumanlar kesimida yoki jadval ko‘rinishida bitta .docx hisobot',
    isBulk: true,
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
] as const;

export function getTemplateScopeMeta(scope?: TemplateScope | string | null): TemplateScopeMetaItem {
  return TEMPLATE_SCOPE_OPTIONS.find((o) => o.value === scope) || TEMPLATE_SCOPE_OPTIONS[1];
}

// ============================================================================
// ONLYOFFICE & WORD HUJJATLAR API
// ============================================================================
export interface ApplicationDocumentItem {
  id: string;
  application_id: string | null;
  detected_crime_id?: string | null;
  title: string;
  file_name: string;
  file_key: string;
  file_url: string;
  file_type: string;
  size: number;
  version: number;
  doc_key: string | null;
  created_by_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentEditorConfigResponse {
  documentType: string;
  document: {
    fileType: string;
    key: string;
    title: string;
    url: string;
    permissions?: Record<string, boolean>;
  };
  editorConfig: {
    callbackUrl?: string;
    user: {
      id: string;
      name: string;
    };
    mode: string;
    lang: string;
    coEditing?: Record<string, unknown>;
    customization?: Record<string, unknown>;
  };
  token?: string;
  documentId?: string;
  templateId?: string;
  templateScope?: TemplateScope;
  variant?: 'lotin' | 'krill';
  hasKrillVariant?: boolean;
  applicationId?: string | null;
  detectedCrimeId?: string | null;
  title: string;
}

export interface TemplateFieldConfig {
  key: string;
  label: string;
  label_krill?: string;
  placeholder?: string;
  placeholder_krill?: string;
  type?: 'text' | 'number' | 'date';
  required?: boolean;
  description?: string;
  category?: 'citizen' | 'incident' | 'card' | 'officer';
  defaultValue?: string;
  defaultValueKrill?: string;
}

export interface DocumentTemplateItem {
  id: string;
  title: string;
  defaultDocTitle?: string;
  description: string;
  category: string;
  templateScope?: TemplateScope | 'BLANK';
  hasKrillVariant?: boolean;
  pageCount: number;
  isDynamic?: boolean;
  availableTags?: string[];
  fields: TemplateFieldConfig[];
}

export interface TemplatePreviewResponse {
  template: DocumentTemplateItem;
  prefilledData: Record<string, string>;
  script: 'lotin' | 'krill';
  applicationNumber?: string | null;
}

export interface GenerateFromTemplatePayload {
  templateId: string;
  script: 'lotin' | 'krill';
  title?: string;
  customData?: Record<string, string>;
}

export interface BulkGenerateDocxPayload {
  templateId: string;
  script: 'lotin' | 'krill';
  selectionMode?: 'ids' | 'filter';
  ids?: string[];
  filters?: Record<string, unknown>;
  reportTitle?: string;
  reportDate?: string;
  customData?: Record<string, string>;
}

function parseAttachmentFilename(headerValue: unknown, fallback: string): string {
  if (typeof headerValue !== 'string' || !headerValue) return fallback;
  const utf8Match = headerValue.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
    } catch {
      return utf8Match[1].trim();
    }
  }
  const quotedMatch = headerValue.match(/filename\s*=\s*"([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1].trim();
  const plainMatch = headerValue.match(/filename\s*=\s*([^;]+)/i);
  if (plainMatch?.[1]) return plainMatch[1].trim();
  return fallback;
}

export interface BulkGenerateDocxResult {
  blob: Blob;
  filename: string;
}

export const documentsApi = {
  getByApplication: async (applicationId: string) => {
    const res = await apiClient.get<ApplicationDocumentItem[]>(
      `/applications/${applicationId}/documents`,
    );
    return res.data;
  },
  getByDetectedCrime: async (detectedCrimeId: string) => {
    const res = await apiClient.get<ApplicationDocumentItem[]>(
      `/detected-crimes/${detectedCrimeId}/documents`,
    );
    return res.data;
  },
  createBlankForDetectedCrime: async (detectedCrimeId: string, title?: string) => {
    const res = await apiClient.post<ApplicationDocumentItem>(
      `/detected-crimes/${detectedCrimeId}/documents/blank`,
      { title },
    );
    return res.data;
  },
  uploadForDetectedCrime: async (detectedCrimeId: string, file: File, title?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);
    const res = await apiClient.post<ApplicationDocumentItem>(
      `/detected-crimes/${detectedCrimeId}/documents/upload`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return res.data;
  },
  getTemplates: async (
    scriptOrParams?:
      | 'lotin'
      | 'krill'
      | {
          script?: 'lotin' | 'krill';
          target?: 'application' | 'detected_crime';
          mode?: 'single' | 'bulk';
        },
  ) => {
    const params =
      typeof scriptOrParams === 'string' ? { script: scriptOrParams } : scriptOrParams || {};
    const res = await apiClient.get<DocumentTemplateItem[]>('/documents/templates', {
      params,
    });
    return res.data;
  },
  getTemplatePreview: async (
    applicationId: string,
    templateId: string,
    script: 'lotin' | 'krill' = 'lotin',
  ) => {
    const res = await apiClient.get<TemplatePreviewResponse>(
      `/applications/${encodeURIComponent(applicationId)}/documents/template-preview/${encodeURIComponent(templateId)}`,
      { params: { script } },
    );
    return res.data;
  },
  getDetectedCrimeTemplatePreview: async (
    detectedCrimeId: string,
    templateId: string,
    script: 'lotin' | 'krill' = 'lotin',
  ) => {
    const res = await apiClient.get<TemplatePreviewResponse>(
      `/detected-crimes/${encodeURIComponent(detectedCrimeId)}/documents/template-preview/${encodeURIComponent(templateId)}`,
      { params: { script } },
    );
    return res.data;
  },
  createFromTemplate: async (applicationId: string, payload: GenerateFromTemplatePayload) => {
    const res = await apiClient.post<ApplicationDocumentItem>(
      `/applications/${applicationId}/documents/from-template`,
      payload,
    );
    return res.data;
  },
  createFromTemplateForDetectedCrime: async (
    detectedCrimeId: string,
    payload: GenerateFromTemplatePayload,
  ) => {
    const res = await apiClient.post<ApplicationDocumentItem>(
      `/detected-crimes/${detectedCrimeId}/documents/from-template`,
      payload,
    );
    return res.data;
  },
  bulkGenerateApplications: async (
    payload: BulkGenerateDocxPayload,
  ): Promise<BulkGenerateDocxResult> => {
    const res = await apiClient.post<Blob>('/applications/documents/bulk-generate', payload, {
      responseType: 'blob',
    });
    const today = new Date().toISOString().slice(0, 10);
    const filename = parseAttachmentFilename(
      res.headers?.['content-disposition'],
      `Murojaatlar_tahlili_${today}.docx`,
    );
    return { blob: res.data, filename };
  },
  bulkGenerateDetectedCrimes: async (
    payload: BulkGenerateDocxPayload,
  ): Promise<BulkGenerateDocxResult> => {
    const res = await apiClient.post<Blob>('/detected-crimes/documents/bulk-generate', payload, {
      responseType: 'blob',
    });
    const today = new Date().toISOString().slice(0, 10);
    const filename = parseAttachmentFilename(
      res.headers?.['content-disposition'],
      `Jinoyat_tahlili_${today}.docx`,
    );
    return { blob: res.data, filename };
  },
  createBlank: async (applicationId: string, title?: string) => {
    const res = await apiClient.post<ApplicationDocumentItem>(
      `/applications/${applicationId}/documents/blank`,
      { title },
    );
    return res.data;
  },
  upload: async (applicationId: string, file: File, title?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);
    const res = await apiClient.post<ApplicationDocumentItem>(
      `/applications/${applicationId}/documents/upload`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
    return res.data;
  },
  getConfig: async (documentId: string) => {
    const res = await apiClient.get<DocumentEditorConfigResponse>(
      `/documents/${documentId}/config`,
    );
    return res.data;
  },
  delete: async (documentId: string) => {
    const res = await apiClient.delete<boolean>(`/documents/${documentId}`);
    return res.data;
  },
  getFileUrl: (documentId: string) => {
    const base = apiClient.defaults.baseURL || '';
    return `${base}/documents/${encodeURIComponent(documentId)}/file`;
  },
};

export interface TemplateVariableItem {
  tag: string;
  rawKey: string;
  label: string;
  modelName?: string;
  category?: string;
  description?: string;
  sampleValue: string;
}

export interface TemplateCategoryConfig {
  id: string;
  label: string;
  iconName: string;
  items: TemplateVariableItem[];
}

export interface DocumentTemplateRecord {
  id: string;
  title: string;
  title_krill?: string | null;
  displayTitle?: string;
  description?: string | null;
  category?: string | null;
  template_scope: TemplateScope;
  template_code?: string | null;
  file_key: string;
  file_key_krill?: string | null;
  file_name: string;
  file_name_krill?: string | null;
  file_size: number;
  file_size_krill?: number;
  version: number;
  doc_key?: string | null;
  doc_key_krill?: string | null;
  is_active: boolean;
  available_tags: string[];
  available_tags_krill?: string[];
  editable_fields?: TemplateFieldConfig[];
  created_at: string;
  updated_at: string;
}

export const templatesApi = {
  getAll: async (params?: {
    script?: 'lotin' | 'krill';
    search?: string;
    category?: string;
    scope?: TemplateScope | 'all';
  }) => {
    const res = await apiClient.get<DocumentTemplateRecord[]>('/templates', { params });
    return res.data;
  },
  getVariables: async (scope?: TemplateScope) => {
    const res = await apiClient.get<TemplateCategoryConfig[]>('/templates/variables', {
      params: scope ? { scope } : undefined,
    });
    return res.data;
  },
  getById: async (id: string) => {
    const res = await apiClient.get<DocumentTemplateRecord>(`/templates/${id}`);
    return res.data;
  },
  createBlank: async (data: {
    title: string;
    title_krill?: string;
    description?: string;
    category?: string;
    template_scope?: TemplateScope;
  }) => {
    const res = await apiClient.post<DocumentTemplateRecord>('/templates/blank', data);
    return res.data;
  },
  upload: async (formData: FormData) => {
    const res = await apiClient.post<DocumentTemplateRecord>('/templates/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  uploadVariant: async (id: string, variant: 'lotin' | 'krill', file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<DocumentTemplateRecord>(
      `/templates/${encodeURIComponent(id)}/upload-variant`,
      formData,
      {
        params: { variant },
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
    return res.data;
  },
  update: async (id: string, data: Partial<DocumentTemplateRecord>) => {
    const res = await apiClient.put<DocumentTemplateRecord>(`/templates/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<boolean>(`/templates/${id}`);
    return res.data;
  },
  getConfig: async (id: string, variant: 'lotin' | 'krill' = 'lotin') => {
    const res = await apiClient.get<DocumentEditorConfigResponse>(`/templates/${id}/config`, {
      params: { variant },
    });
    return res.data;
  },
  testGenerate: async (
    id: string,
    payload?: {
      applicationId?: string;
      detectedCrimeId?: string;
      script?: 'lotin' | 'krill';
    },
  ) => {
    const res = await apiClient.post(`/templates/${id}/test-generate`, payload || {}, {
      responseType: 'blob',
    });
    return res.data;
  },
};
