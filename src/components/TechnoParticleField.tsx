import { memo, useEffect, useRef } from "react";
import type { ThemeMode } from "../types/jarvis";

interface TechnoParticleFieldProps {
  theme: ThemeMode;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  speed: number;
  hue: "cyan" | "blue" | "ice";
}

export const TechnoParticleField = memo(function TechnoParticleField({ theme }: TechnoParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isDark = theme === "dark";
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId: number | null = null;
    let particles: Particle[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const createParticles = (): Particle[] => {
      const count = width < 640 ? 34 : width < 1280 ? 58 : 76;
      const list: Particle[] = [];
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        const hue: Particle["hue"] =
          roll < 0.48 ? "cyan" : roll < 0.85 ? "blue" : "ice";
        const speed = 0.22 + Math.random() * 0.42;
        const angle = Math.random() * Math.PI * 2;
        list.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 1.15 + Math.random() * 2.1,
          baseAlpha: isDark ? 0.38 + Math.random() * 0.48 : 0.22 + Math.random() * 0.32,
          phase: Math.random() * Math.PI * 2,
          speed: 0.008 + Math.random() * 0.018,
          hue,
        });
      }
      return list;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles();
    };

    const drawBackdrop = () => {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      if (isDark) {
        bg.addColorStop(0, "#030916");
        bg.addColorStop(0.5, "#06142B");
        bg.addColorStop(1, "#030B1A");
      } else {
        bg.addColorStop(0, "#EEF5FF");
        bg.addColorStop(0.5, "#E4F0FF");
        bg.addColorStop(1, "#F3F8FF");
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft ambient techno-blue radial glows
      const glowA = ctx.createRadialGradient(
        width * 0.52,
        height * 0.4,
        0,
        width * 0.52,
        height * 0.4,
        Math.max(width, height) * 0.55
      );
      if (isDark) {
        glowA.addColorStop(0, "rgba(14, 165, 233, 0.14)");
        glowA.addColorStop(0.45, "rgba(37, 99, 235, 0.08)");
        glowA.addColorStop(1, "rgba(3, 9, 22, 0)");
      } else {
        glowA.addColorStop(0, "rgba(14, 165, 233, 0.12)");
        glowA.addColorStop(0.5, "rgba(59, 130, 246, 0.06)");
        glowA.addColorStop(1, "rgba(238, 245, 255, 0)");
      }
      ctx.fillStyle = glowA;
      ctx.fillRect(0, 0, width, height);

      const glowB = ctx.createRadialGradient(
        width * 0.12,
        height * 0.85,
        0,
        width * 0.12,
        height * 0.85,
        Math.max(width, height) * 0.45
      );
      if (isDark) {
        glowB.addColorStop(0, "rgba(56, 189, 248, 0.09)");
        glowB.addColorStop(1, "rgba(3, 9, 22, 0)");
      } else {
        glowB.addColorStop(0, "rgba(37, 99, 235, 0.07)");
        glowB.addColorStop(1, "rgba(238, 245, 255, 0)");
      }
      ctx.fillStyle = glowB;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural micro-grid lines
      const gridStep = width < 640 ? 64 : 72;
      ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.04)" : "rgba(2, 132, 199, 0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += gridStep) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += gridStep) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    };

    const particleColor = (hue: Particle["hue"], alpha: number) => {
      if (isDark) {
        if (hue === "cyan") return `rgba(56, 189, 248, ${alpha})`;
        if (hue === "blue") return `rgba(59, 130, 246, ${alpha})`;
        return `rgba(224, 242, 254, ${alpha})`;
      }
      if (hue === "cyan") return `rgba(2, 132, 199, ${alpha})`;
      if (hue === "blue") return `rgba(37, 99, 235, ${alpha})`;
      return `rgba(14, 165, 233, ${alpha})`;
    };

    const drawFrame = (advance: boolean) => {
      drawBackdrop();
      const linkDist = width < 640 ? 115 : 148;
      const pointerDist = 175;

      // Update positions & gentle cursor drift
      if (advance) {
        for (const p of particles) {
          p.phase += p.speed;
          p.x += p.vx;
          p.y += p.vy;

          if (pointer.active) {
            const dx = pointer.x - p.x;
            const dy = pointer.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d > 10 && d < pointerDist) {
              const force = ((pointerDist - d) / pointerDist) * 0.012;
              p.vx += (dx / d) * force;
              p.vy += (dy / d) * force;
            }
          }

          // Cap drift velocity softly
          const spd = Math.hypot(p.vx, p.vy);
          if (spd > 0.9) {
            p.vx = (p.vx / spd) * 0.9;
            p.vy = (p.vy / spd) * 0.9;
          } else if (spd < 0.16) {
            p.vx *= 1.015;
            p.vy *= 1.015;
          }

          // Wrap edges smoothly
          const pad = 20;
          if (p.x < -pad) p.x = width + pad;
          else if (p.x > width + pad) p.x = -pad;
          if (p.y < -pad) p.y = height + pad;
          else if (p.y > height + pad) p.y = -pad;
        }
      }

      // Draw connecting constellation lines
      ctx.lineWidth = 0.85;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < linkDist * linkDist) {
            const ratio = 1 - Math.sqrt(dSq) / linkDist;
            const alpha = ratio * (isDark ? 0.24 : 0.14);
            ctx.strokeStyle = isDark
              ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
              : `rgba(2, 132, 199, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Faint pointer tether lines
        if (pointer.active) {
          const pdx = a.x - pointer.x;
          const pdy = a.y - pointer.y;
          const pd = Math.hypot(pdx, pdy);
          if (pd < pointerDist) {
            const ratio = 1 - pd / pointerDist;
            ctx.strokeStyle = isDark
              ? `rgba(125, 211, 252, ${(ratio * 0.38).toFixed(3)})`
              : `rgba(37, 99, 235, ${(ratio * 0.22).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      // Draw glowing particle nodes
      for (const p of particles) {
        const pulse = 0.72 + Math.sin(p.phase) * 0.28;
        const alpha = Math.min(1, p.baseAlpha * pulse);

        // Outer halo
        if (isDark && p.radius > 1.7) {
          const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 5.2);
          halo.addColorStop(0, particleColor(p.hue, alpha * 0.35));
          halo.addColorStop(1, "rgba(14, 165, 233, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 5.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = particleColor(p.hue, alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = () => {
      if (!document.hidden) {
        drawFrame(true);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !reducedMotion && rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    drawFrame(false);

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
}
