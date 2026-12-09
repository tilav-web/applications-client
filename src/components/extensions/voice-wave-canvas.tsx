import { memo, useEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

export type VoiceWaveMode = 'listening' | 'processing' | 'connecting' | 'idle';

interface VoiceWaveCanvasProps {
  mode: VoiceWaveMode;
  /** Monotonic pulse counter incremented whenever new live speech text arrives */
  speechPulse?: number;
  /** When true, renders purely transparent with soft edge-less aura (no rectangular box) */
  transparent?: boolean;
  className?: string;
}

interface RibbonFamily {
  threads: number;
  spread: number;
  baseFreq: number;
  secondFreq: number;
  thirdFreq: number;
  speed: number;
  phaseOffset: number;
  amplitudeScale: number;
  lineWidth: number;
  alpha: number;
  stops: readonly [string, string, string];
}

// E-Cyber calibrated cobalt / electric-sky / cyan / deep-indigo silk ribbon layers
const RIBBON_FAMILIES: readonly RibbonFamily[] = [
  // 1. Deep Cobalt-Indigo ambient glow bed
  {
    threads: 5,
    spread: 1.35,
    baseFreq: 1.9,
    secondFreq: 3.4,
    thirdFreq: 5.1,
    speed: 1.05,
    phaseOffset: 0.0,
    amplitudeScale: 0.96,
    lineWidth: 2.2,
    alpha: 0.16,
    stops: ['rgba(37, 99, 235, 0)', 'rgba(79, 70, 229, 0.85)', 'rgba(37, 99, 235, 0)'],
  },
  // 2. Primary Royal Blue / Indigo woven 3D silk mesh
  {
    threads: 8,
    spread: 1.0,
    baseFreq: 2.35,
    secondFreq: 4.15,
    thirdFreq: 6.4,
    speed: 1.35,
    phaseOffset: 1.15,
    amplitudeScale: 1.0,
    lineWidth: 1.15,
    alpha: 0.34,
    stops: ['rgba(59, 130, 246, 0)', 'rgba(99, 102, 241, 0.95)', 'rgba(56, 189, 248, 0)'],
  },
  // 3. Interlaced Electric Sky / Cyan silk mesh (counter-phase)
  {
    threads: 7,
    spread: 0.82,
    baseFreq: 2.75,
    secondFreq: 4.85,
    thirdFreq: 7.3,
    speed: -1.55,
    phaseOffset: 2.4,
    amplitudeScale: 0.86,
    lineWidth: 1.05,
    alpha: 0.38,
    stops: ['rgba(14, 165, 233, 0)', 'rgba(34, 211, 238, 0.95)', 'rgba(59, 130, 246, 0)'],
  },
  // 4. Luminous Ice-Sky central filament core
  {
    threads: 4,
    spread: 0.36,
    baseFreq: 3.1,
    secondFreq: 5.6,
    thirdFreq: 8.2,
    speed: 1.95,
    phaseOffset: 3.9,
    amplitudeScale: 0.56,
    lineWidth: 1.25,
    alpha: 0.56,
    stops: ['rgba(56, 189, 248, 0)', 'rgba(224, 242, 254, 1)', 'rgba(96, 165, 250, 0)'],
  },
];

function getModeTargets(mode: VoiceWaveMode): { amplitude: number; speed: number; glow: number } {
  switch (mode) {
    case 'listening':
      return { amplitude: 1.05, speed: 1.08, glow: 1.0 };
    case 'processing':
      return { amplitude: 0.78, speed: 1.72, glow: 0.96 };
    case 'connecting':
      return { amplitude: 0.56, speed: 0.82, glow: 0.78 };
    case 'idle':
    default:
      return { amplitude: 0.28, speed: 0.48, glow: 0.62 };
  }
}

/**
 * 60fps GPU-friendly multi-layered glowing silk audio ribbon visualizer.
 * Color-calibrated to E-Cyber's cobalt / indigo / electric-cyan brand palette.
 * Zero React re-renders per frame; pauses cleanly on unmount or reduced motion.
 */
export const VoiceWaveCanvas = memo(function VoiceWaveCanvas({
  mode,
  speechPulse = 0,
  transparent = false,
  className,
}: VoiceWaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<VoiceWaveMode>(mode);
  const boostRef = useRef(0);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (speechPulse > 0) {
      boostRef.current = Math.min(0.45, boostRef.current + 0.28);
    }
  }, [speechPulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let phase = 0;
    let lastTs = performance.now();
    const initial = getModeTargets(modeRef.current);
    let currentAmp = initial.amplitude;
    let currentSpeed = initial.speed;
    let currentGlow = initial.glow;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const targets = getModeTargets(modeRef.current);
      // Decay transient speech pulse smoothly
      boostRef.current *= Math.pow(0.08, dt);
      if (boostRef.current < 0.002) boostRef.current = 0;

      const targetAmp =
        targets.amplitude + (modeRef.current === 'listening' ? boostRef.current : 0);
      const lerpRate = 1 - Math.exp(-7.5 * dt);
      currentAmp += (targetAmp - currentAmp) * lerpRate;
      currentSpeed += (targets.speed - currentSpeed) * lerpRate;
      currentGlow += (targets.glow - currentGlow) * lerpRate;
      phase += dt * 1.9 * currentSpeed;

      if (width > 0 && height > 0) {
        const midY = height * 0.52;
        const maxWaveHeight = height * 0.42;

        // 1. Soft edge-less cobalt aura halo behind the floating ribbon
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, width, height);

        const bgGrad = ctx.createRadialGradient(
          width * 0.5,
          midY,
          4,
          width * 0.5,
          midY,
          Math.min(width * 0.46, height * 1.15),
        );
        bgGrad.addColorStop(0, `rgba(37, 99, 235, ${0.28 * currentGlow})`);
        bgGrad.addColorStop(0.45, `rgba(56, 189, 248, ${0.12 * currentGlow})`);
        bgGrad.addColorStop(1, 'rgba(5, 9, 24, 0)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // 2. Additive luminous silk wave threads
        ctx.globalCompositeOperation = 'lighter';
        const steps = Math.max(72, Math.min(128, Math.round(width / 4)));

        // Subtle luminous center horizon beam
        const coreGrad = ctx.createLinearGradient(0, midY, width, midY);
        coreGrad.addColorStop(0, 'rgba(37, 99, 235, 0)');
        coreGrad.addColorStop(0.25, `rgba(56, 189, 248, ${0.28 * currentGlow})`);
        coreGrad.addColorStop(0.5, `rgba(186, 230, 253, ${0.42 * currentGlow})`);
        coreGrad.addColorStop(0.75, `rgba(99, 102, 241, ${0.28 * currentGlow})`);
        coreGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.stroke();

        // Organic breathing modulation across the ribbon span
        const breath = 0.86 + 0.14 * Math.sin(phase * 1.15);

        for (const fam of RIBBON_FAMILIES) {
          const grad = ctx.createLinearGradient(0, midY, width, midY);
          grad.addColorStop(0, fam.stops[0]);
          grad.addColorStop(0.18, fam.stops[1]);
          grad.addColorStop(0.5, fam.stops[1]);
          grad.addColorStop(0.82, fam.stops[1]);
          grad.addColorStop(1, fam.stops[2]);

          ctx.strokeStyle = grad;
          ctx.lineWidth = fam.lineWidth;

          for (let ti = 0; ti < fam.threads; ti++) {
            const normIdx = fam.threads === 1 ? 0 : ti / (fam.threads - 1) - 0.5; // -0.5 .. +0.5
            const threadScale = 1 - Math.abs(normIdx) * 0.55;
            const threadPhase = fam.phaseOffset + normIdx * 0.55 * fam.spread;
            const threadAlpha = fam.alpha * threadScale * (0.45 + 0.55 * currentGlow);
            ctx.globalAlpha = Math.min(1, threadAlpha);

            ctx.beginPath();
            for (let i = 0; i <= steps; i++) {
              const u = i / steps; // 0..1
              const x = u * width;
              // Smooth Gaussian-like edge taper so waves emerge seamlessly from dark edges
              const env = Math.pow(Math.sin(Math.PI * u), 2.15);
              // Asymmetric twin-peak acoustic envelope reminiscent of live voice formants
              const formant =
                0.72 +
                0.35 * Math.sin(u * Math.PI * 2.2 - phase * 0.65 + normIdx) +
                0.22 * Math.cos(u * Math.PI * 3.6 + phase * 0.48);

              const yWave =
                Math.sin(u * Math.PI * 2 * fam.baseFreq - phase * fam.speed + threadPhase) * 0.56 +
                Math.sin(
                  u * Math.PI * 2 * fam.secondFreq + phase * (fam.speed * 0.72) + threadPhase * 1.4,
                ) *
                  0.29 +
                Math.cos(
                  u * Math.PI * 2 * fam.thirdFreq - phase * (fam.speed * 1.18) - threadPhase * 0.9,
                ) *
                  0.15;

              // Subtle ribbon fan offset gives the signature 3D woven silk depth
              const ribbonFan = normIdx * fam.spread * 11 * env * (0.35 + 0.65 * currentAmp);

              const y =
                midY +
                (yWave * maxWaveHeight * fam.amplitudeScale * currentAmp * breath * formant * env +
                  ribbonFan);

              if (i === 0) {
                ctx.moveTo(x, y);
              } else {
                ctx.lineTo(x, y);
              }
            }
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      className={cn(
        'relative w-full select-none',
        transparent ? 'bg-transparent' : 'overflow-hidden bg-[#050918] border border-primary/25',
        className,
      )}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
    </div>
  );
});
