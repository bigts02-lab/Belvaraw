import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  matchesDeleteChallengeWord,
  pickDeleteChallengeWord,
  type DeleteChallengeWord,
} from '../utils/dailyEmailComposer';

export interface TwoStepDeleteModalProps {
  open: boolean;
  itemLabel: string;
  stepOneHeadline: string;
  stepOneDescription: string;
  confirmButtonLabel?: string;
  busyButtonLabel?: string;
  onCancel: () => void;
  onConfirmDelete: () => Promise<void> | void;
}

/**
 * Unified Two-Step Deletion Confirmation Modal.
 * Step 1: "Are You Sure?" confirmation.
 * Step 2: Randomly switches between typing "confirm" or "delete" before unlocking permanent deletion.
 */
export function TwoStepDeleteModal({
  open,
  itemLabel,
  stepOneHeadline,
  stepOneDescription,
  confirmButtonLabel = 'Permanently Delete',
  busyButtonLabel = 'Deleting...',
  onCancel,
  onConfirmDelete,
}: TwoStepDeleteModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [challengeWord, setChallengeWord] = useState<DeleteChallengeWord>('confirm');
  const [typedChallenge, setTypedChallenge] = useState('');
  const [busy, setBusy] = useState(false);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setStep(1);
      setTypedChallenge('');
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const proceedToStepTwo = () => {
    setChallengeWord(pickDeleteChallengeWord());
    setTypedChallenge('');
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !matchesDeleteChallengeWord(typedChallenge, challengeWord)) return;
    setBusy(true);
    try {
      await onConfirmDelete();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Delete confirmation for ${itemLabel}`}
    >
      <div
        className="fixed inset-0 bg-black/60"
        onClick={() => {
          if (!busy) onCancel();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-red-200 rounded-lg shadow-2xl overflow-hidden text-left">
        <div className="px-6 py-4 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-800">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 className="font-display text-base font-bold">
              {step === 1 ? 'Step 1 of 2: Are You Sure?' : 'Step 2 of 2: Final Verification'}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close delete confirmation"
            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-red-900 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 1 ? (
          <div className="p-6 space-y-5">
            <p className="text-sm text-[#0A0A0A] font-semibold leading-relaxed">
              {stepOneHeadline}
            </p>
            <p className="text-sm text-[#475569] leading-relaxed">{stepOneDescription}</p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="h-10 px-4 rounded-md border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:border-[#0A0A0A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={proceedToStepTwo}
                className="h-10 px-5 rounded-md bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer"
              >
                Yes, I’m Sure — Continue
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            <p className="text-sm text-[#0A0A0A] leading-relaxed">
              Are you sure? To permanently delete <strong>{itemLabel}</strong>, type the exact word{' '}
              <span
                data-testid="delete-challenge-word"
                className="inline-block px-2 py-0.5 mx-0.5 bg-red-50 border border-red-300 font-mono font-bold text-red-700"
              >
                {challengeWord}
              </span>{' '}
              below.
            </p>

            <div>
              <label
                htmlFor="two-step-delete-challenge-input"
                className="block text-xs font-semibold text-[#334155] mb-1.5"
              >
                Type “{challengeWord}” to confirm deletion
              </label>
              <input
                id="two-step-delete-challenge-input"
                type="text"
                autoFocus
                autoComplete="off"
                value={typedChallenge}
                onChange={(e) => setTypedChallenge(e.target.value)}
                placeholder={`Type ${challengeWord} here`}
                className="w-full h-11 px-3.5 rounded-md border border-[#CBD5E1] font-mono text-sm text-[#0A0A0A] focus:outline-none focus:border-red-600"
              />
              {typedChallenge.trim().length > 0 &&
                !matchesDeleteChallengeWord(typedChallenge, challengeWord) && (
                  <p className="text-xs text-red-600 mt-1.5">
                    Please type the exact word “{challengeWord}” to unlock deletion.
                  </p>
                )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="h-10 px-4 rounded-md border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:border-[#0A0A0A] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !matchesDeleteChallengeWord(typedChallenge, challengeWord)}
                className="h-10 px-5 rounded-md bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:bg-red-300 disabled:cursor-not-allowed cursor-pointer"
              >
                {busy ? busyButtonLabel : confirmButtonLabel}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
