"use client";

import { useEffect, useRef } from "react";

/**
 * Aetheris's hero art: a halftone dot field shaped as two flowing bands of "aether", brightest where they
 * cross, with a faint star field. Drawn on a canvas; pauses off-screen; a still frame for reduced motion.
 */
export function Aether({ className = "", density = 7, bands = 2, still = false, level = 0.6, amp = 0.13 }: { className?: string; density?: number; bands?: number; still?: boolean; level?: number; amp?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, last = 0;
    const stars: { x: number; y: number; r: number; p: number }[] = [];

    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars.length = 0;
      const n = Math.round((w * h) / 26000);
      for (let i = 0; i < n; i++) stars.push({ x: Math.random() * w, y: Math.random() * h * 0.7, r: Math.random() < 0.15 ? 1.4 : 0.8, p: Math.random() * 6.28 });
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      // stars
      for (const s of stars) {
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.0006 + s.p));
        ctx.fillStyle = `rgba(237,237,234,${a})`;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      // bands
      const step = density;
      const k = (Math.PI * 2) / Math.max(w, 1);
      const time = t * 0.00018;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          let v = 0;
          for (let b = 0; b < bands; b++) {
            const dir = b % 2 ? -1 : 1;
            const centre = h * (level + b * 0.1) + Math.sin(x * k * (1.1 + b * 0.35) + time * dir * (1 + b * 0.4) + b * 1.7) * h * amp + Math.sin(x * k * 2.7 - time * 1.3 + b) * h * 0.035;
            const width = h * (0.07 + 0.05 * Math.sin(x * k * 0.8 + time + b * 2));
            const d = (y - centre) / width;
            v += Math.exp(-d * d);
          }
          // a soft rise towards the bottom edge
          v += Math.max(0, (y / h - 0.72) / 0.28) ** 2 * 0.55;
          v = Math.min(1, v * (0.55 + 0.45 * (1 - Math.abs(x / w - 0.62))));
          if (v < 0.04) continue;
          const r = (step / 2) * Math.min(1, v) * 0.95;
          ctx.fillStyle = `rgba(237,237,234,${0.25 + 0.75 * v})`;
          ctx.beginPath();
          ctx.arc(x + step / 2, y + step / 2, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || t - last < 40) return; // ~25 fps is plenty for slow drift
      last = t;
      draw(t);
    };

    size();
    draw(0);
    const ro = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    if (!reduce) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [density, bands, still, level, amp]);

  return <canvas ref={ref} aria-hidden className={`block h-full w-full ${className}`} />;
}
