'use client';

import { useCallback, useEffect, useRef } from 'react';

interface CinemaTiltOptions {
  /** 最大倾角（度），默认 7.5° 保持 Apple TV+ 克制高级感 */
  maxTilt?: number;
  /** 悬停微放大比例，默认 1.035 */
  scale?: number;
  /** 悬停上浮像素（负值向上），默认 -6 */
  liftY?: number;
}

/**
 * 零 React 重渲染的 120Hz Apple TV+ 3D 物理倾角 & 镜面扫光追踪 Hook
 * 通过 rAF 直接写入 CSS 变量（--rx / --ry / --gx / --gy / --glare-op / --sc / --ty）
 */
export function useCinemaTilt<T extends HTMLElement = HTMLDivElement>(
  options: CinemaTiltOptions = {}
) {
  const { maxTilt = 7.5, scale = 1.035, liftY = -6 } = options;
  const ref = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const enabledRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia(
      '(hover: hover) and (pointer: fine)'
    ).matches;
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    enabledRef.current = finePointer && !reducedMotion;

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const onMouseEnter = useCallback(() => {
    if (!enabledRef.current || !ref.current) return;
    const el = ref.current;
    el.dataset.tilting = 'true';
    el.style.setProperty('--sc', String(scale));
    el.style.setProperty('--ty', `${liftY}px`);
    el.style.setProperty('--glare-op', '1');
  }, [scale, liftY]);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<T>) => {
      if (!enabledRef.current || !ref.current) return;
      const clientX = e.clientX;
      const clientY = e.clientY;

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));

        // 鼠标在右上方时，卡片顺光向右上方微抬（符合真实物理透视）
        const rotateY = (px - 0.5) * 2 * maxTilt;
        const rotateX = (0.5 - py) * 2 * maxTilt;

        el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
        el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
        el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      });
    },
    [maxTilt]
  );

  const onMouseLeave = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = ref.current;
    if (!el) return;
    delete el.dataset.tilting;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--sc', '1');
    el.style.setProperty('--ty', '0px');
    el.style.setProperty('--glare-op', '0');
  }, []);

  return {
    ref,
    onMouseEnter,
    onMouseMove,
    onMouseLeave,
  };
}
