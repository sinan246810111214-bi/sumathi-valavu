import React from 'react';
import type { ClueLore } from '../game/types';

interface ClueModalProps {
  clue: ClueLore;
  onClose: () => void;
}

export const ClueModal: React.FC<ClueModalProps> = ({ clue, onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="clue-title"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-black/75 pointer-events-auto"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#12100d] border border-amber-500/35 p-5 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between text-xs text-amber-300/80 mb-2">
          <span>{clue.subtitle}</span>
          <span className="font-mono-num text-[#9e9483]">{clue.dateLabel}</span>
        </div>

        <h2
          id="clue-title"
          className="font-display text-2xl sm:text-3xl font-bold text-[#f2eadb] mb-4"
        >
          {clue.title}
        </h2>

        <p className="text-sm sm:text-base leading-relaxed text-[#d7cfc0] mb-7">
          {clue.body}
        </p>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="px-5 py-2.5 text-sm font-semibold text-[#0c0d10] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
          >
            അടയ്ക്കുക [E]
          </button>
        </div>
      </div>
    </div>
  );
};
