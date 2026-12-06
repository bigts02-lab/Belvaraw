import React from 'react';
import { useStore } from '../context/StoreContext';

/**
 * Sleek real-time top progress bar that animates whenever live Firestore sync,
 * checkout processing, address persistence, or email notifications are active.
 */
export function RealtimeLoadingBar() {
  const { isRealtimeLoading, realtimeLoadingLabel } = useStore();

  if (!isRealtimeLoading) return null;

  return (
    <div
      role="progressbar"
      aria-label={realtimeLoadingLabel || 'Updating store in real time'}
      aria-busy="true"
      className="fixed top-0 left-0 right-0 z-[70] h-[3px] bg-[#E5E5E5]/80 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/2 bg-[#111111] animate-rfh-loading-sweep" />
    </div>
  );
}
