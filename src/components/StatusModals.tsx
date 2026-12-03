import React from 'react';
import { ENDING_NARRATIVES } from '../game/rules';
import { TOTAL_ROAD_METERS } from '../game/roadCurve';
import type { DeathReason, EndingType, RunStats } from '../game/types';

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onTitle,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-heading"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-black/75 pointer-events-auto"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#0b0f17] border border-white/15 p-6 sm:p-8 text-center">
        <h2
          id="pause-heading"
          className="font-display text-3xl font-bold text-[#f0ebe0]"
        >
          കളി നിർത്തിവച്ചു
        </h2>
        <p className="mt-2 text-xs text-[#9ca7b8]">
          സുമതി വളവ് · അർദ്ധരാത്രി
        </p>

        <div className="mt-7 flex flex-col gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full py-3 text-sm font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
          >
            കളി തുടരുക
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-full py-3 text-sm font-medium text-[#e4dfd4] bg-[#141b26] border border-white/15 hover:border-amber-400/50 transition-colors cursor-pointer"
          >
            വീണ്ടും തുടങ്ങുക
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="w-full py-3 text-sm font-medium text-[#a8b3c4] hover:text-white transition-colors cursor-pointer"
          >
            പ്രധാന സ്ക്രീൻ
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
  onTitle: () => void;
}

const DEATH_COPY: Record<DeathReason, { title: string; desc: string }> = {
  sumathi: {
    title: 'സുമതി നിന്നെ പിടികൂടി',
    desc: 'ടോർച്ച് വെളിച്ചം കണ്ട അവൾ കോടമഞ്ഞിൽ നിന്ന് പാഞ്ഞടുത്തു. അപകടം അടുക്കുമ്പോൾ ടോർച്ച് [F] ഓഫ് ചെയ്ത് [E] അമർത്തി ഒളിക്കൂ.',
  },
  darkness: {
    title: 'ഇരുട്ട് നിന്നെ വിഴുങ്ങി',
    desc: 'ബാറ്ററി തീർന്ന് കനത്ത ഇരുട്ടിൽ ഭയം നിയന്ത്രണം വിട്ടു. 200m വെയിറ്റിംഗ് ഷെഡിൽ നിന്ന് എക്സ്ട്രാ ബാറ്ററി ശേഖരിക്കൂ.',
  },
  illusion: {
    title: 'വ്യാജ വെളിച്ചത്തിന്റെ കെണി',
    desc: '500m-നും 800m-നും ഇടയിൽ കണ്ട ആ വെളിച്ചം സഹായമായിരുന്നില്ല—അത് സുമതിയുടെ കെണിയായിരുന്നു. റോഡിൽ നിന്ന് മാറി ആ നിഴലിനടുത്തേക്ക് പോകരുത്.',
  },
  bike_crash: {
    title: 'സുമതി ബൈക്ക് തടഞ്ഞുനിർത്തി',
    desc: 'ഇരുണ്ട റോഡിൽ സുമതിയുടെ മുന്നിൽപ്പെട്ട ബൈക്കിന്റെ ബാലൻസ് നഷ്ടപ്പെട്ടു. A/D (അല്ലെങ്കിൽ ←/→) ഉപയോഗിച്ച് അവളെ വെട്ടിച്ചു മുന്നോട്ട് പായൂ.',
  },
  bat_crash: {
    title: 'വവ്വാൽ പക്ഷി ഇടിച്ച് ബൈക്ക് മറിഞ്ഞു',
    desc: 'മരക്കൊമ്പുകളിൽ നിന്ന് പറന്നിറങ്ങിയ വവ്വാൽ പക്ഷി ബൈക്കിൽ വന്നിടിച്ച് ബൈക്ക് റോഡിലേക്ക് മറിഞ്ഞു. വവ്വാലിന്റെ ശബ്ദം കേൾക്കുമ്പോൾ തന്നെ A/D (←/→) ഉപയോഗിച്ച് വെട്ടിച്ചു പോകൂ!',
  },
};

