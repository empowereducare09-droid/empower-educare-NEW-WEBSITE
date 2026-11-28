import { useEffect, useRef, useState, type ReactNode } from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface RevealSectionProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly delayMs?: number;
}

/**
 * Progressive GPU-accelerated fade-slide-up reveal.
 * Never traps content at opacity 0 when IntersectionObserver is unavailable
 * or when prefers-reduced-motion is enabled.
 */
export function RevealSection({
  children,
  className = '',
  delayMs = 0,
}: RevealSectionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (prefersReducedMotion()) return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return false;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(node);

    // Safety net so off-screen or dynamic containers never stay hidden.
    const fallbackTimer = window.setTimeout(() => setVisible(true), 900);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, [visible]);

  return (
    <div
      ref={ref}
      style={
        delayMs > 0
          ? { transitionDelay: `${delayMs}ms` }
          : undefined
      }
      className={`transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export interface AnimatedCounterProps {
  readonly target: number;
  readonly decimals?: number;
  readonly prefix?: string;
  readonly suffix?: string;
  readonly durationMs?: number;
  readonly formatLocale?: boolean;
}

/**
 * Smooth numeric counter for institutional stats.
 * Renders the target value immediately when prefers-reduced-motion is active.
 */
export function AnimatedCounter({
  target,
  decimals = 0,
  prefix = '',
  suffix = '',
  durationMs = 950,
  formatLocale = true,
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? target : 0
  );
  const spanRef = useRef<HTMLSpanElement>(null);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion() || typeof requestAnimationFrame === 'undefined') {
      setDisplayValue(target);
      return;
    }

    const startAnimation = () => {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const startTime = performance.now();

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = target * eased;
        setDisplayValue(current);
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          setDisplayValue(target);
        }
      };

      requestAnimationFrame(tick);
    };

    const node = spanRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      startAnimation();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          startAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [target, durationMs]);

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : formatLocale
        ? Math.round(displayValue).toLocaleString('en-IN')
        : String(Math.round(displayValue));

  return (
    <span ref={spanRef} className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
