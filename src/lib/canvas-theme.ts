/**
 * Canvas (2D) chizmalar uchun joriy mavzu ranglari.
 * Canvas CSS o'zgaruvchilarini tushunmaydi — shuning uchun yashirin element orqali
 * `var(--card)` kabi tokenlarni hisoblangan rangga aylantiramiz (asosiy rang va rejimga mos).
 */
export interface CanvasPalette {
  isDark: boolean;
  bg: string;
  grid: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  /** Yozuv ostidagi yarim shaffof fon (chiziqlar matnga urilmasligi uchun) */
  labelBg: string;
  /** Tugun atrofidagi halqa (fon bilan bir xil — tugunni ajratib turadi) */
  nodeRing: string;
  /** Faol yozuv fonidagi to'q rang va matni */
  activeLabelBg: string;
  activeLabelText: string;
}

const LIGHT: CanvasPalette = {
  isDark: false,
  bg: '#ffffff',
  grid: '#f1f5f9',
  text: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  primary: '#2874a6',
  labelBg: 'rgba(255, 255, 255, 0.95)',
  nodeRing: '#ffffff',
  activeLabelBg: '#0f172a',
  activeLabelText: '#38bdf8',
};

const DARK: CanvasPalette = {
  isDark: true,
  bg: '#11161f',
  grid: '#1b2230',
  text: '#e8edf5',
  muted: '#93a0b4',
  border: '#2a3344',
  primary: '#5b8def',
  labelBg: 'rgba(22, 28, 39, 0.94)',
  nodeRing: '#11161f',
  activeLabelBg: '#e8edf5',
  activeLabelText: '#0b4f8a',
};

function resolve(probe: HTMLElement, expr: string, fallback: string): string {
  probe.style.color = '';
  probe.style.color = expr;
  const value = getComputedStyle(probe).color;
  return value && value !== '' ? value : fallback;
}

export function resolveCanvasPalette(): CanvasPalette {
  if (typeof document === 'undefined' || !document.body) return LIGHT;
  const isDark = document.documentElement.classList.contains('dark');
  const base = isDark ? DARK : LIGHT;
  const probe = document.createElement('span');
  probe.style.display = 'none';
  document.body.appendChild(probe);
  try {
    return {
      isDark,
      bg: resolve(probe, 'var(--card)', base.bg),
      grid: resolve(probe, 'color-mix(in oklch, var(--border) 55%, var(--card))', base.grid),
      text: resolve(probe, 'var(--foreground)', base.text),
      muted: resolve(probe, 'var(--muted-foreground)', base.muted),
      border: resolve(probe, 'var(--border)', base.border),
      primary: resolve(probe, 'var(--primary)', base.primary),
      labelBg: resolve(probe, 'color-mix(in oklch, var(--popover) 94%, transparent)', base.labelBg),
      nodeRing: resolve(probe, 'var(--card)', base.nodeRing),
      activeLabelBg: resolve(probe, 'var(--foreground)', base.activeLabelBg),
      activeLabelText: resolve(probe, 'var(--background)', base.activeLabelText),
    };
  } finally {
    probe.remove();
  }
}
