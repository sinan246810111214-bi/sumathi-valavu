import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  BookOpen,
  Compass,
  Crosshair,
  EyeOff,
  Flame,
  Flashlight,
  Footprints,
  Gamepad2,
  Keyboard,
  MapPin,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';

interface GuideModalProps {
  onClose: () => void;
  onStartFromGuide?: () => void;
  isLandscapeCompact?: boolean;
}

type GuideTab = 'escapes' | 'survival' | 'controls';

export const GuideModal: React.FC<GuideModalProps> = ({
  onClose,
  onStartFromGuide,
  isLandscapeCompact = false,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('escapes');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-heading"
      data-testid="guide-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-5 bg-black/88 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl bg-[#0a0f17] border border-amber-400/35 flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.85)] ${
          isLandscapeCompact ? 'max-h-[94dvh]' : 'max-h-[90dvh]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b border-white/10 ${
            isLandscapeCompact ? 'px-4 py-2.5' : 'px-5 py-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <BookOpen className="w-4 h-4" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h2
                id="guide-modal-heading"
                className={`font-display font-bold text-[#f3eee2] truncate ${
                  isLandscapeCompact ? 'text-lg' : 'text-xl sm:text-2xl'
                }`}
              >
                സുമതി വളവ് — കളി ഗൈഡ്
              </h2>
              {!isLandscapeCompact && (
                <p className="text-xs text-[#9ca7b8]">
                  തുടക്കക്കാർക്കുള്ള വഴികാട്ടി · രക്ഷപ്പെടാനുള്ള 3 വഴികളും അതിജീവന നിയമങ്ങളും
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ഗൈഡ് അടയ്ക്കുക"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#aeb8c7] hover:text-white border border-white/12 hover:border-white/30 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="ഗൈഡ് വിഭാഗങ്ങൾ"
          className="grid grid-cols-3 border-b border-white/10 bg-[#070b12] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'escapes'}
            onClick={() => setActiveTab('escapes')}
            className={`flex items-center justify-center gap-1.5 font-medium transition-colors cursor-pointer ${
              isLandscapeCompact ? 'py-2 text-xs' : 'py-3 text-xs sm:text-sm'
            } ${
              activeTab === 'escapes'
                ? 'text-amber-300 border-b-2 border-amber-400 bg-amber-400/10'
                : 'text-[#9aa5b6] hover:text-[#e6e2d8]'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span>3 രക്ഷാവഴികൾ</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'survival'}
            onClick={() => setActiveTab('survival')}
            className={`flex items-center justify-center gap-1.5 font-medium transition-colors cursor-pointer ${
              isLandscapeCompact ? 'py-2 text-xs' : 'py-3 text-xs sm:text-sm'
            } ${
              activeTab === 'survival'
                ? 'text-red-300 border-b-2 border-red-400 bg-red-500/10'
                : 'text-[#9aa5b6] hover:text-[#e6e2d8]'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>അതിജീവനം</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'controls'}
            onClick={() => setActiveTab('controls')}
            className={`flex items-center justify-center gap-1.5 font-medium transition-colors cursor-pointer ${
              isLandscapeCompact ? 'py-2 text-xs' : 'py-3 text-xs sm:text-sm'
            } ${
              activeTab === 'controls'
                ? 'text-sky-300 border-b-2 border-sky-400 bg-sky-500/10'
                : 'text-[#9aa5b6] hover:text-[#e6e2d8]'
            }`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span>കൺട്രോൾ & മാപ്പ്</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div
          className={`flex-1 overflow-y-auto ${
            isLandscapeCompact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'
          }`}
        >
          {activeTab === 'escapes' && (
            <div className="space-y-3">
              <p className="text-xs sm:text-sm text-[#c7cfdb] leading-relaxed">
                ഈ ഗെയിമിൽ സുമതി വളവിൽ നിന്ന് രക്ഷപ്പെടാൻ{' '}
                <strong className="text-amber-300">ആകെ 3 വഴികൾ</strong> ഉണ്ട്.
                നിങ്ങൾക്ക് ഇഷ്ടമുള്ള ഏതെങ്കിലും ഒരു വഴി തിരഞ്ഞെടുക്കാം:
              </p>

              {/* Route 1: Standard Foot Escape */}
              <div className="border border-amber-400/25 bg-[#101622] p-3.5 sm:p-4">
                <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm sm:text-base">
                  <Footprints className="w-4 h-4 shrink-0" />
                  <span>വഴി 1 · നടന്ന് തട്ടുകടയിലെത്തുക (950m)</span>
                </div>
                <ol className="mt-2 space-y-1 text-xs sm:text-sm text-[#d4d9e2] list-decimal list-inside leading-relaxed">
                  <li>
                    <span className="font-mono-num text-amber-200">0m</span>-ൽ നിന്ന്
                    തുടങ്ങി റോഡിലൂടെ{' '}
                    <span className="font-mono-num text-amber-200">950m</span>{' '}
                    അകലെയുള്ള തട്ടുകടയിലെ വെളിച്ചത്തിലേക്ക് എത്തുക.
                  </li>
                  <li>
                    <span className="font-mono-num text-amber-200">200m</span>{' '}
                    വെയിറ്റിംഗ് ഷെഡിൽ നിന്നും റോഡരികിൽ നിന്നും എക്സ്ട്രാ ബാറ്ററി ശേഖരിക്കുക.
                  </li>
                  <li>
                    <span className="font-mono-num text-amber-200">750m</span>{' '}
                    കഴിഞ്ഞാൽ അവസാന 200m സുമതി പിന്നാലെ പാഞ്ഞടുക്കും — നിർത്താതെ ഓടി തട്ടുകടയിൽ കയറുക!
                  </li>
                </ol>
              </div>

              {/* Route 2: Bike Escape */}
              <div className="border border-sky-400/30 bg-[#0d1624] p-3.5 sm:p-4">
                <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm sm:text-base">
                  <Bike className="w-4 h-4 shrink-0" />
                  <span>വഴി 2 · ബൈക്ക് നന്നാക്കി ഓടിച്ച് രക്ഷപ്പെടുക (Bike Escape)</span>
                </div>
                <ol className="mt-2 space-y-1 text-xs sm:text-sm text-[#d4d9e2] list-decimal list-inside leading-relaxed">
                  <li>
                    <span className="font-mono-num text-sky-200">200m</span>{' '}
                    വെയിറ്റിംഗ് ഷെഡിലെ ബെഞ്ചിൽ നിന്ന് <strong>പിച്ചള താക്കോൽ</strong> എടുക്കുക.
                  </li>
                  <li>
                    <span className="font-mono-num text-sky-200">450m</span>{' '}
                    വർക്ക്ഷോപ്പിൽ നിന്ന് <strong>സ്പാർക്ക് പ്ലഗ്</strong> +{' '}
                    <strong>പെട്രോൾ ക്യാൻ</strong> ശേഖരിച്ച്{' '}
                    <span className="font-mono-num text-sky-200">0m</span>-ലെ
                    ബൈക്കിനടുത്ത് തിരികെ എത്തി റിപ്പയർ ചെയ്യുക.
                  </li>
                  <li>
                    ബൈക്ക് സ്വയം ഓടിച്ച് പോകുമ്പോൾ <strong>3 സ്ഥലങ്ങളിൽ സുമതിയും</strong>{' '}
                    മരങ്ങളിൽ നിന്ന് <strong>4 വവ്വാൽ പക്ഷികളും</strong> പാഞ്ഞടുക്കും — ഇടത്തോട്ടും
                    വലത്തോട്ടും വെട്ടിച്ചു 950m കടന്നാൽ ജയിക്കും!
                  </li>
                </ol>
              </div>

              {/* Route 3: Secret Ending */}
              <div className="border border-emerald-400/30 bg-[#0d1917] p-3.5 sm:p-4">
                <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm sm:text-base">
                  <Flame className="w-4 h-4 shrink-0" />
                  <span>വഴി 3 · സീക്രട്ട് എൻഡിംഗ് — കാവിലെ കൽവിളക്ക് (650m)</span>
                </div>
                <ol className="mt-2 space-y-1 text-xs sm:text-sm text-[#d4d9e2] list-decimal list-inside leading-relaxed">
                  <li>
                    3 രഹസ്യ ക്ലൂകളും ശേഖരിക്കുക: <strong>പത്രക്കട്ടിംഗ്</strong> (200m ഷെഡ്),{' '}
                    <strong>ഡയറി പേജ്</strong> (450m വർക്ക്ഷോപ്പ്),{' '}
                    <strong>സുമതിയുടെ ലോക്കറ്റ്</strong> (650m കാവ്).
                  </li>
                  <li>
                    <span className="font-mono-num text-emerald-200">650m</span>{' '}
                    പഴയ കാവിൽ നിന്ന് <strong>തീപ്പെട്ടി</strong> എടുത്ത് ആൽമരച്ചുവട്ടിലെ{' '}
                    <strong>കൽവിളക്ക്</strong> തെളിയിക്കുക.
                  </li>
                  <li>
                    വിളക്ക് തെളിഞ്ഞാൽ സുമതിക്ക് മോക്ഷം ലഭിച്ച് കൊടുംവളവിൽ പുലർച്ചെ വെളിച്ചം പരക്കും!
                  </li>
                </ol>
              </div>
            </div>
          )}

          {activeTab === 'survival' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-red-500/35 bg-[#1b0c10] p-3.5">
                <div className="flex items-center gap-2 text-red-300 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>ഓടി മാത്രം രക്ഷപ്പെടാൻ കഴിയില്ല!</span>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-[#dfd0cf] leading-relaxed">
                  സുമതി പിന്നാലെ ഓടാൻ തുടങ്ങിയാൽ അവൾ വേഗത കൂട്ടി ഏകദേശം{' '}
                  <strong className="text-red-200">13 സെക്കൻഡിനുള്ളിൽ</strong>{' '}
                  പിടികൂടും. വെറുതെ മുന്നോട്ട് ഓടുന്നതിന് പകരം ഉടൻ ഒളിക്കുക!
                </p>
              </div>

              <div className="border border-amber-400/30 bg-[#14120c] p-3.5">
                <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>ടോർച്ച് ഓഫ് ചെയ്ത് ഒളിക്കൂ</span>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-[#dcd6c8] leading-relaxed">
                  ചിലങ്കയുടെ ശബ്ദവും ചുവന്ന മുന്നറിയിപ്പും വന്നാൽ ഉടൻ{' '}
                  <strong>ടോർച്ച് ഓഫ്</strong> ചെയ്ത് റോഡരികിലെ കുറ്റിക്കാടുകളിൽ{' '}
                  <strong>ഒളിക്കുക</strong> അല്ലെങ്കിൽ ഇരുട്ടിൽ{' '}
                  <strong>കുനിഞ്ഞിരിക്കുക</strong>. അവൾ മടങ്ങിപ്പോകും.
                </p>
              </div>

              <div className="border border-sky-400/25 bg-[#0e1522] p-3.5">
                <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm">
                  <Flashlight className="w-4 h-4 shrink-0" />
                  <span>ബാറ്ററിയും ഭയവും (Fear)</span>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-[#cfd8e6] leading-relaxed">
                  ടോർച്ച് ബാറ്ററി തീർന്ന് ഇരുട്ടിൽ നിന്നാൽ ഭയം (Fear) 100% ആയി ഇരുട്ട്
                  വിഴുങ്ങും. വഴിയിലെ ബാറ്ററികൾ എടുത്ത് ഇൻവെന്ററിയിലോ{' '}
                  <span className="font-mono-num text-sky-200">[B]</span> അമർത്തിയോ ചാർജ് ചെയ്യുക.
                </p>
              </div>

              <div className="border border-purple-400/25 bg-[#150f1e] p-3.5">
                <div className="flex items-center gap-2 text-purple-300 font-semibold text-sm">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>വ്യാജ വെളിച്ചത്തിന്റെ കെണി (500m–800m)</span>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-[#d8cfe6] leading-relaxed">
                  500m-നും 800m-നും ഇടയിൽ റോഡിന് പുറത്ത് കാണുന്ന അസ്വാഭാവിക
                  വെളിച്ചത്തിനടുത്തേക്ക് പോകരുത് — അത് സുമതിയുടെ കെണിയാണ്! റോഡിലൂടെ തന്നെ
                  മുന്നോട്ട് പോകൂ.
                </p>
              </div>

              <div className="border border-amber-400/35 bg-[#16120c] p-3.5 sm:col-span-2">
                <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                  <Crosshair className="w-4 h-4 shrink-0" />
                  <span>തോക്കും 6 ബുള്ളറ്റും — ഒളിഞ്ഞുനിന്ന് മാത്രം വെടിവെക്കൂ!</span>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-[#e1d9c9] leading-relaxed">
                  320m-ൽ ഉപേക്ഷിക്കപ്പെട്ട <strong>ശവവണ്ടിക്കരികിൽ</strong> റോഡിൽ വീണുകിടക്കുന്ന{' '}
                  <strong>തോക്ക്</strong> (0 ബുള്ളറ്റ്) എടുക്കുക. ആകെ 6 ബുള്ളറ്റുകൾ 3 സ്ഥലങ്ങളിലുണ്ട് (+2 വീതം):{' '}
                  <strong>ശവവണ്ടിക്കരികിൽ (320m)</strong>, <strong>തകർന്ന കാറിനരികിൽ</strong>,{' '}
                  <strong>കാവ് കൊടുംവളവിൽ</strong>. തുറസ്സായി വെടിവെച്ചാൽ സുമതി ഒഴിഞ്ഞുമാറി പിടിക്കും!{' '}
                  <strong>ഒളിച്ചിരുന്ന് തലയ്ക്ക് വെടിവെച്ചാൽ 1 ബുള്ളറ്റിൽ</strong> (ശരീരത്തിൽ 2 ബുള്ളറ്റ്)
                  അവളെ തുരത്തി രക്ഷാവഴി തുറക്കാം.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'controls' && (
            <div className="space-y-3">
              {/* Road Map Strip */}
              <div className="border border-amber-400/25 bg-[#0f141e] p-3.5">
                <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs sm:text-sm mb-2">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>950m റോഡ് മാപ്പ് (പ്രധാന സ്ഥലങ്ങൾ)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] sm:text-xs">
                  <div className="bg-white/5 border border-white/10 p-2">
                    <div className="font-mono-num text-amber-300 font-bold">0m</div>
                    <div className="text-[#e6e2d8]">കേടായ ബൈക്ക്</div>
                  </div>
                  <div className="bg-white/5 border border-white/10 p-2">
                    <div className="font-mono-num text-amber-300 font-bold">200m</div>
                    <div className="text-[#e6e2d8]">ഷെഡ് · ക്ലൂ 1 · താക്കോൽ</div>
                  </div>
                  <div className="bg-white/5 border border-white/10 p-2">
                    <div className="font-mono-num text-amber-300 font-bold">450m</div>
                    <div className="text-[#e6e2d8]">വർക്ക്ഷോപ്പ് · സ്പാർക്ക് · പെട്രോൾ · ക്ലൂ 2</div>
                  </div>
                  <div className="bg-white/5 border border-white/10 p-2">
                    <div className="font-mono-num text-amber-300 font-bold">650m</div>
                    <div className="text-[#e6e2d8]">കാവ് · കൽവിളക്ക് · തീപ്പെട്ടി · ക്ലൂ 3</div>
                  </div>
                  <div className="bg-emerald-500/10 border border-emerald-400/35 p-2 col-span-2 sm:col-span-1">
                    <div className="font-mono-num text-emerald-300 font-bold">950m</div>
                    <div className="text-emerald-100">തട്ടുകട (സുരക്ഷിതം)</div>
                  </div>
                </div>
              </div>

              {/* Mobile & Desktop Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-white/12 bg-[#0f1520] p-3.5">
                  <div className="flex items-center gap-2 text-sky-300 font-semibold text-xs sm:text-sm mb-2">
                    <Gamepad2 className="w-4 h-4 shrink-0" />
                    <span>മൊബൈൽ (ലാൻഡ്സ്കേപ്പ് ടച്ച്)</span>
                  </div>
                  <ul className="space-y-1 text-xs text-[#cfd6e0]">
                    <li>• <strong>ഇടത് ജോയ്സ്റ്റിക്</strong>: നടക്കാനും ഓടാനും (മുകളിലേക്ക് തള്ളിയാൽ ഓടും)</li>
                    <li>• <strong>വലത് സ്ക്രീൻ സ്വൈപ്പ്</strong>: 360° ചുറ്റും നോക്കാൻ</li>
                    <li>• <strong>ഐക്കൺ ബട്ടണുകൾ</strong>: എടുക്കാൻ/ഒളിക്കാൻ, ടോർച്ച്, കുനിയാൻ, ഓടാൻ</li>
                    <li>• <strong>ബൈക്ക് ഓട്ടം</strong>: ഇടത് അമ്പുകൾ വെട്ടിക്കാൻ, വലത് ബട്ടണുകൾ സ്പീഡ്/ബൂസ്റ്റ്</li>
                  </ul>
                </div>

                <div className="border border-white/12 bg-[#0f1520] p-3.5">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs sm:text-sm mb-2">
                    <Keyboard className="w-4 h-4 shrink-0" />
                    <span>കമ്പ്യൂട്ടർ (Keyboard & Mouse)</span>
                  </div>
                  <ul className="space-y-1 text-xs text-[#cfd6e0]">
                    <li>• <span className="font-mono-num text-amber-200">WASD</span> നടക്കാൻ · <span className="font-mono-num text-amber-200">Shift</span> ഓടാൻ · <span className="font-mono-num text-amber-200">C</span> കുനിയാൻ</li>
                    <li>• <span className="font-mono-num text-amber-200">F</span> ടോർച്ച് · <span className="font-mono-num text-amber-200">E</span> എടുക്കാൻ / ഒളിക്കാൻ · <span className="font-mono-num text-amber-200">B</span> ബാറ്ററി</li>
                    <li>• <strong>തോക്ക്</strong>: <span className="font-mono-num text-amber-200">Click / Space</span> വെടിവെക്കാൻ · <span className="font-mono-num text-amber-200">R</span> റീലോഡ് · <span className="font-mono-num text-amber-200">Q</span> മാറ്റാൻ · <span className="font-mono-num text-amber-200">V</span> പരിശോധിക്കാൻ</li>
                    <li>• <strong>ബൈക്ക് ഓട്ടം</strong>: <span className="font-mono-num text-amber-200">A/D</span> വെട്ടിക്കാൻ · <span className="font-mono-num text-amber-200">W</span> വേഗത · <span className="font-mono-num text-amber-200">Shift</span> ബൂസ്റ്റ്</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#070b12] shrink-0 ${
            isLandscapeCompact ? 'px-4 py-2' : 'px-5 py-3.5'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-lg text-xs sm:text-sm text-[#cfd6e0] border border-white/15 hover:border-white/35 transition-colors cursor-pointer"
          >
            മനസ്സിലായി
          </button>
          {onStartFromGuide && (
            <button
              type="button"
              onClick={onStartFromGuide}
              className="min-h-[40px] px-5 rounded-lg text-xs sm:text-sm font-semibold text-[#0b0d12] bg-[#e2aa49] hover:bg-[#f0be63] transition-colors cursor-pointer"
            >
              കളി തുടങ്ങുക
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
