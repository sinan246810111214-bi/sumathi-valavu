import React from 'react';
import { BookOpen, Maximize2, Minimize2, Play, Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  muted: boolean;
  isFullscreen: boolean;
  isLandscapeCompact: boolean;
  onStart: () => void;
  onOpenGuide: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  muted,
  isFullscreen,
  isLandscapeCompact,
  onStart,
  onOpenGuide,
  onToggleMute,
  onToggleFullscreen,
}) => {
  return (
    <div
      className={`fixed inset-0 z-20 flex flex-col justify-between pointer-events-none ${
        isLandscapeCompact ? 'px-5 py-3' : 'p-5 sm:p-12'
      }`}
      style={{
        paddingLeft: isLandscapeCompact
          ? 'max(1.25rem, env(safe-area-inset-left, 0px))'
          : undefined,
        paddingRight: isLandscapeCompact
          ? 'max(1.25rem, env(safe-area-inset-right, 0px))'
          : undefined,
        background:
          'linear-gradient(100deg, rgba(4, 6, 11, 0.86) 0%, rgba(4, 6, 11, 0.48) 42%, rgba(4, 6, 11, 0.06) 72%, rgba(4, 6, 11, 0.0) 100%)',
      }}
    >
      {/* Top row: compact icon-only Fullscreen + Audio Mute buttons */}
      <div className="flex items-center justify-end gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleFullscreen();
          }}
          aria-label={isFullscreen ? 'ഫുൾസ്ക്രീൻ പുറത്തുകടക്കുക' : 'ഫുൾസ്ക്രീൻ ലാൻഡ്സ്കേപ്പ്'}
          title="ഫുൾസ്ക്രീൻ"
          className="w-11 h-11 rounded-lg flex items-center justify-center text-[#d8d3c8] bg-[#0a0f18]/80 border border-white/15 hover:border-amber-400/50 hover:text-amber-200 transition-colors cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" strokeWidth={2} />
          ) : (
            <Maximize2 className="w-4 h-4" strokeWidth={2} />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'ശബ്ദം ഓൺ ആക്കുക' : 'ശബ്ദം മ്യൂട്ട് ചെയ്യുക'}
          title={muted ? 'ശബ്ദം ഓൺ' : 'ശബ്ദം മ്യൂട്ട്'}
          className="w-11 h-11 rounded-lg flex items-center justify-center text-[#d8d3c8] bg-[#0a0f18]/80 border border-white/15 hover:border-amber-400/50 hover:text-amber-200 transition-colors cursor-pointer"
        >
          {muted ? (
            <VolumeX className="w-4 h-4" strokeWidth={2} />
          ) : (
            <Volume2 className="w-4 h-4" strokeWidth={2} />
          )}
        </button>
      </div>

      {/* Main Left-Third Title Lockup in calm negative space */}
      <main className="max-w-xl my-auto pointer-events-auto">
        {/* Bespoke inline SVG emblem: Kerala hairpin curve + stone lamp flame */}
        <div className={isLandscapeCompact ? 'mb-1.5' : 'mb-4 sm:mb-5'}>
          <svg
            viewBox="0 0 320 64"
            className={isLandscapeCompact ? 'w-36 h-auto' : 'w-48 sm:w-72 h-auto'}
            aria-hidden="true"
          >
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
          className={`font-display font-black tracking-tight text-[#f0ebe0] hud-text-shadow leading-tight ${
            isLandscapeCompact ? 'text-3xl' : 'text-4xl sm:text-7xl'
          }`}
          style={{ textWrap: 'balance' }}
        >
          സുമതി വളവ്
        </h1>

        <p
          className={`text-[#b8c1cf] max-w-md leading-relaxed hud-text-shadow ${
            isLandscapeCompact ? 'mt-1.5 text-xs line-clamp-2' : 'mt-3 text-sm sm:text-base'
          }`}
        >
          അർദ്ധരാത്രിയിലെ വിജനമായ കാട്ടുറോഡ്. കേടായ ബൈക്ക്, കനത്ത കോടമഞ്ഞ്,
          ദൂരെ മുഴങ്ങുന്ന ചിലങ്കയുടെ ശബ്ദം. 950 മീറ്റർ അകലെയുള്ള തട്ടുകടയിലേക്കുള്ള
          ജീവൻമരണ യാത്ര.
        </p>

        {/* Subtle unboxed 3-ending clue strip */}
        {!isLandscapeCompact && (
          <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#a59882]">
            <span>തട്ടുകട (950m)</span>
            <span aria-hidden="true">·</span>
            <span>ബൈക്ക് റിപ്പയർ (0m)</span>
            <span aria-hidden="true">·</span>
            <span>കാവിലെ കൽവിളക്ക് (650m)</span>
          </div>
        )}

        <div className={`flex flex-wrap items-center gap-3 ${isLandscapeCompact ? 'mt-4' : 'mt-7 sm:mt-8'}`}>
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            aria-label="കളി തുടങ്ങുക"
            className={`rounded-lg flex items-center gap-2.5 font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_28px_rgba(226,170,73,0.28)] ${
              isLandscapeCompact ? 'min-h-[44px] px-5 py-2.5 text-sm' : 'min-h-[48px] px-7 py-3.5 text-base'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>തുടങ്ങുക</span>
          </button>

          <button
            type="button"
            data-testid="open-guide-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGuide();
            }}
            aria-label="കളി ഗൈഡ് തുറക്കുക"
            className={`rounded-lg flex items-center gap-2 font-medium text-[#e8e2d5] bg-[#0b111c]/82 border border-white/20 hover:border-amber-400/60 hover:text-amber-200 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              isLandscapeCompact ? 'min-h-[44px] px-4 py-2.5 text-xs' : 'min-h-[48px] px-5 py-3.5 text-sm'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-300" strokeWidth={2} />
            <span>കളി ഗൈഡ്</span>
          </button>
        </div>
      </main>

      {/* Bottom flat, borderless control hints line */}
      <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#9aa4b4] hud-text-shadow">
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
        </div>
        <div className="flex lg:hidden items-center gap-x-2">
          <span>ജോയ്സ്റ്റിക് · സ്വൈപ്പ് 360° · ലാൻഡ്സ്കേപ്പ്</span>
        </div>
        <div className="hidden lg:block text-[#cfd6e0] font-mono-num">
          Enter / Space
        </div>
      </footer>
    </div>
  );
};
