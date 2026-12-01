import React from 'react';

interface TitleScreenProps {
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  muted,
  onStart,
  onToggleMute,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(100deg, rgba(4, 6, 11, 0.86) 0%, rgba(4, 6, 11, 0.48) 42%, rgba(4, 6, 11, 0.06) 72%, rgba(4, 6, 11, 0.0) 100%)',
      }}
    >
      {/* Top row: subtle audio toggle only */}
      <div className="flex items-center justify-end pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'ശബ്ദം ഓൺ ആക്കുക' : 'ശബ്ദം മ്യൂട്ട് ചെയ്യുക'}
          className="min-h-[44px] flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#d8d3c8] bg-[#0a0f18]/80 border border-white/15 hover:border-amber-400/50 hover:text-amber-200 transition-colors cursor-pointer"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            {muted ? (
              <path d="M22 9l-6 6M16 9l6 6" />
            ) : (
              <path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
            )}
          </svg>
          <span>{muted ? 'ശബ്ദം ഓഫ്' : '3D ശബ്ദം ഓൺ'}</span>
        </button>
      </div>

      {/* Main Left-Third Title Lockup in calm negative space */}
      <main className="max-w-xl my-auto pointer-events-auto">
        {/* Bespoke inline SVG emblem: Kerala hairpin curve + stone lamp flame */}
        <div className="mb-4 sm:mb-5">
          <svg
            viewBox="0 0 320 64"
            className="w-52 sm:w-72 h-auto"
            aria-hidden="true"
          >
            {/* Winding midnight bend line */}
            <path
              d="M6 52 C 58 52, 74 18, 128 24 C 174 29, 186 50, 238 40 C 268 34, 290 24, 314 24"
              fill="none"
              stroke="#c99346"
              strokeWidth="1.6"
              strokeOpacity="0.65"
            />
            <path
              d="M6 56 C 60 56, 78 24, 130 29 C 174 33, 188 54, 240 44 C 270 38, 290 29, 314 29"
              fill="none"
              stroke="#94a8c4"
              strokeWidth="0.8"
              strokeOpacity="0.35"
              strokeDasharray="6 6"
            />
            {/* Traditional Kerala Kalvilakku (stone lamp) silhouette crest */}
            <g transform="translate(148, 4)">
              <path
                d="M12 0 C15 6 16 10 12 15 C8 10 9 6 12 0 Z"
                fill="#f0b64d"
              />
              <path
                d="M4 18 H20 L17 22 H7 Z"
                fill="#c99346"
                fillOpacity="0.85"
              />
              <rect x="10.5" y="22" width="3" height="10" fill="#a67c3e" />
              <path d="M5 32 H19 L21 36 H3 Z" fill="#8f6b36" />
            </g>
          </svg>
        </div>

        <h1
          className="font-display text-4xl sm:text-7xl font-black tracking-tight text-[#f0ebe0] hud-text-shadow leading-tight"
          style={{ textWrap: 'balance' }}
        >
          സുമതി വളവ്
        </h1>

        <p className="mt-3 text-sm sm:text-base text-[#b8c1cf] max-w-md leading-relaxed hud-text-shadow">
          അർദ്ധരാത്രിയിലെ വിജനമായ കാട്ടുറോഡ്. കേടായ ബൈക്ക്, കനത്ത കോടമഞ്ഞ്,
          ദൂരെ മുഴങ്ങുന്ന ചിലങ്കയുടെ ശബ്ദം. 950 മീറ്റർ അകലെയുള്ള തട്ടുകടയിലേക്കുള്ള
          ജീവൻമരണ യാത്ര.
        </p>

        {/* Subtle unboxed 3-ending clue strip */}
        <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#a59882]">
          <span>തട്ടുകട (950m)</span>
          <span aria-hidden="true">·</span>
          <span>ബൈക്ക് റിപ്പയർ (0m)</span>
          <span aria-hidden="true">·</span>
          <span>കാവിലെ കൽവിളക്ക് (650m)</span>
        </div>

        <div className="mt-7 sm:mt-8 flex items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="min-h-[48px] px-7 py-3.5 text-base font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_28px_rgba(226,170,73,0.28)]"
          >
            കളി തുടങ്ങുക
          </button>
        </div>
      </main>

      {/* Bottom flat, borderless control hints line (adapts cleanly for mobile vs desktop) */}
      <footer className="flex flex-wrap items-center justify-between gap-3 text-[11px] sm:text-xs text-[#9aa4b4] hud-text-shadow">
        <div className="hidden lg:flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>WASD നടക്കാൻ</span>
          <span aria-hidden="true">·</span>
          <span>Shift ഓടാൻ</span>
          <span aria-hidden="true">·</span>
          <span>C കുനിയാൻ</span>
          <span aria-hidden="true">·</span>
          <span>F ടോർച്ച്</span>
          <span aria-hidden="true">·</span>
          <span>E എടുക്കാൻ / ഒളിക്കാൻ</span>
          <span aria-hidden="true">·</span>
          <span>മൗസ് ചുറ്റും നോക്കാൻ</span>
        </div>
        <div className="flex lg:hidden flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>ജോയ്സ്റ്റിക് നടക്കാൻ</span>
          <span aria-hidden="true">·</span>
          <span>സ്ക്രീൻ സ്വൈപ്പ് 360° കാഴ്ച</span>
          <span aria-hidden="true">·</span>
          <span>ടച്ച് ബട്ടണുകൾ</span>
        </div>
        <div className="hidden sm:block text-[#cfd6e0] font-mono-num">
          Enter / Space — ആരംഭിക്കുക
        </div>
      </footer>
    </div>
  );
};
