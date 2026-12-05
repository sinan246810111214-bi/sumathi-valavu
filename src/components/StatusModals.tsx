import React from 'react';
import { Bike, BookOpen, Gauge, Home, Play, RotateCcw } from 'lucide-react';
import { ENDING_NARRATIVES } from '../game/rules';
import { TOTAL_ROAD_METERS } from '../game/roadCurve';
import type {
  DeathReason,
  EndingType,
  GraphicsQuality,
  RunStats,
} from '../game/types';

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

interface PauseModalProps {
  graphicsQuality: GraphicsQuality;
  onToggleGraphicsQuality: () => void;
  onResume: () => void;
  onOpenGuide: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  graphicsQuality,
  onToggleGraphicsQuality,
  onResume,
  onOpenGuide,
  onRestart,
  onTitle,
}) => {
  const isHigh = graphicsQuality === 'high';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-heading"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75 pointer-events-auto"
    >
      <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto bg-[#0b0f17] border border-white/15 p-5 sm:p-7 text-center">
        <h2
          id="pause-heading"
          className="font-display text-2xl sm:text-3xl font-bold text-[#f0ebe0]"
        >
          കളി നിർത്തിവച്ചു
        </h2>
        <p className="mt-1.5 text-xs text-[#9ca7b8]">
          സുമതി വളവ് · അർദ്ധരാത്രി
        </p>

        {/* Lightweight Low / High Graphics Quality Toggle for Mobile Performance */}
        <button
          type="button"
          data-testid="pause-graphics-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleGraphicsQuality();
          }}
          className="mt-5 w-full min-h-[44px] px-3.5 py-2 rounded-lg flex items-center justify-between gap-2 bg-[#121824] border border-white/15 hover:border-amber-400/55 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs text-[#dce2eb]">
            <Gauge className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={2} />
            <span>ഗ്രാഫിക്സ് (Graphics)</span>
          </span>
          <span
            className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded ${
              isHigh
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
            }`}
          >
            {isHigh ? 'HIGH' : 'LOW (FPS+)'}
          </span>
        </button>

        <div className="mt-4 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            aria-label="കളി തുടരുക"
            className="flex-1 min-h-[48px] px-4 rounded-lg flex items-center justify-center gap-2 text-sm font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>തുടരുക</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGuide();
            }}
            aria-label="കളി ഗൈഡ്"
            title="കളി ഗൈഡ്"
            className="w-12 h-12 rounded-lg flex items-center justify-center text-amber-200 bg-[#141b26] border border-amber-400/35 hover:border-amber-400/70 transition-colors cursor-pointer shrink-0"
          >
            <BookOpen className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="വീണ്ടും തുടങ്ങുക"
            title="വീണ്ടും തുടങ്ങുക"
            className="w-12 h-12 rounded-lg flex items-center justify-center text-[#e4dfd4] bg-[#141b26] border border-white/15 hover:border-amber-400/50 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            aria-label="പ്രധാന സ്ക്രീൻ"
            title="പ്രധാന സ്ക്രീൻ"
            className="w-12 h-12 rounded-lg flex items-center justify-center text-[#a8b3c4] bg-[#141b26] border border-white/15 hover:text-white hover:border-white/35 transition-colors cursor-pointer shrink-0"
          >
            <Home className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  stats: RunStats;
  onRetry: () => void;
  onRetryBike?: () => void;
  onOpenGuide: () => void;
  onTitle: () => void;
}

const DEATH_COPY: Record<DeathReason, { title: string; desc: string }> = {
  sumathi: {
    title: 'സുമതി നിന്നെ പിടികൂടി',
    desc: 'ടോർച്ച് വെളിച്ചം കണ്ട അവൾ കോടമഞ്ഞിൽ നിന്ന് പാഞ്ഞടുത്തു. അപകടം അടുക്കുമ്പോൾ ടോർച്ച് ഓഫ് ചെയ്ത് ഒളിക്കൂ.',
  },
  darkness: {
    title: 'ഇരുട്ട് നിന്നെ വിഴുങ്ങി',
    desc: 'ബാറ്ററി തീർന്ന് കനത്ത ഇരുട്ടിൽ ഭയം നിയന്ത്രണം വിട്ടു. 200m വെയിറ്റിംഗ് ഷെഡിൽ നിന്ന് എക്സ്ട്രാ ബാറ്ററി ശേഖരിക്കൂ.',
  },
  illusion: {
    title: 'വ്യാജ വെളിച്ചത്തിന്റെ കെണി',
    desc: '500m-നും 800m-നും ഇടയിൽ കണ്ട ആ വെളിച്ചം സുമതിയുടെ കെണിയായിരുന്നു. റോഡിൽ നിന്ന് മാറി പോകരുത്.',
  },
  bike_crash: {
    title: 'സുമതി ബൈക്ക് തടഞ്ഞുനിർത്തി',
    desc: 'ഇരുണ്ട റോഡിൽ ബൈക്കിന്റെ ബാലൻസ് നഷ്ടപ്പെട്ടു. ഇടത്തോട്ടും വലത്തോട്ടും വെട്ടിച്ചു മുന്നോട്ട് പായൂ.',
  },
  bat_crash: {
    title: 'വവ്വാൽ ഇടിച്ച് ബൈക്ക് മറിഞ്ഞു',
    desc: 'മരക്കൊമ്പുകളിൽ നിന്ന് പറന്നിറങ്ങിയ വവ്വാൽ ബൈക്കിൽ വന്നിടിച്ചു. ശബ്ദം കേൾക്കുമ്പോൾ തന്നെ വെട്ടിച്ചു പോകൂ!',
  },
  open_shot_lunge: {
    title: 'തുറസ്സായി വെടിവെച്ചു — സുമതി ഒഴിഞ്ഞുമാറി!',
    desc: 'സുമതിക്ക് മുന്നിൽ തുറസ്സായി നിന്ന് വെടിവെച്ചാൽ അവൾ മിന്നൽ വേഗത്തിൽ ഒഴിഞ്ഞുമാറി ആക്രമിക്കും. ഒളിയിടത്തിൽ കുനിഞ്ഞിരുന്ന് തലയ്ക്ക് ലക്ഷ്യം വെച്ച് വെടിവെക്കൂ! (Hide & aim for the head)',
  },
};

export const GameOverModal: React.FC<GameOverModalProps> = ({
  stats,
  onRetry,
  onRetryBike,
  onOpenGuide,
  onTitle,
}) => {
  const reason: DeathReason = stats.deathReason || 'sumathi';
  const copy = DEATH_COPY[reason];
  const canRetryBike = Boolean(stats.wasRidingBike && onRetryBike);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-heading"
      data-death-reason={reason}
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/82 pointer-events-auto"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-[#110a0c] border border-red-500/35 p-5 sm:p-7">
        <div className="text-[11px] text-red-400 mb-1">
          ഗെയിം ഓവർ · അർദ്ധരാത്രിയിലെ അന്ത്യം
        </div>
        <h2
          id="gameover-heading"
          className="font-display text-2xl sm:text-4xl font-bold text-[#f5ecea]"
        >
          {copy.title}
        </h2>
        <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#cbbab8]">
          {copy.desc}
        </p>

        {/* Progress-toward-goal stats */}
        <div className="mt-4 sm:mt-5 grid grid-cols-3 gap-3 py-3 border-y border-white/10">
          <div>
            <div className="text-[10px] sm:text-[11px] text-[#9b8c8e]">ദൂരം</div>
            <div className="font-mono-num text-base sm:text-xl font-semibold text-[#f3ece8] mt-0.5">
              {stats.maxDistanceMeters}m / {TOTAL_ROAD_METERS}m
            </div>
          </div>
          {canRetryBike ? (
            <div>
              <div className="text-[10px] sm:text-[11px] text-[#9b8c8e]">വെട്ടിച്ചവ</div>
              <div className="font-mono-num text-sm sm:text-lg font-semibold text-[#f3ece8] mt-0.5">
                സുമതി {stats.bikeDodges ?? 0}/3 · വവ്വാൽ {stats.bikeBatDodges ?? 0}/4
              </div>
            </div>
          ) : (
            <div>
              <div className="text-[10px] sm:text-[11px] text-[#9b8c8e]">ക്ലൂകൾ</div>
              <div className="font-mono-num text-base sm:text-xl font-semibold text-[#f3ece8] mt-0.5">
                {stats.cluesCollected} / 3
              </div>
            </div>
          )}
          <div>
            <div className="text-[10px] sm:text-[11px] text-[#9b8c8e]">സമയം</div>
            <div className="font-mono-num text-base sm:text-xl font-semibold text-[#f3ece8] mt-0.5">
              {formatTime(stats.elapsedSeconds)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          {canRetryBike ? (
            <button
              type="button"
              data-testid="retry-bike-btn"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRetryBike?.();
              }}
              aria-label="ബൈക്ക് ഓട്ടം വീണ്ടും ശ്രമിക്കുക"
              className="flex-1 min-h-[48px] px-4 rounded-lg flex items-center justify-center gap-2 text-sm font-semibold text-[#0c0a0b] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
            >
              <Bike className="w-4 h-4" />
              <span>ബൈക്ക് റീട്രൈ</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRetry();
              }}
              aria-label="വീണ്ടും ശ്രമിക്കുക"
              className="flex-1 min-h-[48px] px-4 rounded-lg flex items-center justify-center gap-2 text-sm font-semibold text-[#0c0a0b] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>വീണ്ടും</span>
            </button>
          )}

          {canRetryBike && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRetry();
              }}
              aria-label="തുടക്കം മുതൽ കളിക്കുക"
              title="തുടക്കം മുതൽ"
              className="w-12 h-12 rounded-lg flex items-center justify-center text-[#e4dfd4] bg-[#1a1114] border border-white/15 hover:border-amber-400/50 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGuide();
            }}
            aria-label="കളി ഗൈഡ്"
            title="കളി ഗൈഡ്"
            className="w-12 h-12 rounded-lg flex items-center justify-center text-amber-200 bg-[#1a1114] border border-amber-400/35 hover:border-amber-400/70 transition-colors cursor-pointer shrink-0"
          >
            <BookOpen className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            aria-label="പ്രധാന സ്ക്രീൻ"
            title="പ്രധാന സ്ക്രീൻ"
            className="w-12 h-12 rounded-lg flex items-center justify-center text-[#cbbab8] border border-white/15 hover:border-white/35 transition-colors cursor-pointer shrink-0"
          >
            <Home className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  stats: RunStats;
  onPlayAgain: () => void;
  onTitle: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  stats,
  onPlayAgain,
  onTitle,
}) => {
  const endingType: EndingType = stats.ending || 'standard';
  const narrative = ENDING_NARRATIVES[endingType];

  const accentBorder =
    endingType === 'secret'
      ? 'border-amber-300/55'
      : endingType === 'bike'
        ? 'border-sky-400/45'
        : 'border-amber-500/40';

  const bgTone =
    endingType === 'secret'
      ? 'bg-[#17120c]'
      : endingType === 'bike'
        ? 'bg-[#0b1119]'
        : 'bg-[#100e0c]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-heading"
      data-ending={endingType}
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/78 pointer-events-auto"
    >
      <div
        className={`w-full max-w-xl max-h-[92dvh] overflow-y-auto ${bgTone} border ${accentBorder} p-5 sm:p-8`}
      >
        <div className="text-[11px] text-amber-300/90 mb-1">
          {narrative.badgeMl}
        </div>
        <h2
          id="victory-heading"
          className="font-display text-2xl sm:text-4xl font-bold text-[#f6f1e6]"
        >
          {narrative.titleMl}
        </h2>
        <div className="text-xs sm:text-sm text-[#c4b79e] mt-1">
          {narrative.subtitleMl}
        </div>

        <p className="mt-3 text-xs sm:text-base leading-relaxed text-[#ddd5c5]">
          {narrative.storyMl}
        </p>

        {/* Mastery metrics */}
        <div className="mt-4 sm:mt-5 grid grid-cols-3 gap-3 py-3 border-y border-white/10">
          <div>
            <div className="text-[10px] sm:text-[11px] text-[#9b968c]">സമയം</div>
            <div className="font-mono-num text-base sm:text-xl font-semibold text-[#f5efe2] mt-0.5">
              {formatTime(stats.elapsedSeconds)}
            </div>
          </div>
          {endingType === 'bike' ? (
            <>
              <div>
                <div className="text-[10px] sm:text-[11px] text-[#9b968c]">സുമതി</div>
                <div className="font-mono-num text-base sm:text-xl font-semibold text-amber-200 mt-0.5">
                  {stats.bikeDodges ?? 0} / 3
                </div>
              </div>
              <div>
                <div className="text-[10px] sm:text-[11px] text-[#9b968c]">വവ്വാൽ</div>
                <div className="font-mono-num text-base sm:text-xl font-semibold text-sky-200 mt-0.5">
                  {stats.bikeBatDodges ?? 0} / 4
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-[10px] sm:text-[11px] text-[#9b968c]">ക്ലൂകൾ</div>
                <div className="font-mono-num text-base sm:text-xl font-semibold text-[#f5efe2] mt-0.5">
                  {stats.cluesCollected} / 3
                </div>
              </div>
              <div>
                <div className="text-[10px] sm:text-[11px] text-[#9b968c]">ശേഖരിച്ചവ</div>
                <div className="font-mono-num text-base sm:text-xl font-semibold text-[#f5efe2] mt-0.5">
                  {stats.itemsCollected}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayAgain();
            }}
            aria-label="വീണ്ടും കളിക്കുക"
            className="flex-1 min-h-[48px] px-4 rounded-lg flex items-center justify-center gap-2 text-sm font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>വീണ്ടും കളിക്കുക</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            aria-label="പ്രധാന സ്ക്രീൻ"
            title="പ്രധാന സ്ക്രീൻ"
            className="w-12 h-12 rounded-lg flex items-center justify-center text-[#cfc8ba] border border-white/15 hover:border-white/35 transition-colors cursor-pointer shrink-0"
          >
            <Home className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
