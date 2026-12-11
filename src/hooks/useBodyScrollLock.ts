import { useEffect, useId } from 'react';
import { createScrollLockController } from '../utils/scrollLock';

let savedStyles: {
  htmlOverflow: string;
  bodyOverflow: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  htmlScrollBehavior: string;
} | null = null;

const browserScrollLock = createScrollLockController({
  getScrollY: () => {
    if (typeof window === 'undefined') return 0;
    return window.scrollY || document.documentElement.scrollTop || 0;
  },
  applyLock: (scrollY: number) => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    savedStyles = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlScrollBehavior: html.style.scrollBehavior,
    };

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.dataset.scrollLocked = 'true';
  },
  releaseLock: (scrollY: number) => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const restore = savedStyles;
    savedStyles = null;

    html.style.overflow = restore?.htmlOverflow ?? '';
    body.style.overflow = restore?.bodyOverflow ?? '';
    body.style.position = restore?.bodyPosition ?? '';
    body.style.top = restore?.bodyTop ?? '';
    body.style.left = restore?.bodyLeft ?? '';
    body.style.right = restore?.bodyRight ?? '';
    body.style.width = restore?.bodyWidth ?? '';
    delete body.dataset.scrollLocked;

    // Temporarily disable smooth scrolling so scroll restoration is instant and jitter-free
    html.style.scrollBehavior = 'auto';
    window.scrollTo(0, scrollY);
    window.requestAnimationFrame(() => {
      html.style.scrollBehavior = restore?.htmlScrollBehavior ?? '';
    });
  },
});

/**
 * Locks scrolling on the background document whenever an overlay, drawer,
 * menu, or modal is open so only the active open surface scrolls.
 */
export function useBodyScrollLock(locked: boolean): void {
  const token = useId();

  useEffect(() => {
    if (!locked) return;
    browserScrollLock.acquire(token);
    return () => {
      browserScrollLock.release(token);
    };
  }, [locked, token]);
}
