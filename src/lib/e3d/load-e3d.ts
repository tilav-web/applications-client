/**
 * 3D sahna moduli (vendor/sahna3d.js, E-cyber-namuna.html dan): three.js + Qashqadaryoning
 * sun'iy yo'ldosh rasmli relyef xaritasi. ~1.7 MB — faqat kerak bo'lganda (taqdimot) yuklanadi,
 * hash nomli asset sifatida `/assets/` keshiga tushadi.
 */
import sahnaUrl from './vendor/sahna3d.js?url';

export interface E3DPin {
  name: string;
  /** Tuman ustuni tepasining canvas'dagi koordinatasi (px) */
  x: number;
  y: number;
  /** Kamera oldida (ko'rinadi) */
  on: boolean;
}

export interface E3DLand {
  /** Tuman ustunlari: `v` nisbiy balandlik, `selected` — ajratilgan tuman ('' — hammasi) */
  data(list: Array<{ name: string; v: number }>, selected: string): void;
  /** Kanvas o'lchami (CSS px) */
  fit(width: number, height: number): void;
  /** Xaritani kanvas ichidagi to'rtburchakka joylash: [chap, tepa, o'ng, past] */
  pose(mode: 'dash' | 'login', rect: [number, number, number, number]): void;
  /** true — tun */
  theme(night: boolean): void;
  /** Atrof-muhit (viloyat tashqarisi) ko'rinadi */
  wide(on: boolean): void;
  /** Animatsiyani to'xtatib turish */
  rest(hold: boolean): void;
  turn(dx: number, dy: number): void;
  zoom(factor: number, x?: number, y?: number): void;
  reset(): void;
  look(x: number, y: number): void;
  hover(name: string): void;
  pick(x: number, y: number): string;
  /** Rasmga aylantirib WebGL kontekstini bo'shatadi (o'chirishda) */
  freeze(): void;
}

export interface E3DModule {
  /** WebGL2 ishlaydi */
  ok: boolean;
  land(
    canvas: HTMLCanvasElement,
    options: {
      calm?: boolean;
      onFrame?: (pins: E3DPin[], still: boolean) => void;
      onReady?: () => void;
    },
  ): E3DLand;
  geo: { d: Array<{ n: string }> };
}

declare global {
  interface Window {
    E3D?: E3DModule;
  }
}

/** 1.7 MB modulni yuklashdan oldin arzon tekshiruv: WebGL2 umuman bormi */
export function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

let pending: Promise<E3DModule> | null = null;

export function loadE3D(): Promise<E3DModule> {
  if (window.E3D) return Promise.resolve(window.E3D);
  if (pending) return pending;
  pending = new Promise<E3DModule>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = sahnaUrl;
    script.async = true;
    script.onload = () => {
      if (window.E3D) resolve(window.E3D);
      else reject(new Error('3D modul yuklanmadi'));
    };
    script.onerror = () => {
      pending = null;
      script.remove();
      reject(new Error('3D modul faylini yuklab bo‘lmadi'));
    };
    document.head.appendChild(script);
  });
  return pending;
}
