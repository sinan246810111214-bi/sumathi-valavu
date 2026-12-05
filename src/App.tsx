import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Smartphone, X } from 'lucide-react';
import { ClueModal } from './components/ClueModal';
import { GameHud } from './components/GameHud';
import { GuideModal } from './components/GuideModal';
import { InventoryModal } from './components/InventoryModal';
import { MobileControls } from './components/MobileControls';
import {
  GameOverModal,
  PauseModal,
  VictoryModal,
} from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { SumathiValavuEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  distanceMeters: 0,
  landmarkName: 'സ്റ്റാർട്ട് പോയിന്റ് — കേടായ ബൈക്ക്',
  objectiveHint: 'അടുത്തത്: 200m പഴയ വെയിറ്റിംഗ് ഷെഡ് (ബാറ്ററി & ക്ലൂ 1)',
  warningAlert: null,
  battery: 100,
  spareBatteries: 0,
  flashlightOn: true,
  stamina: 100,
  fear: 0,
  dangerLevel: 0,
  isCrouching: false,
  isHiding: false,
  isSprinting: false,
  isPointerLocked: false,
  sumathiMode: 'dormant',
  sumathiDistance: 999,
  inventory: [],
  inventoryOpen: false,
  journalEntries: [],
  unreadJournalCount: 0,
  prompt: null,
  toastMessage: null,
  activeClue: null,
  bikeSpeedKmh: 0,
  bikeStability: 2,
  bikeMaxStability: 2,
  bikeDodges: 0,
  bikeTotalAmbushes: 3,
  bikeBatDodges: 0,
  bikeTotalBats: 4,
  bikeThreatKind: null,
  bikeDodgeHint: null,
  bikeBoostActive: false,
  hasGun: false,
  gunEquipped: false,
  ammoLoaded: 0,
  ammoReserve: 0,
  ammoMagCapacity: 2,
  gunReloading: false,
  gunInspecting: false,
  aimFocus: 0.4,
  aimSpreadPx: 28,
  aimTargetZone: 'none',
  sumathiHitsTaken: 0,
  sumathiBanishedByGun: false,
  graphicsQuality: 'high',
  muted: false,
  stats: {
    elapsedSeconds: 0,
    maxDistanceMeters: 0,
    currentDistanceMeters: 0,
    cluesCollected: 0,
    itemsCollected: 0,
    timesHidden: 0,
  },
};

function detectTouchViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse || hasTouch || window.innerWidth < 1024;
}

