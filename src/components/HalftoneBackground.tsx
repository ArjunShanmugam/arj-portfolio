"use client";

import React, { useEffect, useRef } from "react";

interface HalftoneBackgroundProps {
  containerRef: React.RefObject<HTMLElement | null>;
  active?: boolean;
  className?: string;
}

export default function HalftoneBackground({
  containerRef,
  active = true,
  className = "z-[5]",
}: HalftoneBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;

    // Target and smoothed cursor state (in container CSS pixels)
    let targetX = -9999;
    let targetY = -9999;
    let curX = -9999;
    let curY = -9999;
    let targetHover = 0;
    let curHover = 0;
    let parallaxX = 0;
    let parallaxY = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = container.clientWidth || rect.width || 393;
      height = container.clientHeight || rect.height || 852;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((e.clientX - rect.left) / rect.width) * width;
      targetY = ((e.clientY - rect.top) / rect.height) * height;
      if (curX < -1000) {
        curX = targetX;
        curY = targetY;
      }
      targetHover = 1;
    };

    const onMouseLeave = () => {
      targetHover = 0;
    };

    container.addEventListener("mousemove", onMouseMove, { passive: true });
    container.addEventListener("mouseleave", onMouseLeave, { passive: true });

    const spacing = 11.5;
    const rowSpacing = spacing * 0.866;
    const glowRadius = 180;
    const grainAngle = -Math.PI / 5; // -36deg diagonal grain-of-rice tilt
    const aspectRatio = 1.9;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const t = (now - startTime) * 0.001;

      // Smoothly lerp cursor & hover state
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      curHover += (targetHover - curHover) * 0.08;

      const normX = width > 0 ? curX / width - 0.5 : 0;
      const normY = height > 0 ? curY / height - 0.5 : 0;
      const targetPX = curHover > 0.01 ? -normX * 12 * curHover : 0;
      const targetPY = curHover > 0.01 ? -normY * 12 * curHover : 0;
      parallaxX += (targetPX - parallaxX) * 0.08;
      parallaxY += (targetPY - parallaxY) * 0.08;

      ctx.clearRect(0, 0, width, height);

      // Soft purple ambient glow underneath cursor
      if (curHover > 0.02 && curX > -1000) {
        const grad = ctx.createRadialGradient(
          curX,
          curY,
          0,
          curX,
          curY,
          glowRadius
        );
        grad.addColorStop(0, `rgba(192, 132, 252, ${0.16 * curHover})`);
        grad.addColorStop(0.5, `rgba(168, 85, 247, ${0.07 * curHover})`);
        grad.addColorStop(1, "rgba(168, 85, 247, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(
          curX - glowRadius,
          curY - glowRadius,
          glowRadius * 2,
          glowRadius * 2
        );
      }

      const glowCenterX = width * 0.5;
      const glowCenterY = height * 0.44;
      const maxGradDist = Math.max(width, height) * 0.68 || 1;

      const cols = Math.ceil(width / spacing) + 4;
      const rows = Math.ceil(height / rowSpacing) + 4;

      for (let r = -2; r < rows; r++) {
        const yBase = r * rowSpacing + parallaxY;
        const rowOffset = (r & 1) === 0 ? 0 : spacing * 0.5;

        for (let c = -2; c < cols; c++) {
          const xBase = c * spacing + rowOffset + parallaxX;

          // Multi-stop radial gradient falloff (fuller near purple glow, specks/black at edges)
          const gx = xBase - glowCenterX;
          const gy = yBase - glowCenterY;
          const gNorm = Math.min(1, Math.hypot(gx, gy) / maxGradDist);
          const gradDensity = Math.pow(1 - gNorm, 1.45);

          // Slow ambient breathing wave
          const wave = reducedMotion
            ? 0.5
            : 0.5 +
              0.5 *
                Math.sin(xBase * 0.018 + t * 0.75) *
                Math.cos(yBase * 0.018 - t * 0.55);

          // Base grain-of-rice dimensions: rx ~ 1.4-2.3px near center, tapering to specks
          let rx = (0.75 + gradDensity * 1.15) * (0.85 + wave * 0.3);
          let alpha = (0.04 + gradDensity * 0.11) * (0.75 + wave * 0.35);

          // Violet / indigo base tint
          let red = 139 + gradDensity * 45 + wave * 12;
          let green = 92 + gradDensity * 35 + wave * 10;
          let blue = 246 + gradDensity * 6;

          if (curHover > 0.01 && curX > -1000) {
            const dx = xBase - curX;
            const dy = yBase - curY;
            const distSq = dx * dx + dy * dy;
            if (distSq < glowRadius * glowRadius) {
              const dist = Math.sqrt(distSq);
              const prox = Math.pow(1 - dist / glowRadius, 1.85) * curHover;
              rx += prox * 1.65;
              alpha += prox * 0.52;
              red += prox * (243 - red);
              green += prox * (232 - green);
              blue += prox * (255 - blue);
            }
          }

          if (alpha < 0.015) continue;

          const ry = rx / aspectRatio;
          ctx.fillStyle = `rgba(${red | 0}, ${green | 0}, ${blue | 0}, ${Math.min(
            0.85,
            alpha
          ).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(xBase, yBase, rx, ry, grainAngle, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (active && !reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    if (active) {
      rafId = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      container.removeEventListener("mousemove", onMouseMove);
      container.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [active, containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
