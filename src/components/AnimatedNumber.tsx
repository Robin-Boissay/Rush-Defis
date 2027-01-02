import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

const ANIMATION_DURATION_MS = 240;
const POP_DURATION_MS = 260;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function getDecimalPlaces(num: number): number {
  if (!Number.isFinite(num) || Number.isInteger(num)) return 0;
  const text = String(num);
  const dotIdx = text.indexOf('.');
  if (dotIdx === -1) return 0;
  return Math.min(2, text.length - dotIdx - 1);
}

export function AnimatedNumber({
  value,
  format,
  className,
}: {
  value: number;
  format?: (v: number) => string;
  className?: string;
}): ReactElement {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const [isPopping, setIsPopping] = useState<boolean>(false);

  const displayedRef = useRef<number>(value);
  const previousTargetRef = useRef<number>(value);

  useEffect(() => {
    const previousTarget = previousTargetRef.current;
    previousTargetRef.current = value;

    if (Object.is(previousTarget, value)) {
      displayedRef.current = value;
      setDisplayValue(value);
      return;
    }

    const from = displayedRef.current;
    const to = value;

    if (
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function'
    ) {
      displayedRef.current = to;
      setDisplayValue(to);
      setIsPopping(false);
      return;
    }

    let popTimeoutId: ReturnType<typeof setTimeout> | null = null;
    if (to > previousTarget) {
      setIsPopping(true);
      popTimeoutId = setTimeout(() => {
        setIsPopping(false);
      }, POP_DURATION_MS);
    }

    const precision = Math.max(getDecimalPlaces(from), getDecimalPlaces(to));
    const precisionFactor = 10 ** precision;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / ANIMATION_DURATION_MS));
      const eased = 1 - (1 - progress) ** 3;

      if (progress >= 1) {
        displayedRef.current = to;
        setDisplayValue(to);
        return;
      }

      const rawNext = from + (to - from) * eased;
      const next =
        precision === 0
          ? Math.round(rawNext)
          : Math.round(rawNext * precisionFactor) / precisionFactor;

      if (next !== displayedRef.current) {
        displayedRef.current = next;
        setDisplayValue(next);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (popTimeoutId !== null) {
        clearTimeout(popTimeoutId);
      }
    };
  }, [value]);

  const formatted = format ? format(displayValue) : String(displayValue);
  const combinedClassName = [
    'inline-block',
    isPopping ? 'animate-counter-pop' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return <span className={combinedClassName}>{formatted}</span>;
}
