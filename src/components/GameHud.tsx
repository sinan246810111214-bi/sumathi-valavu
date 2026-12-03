import React from 'react';
import { ITEM_CATALOG } from '../game/rules';
import { TOTAL_ROAD_METERS } from '../game/roadCurve';
import type { ClueLore, HudSnapshot, InventoryItemId } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onToggleInventory: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onInspectClue: (id: ClueLore['id']) => void;
  onLockPointer: () => void;
  onInteract: () => void;
}

const INVENTORY_ORDER: InventoryItemId[] = [
  'clue_newspaper',
  'clue_diary',
  'clue_locket',
  'workshop_key',
  'spark_plug',
  'petrol_can',
  'matchbox',
];

function ItemIcon({ id, owned }: { id: InventoryItemId; owned: boolean }) {
  const stroke = owned ? '#f0c36d' : '#586273';
  const fill = owned ? 'rgba(240, 195, 109, 0.16)' : 'none';

  switch (id) {
    case 'clue_newspaper':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <rect x="4" y="3" width="16" height="18" rx="1" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </svg>
      );
    case 'clue_diary':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M6 3h11a2 2 0 012 2v14a2 2 0 01-2 2H6a1 1 0 01-1-1V4a1 1 0 011-1z" />
          <path d="M9 3v18M12 8h4M12 12h4" />
        </svg>
      );
    case 'clue_locket':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M8 3l4 5 4-5" />
          <path d="M12 8c-3.5 1-5 4-5 6.5C7 17.5 9.2 20 12 20s5-2.5 5-5.5C17 12 15.5 9 12 8z" />
        </svg>
      );
    case 'workshop_key':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <circle cx="8" cy="12" r="4" />
          <path d="M12 12h9M17 12v3M20 12v2" />
        </svg>
      );
    case 'spark_plug':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M10 3h4v4h-4zM8 7h8v4H8zM10 11h4v6l-2 3-2-3v-6z" />
          <path d="M12 20v2h3" />
        </svg>
      );
    case 'petrol_can':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M6 8l3-4h6v3h3v13a1 1 0 01-1 1H7a1 1 0 01-1-1V8z" />
          <path d="M10 12l4 4M14 12l-4 4" />
        </svg>
      );
    case 'matchbox':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill={fill} stroke={stroke} strokeWidth="1.6">
          <rect x="4" y="9" width="16" height="11" rx="1" />
          <path d="M12 2c1.8 2 2 3.8 0 5.5C10 5.8 10.2 4 12 2z" />
        </svg>
      );
  }
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  onToggleTouchControls,
  onToggleInventory,
  onToggleMute,
  onTogglePause,
  onRestart,
  onInspectClue,
  onLockPointer,
  onInteract,
}) => {
  const isPlaying = hud.phase === 'playing';
  const isRidingBike = hud.phase === 'riding_bike';
  const isBikeCrash = hud.phase === 'bike_crash';
  const isDawnCinematic = hud.phase === 'cinematic_dawn';
  const isJumpscare = hud.phase === 'jumpscare';

  const fearRatio = Math.max(0, Math.min(1, hud.fear / 100));
  const fearIntensity = Math.pow(fearRatio, 1.15);
  const fearPulseDuration = Math.max(0.42, 1.35 - fearRatio * 0.88);
  const stress = Math.max(hud.dangerLevel, fearRatio);
  const progressPct = Math.min(100, (hud.distanceMeters / TOTAL_ROAD_METERS) * 100);

  const survivalBars = (
    <div className="flex flex-col gap-1.5 sm:gap-2 w-40 sm:w-52 hud-text-shadow">
      {/* Flashlight Battery */}
      <div className="flex flex-col gap-0.5 sm:gap-1">
        <div className="flex items-center justify-between text-[11px] sm:text-xs">
          <span className="flex items-center gap-1.5 text-[#cfd6e0]">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke={hud.flashlightOn ? '#f0c36d' : '#7b8798'} strokeWidth="1.8">
              <rect x="2" y="7" width="17" height="10" rx="1.5" />
              <path d="M21 10v4" />
            </svg>
            <span>
              ടോർച്ച്{showTouchControls ? '' : ' [F]'} {hud.flashlightOn ? 'ഓൺ' : 'ഓഫ്'}
            </span>
          </span>
          <span className="font-mono-num text-[#e6e0d4] flex items-center gap-1.5">
            {hud.spareBatteries > 0 && (
              <span className="text-[10px] text-emerald-300" title="എക്സ്ട്രാ ബാറ്ററികൾ [B]">
                +{hud.spareBatteries}
              </span>
            )}
            <span>{hud.battery}%</span>
          </span>
        </div>
        <div className="w-full h-1.5 bg-white/12 overflow-hidden">
          <div
            className={`h-full transition-transform duration-150 origin-left ${
              hud.battery < 22 ? 'bg-red-400' : 'bg-[#e6b355]'
            }`}
            style={{ transform: `scaleX(${hud.battery / 100})` }}
          />
        </div>
      </div>

      {/* Stamina */}
      <div className="flex flex-col gap-0.5 sm:gap-1">
        <div className="flex items-center justify-between text-[11px] sm:text-xs">
          <span className="text-[#b5bfce]">
            സ്റ്റാമിന{showTouchControls ? '' : ' [Shift]'}
          </span>
          <span className="font-mono-num text-[#cfd6e0]">{hud.stamina}%</span>
        </div>
        <div className="w-full h-1 bg-white/12 overflow-hidden">
          <div
            className="h-full bg-[#8fb8d6] transition-transform duration-100 origin-left"
            style={{ transform: `scaleX(${hud.stamina / 100})` }}
          />
        </div>
      </div>

      {/* Fear Meter */}
      {hud.fear > 8 && (
        <div className="flex flex-col gap-0.5 sm:gap-1">
          <div className="flex items-center justify-between text-[11px] sm:text-xs">
            <span className="text-red-300">ഭയം (ഇരുട്ട് / അപകടം)</span>
            <span className="font-mono-num text-red-200">{hud.fear}%</span>
          </div>
          <div className="w-full h-1.5 bg-red-950/60 overflow-hidden">
            <div
              className="h-full bg-red-500 transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${hud.fear / 100})` }}
            />
          </div>
        </div>
      )}

      {/* Active Posture Status */}
      {(hud.isHiding || hud.isCrouching) && (
        <div className="text-[11px] sm:text-xs text-amber-200/90 mt-0.5">
          {hud.isHiding
            ? 'ഒളിച്ചിരിക്കുന്നു · പുറത്തിറങ്ങാൻ [E]'
            : 'കുനിഞ്ഞു നടക്കുന്നു'}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden">
      {/* Lightweight atmospheric Film Grain + Dynamic Horror Vignette + Chromatic edge feedback */}
      <div className="absolute inset-0 film-grain-overlay opacity-70" />

      <div
        className="absolute inset-0 transition-opacity duration-150"
        style={{
          background: `radial-gradient(circle at 50% 50%, transparent ${
            Math.max(36, 58 - stress * 20)
          }%, rgba(${Math.round(80 * stress)}, 4, 8, ${
            0.52 + stress * 0.36
          }) 100%)`,
        }}
      />

      {stress > 0.25 && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow: `inset ${Math.round(stress * 8)}px 0 ${Math.round(
              stress * 28
            )}px rgba(220, 38, 38, ${stress * 0.28}), inset -${Math.round(
              stress * 8
            )}px 0 ${Math.round(stress * 28)}px rgba(56, 189, 248, ${
              stress * 0.18
            })`,
          }}
        />
      )}

      {/* Intensifying Heartbeat-Synchronized Red Pulsating Border & Screen Edge Overlay driven by Fear */}
      {hud.fear > 5 && !isDawnCinematic && (
        <div
          aria-hidden="true"
          data-testid="fear-pulse-overlay"
          className="absolute inset-0 pointer-events-none animate-fear-pulse"
          style={
            {
              animationDuration: `${fearPulseDuration.toFixed(2)}s`,
              '--fear-min-opacity': (0.18 + fearIntensity * 0.34).toFixed(3),
              '--fear-mid-opacity': (0.28 + fearIntensity * 0.42).toFixed(3),
              '--fear-dub-opacity': (0.36 + fearIntensity * 0.5).toFixed(3),
              '--fear-max-opacity': Math.min(
                1,
                0.42 + fearIntensity * 0.58
              ).toFixed(3),
              background: `radial-gradient(ellipse at 50% 50%, transparent ${Math.round(
                64 - fearIntensity * 26
              )}%, rgba(168, 12, 22, ${(0.08 + fearIntensity * 0.32).toFixed(
                3
              )}) 82%, rgba(110, 4, 12, ${(0.22 + fearIntensity * 0.52).toFixed(
                3
              )}) 100%)`,
              boxShadow: `inset 0 0 ${Math.round(
                24 + fearIntensity * 78
              )}px rgba(220, 20, 32, ${(0.28 + fearIntensity * 0.54).toFixed(
                3
              )}), inset 0 0 0 ${Math.max(
                1,
                Math.round(1 + fearIntensity * 3.5)
              )}px rgba(239, 68, 68, ${(0.22 + fearIntensity * 0.65).toFixed(
                3
              )})`,
            } as React.CSSProperties
          }
        />
      )}

      {isJumpscare && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-950/35 animate-jumpscare">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.22) 0%, rgba(120,0,0,0.45) 55%, rgba(0,0,0,0.9) 100%)',
            }}
          />
        </div>
      )}

      {/* TOP-LEFT: Distance, Landmark, Objective Hint (+ compact Survival / Bike telemetry) */}
      <div className="absolute top-3 left-3.5 sm:top-5 sm:left-6 flex flex-col gap-0.5 sm:gap-1 max-w-[196px] sm:max-w-xs hud-text-shadow">
        <div className="flex items-baseline gap-1.5 sm:gap-2">
          <span className="font-mono-num text-2xl sm:text-4xl font-semibold tracking-tight text-[#f2ede2]">
            {hud.distanceMeters}
          </span>
          <span className="font-mono-num text-xs text-[#9ca7b8]">
            / {TOTAL_ROAD_METERS} m
          </span>
          {isRidingBike && (
            <span
              className={`ml-1.5 font-mono-num text-sm sm:text-base font-semibold ${
                hud.bikeBoostActive ? 'text-amber-300' : 'text-sky-200'
              }`}
            >
              {hud.bikeSpeedKmh} km/h
            </span>
          )}
        </div>
        <div className="w-36 sm:w-48 h-[2px] bg-white/15 overflow-hidden">
          <div
            className="h-full bg-[#e2aa49] transition-transform duration-150 origin-left"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>
        <div className="text-[11px] sm:text-sm font-medium text-[#cfd6e0] mt-0.5 leading-snug">
          {hud.landmarkName}
        </div>
        {isPlaying && (
          <div className="text-[10px] sm:text-xs text-[#e2be78]/90 leading-snug">
            {hud.objectiveHint}
          </div>
        )}

        {isRidingBike && (
          <div className="mt-1 flex flex-col gap-1 text-[11px] sm:text-xs text-[#d6dce6]">
            <div className="flex items-center gap-2">
              <span className="text-[#9ca7b8]">ബാലൻസ്</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: hud.bikeMaxStability }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-5 h-1.5 ${
                      i < hud.bikeStability ? 'bg-amber-400' : 'bg-red-900/70'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3 font-mono-num text-[11px]">
              <span className="text-amber-200">
                സുമതി: {hud.bikeDodges}/{hud.bikeTotalAmbushes}
              </span>
              <span className="text-sky-200">
                വവ്വാൽ: {hud.bikeBatDodges}/{hud.bikeTotalBats}
              </span>
            </div>
          </div>
        )}

        {/* When Touch Controls are active, place meters here so they never collide with the bottom-left joystick */}
        {isPlaying && showTouchControls && (
          <div className="mt-1.5">{survivalBars}</div>
        )}
      </div>

      {/* TOP-RIGHT: Compact Utility Controls (Inventory [I], Touch Toggle, Mute [M], Pause [P], Restart [R]) — all >= 44x44px */}
      <div className="absolute top-3 right-3 sm:top-5 sm:right-6 flex items-center gap-1 sm:gap-2 pointer-events-auto">
        {isPlaying && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="inventory-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleInventory();
            }}
            aria-label="ഇൻവെന്ററി [I]"
            title="ഇൻവെന്ററി [I]"
            className={`relative w-11 h-11 flex items-center justify-center border text-[11px] font-medium transition-colors cursor-pointer ${
              hud.inventoryOpen
                ? 'bg-amber-400/25 border-amber-400/75 text-amber-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M5 9h14l-1 11H6L5 9z" />
              <path d="M9 9V6a3 3 0 016 0v3" />
            </svg>
            {(hud.inventory.length > 0 ||
              hud.spareBatteries > 0 ||
              hud.unreadJournalCount > 0) && (
              <span
                className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 flex items-center justify-center font-mono-num text-[10px] font-bold ${
                  hud.unreadJournalCount > 0
                    ? 'bg-emerald-400 text-[#07110b]'
                    : 'bg-[#e2aa49] text-[#0c0d10]'
                }`}
              >
                {hud.unreadJournalCount > 0
                  ? `+${hud.unreadJournalCount}`
                  : hud.inventory.length + hud.spareBatteries}
              </span>
            )}
          </button>
        )}

        {(isPlaying || isRidingBike) && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouchControls();
            }}
            aria-label={
              showTouchControls
                ? 'ടച്ച് കൺട്രോൾ ഓഫ് ചെയ്യുക'
                : 'ടച്ച് കൺട്രോൾ ഓൺ ചെയ്യുക'
            }
            title="ടച്ച് കൺട്രോൾ"
            className={`w-11 h-11 flex items-center justify-center border text-[11px] font-medium transition-colors cursor-pointer ${
              showTouchControls
                ? 'bg-amber-400/20 border-amber-400/65 text-amber-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#d7d2c8] hover:border-amber-400/60'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="6" y="3" width="12" height="18" rx="2" />
              <circle cx="12" cy="17" r="1" />
            </svg>
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={hud.muted ? 'ശബ്ദം ഓൺ [M]' : 'ശബ്ദം മ്യൂട്ട് [M]'}
          title="ശബ്ദം [M]"
          className="w-11 h-11 flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            {hud.muted ? (
              <path d="M22 9l-6 6M16 9l6 6" />
            ) : (
              <path d="M15.54 8.46a5 5 0 010 7.07" />
            )}
          </svg>
        </button>

        {(isPlaying || isRidingBike) && (
          <>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="പോസ് [P]"
              title="പോസ് [P]"
              className="w-11 h-11 flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="വീണ്ടും തുടങ്ങുക [R]"
              title="വീണ്ടും തുടങ്ങുക [R]"
              className="w-11 h-11 flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M3 12a9 9 0 103-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </>
        )}
      </div>

      {/* CENTER: Reticle & Directly Tappable Contextual Interact Prompt */}
      {isPlaying && !hud.activeClue && !hud.inventoryOpen && (
        <>
          <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <div
              className={`rounded-full transition-transform duration-150 ${
                hud.prompt
                  ? 'w-2.5 h-2.5 bg-amber-300 shadow-[0_0_10px_rgba(245,180,75,0.85)]'
                  : 'w-1.5 h-1.5 bg-white/55'
              }`}
            />
          </div>

          {hud.prompt && (
            <div className="fixed left-1/2 top-[56%] -translate-x-1/2 flex flex-col items-center text-center pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onInteract();
                }}
                className="flex items-center gap-2.5 px-4 py-2.5 bg-[#080c13]/88 border border-amber-400/55 hover:border-amber-300 transition-colors cursor-pointer"
              >
                <span className="font-mono-num text-xs font-semibold px-1.5 py-0.5 bg-amber-400/20 text-amber-200 border border-amber-300/40">
                  E
                </span>
                <span className="text-xs sm:text-sm font-medium text-[#f3eee2] whitespace-nowrap">
                  {hud.prompt.label}
                </span>
              </button>
              {hud.prompt.sublabel && (
                <span className="mt-1 text-[11px] sm:text-xs text-[#b5becc] hud-text-shadow pointer-events-none">
                  {hud.prompt.sublabel}
                </span>
              )}
            </div>
          )}

          {/* Pointer-lock gentle hint in top-center on desktop only */}
          {!showTouchControls && !hud.isPointerLocked && (
            <div className="fixed top-5 left-1/2 -translate-x-1/2 pointer-events-auto hidden md:block">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onLockPointer();
                }}
                className="px-3.5 py-1.5 text-xs text-[#c8d0dc] bg-[#080c14]/75 border border-white/15 hover:border-amber-400/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                360° മൗസ് കാഴ്ചയ്ക്ക് സ്ക്രീനിൽ ക്ലിക്ക് ചെയ്യുക · അമ്പടയാളം (← →) ഉപയോഗിക്കാം
              </button>
            </div>
          )}
        </>
      )}

      {/* HIGH-PRIORITY BIKE DODGE TELEGRAPH (Sumathi ambush or Swooping Bat) */}
      {isRidingBike && hud.bikeDodgeHint && hud.bikeThreatKind && (
        <div
          data-testid="bike-dodge-alert"
          className={`fixed top-14 sm:top-8 left-1/2 -translate-x-1/2 w-[90vw] max-w-md px-4 py-2.5 text-center border hud-text-shadow ${
            hud.bikeThreatKind === 'bat'
              ? 'bg-[#1c1026]/92 border-amber-400/75 text-amber-100'
              : 'bg-[#2a090e]/92 border-red-500/75 text-red-100'
          }`}
        >
          <div className="text-[11px] uppercase tracking-wider opacity-85">
            {hud.bikeThreatKind === 'bat'
              ? 'വവ്വാൽ പക്ഷി പറന്നിറങ്ങുന്നു!'
              : 'സുമതി റോഡിൽ പ്രത്യക്ഷപ്പെട്ടു!'}
          </div>
          <div className="mt-0.5 text-sm sm:text-base font-bold">
            {hud.bikeDodgeHint === 'left'
              ? '◀ ഇടത്തേക്ക് വെട്ടിക്കൂ (A / ←)'
              : 'വലത്തേക്ക് വെട്ടിക്കൂ (D / →) ▶'}
          </div>
        </div>
      )}

      {/* HIGH-PRIORITY SURVIVAL WARNING ALERT (when Sumathi stalks or chases on foot) */}
      {isPlaying && hud.warningAlert && !isJumpscare && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 w-[90vw] max-w-md px-4 py-2 text-center bg-[#240a0e]/92 border border-red-500/60 text-xs sm:text-sm font-medium text-red-100 hud-text-shadow ${
            showTouchControls ? 'top-[224px] sm:top-16' : 'top-16'
          }`}
        >
          {hud.warningAlert}
        </div>
      )}

      {/* TRANSIENT STORY / ITEM TOAST (shown when no red warning alert is active) */}
      {hud.toastMessage && !hud.warningAlert && !isJumpscare && !(isRidingBike && hud.bikeDodgeHint) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 w-[90vw] max-w-lg px-4 py-2 text-center bg-[#080b12]/88 border border-white/15 text-xs sm:text-sm text-[#ebe5d9] hud-text-shadow ${
            showTouchControls ? 'top-[224px] sm:top-18' : 'top-20 sm:top-18'
          }`}
        >
          {hud.toastMessage}
        </div>
      )}

      {/* CINEMATIC / CRASH SUBTITLE CAPTION */}
      {(isDawnCinematic || isBikeCrash) && (
        <div
          className={`fixed bottom-12 left-1/2 -translate-x-1/2 px-5 py-2.5 border text-xs sm:text-sm hud-text-shadow text-center max-w-[90vw] ${
            isBikeCrash
              ? 'bg-[#25090d]/90 border-red-500/60 text-red-100'
              : 'bg-[#080c14]/82 border-amber-400/35 text-amber-100'
          }`}
        >
          {isBikeCrash
            ? 'വവ്വാൽ പക്ഷി ബൈക്കിൽ വന്നിടിച്ചു! ബൈക്ക് നിയന്ത്രണം വിട്ട് മറിയുന്നു...'
            : 'കൽവിളക്ക് തെളിഞ്ഞു — സുമതി വളവിൽ പുലർച്ചെ വെളിച്ചം പരക്കുന്നു...'}
        </div>
      )}

      {/* BOTTOM-LEFT: Minimalist Survival Bars or Flat Bike Controls Hint on Desktop */}
      {isPlaying && !showTouchControls && (
        <div className="absolute bottom-6 left-6">{survivalBars}</div>
      )}
      {isRidingBike && !showTouchControls && (
        <div className="absolute bottom-6 left-6 text-xs text-[#cfd6e0]/90 hud-text-shadow flex items-center gap-3">
          <span>
            <strong className="font-mono-num text-amber-300">A / D</strong> ·{' '}
            <strong className="font-mono-num text-amber-300">← / →</strong> വെട്ടിക്കുക
          </span>
          <span className="text-white/25">|</span>
          <span>
            <strong className="font-mono-num text-amber-300">W / ↑</strong> വേഗം
          </span>
          <span className="text-white/25">|</span>
          <span>
            <strong className="font-mono-num text-amber-300">Shift</strong> ബൂസ്റ്റ്
          </span>
          <span className="text-white/25">|</span>
          <span>
            <strong className="font-mono-num text-amber-300">S / ↓</strong> ബ്രേക്ക്
          </span>
        </div>
      )}

      {/* BOTTOM-CENTER: Minimal Transparent Inventory Slots (compact on mobile portrait) */}
      {isPlaying && !hud.inventoryOpen && (
        <div
          className="absolute bottom-2.5 sm:bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1 sm:gap-1.5 pointer-events-auto"
          aria-label="ശേഖരിച്ച സാധനങ്ങൾ"
        >
          {INVENTORY_ORDER.map((id, idx) => {
            const owned = hud.inventory.includes(id);
            const meta = ITEM_CATALOG[id];
            const isClue = meta.isClue;
            return (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                disabled={!owned || !isClue}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (owned && isClue) {
                    onInspectClue(id as ClueLore['id']);
                  }
                }}
                title={
                  owned
                    ? `${meta.nameMl}${isClue ? ' (വായിക്കാൻ ക്ലിക്ക് ചെയ്യുക)' : ''}`
                    : `${meta.nameMl} (ശേഖരിച്ചിട്ടില്ല)`
                }
                aria-label={`${meta.nameMl} ${owned ? 'ശേഖരിച്ചു' : 'ശേഖരിച്ചിട്ടില്ല'}`}
                className={`relative w-10 h-10 sm:w-14 sm:h-14 flex flex-col items-center justify-center gap-0.5 sm:gap-1 border transition-colors ${
                  owned
                    ? 'bg-[#0b1018]/80 border-amber-400/50 text-amber-100 cursor-pointer hover:border-amber-300'
                    : 'bg-[#070a10]/55 border-white/10 text-[#667082] cursor-default'
                }`}
              >
                {isClue && (
                  <span className="absolute top-0.5 left-1 font-mono-num text-[8px] sm:text-[9px] text-[#838e9e]">
                    {idx + 1}
                  </span>
                )}
                <ItemIcon id={id} owned={owned} />
                <span className="text-[8px] sm:text-[10px] leading-none truncate max-w-[40px] sm:max-w-[48px]">
                  {meta.shortMl}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
