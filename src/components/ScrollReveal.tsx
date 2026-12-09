import React, { useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'up' | 'fade' | 'scale';
  threshold?: number;
}

/**
 * Lightweight GPU-accelerated scroll reveal wrapper using IntersectionObserver.
 * Keeps layout untouched while smoothly revealing sections as the shopper scrolls.
 */
export function ScrollReveal({
  children,
  className = '',
  delayMs = 0,
  variant = 'up',
  threshold = 0.08,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return true;
    }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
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
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin: '0px 0px -32px 0px' }
    );

    observer.observe(node);

    // Safety fallback so content is never stuck hidden on unusual viewport jumps
    const safetyTimer = window.setTimeout(() => {
      setVisible(true);
    }, 1800);

    return () => {
      window.clearTimeout(safetyTimer);
      observer.disconnect();
    };
  }, [threshold, visible]);

  const hiddenTransform =
    variant === 'scale'
      ? 'opacity-0 translate-y-4 scale-[0.985]'
      : variant === 'fade'
        ? 'opacity-0'
        : 'opacity-0 translate-y-5';

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`rfh-scroll-reveal transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] ${
        visible ? 'opacity-100 translate-y-0 scale-100' : hiddenTransform
      } ${className}`}
    >
      {children}
    </div>
  );
}
