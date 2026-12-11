export interface ScrollLockAdapter {
  getScrollY: () => number;
  applyLock: (scrollY: number) => void;
  releaseLock: (scrollY: number) => void;
}

export interface ScrollLockController {
  acquire: (token: string) => void;
  release: (token: string) => void;
  isLocked: () => boolean;
  activeCount: () => number;
  getSavedScrollY: () => number;
}

/**
 * Reference-counted scroll lock manager so stacked overlays (e.g., bag drawer
 * + delete confirmation modal) lock background scrolling cleanly without
 * losing the user's scroll position or unlocking prematurely.
 */
export function createScrollLockController(adapter: ScrollLockAdapter): ScrollLockController {
  const activeTokens = new Set<string>();
  let savedScrollY = 0;

  return {
    acquire(token: string) {
      if (activeTokens.has(token)) return;
      const wasUnlocked = activeTokens.size === 0;
      activeTokens.add(token);
      if (wasUnlocked) {
        savedScrollY = Math.max(0, Math.round(adapter.getScrollY()));
        adapter.applyLock(savedScrollY);
      }
    },
    release(token: string) {
      if (!activeTokens.has(token)) return;
      activeTokens.delete(token);
      if (activeTokens.size === 0) {
        adapter.releaseLock(savedScrollY);
      }
    },
    isLocked() {
      return activeTokens.size > 0;
    },
    activeCount() {
      return activeTokens.size;
    },
    getSavedScrollY() {
      return savedScrollY;
    },
  };
}
