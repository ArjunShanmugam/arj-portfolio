"use client";

import React, { useEffect, useRef } from "react";

interface HalftoneBackgroundProps {
  containerRef: React.RefObject<HTMLElement | null>;
  active?: boolean;
  className?: string;
}

interface Dot {
  x: number;
  y: number;
  rx: number;
  ry: number;
  alpha: number;
  r: number;
  g: number;
  b: number;
}

export default function HalftoneBackground({
  containerRef,
  active = true,
  className = "z-[5]",
}: HalftoneBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef({ x: -9999, y: -9999, hover: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const glowEl = glowRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const offscreen = document.createElement("canvas");
    const offCtx = offscreen.getContext("2d", { alpha: true });
    if (!offCtx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const spacing = 15;
    const rowSpacing = spacing * 0.866;
    const glowRadius = 160;
    const glowRadiusSq = glowRadius * glowRadius;
    const grainAngle = -Math.PI / 5;
    const aspectRatio = 1.9;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let dots: Dot[] = [];
    let rafId = 0;
    let dirty = true;

    const buildGridAndCache = () => {
      const rect = container.getBoundingClientRect();
      width = container.clientWidth || rect.width || 393;
      height = container.clientHeight || rect.height || 852;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      const cw = Math.max(1, Math.floor(width * dpr));
      const ch = Math.max(1, Math.floor(height * dpr));

      canvas.width = cw;
      canvas.height = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      offscreen.width = cw;
      offscreen.height = ch;
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      offCtx.clearRect(0, 0, width, height);

      const glowCenterX = width * 0.5;
      const glowCenterY = height * 0.44;
      const maxGradDist = Math.max(width, height) * 0.68 || 1;

      const cols = Math.ceil(width / spacing) + 2;
      const rows = Math.ceil(height / rowSpacing) + 2;
      const nextDots: Dot[] = [];

      for (let r = -1; r < rows; r++) {
        const y = r * rowSpacing;
        const rowOffset = (r & 1) === 0 ? 0 : spacing * 0.5;

        for (let c = -1; c < cols; c++) {
          const x = c * spacing + rowOffset;
          const gNorm = Math.min(
            1,
            Math.hypot(x - glowCenterX, y - glowCenterY) / maxGradDist
          );
          const gradDensity = Math.pow(1 - gNorm, 1.45);

          const rx = 0.8 + gradDensity * 1.15;
          const ry = rx / aspectRatio;
          const alpha = 0.04 + gradDensity * 0.12;
          if (alpha < 0.015) continue;

          const red = (139 + gradDensity * 45) | 0;
          const green = (92 + gradDensity * 35) | 0;
          const blue = (246 + gradDensity * 6) | 0;

          nextDots.push({ x, y, rx, ry, alpha, r: red, g: green, b: blue });

          offCtx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(
            3
          )})`;
          offCtx.beginPath();
          offCtx.ellipse(x, y, rx, ry, grainAngle, 0, Math.PI * 2);
          offCtx.fill();
        }
      }

      dots = nextDots;
      dirty = true;
    };

    buildGridAndCache();
    const ro = new ResizeObserver(buildGridAndCache);
    ro.observe(container);

    const updateGlowEl = (x: number, y: number, visible: boolean) => {
      if (!glowEl) return;
      if (visible) {
        glowEl.style.transform = `translate3d(${x - glowRadius}px, ${
          y - glowRadius
        }px, 0)`;
        glowEl.style.opacity = "1";
      } else {
        glowEl.style.opacity = "0";
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((e.clientX - rect.left) / rect.width) * width;
      const y = ((e.clientY - rect.top) / rect.height) * height;
      mouseRef.current.x = x;
      mouseRef.current.y = y;
      mouseRef.current.hover = true;
      updateGlowEl(x, y, true);
      dirty = true;
    };

    const onMouseLeave = () => {
      mouseRef.current.hover = false;
      updateGlowEl(0, 0, false);
      dirty = true;
    };

    container.addEventListener("mousemove", onMouseMove, { passive: true });
    container.addEventListener("mouseleave", onMouseLeave, { passive: true });

    const renderLoop = (now: number) => {
      const { x: mx, y: my, hover } = mouseRef.current;
      const shouldAnimateHover = hover && !reducedMotion;

      if (dirty || shouldAnimateHover) {
        dirty = false;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(offscreen, 0, 0, width, height);

        if (shouldAnimateHover) {
          const time = now * 0.002;

          for (let i = 0; i < dots.length; i++) {
            const d = dots[i];
            const dx = d.x - mx;
            if (dx < -glowRadius || dx > glowRadius) continue;
            const dy = d.y - my;
            if (dy < -glowRadius || dy > glowRadius) continue;

            const distSq = dx * dx + dy * dy;
            if (distSq >= glowRadiusSq) continue;

            const dist = Math.sqrt(distSq);
            const prox = Math.pow(1 - dist / glowRadius, 1.75);
            const ripple = Math.sin(dist * 0.055 - time * 3.0);
            const ambient =
              Math.sin(d.x * 0.02 + time * 0.9) *
              Math.cos(d.y * 0.02 - time * 0.7);

            const waveScale = 1 + prox * (ripple * 0.18 + ambient * 0.06);
            const rx = (d.rx + prox * 1.55) * waveScale;
            const ry = rx / aspectRatio;

            const shift = prox * ripple * 1.6;
            const invDist = dist > 0.001 ? 1 / dist : 0;
            const px = d.x + dx * invDist * shift;
            const py = d.y + dy * invDist * shift;

            const alpha = Math.min(
              0.9,
              Math.max(0.02, d.alpha + prox * (0.54 + ripple * 0.08))
            );
            const red = (d.r + prox * (243 - d.r)) | 0;
            const green = (d.g + prox * (232 - d.g)) | 0;
            const blue = (d.b + prox * (255 - d.b)) | 0;

            ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(
              3
            )})`;
            ctx.beginPath();
            ctx.ellipse(px, py, rx, ry, grainAngle, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (active) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    if (active) {
      rafId = requestAnimationFrame(renderLoop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      container.removeEventListener("mousemove", onMouseMove);
      container.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [active, containerRef]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div
        ref={glowRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "320px",
          height: "320px",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(192,132,252,0.18) 0%, rgba(168,85,247,0.08) 45%, transparent 72%)",
          opacity: 0,
          willChange: "transform, opacity",
          transition: "opacity 180ms ease-out",
          pointerEvents: "none",
        }}
      />
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
}
