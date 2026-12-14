import { create } from 'zustand';

import type { ActionProposal } from '@/lib/agent/site-manifest';

export type AgentHudStatus = 'offline' | 'ready' | 'armed' | 'analyzing';

export interface AgentActiveStep {
  step: number;
  maxSteps: number;
  label: string;
}

export interface AnalystKpiItem {
  label: string;
  value: string;
  tone?: 'default' | 'primary' | 'warning' | 'danger' | 'success';
}

export interface AnalystActionLink {
  label: string;
  route: string;
}

export interface AnalystPaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  resource: string;
}

export interface AnalystAlternativeOption {
  tool_id: string;
  title: string;
  route?: string | null;
}

export interface AnalystCardEntry {
  id: string;
  question: string;
  topic: string;
  createdAt: number;
  loading: boolean;
  loadingText?: string;
  aiLoading?: boolean;
  mode: 'facts' | 'llm' | 'error';
  toolId?: string | null;
  routingMode?: string | null;
  latencyMs?: number | null;
  /** Router context captured for training feedback (optional, absent for legacy agents). */
  currentRoute?: string | null;
  candidateToolIds?: string[] | null;
  promptVersion?: string | null;
  routedParams?: Record<string, unknown> | null;
  lang?: string | null;
  candidates?: AnalystAlternativeOption[];
  feedbackState?: 'up' | 'down' | null;
  kpis: AnalystKpiItem[];
  summary: string;
  highlights: string[];
  links: AnalystActionLink[];
  pagination?: AnalystPaginationMeta | null;
  error?: string;
}

interface AgentHudState {
  connected: boolean;
  wakeWord: string;
  status: AgentHudStatus;
  lastHeardText: string | null;
  lastHeardAt: number | null;
  panelOpen: boolean;
  expanded: boolean;
  entries: AnalystCardEntry[];
  activeStep: AgentActiveStep | null;
  pendingProposal: ActionProposal | null;

  setConnected: (connected: boolean, wakeWord?: string) => void;
  setStatus: (status: AgentHudStatus) => void;
  setHeardText: (text: string | null) => void;
  setPanelOpen: (open: boolean) => void;
  togglePanel: () => void;
  setExpanded: (expanded: boolean) => void;
  toggleExpanded: () => void;
  setActiveStep: (step: AgentActiveStep | null) => void;
  setPendingProposal: (proposal: ActionProposal | null) => void;
  addEntry: (entry: AnalystCardEntry) => void;
  updateEntry: (id: string, patch: Partial<AnalystCardEntry>) => void;
  clearEntries: () => void;
}

export const useAgentHudStore = create<AgentHudState>((set) => ({
  connected: false,
  wakeWord: 'Agent',
  status: 'offline',
  lastHeardText: null,
  lastHeardAt: null,
  panelOpen: false,
  expanded: false,
  entries: [],
  activeStep: null,
  pendingProposal: null,

  setConnected: (connected, wakeWord) =>
    set((s) => ({
      connected,
      wakeWord: wakeWord ?? s.wakeWord,
      status: connected ? (s.status === 'offline' ? 'ready' : s.status) : 'offline',
    })),

  setStatus: (status) => set({ status }),

  setHeardText: (text) =>
    set({
      lastHeardText: text,
      lastHeardAt: text ? Date.now() : null,
    }),

  setPanelOpen: (panelOpen) =>
    set((s) => ({ panelOpen, expanded: panelOpen ? s.expanded : false })),

  togglePanel: () =>
    set((s) => ({
      panelOpen: !s.panelOpen,
      expanded: !s.panelOpen ? s.expanded : false,
    })),

  setExpanded: (expanded) => set({ expanded }),

  toggleExpanded: () => set((s) => ({ expanded: !s.expanded })),

  setActiveStep: (activeStep) => set({ activeStep }),

  setPendingProposal: (pendingProposal) => set({ pendingProposal }),

  addEntry: (entry) =>
    set((s) => ({
      entries: [...s.entries, entry].slice(-25),
      panelOpen: true,
    })),

  updateEntry: (id, patch) =>
    set((s) => ({
      entries: s.entries.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    })),

  clearEntries: () => set({ entries: [], activeStep: null, pendingProposal: null }),
}));
