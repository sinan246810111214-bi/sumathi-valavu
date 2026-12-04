import React from 'react';
import { X } from 'lucide-react';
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
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/75 pointer-events-auto"
    >
      <div className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#12100d] border border-amber-500/35 p-5 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onClose();
          }}
          aria-label="അടയ്ക്കുക [E]"
          title="അടയ്ക്കുക [E]"
          className="absolute top-3 right-3 w-11 h-11 rounded-lg flex items-center justify-center text-[#0c0d10] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" strokeWidth={2.4} />
        </button>

        <div className="flex items-center gap-3 text-xs text-amber-300/80 mb-2 pr-12">
          <span>{clue.subtitle}</span>
          <span className="font-mono-num text-[#9e9483]">{clue.dateLabel}</span>
        </div>

        <h2
          id="clue-title"
          className="font-display text-xl sm:text-3xl font-bold text-[#f2eadb] mb-3 pr-10"
        >
          {clue.title}
        </h2>

        <p className="text-xs sm:text-base leading-relaxed text-[#d7cfc0]">
          {clue.body}
        </p>
      </div>
    </div>
  );
};
