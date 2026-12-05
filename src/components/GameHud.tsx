import React from 'react';
import {
  Backpack,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  Flashlight,
  FlashlightOff,
  Gamepad2,
  Gauge,
  Hand,
  HeartPulse,
  Maximize2,
  Minimize2,
  Pause,
  RotateCcw,
  RotateCw,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  computeFearVignetteParams,
  computeMonsoonWeatherParams,
  ITEM_CATALOG,
} from '../game/rules';
import { TOTAL_ROAD_METERS } from '../game/roadCurve';
import type { ClueLore, HudSnapshot, InventoryItemId } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  isLandscapeCompact: boolean;
  isFullscreen: boolean;
  onToggleTouchControls: () => void;
  onToggleFullscreen: () => void;
  onToggleInventory: () => void;
  onToggleGraphicsQuality: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onInspectClue: (id: ClueLore['id']) => void;
  onLockPointer: () => void;
  onInteract: () => void;
  onReloadGun: () => void;
  onInspectGun: () => void;
  onFireGun: () => void;
  onToggleGunEquip: () => void;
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

function ItemIcon({ id, owned, compact }: { id: InventoryItemId; owned: boolean; compact: boolean }) {
  const stroke = owned ? '#f0c36d' : '#586273';
  const fill = owned ? 'rgba(240, 195, 109, 0.16)' : 'none';
  const sizeClass = compact ? 'w-4 h-4' : 'w-4 h-4 sm:w-5 sm:h-5';

  switch (id) {
    case 'clue_newspaper':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <rect x="4" y="3" width="16" height="18" rx="1" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </svg>
      );
    case 'clue_diary':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M6 3h11a2 2 0 012 2v14a2 2 0 01-2 2H6a1 1 0 01-1-1V4a1 1 0 011-1z" />
          <path d="M9 3v18M12 8h4M12 12h4" />
        </svg>
      );
    case 'clue_locket':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M8 3l4 5 4-5" />
          <path d="M12 8c-3.5 1-5 4-5 6.5C7 17.5 9.2 20 12 20s5-2.5 5-5.5C17 12 15.5 9 12 8z" />
        </svg>
      );
    case 'workshop_key':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <circle cx="8" cy="12" r="4" />
          <path d="M12 12h9M17 12v3M20 12v2" />
        </svg>
      );
    case 'spark_plug':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M10 3h4v4h-4zM8 7h8v4H8zM10 11h4v6l-2 3-2-3v-6z" />
          <path d="M12 20v2h3" />
        </svg>
      );
    case 'petrol_can':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <path d="M6 8l3-4h6v3h3v13a1 1 0 01-1 1H7a1 1 0 01-1-1V8z" />
          <path d="M10 12l4 4M14 12l-4 4" />
        </svg>
      );
    case 'matchbox':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill={fill} stroke={stroke} strokeWidth="1.6">
          <rect x="4" y="9" width="16" height="11" rx="1" />
          <path d="M12 2c1.8 2 2 3.8 0 5.5C10 5.8 10.2 4 12 2z" />
        </svg>
      );
  }
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  isLandscapeCompact,
  isFullscreen,
  onToggleTouchControls,
  onToggleFullscreen,
  onToggleInventory,
  onToggleGraphicsQuality,
  onToggleMute,
  onTogglePause,
  onRestart,
  onInspectClue,
  onLockPointer,
  onInteract,
  onReloadGun,
  onInspectGun,
  onFireGun,
  onToggleGunEquip,
}) => {
  const isPlaying = hud.phase === 'playing';
  const isRidingBike = hud.phase === 'riding_bike';
  const isBikeCrash = hud.phase === 'bike_crash';
  const isDawnCinematic = hud.phase === 'cinematic_dawn';
  const isJumpscare = hud.phase === 'jumpscare';

  const fearRatio = Math.max(0, Math.min(1, hud.fear / 100));
  const fearIntensity = Math.pow(fearRatio, 1.15);
  const fearPulseDuration = Math.max(0.42, 1.35 - fearRatio * 0.88);
  const vignette = computeFearVignetteParams(hud.fear, {
    dangerLevel: hud.dangerLevel,
    isDawnCinematic,
  });
  const weather = computeMonsoonWeatherParams({
    sumathiWorldDist: hud.sumathiDistance,
    sumathiMode: hud.sumathiMode,
    dangerLevel: hud.dangerLevel,
    bikeThreatKind: hud.bikeThreatKind,
    isDawnCinematic,
  });
  const progressPct = Math.min(100, (hud.distanceMeters / TOTAL_ROAD_METERS) * 100);

  const utilBtnSize = isLandscapeCompact ? 'w-10 h-10' : 'w-11 h-11';

  // Compact icon-first survival meters (keeps mobile landscape uncluttered)
  const survivalBars = (
    <div
      className={`flex flex-col ${
        isLandscapeCompact ? 'gap-1 w-32' : 'gap-1.5 sm:gap-2 w-36 sm:w-48'
      } hud-text-shadow`}
    >
      {/* Flashlight Battery */}
      <div className="flex items-center gap-1.5">
        {hud.flashlightOn ? (
          <Flashlight className="w-3.5 h-3.5 text-[#f0c36d] shrink-0" strokeWidth={2} />
        ) : (
          <FlashlightOff className="w-3.5 h-3.5 text-[#7b8798] shrink-0" strokeWidth={2} />
        )}
        <div className="flex-1 h-1.5 bg-white/15 overflow-hidden">
          <div
            className={`h-full transition-transform duration-150 origin-left ${
              hud.battery < 22 ? 'bg-red-400' : 'bg-[#e6b355]'
            }`}
            style={{ transform: `scaleX(${hud.battery / 100})` }}
          />
        </div>
        <span className="font-mono-num text-[10px] sm:text-xs text-[#e6e0d4] w-8 text-right shrink-0">
          {hud.battery}%
        </span>
        {hud.spareBatteries > 0 && (
          <span
            className="font-mono-num text-[10px] text-emerald-300 shrink-0"
            title="എക്സ്ട്രാ ബാറ്ററികൾ [B]"
          >
            +{hud.spareBatteries}
          </span>
        )}
      </div>

      {/* Stamina */}
      <div className="flex items-center gap-1.5">
        <Zap className="w-3.5 h-3.5 text-[#8fb8d6] shrink-0" strokeWidth={2} />
        <div className="flex-1 h-1 bg-white/15 overflow-hidden">
          <div
            className="h-full bg-[#8fb8d6] transition-transform duration-100 origin-left"
            style={{ transform: `scaleX(${hud.stamina / 100})` }}
          />
        </div>
        <span className="font-mono-num text-[10px] sm:text-xs text-[#cfd6e0] w-8 text-right shrink-0">
          {hud.stamina}%
        </span>
      </div>

      {/* Fear Meter */}
      {hud.fear > 8 && (
        <div className="flex items-center gap-1.5">
          <HeartPulse className="w-3.5 h-3.5 text-red-400 shrink-0" strokeWidth={2} />
          <div className="flex-1 h-1.5 bg-red-950/60 overflow-hidden">
            <div
              className="h-full bg-red-500 transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${hud.fear / 100})` }}
            />
          </div>
          <span className="font-mono-num text-[10px] sm:text-xs text-red-200 w-8 text-right shrink-0">
            {hud.fear}%
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden">
      {/* Lightweight atmospheric Film Grain + Dynamic Monsoon Rain & Mist + GPU-composited Fear Vignette */}
      <div className="absolute inset-0 film-grain-overlay opacity-70" />

      {/* Dynamic Kerala Monsoon Rain & Rolling Mist (triggers smoothly when Sumathi is nearby) */}
      <div
        aria-hidden="true"
        data-testid="monsoon-weather-overlay"
        data-storm-intensity={weather.stormIntensity.toFixed(3)}
        data-rain-opacity={weather.rainPrimaryOpacity.toFixed(3)}
        data-mist-opacity={weather.mistBackOpacity.toFixed(3)}
        className="absolute inset-0 pointer-events-none overflow-hidden"
      >
        {/* Rolling Kerala Valley Mist (Back Layer) */}
        <div
          className="absolute -inset-x-[12%] -inset-y-[6%] monsoon-fade-layer"
          style={{ opacity: weather.mistBackOpacity }}
        >
          <div className="w-full h-full monsoon-mist-back" />
        </div>

        {/* Faster Foreground Mist Wisps */}
        <div
          className="absolute -inset-x-[12%] -inset-y-[6%] monsoon-fade-layer"
          style={{ opacity: weather.mistFrontOpacity }}
        >
          <div className="w-full h-full monsoon-mist-front" />
        </div>

        {/* Slanted Heavy Kerala Monsoon Rain (Primary Streaks) */}
        <div
          className="absolute -inset-[22%] monsoon-fade-layer"
          style={{ opacity: weather.rainPrimaryOpacity }}
        >
          <div
            className="w-full h-full monsoon-rain-primary"
            style={{ animationDuration: `${weather.rainDurationSec.toFixed(2)}s` }}
          />
        </div>

        {/* Parallax Fine Wind-Driven Rain (Secondary Layer) */}
        <div
          className="absolute -inset-[22%] monsoon-fade-layer"
          style={{ opacity: weather.rainSecondaryOpacity }}
        >
          <div
            className="w-full h-full monsoon-rain-secondary"
            style={{
              animationDuration: `${(weather.rainDurationSec * 1.38).toFixed(2)}s`,
            }}
          />
        </div>
      </div>

      {/* Static subtle atmospheric edge frame */}
      <div aria-hidden="true" className="absolute inset-0 fear-vignette-base" />

      {/* Primary Screen-Space Fear Vignette (GPU-composited opacity + scale CSS transitions) */}
      <div
        aria-hidden="true"
        data-testid="fear-vignette"
        data-fear-level={hud.fear}
        data-vignette-opacity={vignette.outerOpacity.toFixed(3)}
        data-vignette-scale={vignette.outerScale.toFixed(3)}
        className="absolute inset-0 fear-vignette-dark"
        style={{
          opacity: vignette.outerOpacity,
          transform: `scale(${vignette.outerScale.toFixed(3)})`,
        }}
      />

      {/* Secondary Peripheral Tunnel-Vision Darkening at Elevated Fear */}
      <div
        aria-hidden="true"
        data-testid="fear-vignette-tunnel"
        className="absolute inset-0 fear-vignette-tunnel"
        style={{
          opacity: vignette.tunnelOpacity,
          transform: `scale(${vignette.tunnelScale.toFixed(3)})`,
        }}
      />

      {/* Subtle Chromatic Stress Rim (GPU-composited opacity transition) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 fear-vignette-chromatic"
        style={{ opacity: vignette.chromaticOpacity }}
      />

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

      {/* TOP-LEFT: Compact Distance, Landmark & Survival/Bike Telemetry */}
      <div
        className={`absolute flex flex-col gap-0.5 sm:gap-1 ${
          isLandscapeCompact ? 'max-w-[180px]' : 'max-w-[205px] sm:max-w-xs'
        } hud-text-shadow`}
        style={{
          top: isLandscapeCompact
            ? 'max(0.5rem, env(safe-area-inset-top, 0px))'
            : 'max(0.75rem, env(safe-area-inset-top, 0px))',
          left: 'max(0.85rem, env(safe-area-inset-left, 0px))',
        }}
      >
        <div className="flex items-baseline gap-1.5">
          <span
            className={`font-mono-num font-semibold tracking-tight text-[#f2ede2] ${
              isLandscapeCompact ? 'text-xl' : 'text-2xl sm:text-4xl'
            }`}
          >
            {hud.distanceMeters}
          </span>
          <span className="font-mono-num text-[11px] sm:text-xs text-[#9ca7b8]">
            / {TOTAL_ROAD_METERS}m
          </span>
          {isRidingBike && (
            <span
              className={`ml-1 font-mono-num font-semibold ${
                isLandscapeCompact ? 'text-xs' : 'text-sm sm:text-base'
              } ${hud.bikeBoostActive ? 'text-amber-300' : 'text-sky-200'}`}
            >
              {hud.bikeSpeedKmh} km/h
            </span>
          )}
        </div>

        <div
          className={`${
            isLandscapeCompact ? 'w-32' : 'w-36 sm:w-48'
          } h-[2px] bg-white/15 overflow-hidden`}
        >
          <div
            className="h-full bg-[#e2aa49] transition-transform duration-150 origin-left"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>

        <div
          className={`font-medium text-[#cfd6e0] truncate ${
            isLandscapeCompact ? 'text-[10px]' : 'text-[11px] sm:text-sm'
          }`}
        >
          {hud.landmarkName}
        </div>

        {isPlaying && !isLandscapeCompact && (
          <div className="text-[10px] sm:text-xs text-[#e2be78]/90 leading-snug line-clamp-1">
            {hud.objectiveHint}
          </div>
        )}

        {isRidingBike && (
          <div className="mt-0.5 flex flex-col gap-0.5 text-[10px] sm:text-xs text-[#d6dce6]">
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" strokeWidth={2} />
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
            <div className="flex items-center gap-2.5 font-mono-num text-[10px] sm:text-[11px]">
              <span className="text-amber-200">
                സുമതി {hud.bikeDodges}/{hud.bikeTotalAmbushes}
              </span>
              <span className="text-sky-200">
                വവ്വാൽ {hud.bikeBatDodges}/{hud.bikeTotalBats}
              </span>
            </div>
          </div>
        )}

        {/* When Touch Controls are active, place icon-compact meters here so they never collide with the bottom-left joystick */}
        {isPlaying && showTouchControls && (
          <div className="mt-1 flex flex-col gap-1">
            {survivalBars}
            {(hud.hasGun || hud.ammoReserve > 0) && (
              <div
                data-testid="ammo-hud-counter"
                className="flex items-center gap-1.5 text-[11px] font-mono-num text-amber-200 pointer-events-auto"
              >
                <Crosshair className="w-3.5 h-3.5 text-amber-300 shrink-0" strokeWidth={2.1} />
                <span className="font-semibold">
                  {hud.ammoLoaded} / {hud.ammoReserve}
                </span>
                {hud.gunReloading && (
                  <span className="text-[10px] text-amber-300/90">...</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Icon-Only Utility Bar (Inventory, Fullscreen, Touch Toggle, Mute, Pause, Restart) */}
      <div
        className="absolute flex items-center gap-1 sm:gap-1.5 pointer-events-auto"
        style={{
          top: isLandscapeCompact
            ? 'max(0.5rem, env(safe-area-inset-top, 0px))'
            : 'max(0.75rem, env(safe-area-inset-top, 0px))',
          right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
        }}
      >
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
            className={`relative ${utilBtnSize} rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
              hud.inventoryOpen
                ? 'bg-amber-400/25 border-amber-400/75 text-amber-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200'
            }`}
          >
            <Backpack className="w-4 h-4" strokeWidth={2} />
            {(hud.inventory.length > 0 ||
              hud.spareBatteries > 0 ||
              hud.unreadJournalCount > 0) && (
              <span
                className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-sm flex items-center justify-center font-mono-num text-[10px] font-bold ${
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

        <button
          type="button"
          tabIndex={-1}
          data-testid="graphics-quality-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleGraphicsQuality();
          }}
          aria-label={
            hud.graphicsQuality === 'high'
              ? 'ഗ്രാഫിക്സ്: ഹൈ — ലോ ആക്കാൻ ക്ലിക്ക് ചെയ്യുക'
              : 'ഗ്രാഫിക്സ്: ലോ — ഹൈ ആക്കാൻ ക്ലിക്ക് ചെയ്യുക'
          }
          title={
            hud.graphicsQuality === 'high'
              ? 'Graphics: High (Switch to Low)'
              : 'Graphics: Low (Switch to High)'
          }
          className={`relative ${utilBtnSize} rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
            hud.graphicsQuality === 'low'
              ? 'bg-emerald-500/20 border-emerald-400/65 text-emerald-200'
              : 'bg-[#090d14]/75 border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200'
          }`}
        >
          <Gauge className="w-4 h-4" strokeWidth={2} />
          <span
            className={`absolute -top-1 -right-1 px-1 h-4 rounded-sm flex items-center justify-center font-mono-num text-[9px] font-bold ${
              hud.graphicsQuality === 'low'
                ? 'bg-emerald-400 text-[#07120c]'
                : 'bg-[#1a2230] text-[#dce2eb] border border-white/20'
            }`}
          >
            {hud.graphicsQuality === 'high' ? 'HI' : 'LO'}
          </span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleFullscreen();
          }}
          aria-label={isFullscreen ? 'ഫുൾസ്ക്രീൻ പുറത്തുകടക്കുക' : 'ഫുൾസ്ക്രീൻ ലാൻഡ്സ്കേപ്പ്'}
          title="ഫുൾസ്ക്രീൻ"
          className={`${utilBtnSize} rounded-lg flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer`}
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" strokeWidth={2} />
          ) : (
            <Maximize2 className="w-4 h-4" strokeWidth={2} />
          )}
        </button>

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
            className={`${utilBtnSize} rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
              showTouchControls
                ? 'bg-amber-400/20 border-amber-400/65 text-amber-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#d7d2c8] hover:border-amber-400/60'
            }`}
          >
            <Gamepad2 className="w-4 h-4" strokeWidth={2} />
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
          className={`${utilBtnSize} rounded-lg flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer`}
        >
          {hud.muted ? (
            <VolumeX className="w-4 h-4" strokeWidth={2} />
          ) : (
            <Volume2 className="w-4 h-4" strokeWidth={2} />
          )}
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
              className={`${utilBtnSize} rounded-lg flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer`}
            >
              <Pause className="w-4 h-4" strokeWidth={2} />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="വീണ്ടും തുടങ്ങുക"
              title="വീണ്ടും തുടങ്ങുക"
              className={`${utilBtnSize} rounded-lg flex items-center justify-center bg-[#090d14]/75 border border-white/15 text-[#d7d2c8] hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer`}
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2} />
            </button>
          </>
        )}
      </div>

      {/* CENTER: Reticle & Compact Contextual Interact Trigger */}
      {isPlaying && !hud.activeClue && !hud.inventoryOpen && (
        <>
          {/* Dynamic Focus Aim Reticle when gun is equipped (hidden during close-up viewmodel inspection) */}
          {hud.gunInspecting ? null : hud.hasGun && hud.gunEquipped ? (
            <div
              data-testid="gun-focus-reticle"
              data-focus={hud.aimFocus.toFixed(2)}
              data-spread={Math.round(hud.aimSpreadPx)}
              data-target-zone={hud.aimTargetZone}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            >
              {(() => {
                const spread = Math.round(hud.aimSpreadPx);
                const isSteady = hud.aimFocus >= 0.68;
                const isHeadLock = hud.aimTargetZone === 'head';
                const isBodyLock = hud.aimTargetZone === 'body';
                const tickColor = isHeadLock
                  ? 'bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.95)]'
                  : isBodyLock
                    ? 'bg-amber-300 shadow-[0_0_7px_rgba(252,211,77,0.8)]'
                    : isSteady
                      ? 'bg-emerald-300/90 shadow-[0_0_6px_rgba(110,231,183,0.65)]'
                      : 'bg-white/65';
                const dotColor = isHeadLock
                  ? 'bg-red-500 scale-125'
                  : isSteady
                    ? 'bg-amber-300'
                    : 'bg-white/75';
                const ringDiameter = Math.max(18, spread * 2 + 10);
                const ringBorder = isHeadLock
                  ? 'border-red-400/90 shadow-[0_0_12px_rgba(248,113,113,0.6)]'
                  : isBodyLock
                    ? 'border-amber-300/80'
                    : isSteady
                      ? 'border-emerald-300/60'
                      : 'border-white/25';
                return (
                  <div className="relative w-0 h-0 flex items-center justify-center">
                    {/* Contracting steady-breath outer focus ring */}
                    <span
                      className={`absolute rounded-full border transition-all duration-100 ${ringBorder}`}
                      style={{
                        width: `${ringDiameter}px`,
                        height: `${ringDiameter}px`,
                        opacity: isSteady || isHeadLock || isBodyLock ? 0.9 : 0.45,
                      }}
                    />
                    {/* Center focus pip */}
                    <span
                      className={`absolute w-1.5 h-1.5 rounded-full transition-all duration-100 ${dotColor}`}
                    />
                    {/* Top tick */}
                    <span
                      className={`absolute w-[2px] h-2.5 transition-all duration-100 ${tickColor}`}
                      style={{ transform: `translateY(${-(spread + 5)}px)` }}
                    />
                    {/* Bottom tick */}
                    <span
                      className={`absolute w-[2px] h-2.5 transition-all duration-100 ${tickColor}`}
                      style={{ transform: `translateY(${spread + 5}px)` }}
                    />
                    {/* Left tick */}
                    <span
                      className={`absolute h-[2px] w-2.5 transition-all duration-100 ${tickColor}`}
                      style={{ transform: `translateX(${-(spread + 5)}px)` }}
                    />
                    {/* Right tick */}
                    <span
                      className={`absolute h-[2px] w-2.5 transition-all duration-100 ${tickColor}`}
                      style={{ transform: `translateX(${spread + 5}px)` }}
                    />
                    {/* Compact stealth headshot lock indicator directly beneath reticle */}
                    {isHeadLock && isSteady && (
                      <span
                        className="absolute whitespace-nowrap font-mono-num text-[10px] font-bold tracking-wider text-red-300 hud-text-shadow"
                        style={{ transform: `translateY(${spread + 20}px)` }}
                      >
                        HEADSHOT
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
              <div
                className={`rounded-full transition-transform duration-150 ${
                  hud.prompt
                    ? 'w-2.5 h-2.5 bg-amber-300 shadow-[0_0_10px_rgba(245,180,75,0.85)]'
                    : 'w-1.5 h-1.5 bg-white/55'
                }`}
              />
            </div>
          )}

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
                aria-label={hud.prompt.label}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#080c13]/88 border border-amber-400/60 hover:border-amber-300 transition-colors cursor-pointer"
              >
                <Hand className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={2.2} />
                <span className="text-xs font-medium text-[#f3eee2] whitespace-nowrap">
                  {hud.prompt.label}
                </span>
              </button>
            </div>
          )}

          {/* Pointer-lock gentle hint on desktop only */}
          {!showTouchControls && !hud.isPointerLocked && (
            <div className="fixed top-5 left-1/2 -translate-x-1/2 pointer-events-auto hidden lg:block">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onLockPointer();
                }}
                className="px-3 py-1.5 rounded-lg text-xs text-[#c8d0dc] bg-[#080c14]/75 border border-white/15 hover:border-amber-400/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                360° മൗസ് കാഴ്ചയ്ക്ക് ക്ലിക്ക് ചെയ്യുക
              </button>
            </div>
          )}
        </>
      )}

      {/* HIGH-PRIORITY BIKE DODGE TELEGRAPH (compact icon-directional banner in landscape) */}
      {isRidingBike && hud.bikeDodgeHint && hud.bikeThreatKind && (
        <div
          data-testid="bike-dodge-alert"
          className={`fixed left-1/2 -translate-x-1/2 flex items-center justify-center gap-2 border hud-text-shadow ${
            isLandscapeCompact
              ? 'top-2 px-3 py-1.5 text-xs'
              : 'top-14 sm:top-6 px-4 py-2 text-sm sm:text-base'
          } ${
            hud.bikeThreatKind === 'bat'
              ? 'bg-[#1c1026]/90 border-amber-400/75 text-amber-100'
              : 'bg-[#2a090e]/90 border-red-500/75 text-red-100'
          }`}
        >
          {hud.bikeDodgeHint === 'left' && (
            <ChevronLeft className="w-5 h-5 text-amber-300 shrink-0" strokeWidth={2.8} />
          )}
          <span className="font-bold whitespace-nowrap">
            {hud.bikeThreatKind === 'bat' ? 'വവ്വാൽ!' : 'സുമതി!'}
            {' · '}
            {hud.bikeDodgeHint === 'left' ? 'ഇടത്തേക്ക്' : 'വലത്തേക്ക്'}
          </span>
          {hud.bikeDodgeHint === 'right' && (
            <ChevronRight className="w-5 h-5 text-amber-300 shrink-0" strokeWidth={2.8} />
          )}
        </div>
      )}

      {/* HIGH-PRIORITY SURVIVAL WARNING ALERT */}
      {isPlaying && hud.warningAlert && !isJumpscare && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 text-center bg-[#240a0e]/92 border border-red-500/60 font-medium text-red-100 hud-text-shadow rounded-md ${
            isLandscapeCompact
              ? 'top-13 max-w-[360px] px-3 py-1 text-[11px] leading-snug'
              : 'top-16 max-w-md px-3.5 py-1.5 text-xs'
          }`}
        >
          {hud.warningAlert}
        </div>
      )}

      {/* TRANSIENT STORY / ITEM TOAST */}
      {hud.toastMessage &&
        !hud.warningAlert &&
        !isJumpscare &&
        !(isRidingBike && hud.bikeDodgeHint) && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 text-center bg-[#080b12]/88 border border-white/15 text-[#ebe5d9] hud-text-shadow rounded-md ${
              isLandscapeCompact
                ? 'top-13 max-w-[360px] px-3 py-1 text-[11px] leading-snug'
                : 'top-16 sm:top-18 max-w-md px-3.5 py-1.5 text-xs'
            }`}
          >
            {hud.toastMessage}
          </div>
        )}

      {/* CINEMATIC / CRASH SUBTITLE CAPTION */}
      {(isDawnCinematic || isBikeCrash) && (
        <div
          className={`fixed bottom-8 sm:bottom-12 left-1/2 -translate-x-1/2 px-4 py-2 border text-xs sm:text-sm hud-text-shadow text-center max-w-[90vw] ${
            isBikeCrash
              ? 'bg-[#25090d]/90 border-red-500/60 text-red-100'
              : 'bg-[#080c14]/82 border-amber-400/35 text-amber-100'
          }`}
        >
          {isBikeCrash
            ? 'വവ്വാൽ പക്ഷി ബൈക്കിൽ വന്നിടിച്ചു! ബൈക്ക് മറിയുന്നു...'
            : 'കൽവിളക്ക് തെളിഞ്ഞു — സുമതി വളവിൽ പുലർച്ചെ വെളിച്ചം പരക്കുന്നു...'}
        </div>
      )}

      {/* BOTTOM-LEFT: Minimalist Survival Bars or Flat Bike Controls Hint on Desktop */}
      {isPlaying && !showTouchControls && (
        <div className="absolute bottom-6 left-6">{survivalBars}</div>
      )}

      {/* BOTTOM-RIGHT: Desktop Gun Ammo Counter (Loaded / Reserve) + Manual Reload [R] */}
      {isPlaying && !showTouchControls && (hud.hasGun || hud.ammoReserve > 0) && (
        <div
          data-testid="ammo-hud-counter"
          className="absolute bottom-6 right-6 flex items-center gap-2.5 pointer-events-auto hud-text-shadow"
        >
          <button
            type="button"
            tabIndex={-1}
            disabled={!hud.hasGun}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleGunEquip();
            }}
            title={hud.hasGun ? 'തോക്ക് എടുക്കുക/മാറ്റുക [Q]' : 'തോക്ക് കണ്ടെത്തിയിട്ടില്ല'}
            className={`px-3 py-2 rounded-lg border flex items-center gap-2.5 transition-colors ${
              hud.hasGun && hud.gunEquipped
                ? 'bg-[#090d14]/84 border-amber-400/55 text-[#f4efe4] cursor-pointer hover:border-amber-300'
                : 'bg-[#090d14]/65 border-white/15 text-[#9aa5b5]'
            }`}
          >
            <Crosshair
              className={`w-4 h-4 ${
                hud.ammoLoaded > 0 ? 'text-amber-300' : 'text-red-400'
              }`}
              strokeWidth={2}
            />
            <div className="flex items-baseline gap-1 font-mono-num">
              <span
                className={`text-xl font-bold leading-none ${
                  hud.ammoLoaded === 0 && hud.hasGun ? 'text-red-400' : 'text-[#f4efe4]'
                }`}
              >
                {hud.ammoLoaded}
              </span>
              <span className="text-xs text-[#8f9baa]">/ {hud.ammoReserve}</span>
            </div>
            {/* Visual 2-round chamber pips */}
            {hud.hasGun && (
              <div className="flex items-center gap-1 ml-0.5">
                {Array.from({ length: hud.ammoMagCapacity }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 h-3.5 rounded-[1px] ${
                      idx < hud.ammoLoaded ? 'bg-amber-300' : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
            )}
          </button>

          {hud.hasGun && (
            <>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-inspect-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onInspectGun();
                }}
                aria-label="തോക്ക് പരിശോധിക്കുക [V] / Inspect Gun [V]"
                title="തോക്ക് പരിശോധിക്കുക [V] / Inspect Gun [V]"
                className={`h-11 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  hud.gunInspecting
                    ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                    : 'bg-[#090d14]/78 border-white/15 text-[#aeb8c7] hover:border-amber-400/55 hover:text-amber-200'
                }`}
              >
                <Eye className="w-4 h-4" strokeWidth={2.1} />
                <span className="font-mono-num text-[11px]">[V]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-reload-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReloadGun();
                }}
                aria-label="റീലോഡ് [R]"
                title="റീലോഡ് [R]"
                className={`h-11 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  hud.gunReloading
                    ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                    : hud.ammoLoaded < hud.ammoMagCapacity && hud.ammoReserve > 0
                      ? 'bg-amber-400/20 border-amber-400/65 text-amber-200 hover:bg-amber-400/30'
                      : 'bg-[#090d14]/78 border-white/15 text-[#aeb8c7] hover:border-white/35'
                }`}
              >
                <RotateCw
                  className={`w-4 h-4 ${hud.gunReloading ? 'animate-spin' : ''}`}
                  strokeWidth={2.1}
                />
                <span className="font-mono-num text-[11px]">[R]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-fire-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onFireGun();
                }}
                aria-label="വെടിവെക്കുക [Space / Click]"
                title="വെടിവെക്കുക [Space / Click]"
                className={`h-11 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  hud.ammoLoaded > 0
                    ? 'bg-red-600/28 border-red-400/65 text-red-200 hover:bg-red-600/40'
                    : 'bg-[#090d14]/78 border-white/15 text-[#7f8a9c]'
                }`}
              >
                <Crosshair className="w-4 h-4" strokeWidth={2.1} />
                <span className="font-mono-num text-[11px]">FIRE</span>
              </button>
            </>
          )}
        </div>
      )}
      {isRidingBike && !showTouchControls && (
        <div className="absolute bottom-6 left-6 text-xs text-[#cfd6e0]/90 hud-text-shadow flex items-center gap-3">
          <span>
            <strong className="font-mono-num text-amber-300">A / D</strong> ·{' '}
            <strong className="font-mono-num text-amber-300">← / →</strong>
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

      {/* BOTTOM-CENTER: Pure Icon Inventory Dock (compact icon-only on mobile/landscape) */}
      {isPlaying && !hud.inventoryOpen && (
        <div
          className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1 sm:gap-1.5 pointer-events-auto"
          style={{
            bottom: isLandscapeCompact
              ? 'max(0.5rem, env(safe-area-inset-bottom, 0px))'
              : 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          }}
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
                className={`relative rounded-lg flex flex-col items-center justify-center border transition-colors ${
                  isLandscapeCompact
                    ? 'w-9 h-9'
                    : showTouchControls
                      ? 'w-10 h-10'
                      : 'w-11 h-11 sm:w-12 sm:h-12'
                } ${
                  owned
                    ? 'bg-[#0b1018]/82 border-amber-400/55 text-amber-100 cursor-pointer hover:border-amber-300'
                    : 'bg-[#070a10]/55 border-white/10 text-[#667082] cursor-default'
                }`}
              >
                {isClue && !isLandscapeCompact && (
                  <span className="absolute top-0.5 left-1 font-mono-num text-[8px] text-[#838e9e]">
                    {idx + 1}
                  </span>
                )}
                <ItemIcon id={id} owned={owned} compact={isLandscapeCompact || showTouchControls} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
