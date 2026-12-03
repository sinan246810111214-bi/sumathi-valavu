import React, { useEffect, useRef, useState } from 'react';
import { computeVirtualJoystickVector } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMove: (forward: number, strafe: number, autoSprint: boolean) => void;
  onSprintChange: (active: boolean) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onInteract: () => void;
  onBikeControls: (steer: number, throttle: number, boost: boolean) => void;
}

const STICK_RADIUS = 44;

/**
 * Multi-touch mobile controls for Sumathi Valavu:
 * - On-foot mode: Full-screen look pad + bottom-left thumbstick + bottom-right action cluster
 * - Bike Escape mode: Dedicated left/right swerve buttons + gas/boost and brake paddles
 */
export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMove,
  onSprintChange,
  onLookDelta,
  onToggleFlashlight,
  onToggleCrouch,
  onInteract,
  onBikeControls,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [sprintHeld, setSprintHeld] = useState(false);

  // Bike escape touch states
  const bikeStateRef = useRef({
    left: false,
    right: false,
    gas: false,
    boost: false,
    brake: false,
  });
  const [bikeUi, setBikeUi] = useState({
    left: false,
    right: false,
    gas: false,
    boost: false,
    brake: false,
  });

  const syncBikeControls = () => {
    const s = bikeStateRef.current;
    const steer = (s.right ? 1 : 0) - (s.left ? 1 : 0);
    const throttle = s.brake ? -1 : s.gas || s.boost ? 1 : 0;
    onBikeControls(steer, throttle, s.boost && !s.brake);
    setBikeUi({ ...s });
  };

  const setBikeFlag = (
    key: 'left' | 'right' | 'gas' | 'boost' | 'brake',
    val: boolean
  ) => {
    if (bikeStateRef.current[key] === val) return;
    bikeStateRef.current[key] = val;
    syncBikeControls();
  };

  useEffect(() => {
    return () => {
      onBikeControls(0, 0, false);
    };
  }, [onBikeControls]);

  if (hud.phase === 'riding_bike') {
    return (
      <div
        data-testid="mobile-bike-controls"
        className="fixed inset-0 z-[15] pointer-events-none select-none"
        style={{ touchAction: 'none' }}
      >
        {/* BOTTOM-LEFT: Left / Right Motorcycle Swerve Buttons */}
        <div
          className="absolute left-4 bottom-6 z-20 flex items-center gap-3 pointer-events-auto"
          style={{ touchAction: 'none' }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="ഇടത്തേക്ക് വെട്ടിക്കുക"
            onPointerDown={(e) => {
              e.stopPropagation();
              setBikeFlag('left', true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setBikeFlag('left', false);
            }}
            onPointerLeave={() => setBikeFlag('left', false)}
            onPointerCancel={() => setBikeFlag('left', false)}
            className={`w-20 h-16 flex flex-col items-center justify-center border text-xs font-bold transition-colors cursor-pointer ${
              bikeUi.left
                ? 'bg-amber-400/30 border-amber-300 text-amber-100'
                : 'bg-[#090d14]/78 border-white/20 text-[#e4dfd4]'
            }`}
          >
            <span className="text-lg leading-none">◀</span>
            <span className="mt-0.5 text-[11px]">ഇടത്</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="വലത്തേക്ക് വെട്ടിക്കുക"
            onPointerDown={(e) => {
              e.stopPropagation();
              setBikeFlag('right', true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setBikeFlag('right', false);
            }}
            onPointerLeave={() => setBikeFlag('right', false)}
            onPointerCancel={() => setBikeFlag('right', false)}
            className={`w-20 h-16 flex flex-col items-center justify-center border text-xs font-bold transition-colors cursor-pointer ${
              bikeUi.right
                ? 'bg-amber-400/30 border-amber-300 text-amber-100'
                : 'bg-[#090d14]/78 border-white/20 text-[#e4dfd4]'
            }`}
          >
            <span className="text-lg leading-none">▶</span>
            <span className="mt-0.5 text-[11px]">വലത്</span>
          </button>
        </div>

        {/* BOTTOM-RIGHT: Boost, Gas, and Brake Paddles */}
        <div
          className="absolute right-4 bottom-6 z-20 flex flex-col items-end gap-2.5 pointer-events-auto"
          style={{ touchAction: 'none' }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="ബൂസ്റ്റ് വേഗം"
            onPointerDown={(e) => {
              e.stopPropagation();
              setBikeFlag('boost', true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setBikeFlag('boost', false);
            }}
            onPointerLeave={() => setBikeFlag('boost', false)}
            onPointerCancel={() => setBikeFlag('boost', false)}
            className={`w-28 h-12 flex items-center justify-center border text-xs font-bold transition-colors cursor-pointer ${
              bikeUi.boost
                ? 'bg-amber-400 text-[#0b0d12] border-amber-200'
                : 'bg-amber-500/22 border-amber-400/55 text-amber-100'
            }`}
          >
            ബൂസ്റ്റ് ⚡
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="ബ്രേക്ക്"
              onPointerDown={(e) => {
                e.stopPropagation();
                setBikeFlag('brake', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setBikeFlag('brake', false);
              }}
              onPointerLeave={() => setBikeFlag('brake', false)}
              onPointerCancel={() => setBikeFlag('brake', false)}
              className={`w-16 h-14 flex items-center justify-center border text-xs font-semibold transition-colors cursor-pointer ${
                bikeUi.brake
                  ? 'bg-red-500/35 border-red-400 text-red-100'
                  : 'bg-[#090d14]/78 border-white/20 text-[#cfd6e0]'
              }`}
            >
              ബ്രേക്ക്
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="വേഗം കൂട്ടുക"
              onPointerDown={(e) => {
                e.stopPropagation();
                setBikeFlag('gas', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setBikeFlag('gas', false);
              }}
              onPointerLeave={() => setBikeFlag('gas', false)}
              onPointerCancel={() => setBikeFlag('gas', false)}
              className={`w-20 h-14 flex items-center justify-center border text-xs font-bold transition-colors cursor-pointer ${
                bikeUi.gas
                  ? 'bg-sky-400/35 border-sky-300 text-sky-100'
                  : 'bg-[#090d14]/78 border-sky-400/45 text-sky-100'
              }`}
            >
              വേഗം ▲
            </button>
          </div>
        </div>
      </div>
    );
  }

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const res = computeVirtualJoystickVector(
      clientX - cx,
      clientY - cy,
      STICK_RADIUS
    );
    setKnob({ x: res.knobX, y: res.knobY });
    onMove(res.forward, res.strafe, res.autoSprint);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0, false);
  };

  const hasInteractAction = Boolean(hud.prompt || hud.isHiding);

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-0 z-[15] pointer-events-none select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Touch-look drag layer covering the main viewport above the bottom thumb controls */}
      <div
        aria-label="ചുറ്റും നോക്കാൻ ഡ്രാഗ് ചെയ്യുക"
        data-testid="mobile-look-pad"
        className="absolute inset-x-0 top-0 bottom-[198px] sm:bottom-[140px] z-0 pointer-events-auto"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget || lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic pointer events
          }
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lastLookPos.current.x;
          const dy = e.clientY - lastLookPos.current.y;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          onLookDelta(dx, dy);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) {
            lookPointerId.current = null;
          }
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) {
            lookPointerId.current = null;
          }
        }}
      />

      {/* BOTTOM-LEFT: Analog Movement Thumbstick (positioned above inventory bar on portrait) */}
      <div className="absolute left-4 bottom-[74px] sm:bottom-5 z-20 pointer-events-auto">
        <div
          ref={stickRef}
          data-testid="mobile-joystick"
          role="application"
          aria-label="നടക്കാനുള്ള ജോയ്സ്റ്റിക്"
          className={`relative w-28 h-28 rounded-full border flex items-center justify-center transition-colors ${
            stickActive
              ? 'bg-[#0b1018]/75 border-amber-400/60'
              : 'bg-[#080c13]/55 border-white/20'
          }`}
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (stickPointerId.current !== null) return;
            stickPointerId.current = e.pointerId;
            setStickActive(true);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            e.stopPropagation();
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            e.stopPropagation();
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            e.stopPropagation();
            resetStick();
          }}
        >
          {/* Subtle cardinal direction ticks */}
          <span className="absolute top-1.5 text-[9px] text-white/35 pointer-events-none">
            ▲
          </span>
          <span className="absolute bottom-1.5 text-[9px] text-white/30 pointer-events-none">
            ▼
          </span>
          <span className="absolute left-2 text-[9px] text-white/30 pointer-events-none">
            ◀
          </span>
          <span className="absolute right-2 text-[9px] text-white/30 pointer-events-none">
            ▶
          </span>

          {/* Draggable Thumb Knob */}
          <div
            className={`w-11 h-11 rounded-full border pointer-events-none ${
              stickActive
                ? 'bg-[#e2aa49]/85 border-amber-200'
                : 'bg-[#d8d3c8]/30 border-white/40'
            }`}
            style={{
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            }}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT: Ergonomic Thumb Action Cluster (all >= 48x48px) */}
      <div
        className="absolute right-4 bottom-[74px] sm:bottom-5 z-20 flex flex-col items-end gap-2.5 pointer-events-auto"
        style={{ touchAction: 'none' }}
      >
        {/* Prominent Interact / Pickup / Hide button */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onInteract();
          }}
          aria-label={
            hud.isHiding
              ? 'ഒളിയിടത്തിൽ നിന്ന് പുറത്തിറങ്ങുക'
              : hud.prompt
                ? hud.prompt.label
                : 'എടുക്കുക / ഒളിക്കുക'
          }
          className={`min-w-[112px] h-12 px-4 flex items-center justify-center gap-2 border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            hasInteractAction
              ? 'bg-[#e2aa49] text-[#0b0d12] border-amber-200 shadow-[0_0_20px_rgba(226,170,73,0.4)]'
              : 'bg-[#090d14]/70 text-[#8f99a8] border-white/15'
          }`}
        >
          <span className="font-mono-num text-[11px] font-bold">E</span>
          <span>
            {hud.isHiding
              ? 'പുറത്തിറങ്ങുക'
              : hud.prompt
                ? 'ഉപയോഗിക്കുക'
                : 'എടുക്കുക / ഒളി'}
          </span>
        </button>

        {/* Secondary Action Row: Torch, Crouch, Sprint */}
        <div className="flex items-center gap-2">
          {/* Flashlight Toggle */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleFlashlight();
            }}
            aria-label={hud.flashlightOn ? 'ടോർച്ച് ഓഫ് ആക്കുക' : 'ടോർച്ച് ഓൺ ആക്കുക'}
            className={`w-12 h-12 flex flex-col items-center justify-center gap-0.5 border text-[10px] font-medium transition-colors cursor-pointer ${
              hud.flashlightOn
                ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#b4becd]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M18 6l-6 6-4-4 6-6 4 4zM4 20l4-4" />
              <path d="M8 12l4 4" />
            </svg>
            <span>ടോർച്ച്</span>
          </button>

          {/* Crouch Toggle */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleCrouch();
            }}
            aria-label={hud.isCrouching ? 'എഴുന്നേൽക്കുക' : 'കുനിഞ്ഞു നടക്കുക'}
            className={`w-12 h-12 flex flex-col items-center justify-center gap-0.5 border text-[10px] font-medium transition-colors cursor-pointer ${
              hud.isCrouching
                ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#b4becd]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="7" r="2.2" />
              <path d="M9 12h6l2 4h-4l-1 4h-3l1-4H7l2-4z" />
            </svg>
            <span>കുനി</span>
          </button>

          {/* Sprint Hold Button */}
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.stopPropagation();
              setSprintHeld(true);
              onSprintChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setSprintHeld(false);
              onSprintChange(false);
            }}
            onPointerLeave={() => {
              if (sprintHeld) {
                setSprintHeld(false);
                onSprintChange(false);
              }
            }}
            onPointerCancel={() => {
              setSprintHeld(false);
              onSprintChange(false);
            }}
            aria-label="ഓടുക"
            className={`w-12 h-12 flex flex-col items-center justify-center gap-0.5 border text-[10px] font-medium transition-colors cursor-pointer ${
              sprintHeld || hud.isSprinting
                ? 'bg-sky-400/25 border-sky-300/70 text-sky-200'
                : 'bg-[#090d14]/75 border-white/15 text-[#b4becd]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M13 4l-2 7h6l-6 9 2-7H7l6-9z" />
            </svg>
            <span>ഓട്ടം</span>
          </button>
        </div>
      </div>
    </div>
  );
};
