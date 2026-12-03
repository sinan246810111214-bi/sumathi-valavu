import { useEffect, useRef, useState } from 'react';
import { ClueModal } from './components/ClueModal';
import { GameHud } from './components/GameHud';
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

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SumathiValavuEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [touchOverride, setTouchOverride] = useState<boolean | null>(null);
  const [autoTouch, setAutoTouch] = useState<boolean>(() => detectTouchViewport());

  const showTouchControls =
    touchOverride !== null ? touchOverride : autoTouch;

  useEffect(() => {
    const onResize = () => setAutoTouch(detectTouchViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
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
          onStart={() => engineRef.current?.startGame()}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {(hud.phase === 'playing' || hud.phase === 'riding_bike') &&
        !hud.activeClue &&
        !hud.inventoryOpen &&
        showTouchControls && (
        <MobileControls
          hud={hud}
          onMove={(f, s, autoSp) =>
            engineRef.current?.setVirtualMove(f, s, autoSp)
          }
          onSprintChange={(active) =>
            engineRef.current?.setVirtualSprint(active)
          }
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlightAction()}
          onToggleCrouch={() => engineRef.current?.toggleCrouchAction()}
          onInteract={() => engineRef.current?.triggerInteractAction()}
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
          onToggleTouchControls={() =>
            setTouchOverride((prev) => !(prev !== null ? prev : autoTouch))
          }
          onToggleInventory={() => engineRef.current?.toggleInventory()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartGame()}
          onInspectClue={(id) => engineRef.current?.openClueById(id)}
          onLockPointer={() => engineRef.current?.requestPointerLockSafe()}
          onInteract={() => engineRef.current?.triggerInteractAction()}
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
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.restartGame()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.phase === 'gameover' && (
        <GameOverModal
          stats={hud.stats}
          onRetry={() => engineRef.current?.restartGame()}
          onRetryBike={() => engineRef.current?.retryBikeEscape()}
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
    </div>
  );
}
