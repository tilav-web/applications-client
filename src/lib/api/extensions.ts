import { apiClient } from '@/lib/axios';
import type { UserRole } from '@/types/auth';

export type ExtensionKind = 'local_bridge' | 'server_tool' | 'ui_helper';

export interface ExtensionConfigOption {
  value: string;
  label: string;
}

export interface ExtensionConfigField {
  key: string;
  label: string;
  type: 'select' | 'number' | 'boolean' | 'string';
  description?: string;
  options?: ExtensionConfigOption[];
  min?: number;
  max?: number;
  placeholder?: string;
}

export interface MyExtensionItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  kind: ExtensionKind;
  version: string;
  download_url: string | null;
  allowed_roles: UserRole[];
  default_config: Record<string, unknown>;
  config_schema: ExtensionConfigField[];
  sort_order: number;
  is_enabled: boolean;
  user_config: Record<string, unknown>;
  effective_config: Record<string, unknown>;
}

export interface AdminExtensionItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  kind: ExtensionKind;
  version: string;
  download_url: string | null;
  is_globally_enabled: boolean;
  allowed_roles: UserRole[];
  default_config: Record<string, unknown>;
  config_schema: ExtensionConfigField[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PublicExtensionModelAsset {
  id: string;
  name: string;
  kind: 'asr' | 'vad' | 'punct' | 'llm' | 'llm_runtime';
  filename: string;
  langs: string[];
  size_bytes: number | null;
  download_url: string;
  sha256: string | null;
  required: boolean;
}

export interface PublicExtensionRelease {
  code: string;
  name: string;
  version: string;
  download_url: string | null;
  sha256: string | null;
  signature_ed25519?: string | null;
  is_globally_enabled: boolean;
  models?: PublicExtensionModelAsset[];
}

export interface UpdateMyExtensionDto {
  is_enabled?: boolean;
  user_config?: Record<string, unknown>;
}

export interface AdminCreateExtensionDto {
  code: string;
  name: string;
  description?: string | null;
  kind?: ExtensionKind;
  version?: string;
  download_url?: string | null;
  is_globally_enabled?: boolean;
  allowed_roles?: UserRole[];
  default_config?: Record<string, unknown>;
  config_schema?: ExtensionConfigField[];
  sort_order?: number;
}

export interface AdminUpdateExtensionDto {
  name?: string;
  description?: string | null;
  kind?: ExtensionKind;
  version?: string;
  download_url?: string | null;
  is_globally_enabled?: boolean;
  allowed_roles?: UserRole[];
  default_config?: Record<string, unknown>;
  config_schema?: ExtensionConfigField[];
  sort_order?: number;
}

export const extensionsApi = {
  getPublicRelease: async (code: string): Promise<PublicExtensionRelease> => {
    const { data } = await apiClient.get<PublicExtensionRelease>(
      `/extensions/public/${encodeURIComponent(code)}/release`,
    );
    return data;
  },

  getMine: async (): Promise<MyExtensionItem[]> => {
    const { data } = await apiClient.get<MyExtensionItem[]>('/extensions/my');
    return data;
  },

  updateMine: async (code: string, dto: UpdateMyExtensionDto): Promise<MyExtensionItem> => {
    const { data } = await apiClient.patch<MyExtensionItem>(
      `/extensions/my/${encodeURIComponent(code)}`,
      dto,
    );
    return data;
  },

  getAdminAll: async (): Promise<AdminExtensionItem[]> => {
    const { data } = await apiClient.get<AdminExtensionItem[]>('/extensions/admin');
    return data;
  },

  adminCreate: async (dto: AdminCreateExtensionDto): Promise<AdminExtensionItem> => {
    const { data } = await apiClient.post<AdminExtensionItem>('/extensions/admin', dto);
    return data;
  },

  adminUpdate: async (code: string, dto: AdminUpdateExtensionDto): Promise<AdminExtensionItem> => {
    const { data } = await apiClient.patch<AdminExtensionItem>(
      `/extensions/admin/${encodeURIComponent(code)}`,
      dto,
    );
    return data;
  },
};