function getViewportMetrics() {
  if (typeof window === 'undefined') {
    return {
      isTouch: false,
      isLandscapeCompact: false,
      isMobilePortrait: false,
    };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const isTouch = detectTouchViewport();
  const isLandscapeCompact = w > h && h <= 540;
  const isMobilePortrait = isTouch && h > w && w < 640;
  return { isTouch, isLandscapeCompact, isMobilePortrait };
}

async function lockLandscapeOrientation(): Promise<void> {
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Some mobile browsers (e.g. iOS Safari or non-fullscreen frames) disallow programmatic lock
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SumathiValavuEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [touchOverride, setTouchOverride] = useState<boolean | null>(null);
  const [viewport, setViewport] = useState(() => getViewportMetrics());
  const [dismissedPortraitPrompt, setDismissedPortraitPrompt] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const showTouchControls =
    touchOverride !== null ? touchOverride : viewport.isTouch;

  const enterLandscapeFullscreen = useCallback(async () => {
    try {
      const rootEl = document.documentElement;
      if (!document.fullscreenElement && rootEl.requestFullscreen) {
        await rootEl.requestFullscreen();
      }
    } catch {
      // ignore iframe / iOS fullscreen restrictions
    }
    await lockLandscapeOrientation();
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        if (viewport.isTouch) {
          await lockLandscapeOrientation();
        }
      }
    } catch {
      // ignore restricted fullscreen contexts
    }
  }, [viewport.isTouch]);

  useEffect(() => {
    const onResize = () => {
      const next = getViewportMetrics();
      setViewport(next);
      if (!next.isMobilePortrait) {
        setDismissedPortraitPrompt(false);
      }
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setTouchControlsActive(showTouchControls);
  }, [showTouchControls]);

  useEffect(() => {
    if (
      hud.phase === 'playing' ||
      hud.phase === 'riding_bike' ||
      hud.phase === 'bike_crash' ||
      hud.phase === 'cinematic_dawn'
    ) {
      engineRef.current?.syncAmbientDangerLevel(hud.dangerLevel);
      engineRef.current?.syncFearAudio(hud.fear);
    }
  }, [hud.dangerLevel, hud.fear, hud.phase]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const engine = new SumathiValavuEngine(mount, (snapshot) => {
        setHud(snapshot);
      });
      engine.setTouchControlsActive(detectTouchViewport());
      engineRef.current = engine;

      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        engine.startGame();
      }
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'WebGL 3D റണ്ടറർ ആരംഭിക്കാൻ കഴിഞ്ഞില്ല.'
      );
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartGame = useCallback(() => {
    if (viewport.isTouch) {
      void enterLandscapeFullscreen();
    }
    engineRef.current?.startGame();
  }, [viewport.isTouch, enterLandscapeFullscreen]);

  const showRotatePrompt =
    viewport.isMobilePortrait && !dismissedPortraitPrompt && !webglError;

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#05070a]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div
        ref={canvasMountRef}
        data-testid="sumathi-webgl-canvas"
        className="absolute inset-0 w-full h-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#070a10]">
          <div className="max-w-md border border-red-500/40 bg-[#120b0d] p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-[#f2eae6]">
              സുമതി വളവ് — 3D പിശക്
            </h1>
            <p className="mt-2 text-sm text-[#c7b7b5]">{webglError}</p>
          </div>
        </div>
      )}

      {hud.phase === 'title' && (
        <TitleScreen
          muted={hud.muted}
          isFullscreen={isFullscreen}
          isLandscapeCompact={viewport.isLandscapeCompact}
          onStart={handleStartGame}
          onOpenGuide={() => setGuideOpen(true)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleFullscreen={() => void toggleFullscreen()}
        />
      )}

      {(hud.phase === 'playing' || hud.phase === 'riding_bike') &&
        !hud.activeClue &&
        !hud.inventoryOpen &&
        showTouchControls && (
          <MobileControls
            hud={hud}
            isLandscapeCompact={viewport.isLandscapeCompact}
            onMove={(f, s, autoSp) =>
              engineRef.current?.setVirtualMove(f, s, autoSp)
            }
            onSprintChange={(active) =>
              engineRef.current?.setVirtualSprint(active)
            }
            onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
            onToggleFlashlight={() =>
              engineRef.current?.toggleFlashlightAction()
            }
            onToggleCrouch={() => engineRef.current?.toggleCrouchAction()}
            onInteract={() => engineRef.current?.triggerInteractAction()}
            onFireGun={() => engineRef.current?.fireGunAction()}
            onReloadGun={() => engineRef.current?.reloadGunAction()}
            onInspectGun={() => engineRef.current?.inspectGunAction()}
            onBikeControls={(steer, throttle, boost) =>
              engineRef.current?.setVirtualBikeControls(steer, throttle, boost)
            }
          />
        )}

      {(hud.phase === 'playing' ||
        hud.phase === 'jumpscare' ||
        hud.phase === 'riding_bike' ||
        hud.phase === 'bike_crash' ||
        hud.phase === 'cinematic_dawn') && (
        <GameHud
          hud={hud}
          showTouchControls={showTouchControls}
          isLandscapeCompact={viewport.isLandscapeCompact}
          isFullscreen={isFullscreen}
          onToggleTouchControls={() =>
            setTouchOverride((prev) => !(prev !== null ? prev : viewport.isTouch))
          }
          onToggleFullscreen={() => void toggleFullscreen()}
          onToggleInventory={() => engineRef.current?.toggleInventory()}
          onToggleGraphicsQuality={() =>
            engineRef.current?.toggleGraphicsQuality()
          }
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartGame()}
          onInspectClue={(id) => engineRef.current?.openClueById(id)}
          onLockPointer={() => engineRef.current?.requestPointerLockSafe()}
          onInteract={() => engineRef.current?.triggerInteractAction()}
          onReloadGun={() => engineRef.current?.reloadGunAction()}
          onInspectGun={() => engineRef.current?.inspectGunAction()}
          onFireGun={() => engineRef.current?.fireGunAction()}
          onToggleGunEquip={() => engineRef.current?.toggleGunEquipAction()}
        />
      )}

      {hud.inventoryOpen && hud.phase === 'playing' && (
        <InventoryModal
          hud={hud}
          onClose={() => engineRef.current?.closeInventory()}
          onUseSpareBattery={() => engineRef.current?.useSpareBattery()}
          onInspectClue={(id) => engineRef.current?.openClueById(id)}
          onMarkJournalRead={() => engineRef.current?.markJournalRead()}
        />
      )}

      {hud.activeClue && hud.phase === 'playing' && (
        <ClueModal
          clue={hud.activeClue}
          onClose={() => engineRef.current?.closeClue()}
        />
      )}

      {hud.phase === 'paused' && (
        <PauseModal
          graphicsQuality={hud.graphicsQuality}
          onToggleGraphicsQuality={() =>
            engineRef.current?.toggleGraphicsQuality()
          }
          onResume={() => engineRef.current?.resumeGame()}
          onOpenGuide={() => setGuideOpen(true)}
          onRestart={() => engineRef.current?.restartGame()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.phase === 'gameover' && (
        <GameOverModal
          stats={hud.stats}
          onRetry={() => engineRef.current?.restartGame()}
          onRetryBike={() => engineRef.current?.retryBikeEscape()}
          onOpenGuide={() => setGuideOpen(true)}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.phase === 'victory' && (
        <VictoryModal
          stats={hud.stats}
          onPlayAgain={() => engineRef.current?.restartGame()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {guideOpen && (
        <GuideModal
          isLandscapeCompact={viewport.isLandscapeCompact}
          onClose={() => setGuideOpen(false)}
          onStartFromGuide={
            hud.phase === 'title'
              ? () => {
                  setGuideOpen(false);
                  handleStartGame();
                }
              : undefined
          }
        />
      )}

      {/* Mobile Portrait Rotate-to-Landscape Helper Overlay (dismissible so players are never locked out) */}
      {showRotatePrompt && (
        <div
          data-testid="landscape-rotate-prompt"
          role="dialog"
          aria-modal="true"
          aria-label="ലാൻഡ്സ്കേപ്പ് മോഡ്"
          className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-[#05070a]/92 pointer-events-auto"
        >
          <div className="relative w-full max-w-xs border border-amber-400/35 bg-[#0b1018] p-6 text-center">
            <button
              type="button"
              onClick={() => setDismissedPortraitPrompt(true)}
              aria-label="അടയ്ക്കുക"
              className="absolute top-2.5 right-2.5 w-11 h-11 flex items-center justify-center text-[#9ca7b8] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mx-auto w-16 h-16 flex items-center justify-center text-amber-300">
              <Smartphone
                className="w-11 h-11 animate-rotate-phone"
                strokeWidth={1.7}
              />
            </div>

            <h2 className="mt-3 font-display text-xl font-bold text-[#f2ede2]">
              ലാൻഡ്സ്കേപ്പിൽ കളിക്കൂ
            </h2>
            <p className="mt-1.5 text-xs text-[#aeb8c7] leading-relaxed">
              മികച്ച 3D കാഴ്ചയ്ക്കും ടച്ച് കൺട്രോളിനുമായി ഫോൺ വിലങ്ങനെ തിരിക്കൂ.
            </p>

            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  void enterLandscapeFullscreen();
                  setDismissedPortraitPrompt(true);
                }}
                aria-label="ഫുൾസ്ക്രീൻ ലാൻഡ്സ്കേപ്പ്"
                className="min-h-[48px] px-5 flex items-center justify-center gap-2 bg-[#e2aa49] text-[#0b0d12] font-semibold text-sm cursor-pointer active:scale-95 transition-transform"
              >
                <Maximize2 className="w-4 h-4" strokeWidth={2.2} />
                <span>ലാൻഡ്സ്കേപ്പ്</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedPortraitPrompt(true)}
                aria-label="ഇവിടെ തുടരുക"
                className="w-12 h-12 flex items-center justify-center border border-white/18 bg-[#121824] text-[#cfd6e0] cursor-pointer active:scale-95 transition-transform"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
