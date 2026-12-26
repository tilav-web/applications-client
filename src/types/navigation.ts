import type { LucideIcon } from 'lucide-react';

export interface NavSubItem {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
  badge?: string;
  description?: string;
}

export interface NavItem {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
  category: 'main' | 'records' | 'analytics' | 'operations' | 'management' | 'system';
  badge?: string;
  /** Yon menyuda ko'rinmaydi, faqat sahifa sarlavhasi uchun turadi */
  hidden?: boolean;
  allowedRoles: string[]; // ['*'] for all, or specific roles like ['SUPER_ADMIN', 'ADMIN']
  requiresRoot?: boolean;
  description?: string;
  children?: NavSubItem[];
}