export const GameOverModal: React.FC<GameOverModalProps> = ({
  stats,
  onRetry,
  onRetryBike,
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
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-black/82 pointer-events-auto"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#110a0c] border border-red-500/35 p-6 sm:p-8">
        <div className="text-xs text-red-400 mb-2">
          ഗെയിം ഓവർ · അർദ്ധരാത്രിയിലെ അന്ത്യം
        </div>
        <h2
          id="gameover-heading"
          className="font-display text-3xl sm:text-4xl font-bold text-[#f5ecea]"
        >
          {copy.title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#cbbab8]">
          {copy.desc}
        </p>

        {/* Progress-toward-goal stats */}
        <div className="mt-6 grid grid-cols-3 gap-4 py-4 border-y border-white/10">
          <div>
            <div className="text-[11px] text-[#9b8c8e]">എത്തിയ ദൂരം</div>
            <div className="font-mono-num text-xl font-semibold text-[#f3ece8] mt-0.5">
              {stats.maxDistanceMeters}m / {TOTAL_ROAD_METERS}m
            </div>
          </div>
          {canRetryBike ? (
            <div>
              <div className="text-[11px] text-[#9b8c8e]">വെട്ടിച്ചവ</div>
              <div className="font-mono-num text-lg font-semibold text-[#f3ece8] mt-0.5">
                സുമതി {stats.bikeDodges ?? 0}/3 · വവ്വാൽ {stats.bikeBatDodges ?? 0}/4
              </div>
            </div>
          ) : (
            <div>
              <div className="text-[11px] text-[#9b8c8e]">ക്ലൂകൾ</div>
              <div className="font-mono-num text-xl font-semibold text-[#f3ece8] mt-0.5">
                {stats.cluesCollected} / 3
              </div>
            </div>
          )}
          <div>
            <div className="text-[11px] text-[#9b8c8e]">സമയം</div>
            <div className="font-mono-num text-xl font-semibold text-[#f3ece8] mt-0.5">
              {formatTime(stats.elapsedSeconds)}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3">
          {canRetryBike && (
            <button
              type="button"
              data-testid="retry-bike-btn"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRetryBike?.();
              }}
              className="w-full py-3 text-sm font-semibold text-[#0c0a0b] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
            >
              ബൈക്ക് ഓട്ടം വീണ്ടും ശ്രമിക്കുക
            </button>
          )}
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-start={canRetryBike ? undefined : 'true'}
              onClick={(e) => {
                e.currentTarget.blur();
                onRetry();
              }}
              className={
                canRetryBike
                  ? 'flex-1 py-3 text-sm font-medium text-[#e4dfd4] bg-[#1a1114] border border-white/15 hover:border-amber-400/50 transition-colors cursor-pointer'
                  : 'flex-1 py-3 text-sm font-semibold text-[#0c0a0b] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer'
              }
            >
              {canRetryBike ? 'തുടക്കം മുതൽ കളിക്കുക' : 'വീണ്ടും ശ്രമിക്കുക'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onTitle();
              }}
              className="px-5 py-3 text-sm font-medium text-[#cbbab8] border border-white/15 hover:border-white/35 transition-colors cursor-pointer"
            >
              പ്രധാന സ്ക്രീൻ
            </button>
          </div>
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
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-black/78 pointer-events-auto"
    >
      <div className={`w-full max-w-xl max-h-[90dvh] overflow-y-auto ${bgTone} border ${accentBorder} p-6 sm:p-9`}>
        <div className="text-xs text-amber-300/90 mb-2">
          {narrative.badgeMl}
        </div>
        <h2
          id="victory-heading"
          className="font-display text-3xl sm:text-4xl font-bold text-[#f6f1e6]"
        >
          {narrative.titleMl}
        </h2>
        <div className="text-sm text-[#c4b79e] mt-1">{narrative.subtitleMl}</div>

        <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#ddd5c5]">
          {narrative.storyMl}
        </p>

        {/* Mastery metrics */}
        <div className="mt-6 grid grid-cols-3 gap-4 py-4 border-y border-white/10">
          <div>
            <div className="text-[11px] text-[#9b968c]">സമയം</div>
            <div className="font-mono-num text-xl font-semibold text-[#f5efe2] mt-0.5">
              {formatTime(stats.elapsedSeconds)}
            </div>
          </div>
          {endingType === 'bike' ? (
            <>
              <div>
                <div className="text-[11px] text-[#9b968c]">സുമതിയെ വെട്ടിച്ചത്</div>
                <div className="font-mono-num text-xl font-semibold text-amber-200 mt-0.5">
                  {stats.bikeDodges ?? 0} / 3
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#9b968c]">വവ്വാലിനെ വെട്ടിച്ചത്</div>
                <div className="font-mono-num text-xl font-semibold text-sky-200 mt-0.5">
                  {stats.bikeBatDodges ?? 0} / 4
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-[11px] text-[#9b968c]">ക്ലൂകൾ</div>
                <div className="font-mono-num text-xl font-semibold text-[#f5efe2] mt-0.5">
                  {stats.cluesCollected} / 3
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#9b968c]">ശേഖരിച്ചവ</div>
                <div className="font-mono-num text-xl font-semibold text-[#f5efe2] mt-0.5">
                  {stats.itemsCollected}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mt-7 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayAgain();
            }}
            className="flex-1 py-3 text-sm font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
          >
            മറ്റൊരു വഴി പരീക്ഷിക്കുക (വീണ്ടും കളിക്കുക)
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="px-5 py-3 text-sm font-medium text-[#cfc8ba] border border-white/15 hover:border-white/35 transition-colors cursor-pointer"
          >
            പ്രധാന സ്ക്രീൻ
          </button>
        </div>
      </div>
    </div>
  );
};
