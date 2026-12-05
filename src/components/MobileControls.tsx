import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  Flashlight,
  FlashlightOff,
  Hand,
  LogOut,
  OctagonX,
  RotateCw,
  Zap,
} from 'lucide-react';
import { computeVirtualJoystickVector } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  isLandscapeCompact: boolean;
  onMove: (forward: number, strafe: number, autoSprint: boolean) => void;
  onSprintChange: (active: boolean) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onInteract: () => void;
  onFireGun: () => void;
  onReloadGun: () => void;
  onInspectGun: () => void;
  onBikeControls: (steer: number, throttle: number, boost: boolean) => void;
}

/**
 * Icon-first multi-touch mobile controls optimized for mobile landscape play:
 * - Bike Escape mode: Tactile icon-only steer arrows (left) + boost/gas/brake icon pedals (right)
 * - On-foot mode: Full-viewport look drag pad + compact analog joystick + icon-only action cluster
 * All touch buttons enforce >= 48x48px hit targets and zero cramped text labels.
 */
export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  isLandscapeCompact,
  onMove,
  onSprintChange,
  onLookDelta,
  onToggleFlashlight,
  onToggleCrouch,
  onInteract,
  onFireGun,
  onReloadGun,
  onInspectGun,
  onBikeControls,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [sprintHeld, setSprintHeld] = useState(false);

  const stickRadius = isLandscapeCompact ? 38 : 44;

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
    const steerBtnSize = isLandscapeCompact ? 'w-16 h-14' : 'w-18 h-16';
    const pedalBtnSize = isLandscapeCompact ? 'w-14 h-14' : 'w-16 h-15';

    return (
      <div
        data-testid="mobile-bike-controls"
        className="fixed inset-0 z-[15] pointer-events-none select-none safe-pad-x safe-pad-bottom"
        style={{ touchAction: 'none' }}
      >
        {/* BOTTOM-LEFT: Icon-only Left / Right Motorcycle Swerve Pads */}
        <div
          className="absolute left-3 sm:left-5 bottom-4 sm:bottom-6 z-20 flex items-center gap-2.5 pointer-events-auto"
          style={{
            touchAction: 'none',
            left: 'max(0.75rem, env(safe-area-inset-left, 0px))',
            bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
          }}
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
            className={`${steerBtnSize} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              bikeUi.left
                ? 'bg-amber-400/35 border-amber-300 text-amber-100 shadow-[0_0_18px_rgba(245,180,75,0.45)]'
                : 'bg-[#090d14]/75 border-white/20 text-[#e4dfd4]'
            }`}
          >
            <ChevronLeft className="w-8 h-8" strokeWidth={2.4} />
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
            className={`${steerBtnSize} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              bikeUi.right
                ? 'bg-amber-400/35 border-amber-300 text-amber-100 shadow-[0_0_18px_rgba(245,180,75,0.45)]'
                : 'bg-[#090d14]/75 border-white/20 text-[#e4dfd4]'
            }`}
          >
            <ChevronRight className="w-8 h-8" strokeWidth={2.4} />
          </button>
        </div>

        {/* BOTTOM-RIGHT: Icon-only Racing Cluster (Boost Zap, Brake Octagon, Throttle Up) */}
        <div
          className="absolute right-3 sm:right-5 bottom-4 sm:bottom-6 z-20 flex flex-col items-end gap-2.5 pointer-events-auto"
          style={{
            touchAction: 'none',
            right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
            bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
          }}
        >
          {/* Boost Zap Icon Button */}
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
            className={`${isLandscapeCompact ? 'w-14 h-12' : 'w-16 h-13'} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              bikeUi.boost
                ? 'bg-amber-400 text-[#0b0d12] border-amber-200 shadow-[0_0_22px_rgba(245,180,75,0.55)]'
                : 'bg-amber-500/22 border-amber-400/55 text-amber-200'
            }`}
          >
            <Zap className="w-6 h-6" strokeWidth={2.3} />
          </button>

          <div className="flex items-center gap-2.5">
            {/* Brake Icon Button */}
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
              className={`${pedalBtnSize} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
                bikeUi.brake
                  ? 'bg-red-500/40 border-red-400 text-red-100'
                  : 'bg-[#090d14]/75 border-white/20 text-red-300/90'
              }`}
            >
              <OctagonX className="w-6 h-6" strokeWidth={2.2} />
            </button>

            {/* Throttle / Accelerate Icon Button */}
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
              className={`${pedalBtnSize} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
                bikeUi.gas
                  ? 'bg-sky-400/40 border-sky-300 text-sky-100 shadow-[0_0_18px_rgba(56,189,248,0.45)]'
                  : 'bg-[#090d14]/75 border-sky-400/45 text-sky-200'
              }`}
            >
              <ArrowUp className="w-7 h-7" strokeWidth={2.5} />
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
      stickRadius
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
  const actionBtnClass = isLandscapeCompact ? 'w-12 h-12' : 'w-13 h-13';

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-0 z-[15] pointer-events-none select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Touch-look drag layer covering the main viewport above bottom thumb zones */}
      <div
        aria-label="ചുറ്റും നോക്കാൻ ഡ്രാഗ് ചെയ്യുക"
        data-testid="mobile-look-pad"
        className={`absolute inset-x-0 top-0 z-0 pointer-events-auto ${
          isLandscapeCompact ? 'bottom-[120px]' : 'bottom-[168px]'
        }`}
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

      {/* BOTTOM-LEFT: Compact Analog Movement Thumbstick */}
      <div
        className="absolute z-20 pointer-events-auto"
        style={{
          left: 'max(0.85rem, env(safe-area-inset-left, 0px))',
          bottom: isLandscapeCompact
            ? 'max(0.85rem, env(safe-area-inset-bottom, 0px))'
            : 'max(3.9rem, env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div
          ref={stickRef}
          data-testid="mobile-joystick"
          role="application"
          aria-label="നടക്കാനുള്ള ജോയ്സ്റ്റിക്"
          className={`relative rounded-full border flex items-center justify-center transition-colors ${
            isLandscapeCompact ? 'w-24 h-24' : 'w-28 h-28'
          } ${
            stickActive
              ? 'bg-[#0b1018]/75 border-amber-400/65'
              : 'bg-[#080c13]/52 border-white/20'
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
          <ArrowUp className="absolute top-1.5 w-3 h-3 text-white/30 pointer-events-none" />
          <ArrowDown className="absolute bottom-1.5 w-3 h-3 text-white/25 pointer-events-none" />
          <ChevronLeft className="absolute left-1.5 w-3 h-3 text-white/25 pointer-events-none" />
          <ChevronRight className="absolute right-1.5 w-3 h-3 text-white/25 pointer-events-none" />

          {/* Draggable Thumb Knob */}
          <div
            className={`${
              isLandscapeCompact ? 'w-10 h-10' : 'w-11 h-11'
            } rounded-full border pointer-events-none ${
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

      {/* BOTTOM-RIGHT: Pure Icon-Only Ergonomic Thumb Action Cluster (all >= 48x48px) */}
      <div
        className="absolute z-20 flex flex-col items-end gap-2 pointer-events-auto"
        style={{
          touchAction: 'none',
          right: 'max(0.85rem, env(safe-area-inset-right, 0px))',
          bottom: isLandscapeCompact
            ? 'max(0.85rem, env(safe-area-inset-bottom, 0px))'
            : 'max(3.9rem, env(safe-area-inset-bottom, 0px))',
        }}
      >
        {/* Combat Row (when Gun is acquired): Icon-only Inspect + Reload + Fire buttons */}
        {hud.hasGun && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-inspect-btn"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onInspectGun();
              }}
              aria-label="തോക്ക് പരിശോധിക്കുക"
              className={`${actionBtnClass} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
                hud.gunInspecting
                  ? 'bg-amber-400/35 border-amber-300 text-amber-100'
                  : 'bg-[#090d14]/75 border-white/18 text-[#a8b3c4]'
              }`}
            >
              <Eye className="w-5 h-5" strokeWidth={2.2} />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-reload-btn"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onReloadGun();
              }}
              aria-label="റീലോഡ്"
              className={`${actionBtnClass} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
                hud.gunReloading
                  ? 'bg-amber-400/35 border-amber-300 text-amber-100'
                  : hud.ammoLoaded < hud.ammoMagCapacity && hud.ammoReserve > 0
                    ? 'bg-amber-400/24 border-amber-400/75 text-amber-200'
                    : 'bg-[#090d14]/75 border-white/18 text-[#a8b3c4]'
              }`}
            >
              <RotateCw
                className={`w-5 h-5 ${hud.gunReloading ? 'animate-spin' : ''}`}
                strokeWidth={2.2}
              />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-fire-btn"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onFireGun();
              }}
              aria-label="വെടിവെക്കുക"
              className={`relative ${
                isLandscapeCompact ? 'w-13 h-13' : 'w-14 h-14'
              } rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
                hud.ammoLoaded > 0
                  ? 'bg-red-600/85 text-white border-red-300/80 shadow-[0_0_20px_rgba(239,68,68,0.45)]'
                  : 'bg-[#090d14]/75 text-[#9aa5b5] border-white/20'
              }`}
            >
              <Crosshair className="w-6 h-6" strokeWidth={2.3} />
              <span className="absolute -top-1 -right-1 px-1 min-w-[18px] h-4 rounded-sm bg-[#090d14] border border-amber-400/55 font-mono-num text-[9px] font-bold text-amber-200 flex items-center justify-center">
                {hud.ammoLoaded}
              </span>
            </button>
          </div>
        )}

        {/* Prominent Icon-Only Interact / Pickup / Hide Action */}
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
          className={`${
            isLandscapeCompact ? 'w-13 h-13' : 'w-14 h-14'
          } rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
            hasInteractAction
              ? 'bg-[#e2aa49] text-[#0b0d12] border-amber-200 shadow-[0_0_22px_rgba(226,170,73,0.5)]'
              : 'bg-[#090d14]/72 text-[#9aa5b5] border-white/20'
          }`}
        >
          {hud.isHiding ? (
            <LogOut className="w-6 h-6" strokeWidth={2.2} />
          ) : (
            <Hand className="w-6 h-6" strokeWidth={2.2} />
          )}
        </button>

        {/* Secondary Icon-Only Row: Flashlight, Crouch, Sprint */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleFlashlight();
            }}
            aria-label={hud.flashlightOn ? 'ടോർച്ച് ഓഫ് ആക്കുക' : 'ടോർച്ച് ഓൺ ആക്കുക'}
            className={`${actionBtnClass} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              hud.flashlightOn
                ? 'bg-amber-400/24 border-amber-400/75 text-amber-200'
                : 'bg-[#090d14]/75 border-white/18 text-[#a8b3c4]'
            }`}
          >
            {hud.flashlightOn ? (
              <Flashlight className="w-5 h-5" strokeWidth={2.1} />
            ) : (
              <FlashlightOff className="w-5 h-5" strokeWidth={2.1} />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleCrouch();
            }}
            aria-label={hud.isCrouching ? 'എഴുന്നേൽക്കുക' : 'കുനിഞ്ഞു നടക്കുക'}
            className={`${actionBtnClass} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              hud.isCrouching
                ? 'bg-amber-400/24 border-amber-400/75 text-amber-200'
                : 'bg-[#090d14]/75 border-white/18 text-[#a8b3c4]'
            }`}
          >
            <ArrowDownToLine className="w-5 h-5" strokeWidth={2.1} />
          </button>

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
            className={`${actionBtnClass} rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              sprintHeld || hud.isSprinting
                ? 'bg-sky-400/30 border-sky-300/75 text-sky-200'
                : 'bg-[#090d14]/75 border-white/18 text-[#a8b3c4]'
            }`}
          >
            <Zap className="w-5 h-5" strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
};
