import { useEffect, useRef } from 'react';

import type { ActivePageContext } from '@/lib/agent/site-manifest';

export type ScrollDirection = 'down' | 'up' | 'top' | 'bottom' | 'section';

export interface AgentFormFillOutcome {
  appliedCount: number;
  summary: string;
}

export interface AgentPageHandlers {
  scrollToSection?: (sectionId: string) => boolean;
  onCancel?: () => boolean;
  onSave?: () => boolean;
  onRefresh?: () => boolean;
  onExportExcel?: () => boolean;
  onClearFilters?: () => boolean;
  onToggleStats?: () => boolean;
  onToggleFullscreen?: () => boolean;
  onSwitchTab?: (tabId: string) => boolean;
  onFillFields?: (prefill: Record<string, string>) => AgentFormFillOutcome;
  onAddRow?: (rowKind: string) => boolean;
  onDictateField?: (fieldId: string) => boolean;
  onApplyFilters?: (filters: Record<string, string>) => boolean;
  onOpenCreate?: () => boolean;
  onOpenEdit?: (id: string) => boolean;
  onRequestDelete?: (id: string) => boolean;
  onSelectRow?: (id: string) => boolean;
  onFocusEntity?: (query: string) => boolean;
}

export interface AgentPageController {
  context: ActivePageContext;
  handlers: AgentPageHandlers;
}

let activeController: AgentPageController | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function registerAgentPageController(controller: AgentPageController): () => void {
  activeController = controller;
  notifyListeners();
  return () => {
    if (activeController === controller) {
      activeController = null;
      notifyListeners();
    }
  };
}

export function getActiveAgentPageController(): AgentPageController | null {
  return activeController;
}

export function getActivePageContextSnapshot(): ActivePageContext | undefined {
  return activeController?.context;
}

export function subscribeAgentPageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Finds the primary scrollable container inside AppLayout (`<main>`) or falls back to window.
 */
function findPrimaryScrollContainer(): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('main, [data-agent-scroll-root="true"]'),
  );
  for (const el of candidates) {
    if (el.scrollHeight > el.clientHeight + 24) {
      return el;
    }
  }
  return null;
}

/**
 * Universal smooth scroll handler that works on every page (even pages without a custom controller).
 */
export function scrollActiveViewport(direction: ScrollDirection, sectionId?: string): boolean {
  if (direction === 'section' && sectionId) {
    if (activeController?.handlers.scrollToSection?.(sectionId)) {
      return true;
    }
    const target = document.querySelector<HTMLElement>(
      `[data-agent-section="${CSS.escape(sectionId)}"]`,
    );
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      flashAgentHighlight(target);
      return true;
    }
    return false;
  }

  const container = findPrimaryScrollContainer();
  const step = Math.round((container ? container.clientHeight : window.innerHeight) * 0.72);

  if (container) {
    if (direction === 'top') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (direction === 'bottom') {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } else if (direction === 'down') {
      container.scrollBy({ top: step, behavior: 'smooth' });
    } else {
      container.scrollBy({ top: -step, behavior: 'smooth' });
    }
    return true;
  }

  if (direction === 'top') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (direction === 'bottom') {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  } else if (direction === 'down') {
    window.scrollBy({ top: step, behavior: 'smooth' });
  } else {
    window.scrollBy({ top: -step, behavior: 'smooth' });
  }
  return true;
}

/**
 * Briefly highlights a field/section modified by Applications Agent so the employee sees what changed.
 */
export function flashAgentHighlight(el: HTMLElement | null | undefined): void {
  if (!el || !el.isConnected) return;
  const prevOutline = el.style.outline;
  const prevOffset = el.style.outlineOffset;
  const prevTransition = el.style.transition;
  el.style.transition = 'outline-color 200ms ease';
  el.style.outline = '2px solid hsl(217 91% 60%)';
  el.style.outlineOffset = '2px';
  window.setTimeout(() => {
    if (!el.isConnected) return;
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOffset;
    el.style.transition = prevTransition;
  }, 1500);
}

/**
 * Programmatically starts live Alt+V voice dictation on an input/textarea by element ID.
 */
export function startDictationOnElement(elementId: string): boolean {
  const el = document.getElementById(elementId);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  flashAgentHighlight(el);
  window.dispatchEvent(new CustomEvent('app:voice-dictate', { detail: { elementId } }));
  return true;
}

/**
 * Closes any currently open Radix Dialog / Popover by dispatching Escape cleanly.
 */
export function closeActiveDialog(): boolean {
  const openDialog = document.querySelector('[role="dialog"][data-state="open"]');
  if (!openDialog) return false;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return true;
}

/**
 * Zero-re-render React hook for pages to expose live agent capabilities (scroll sections,
 * tabs, filters, Excel export, form fields) without affecting React memoization or INP.
 */
export function useAgentPageController(
  context: ActivePageContext,
  handlers: AgentPageHandlers,
): void {
  const handlersRef = useRef<AgentPageHandlers>(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  const pageId = context.page_id;
  const title = context.title;
  const tabsKey = (context.available_tabs ?? []).join(',');
  const sectionsKey = (context.available_sections ?? []).join(',');
  const actionsKey = (context.available_actions ?? []).join(',');

  useEffect(() => {
    const proxyHandlers: AgentPageHandlers = {
      scrollToSection: (sec) => handlersRef.current.scrollToSection?.(sec) ?? false,
      onCancel: () => handlersRef.current.onCancel?.() ?? false,
      onSave: () => handlersRef.current.onSave?.() ?? false,
      onRefresh: () => handlersRef.current.onRefresh?.() ?? false,
      onExportExcel: () => handlersRef.current.onExportExcel?.() ?? false,
      onClearFilters: () => handlersRef.current.onClearFilters?.() ?? false,
      onToggleStats: () => handlersRef.current.onToggleStats?.() ?? false,
      onToggleFullscreen: () => handlersRef.current.onToggleFullscreen?.() ?? false,
      onSwitchTab: (tab) => handlersRef.current.onSwitchTab?.(tab) ?? false,
      onFillFields: (prefill) =>
        handlersRef.current.onFillFields?.(prefill) ?? { appliedCount: 0, summary: '' },
      onAddRow: (kind) => handlersRef.current.onAddRow?.(kind) ?? false,
      onDictateField: (field) => handlersRef.current.onDictateField?.(field) ?? false,
      onApplyFilters: (filters) => handlersRef.current.onApplyFilters?.(filters) ?? false,
      onOpenCreate: () => handlersRef.current.onOpenCreate?.() ?? false,
      onOpenEdit: (id) => handlersRef.current.onOpenEdit?.(id) ?? false,
      onRequestDelete: (id) => handlersRef.current.onRequestDelete?.(id) ?? false,
      onSelectRow: (id) => handlersRef.current.onSelectRow?.(id) ?? false,
      onFocusEntity: (query) => handlersRef.current.onFocusEntity?.(query) ?? false,
    };

    return registerAgentPageController({
      context: {
        page_id: pageId,
        title,
        available_tabs: tabsKey ? tabsKey.split(',') : [],
        available_sections: sectionsKey ? sectionsKey.split(',') : [],
        available_actions: actionsKey ? actionsKey.split(',') : [],
      },
      handlers: proxyHandlers,
    });
  }, [pageId, title, tabsKey, sectionsKey, actionsKey]);
}
