"use client";

import React, { useEffect, useRef } from "react";

interface HalftoneBackgroundProps {
  containerRef: React.RefObject<HTMLElement | null>;
  active?: boolean;
}

export default function HalftoneBackground({
  containerRef,
  active = true,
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
      // Measure unscaled layout size when possible so CSS transforms don't blur canvas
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
      // Map viewport pointer coords to container's unscaled local coordinates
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

    const spacing = 18;
    const rowSpacing = spacing * 0.866;
    const glowRadius = 180;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const t = (now - startTime) * 0.001;

      // Smoothly lerp cursor & hover state
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      curHover += (targetHover - curHover) * 0.08;

      const normX = width > 0 ? curX / width - 0.5 : 0;
      const normY = height > 0 ? curY / height - 0.5 : 0;
      const targetPX = curHover > 0.01 ? -normX * 14 * curHover : 0;
      const targetPY = curHover > 0.01 ? -normY * 14 * curHover : 0;
      parallaxX += (targetPX - parallaxX) * 0.08;
      parallaxY += (targetPY - parallaxY) * 0.08;

      ctx.clearRect(0, 0, width, height);

      // Soft purple radial glow underneath cursor
      if (curHover > 0.02 && curX > -1000) {
        const grad = ctx.createRadialGradient(
          curX,
          curY,
          0,
          curX,
          curY,
          glowRadius
        );
        grad.addColorStop(0, `rgba(192, 132, 252, ${0.22 * curHover})`);
        grad.addColorStop(0.5, `rgba(168, 85, 247, ${0.09 * curHover})`);
        grad.addColorStop(1, "rgba(168, 85, 247, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(
          curX - glowRadius,
          curY - glowRadius,
          glowRadius * 2,
          glowRadius * 2
        );
      }

      const cols = Math.ceil(width / spacing) + 4;
      const rows = Math.ceil(height / rowSpacing) + 4;

      for (let r = -2; r < rows; r++) {
        const yBase = r * rowSpacing + parallaxY;
        const rowOffset = (r & 1) === 0 ? 0 : spacing * 0.5;

        for (let c = -2; c < cols; c++) {
          const xBase = c * spacing + rowOffset + parallaxX;

          // Subtle ambient breathing wave
          const wave = reducedMotion
            ? 0.5
            : 0.5 +
              0.5 *
                Math.sin(xBase * 0.016 + t * 0.9) *
                Math.cos(yBase * 0.016 - t * 0.65);

          let radius = 1.05 + wave * 1.1;
          let alpha = 0.12 + wave * 0.1;

          // Color channels: #a855f7 (168, 85, 247) -> #c084fc (192, 132, 252) -> lavender-white (245, 235, 255)
          let red = 168 + wave * 24;
          let green = 85 + wave * 47;
          let blue = 247 + wave * 5;

          if (curHover > 0.01 && curX > -1000) {
            const dx = xBase - curX;
            const dy = yBase - curY;
            const distSq = dx * dx + dy * dy;
            if (distSq < glowRadius * glowRadius) {
              const dist = Math.sqrt(distSq);
              const prox = Math.pow(1 - dist / glowRadius, 1.8) * curHover;
              radius += prox * 2.8;
              alpha += prox * 0.68;
              red += prox * (245 - red);
              green += prox * (235 - green);
              blue += prox * (255 - blue);
            }
          }

          ctx.fillStyle = `rgba(${red | 0}, ${green | 0}, ${blue | 0}, ${Math.min(
            0.92,
            alpha
          ).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(xBase, yBase, radius, 0, Math.PI * 2);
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
      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
    />
  );
}
