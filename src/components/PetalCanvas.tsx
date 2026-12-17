import React, { useEffect, useRef } from 'react';

interface PetalCanvasProps {
  energyRef: React.MutableRefObject<number>;
  isPlaying: boolean;
}

interface Petal {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  rot: number;
  rotSpeed: number;
  tint: string;
  alpha: number;
  kind: 'petal' | 'spark';
}

const PETAL_TINTS = [
  'rgba(229, 134, 158, 0.36)',
  'rgba(241, 174, 190, 0.42)',
  'rgba(206, 93, 125, 0.24)',
  'rgba(247, 206, 214, 0.48)',
  'rgba(223, 165, 147, 0.32)',
];

export const PetalCanvas: React.FC<PetalCanvasProps> = ({ energyRef, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; vx: number }>({ x: 0.5, vx: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = width < 768 ? 28 : 46;
    const particles: Petal[] = Array.from({ length: count }, (_, idx) => {
      const isSpark = idx % 4 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: isSpark ? 2.2 + Math.random() * 2.5 : 8 + Math.random() * 11,
        speedY: isSpark ? -(0.18 + Math.random() * 0.35) : 0.32 + Math.random() * 0.55,
        speedX: (Math.random() - 0.5) * 0.25,
        swayAmp: 0.35 + Math.random() * 0.75,
        swayFreq: 0.008 + Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.014,
        tint: PETAL_TINTS[idx % PETAL_TINTS.length],
        alpha: isSpark ? 0.35 + Math.random() * 0.35 : 0.55 + Math.random() * 0.4,
        kind: isSpark ? 'spark' : 'petal',
      };
    });

    const onPointerMove = (e: MouseEvent) => {
      const nx = e.clientX / Math.max(1, width);
      pointerRef.current.vx = (nx - pointerRef.current.x) * 3.5;
      pointerRef.current.x = nx;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onPointerMove, { passive: true });

    let frame = 0;
    let rafId = 0;

    const drawPetal = (p: Petal, energy: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const scale = 1 + energy * 0.14;
      ctx.scale(scale, scale * (0.72 + Math.sin(frame * 0.02 + p.phase) * 0.22));
      ctx.globalAlpha = p.alpha;

      if (p.kind === 'spark') {
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2.6);
        grad.addColorStop(0, 'rgba(229, 178, 134, 0.7)');
        grad.addColorStop(0.5, 'rgba(228, 128, 158, 0.35)');
        grad.addColorStop(1, 'rgba(228, 128, 158, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.tint;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.65);
        ctx.bezierCurveTo(
          p.size * 0.75,
          -p.size * 0.75,
          p.size * 0.95,
          p.size * 0.25,
          0,
          p.size * 0.85
        );
        ctx.bezierCurveTo(
          -p.size * 0.85,
          p.size * 0.3,
          -p.size * 0.68,
          -p.size * 0.68,
          0,
          -p.size * 0.65
        );
        ctx.fill();
      }
      ctx.restore();
    };

    const tick = () => {
      frame += 1;
      const energy = isPlaying ? energyRef.current : 0;
      const breeze = pointerRef.current.vx;
      pointerRef.current.vx *= 0.94;

      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        if (!prefersReducedMotion) {
          const driftFactor = 1 + energy * 0.65;
          p.y += p.speedY * driftFactor;
          p.x +=
            (p.speedX + Math.sin(frame * p.swayFreq + p.phase) * p.swayAmp + breeze * 1.4) *
            driftFactor;
          p.rot += p.rotSpeed * driftFactor;

          if (p.kind === 'petal' && p.y > height + 32) {
            p.y = -28;
            p.x = Math.random() * width;
          } else if (p.kind === 'spark' && p.y < -20) {
            p.y = height + 20;
            p.x = Math.random() * width;
          }
          if (p.x > width + 40) p.x = -36;
          if (p.x < -40) p.x = width + 36;
        }
        drawPetal(p, energy);
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onPointerMove);
    };
  }, [energyRef, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="petal-canvas"
    />
  );
};
