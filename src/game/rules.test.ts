import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampToPlayableCorridor,
  getGroundHeight,
  getLandmarkForMeter,
  getRoadCenter,
  projectWorldToRoad,
  roadToWorld,
} from './roadCurve';
import {
  BIKE_AMBUSH_WAVES,
  BIKE_BAT_WAVES,
  BIKE_ROAD_MAX_LATERAL,
  canLightStoneLamp,
  canRepairBike,
  collectSpareBattery,
  computeBikeCameraShake,
  computeCameraBobAndSway,
  computeCharacterGroundingTransform,
  computeFearVignetteParams,
  computeGunAimFocus,
  computeGunInspectTransform,
  computeMonsoonWeatherParams,
  computeReloadAmmo,
  computeVehicleGroundingTransform,
  computeVirtualJoystickVector,
  countClues,
  evaluateBikeAmbushEncounter,
  evaluateBikeBatEncounter,
  evaluateCorpseCartFlashlightTension,
  evaluateGunshotEchoFlush,
  evaluateIllusionTrap,
  evaluateLandmarkJournalTriggers,
  evaluateStealthGunshot,
  evaluateSumathiBehavior,
  GUN_INSPECT_DURATION_SEC,
  GUN_MAGAZINE_CAPACITY,
  isDarkHollowPickupRevealed,
  isStandardEscapeReached,
  JOURNAL_CATALOG,
  resolveOrientedBoxCollision2D,
  stepBikeEscapePhysics,
  TOTAL_SCAVENGE_BULLETS,
  updateBatteryAndFlicker,
  updateFearMeter,
  updateStamina,
  useSpareBatteryCharge,
} from './rules';
import {
  computeDynamicAmbientMix,
  computePanicBreathingParams,
} from './audio';

test('road curve projects smoothly and preserves meter correspondence from 0m to 950m', () => {
  for (const m of [0, 120, 200, 450, 650, 820, 950]) {
    const pt = roadToWorld(m, 2.5);
    const proj = projectWorldToRoad(pt.x, pt.z);
    assert.ok(
      Math.abs(proj.meter - m) < 1.2,
      `Expected projected meter near ${m}, got ${proj.meter}`
    );
    assert.ok(
      Math.abs(proj.lateral - 2.5) < 0.8,
      `Expected lateral near 2.5, got ${proj.lateral}`
    );
  }
});

test('corridor clamping keeps player inside forest boundaries', () => {
  const farOff = roadToWorld(300, 40);
  const clamped = clampToPlayableCorridor(farOff.x, farOff.z);
  assert.equal(clamped.clamped, true);
  assert.ok(Math.abs(clamped.lateral) <= 10);
});

test('ground elevation is smooth and finite along entire road', () => {
  const p = getRoadCenter(650);
  const h = getGroundHeight(p.x, p.z);
  assert.ok(Number.isFinite(h));
  assert.equal(getLandmarkForMeter(650).meter, 650);
  assert.equal(getLandmarkForMeter(950).meter, 950);
});

test('battery drains when flashlight is on and flickers at low battery', () => {
  const high = updateBatteryAndFlicker(80, true, 1.0, 10);
  assert.ok(high.battery < 80);
  assert.equal(high.flickerMultiplier, 1.0);

  let observedFlicker = false;
  for (let t = 0; t < 12; t += 0.05) {
    const low = updateBatteryAndFlicker(10, true, 0.016, t);
    if (low.flickerMultiplier < 0.9) {
      observedFlicker = true;
      break;
    }
  }
  assert.equal(observedFlicker, true);

  const empty = updateBatteryAndFlicker(0.2, true, 1.0, 5);
  assert.equal(empty.battery, 0);
  assert.equal(empty.flashlightOn, false);
});

test('stamina drains on sprint and regenerates when resting', () => {
  const sprinted = updateStamina(50, true, true, false, 1.0);
  assert.equal(sprinted.isSprinting, true);
  assert.ok(sprinted.stamina < 50);

  const resting = updateStamina(sprinted.stamina, false, false, false, 1.0);
  assert.equal(resting.isSprinting, false);
  assert.ok(resting.stamina > sprinted.stamina);
});

test('fear meter increases in pitch darkness and triggers darkness attack at 100', () => {
  const rising = updateFearMeter({
    fear: 94,
    battery: 0,
    flashlightOn: false,
    isHiding: false,
    sumathiWorldDist: 40,
    sumathiActive: false,
    inSafeLight: false,
    dt: 1.0,
  });
  assert.equal(rising.fear, 100);
  assert.equal(rising.darknessAttack, true);

  const calm = updateFearMeter({
    fear: 40,
    battery: 50,
    flashlightOn: true,
    isHiding: false,
    sumathiWorldDist: 50,
    sumathiActive: false,
    inSafeLight: true,
    dt: 1.0,
  });
  assert.ok(calm.fear < 40);
  assert.equal(calm.darknessAttack, false);
});

test('Sumathi AI enforces opening grace, fair stalk telegraph, light trap chase, stealth evasion, and final 200m chase', () => {
  const opening = evaluateSumathiBehavior({
    playerMeter: 10,
    sumathiWorldDist: 10,
    flashlightOn: true,
    isHiding: false,
    isCrouching: false,
    currentMode: 'dormant',
    modeTimer: 0,
    elapsedSeconds: 5.0,
    lampLit: false,
  });
  assert.equal(opening.nextMode, 'dormant');
  assert.equal(opening.caughtPlayer, false);

  // First sighting gives a stalk warning window instead of instant unfair chase
  const stalkWarning = evaluateSumathiBehavior({
    playerMeter: 300,
    sumathiWorldDist: 13,
    flashlightOn: true,
    isHiding: false,
    isCrouching: false,
    currentMode: 'patrol',
    modeTimer: 1.0,
    elapsedSeconds: 40,
    lampLit: false,
  });
  assert.equal(stalkWarning.nextMode, 'stalk');

  // After 2.2s stalk with light still ON, escalates to chase
  const lightTrapped = evaluateSumathiBehavior({
    playerMeter: 300,
    sumathiWorldDist: 13,
    flashlightOn: true,
    isHiding: false,
    isCrouching: false,
    currentMode: 'stalk',
    modeTimer: 2.5,
    elapsedSeconds: 42,
    lampLit: false,
  });
  assert.equal(lightTrapped.nextMode, 'chase');
  assert.ok(lightTrapped.moveSpeedWorld >= 6.9);

  // Hiding in darkness breaks chase cleanly
  const evaded = evaluateSumathiBehavior({
    playerMeter: 300,
    sumathiWorldDist: 8,
    flashlightOn: false,
    isHiding: true,
    isCrouching: true,
    currentMode: 'chase',
    modeTimer: 1.5,
    elapsedSeconds: 45,
    lampLit: false,
  });
  assert.equal(evaded.nextMode, 'retreat');
  assert.equal(evaded.caughtPlayer, false);

  // Pure running with flashlight/upright does NOT force retreat anymore — Sumathi stays in relentless chase
  const stillChasing = evaluateSumathiBehavior({
    playerMeter: 360,
    sumathiWorldDist: 28,
    flashlightOn: true,
    isHiding: false,
    isCrouching: false,
    currentMode: 'chase',
    modeTimer: 6,
    elapsedSeconds: 50,
    lampLit: false,
  });
  assert.equal(stillChasing.nextMode, 'chase');
  assert.ok(stillChasing.moveSpeedWorld > 8.4, 'Mid-chase Sumathi should accelerate faster than player sprint');

  const finalChase = evaluateSumathiBehavior({
    playerMeter: 810,
    sumathiWorldDist: 14,
    flashlightOn: false,
    isHiding: false,
    isCrouching: false,
    currentMode: 'patrol',
    modeTimer: 0,
    elapsedSeconds: 80,
    lampLit: false,
  });
  assert.equal(finalChase.nextMode, 'final_chase');
  assert.ok(finalChase.moveSpeedWorld >= 7.3 && finalChase.moveSpeedWorld <= 8.6);
});

test('Sumathi relentlessly catches a continuously sprinting player within 13 seconds when they only try to run away', () => {
  const simulateSprintChase = (initialGap: number): { caught: boolean; catchTime: number } => {
    const dt = 0.05;
    let gap = initialGap;
    let stamina = 100;
    let modeTimer = 0;

    for (let step = 0; step < 400; step++) {
      const decision = evaluateSumathiBehavior({
        playerMeter: 300,
        sumathiWorldDist: gap,
        flashlightOn: true,
        isHiding: false,
        isCrouching: false,
        currentMode: 'chase',
        modeTimer,
        elapsedSeconds: 45 + modeTimer,
        lampLit: false,
      });

      if (decision.caughtPlayer) {
        return { caught: true, catchTime: modeTimer };
      }
      assert.equal(decision.nextMode, 'chase', 'Pure running must not make Sumathi give up');

      const st = updateStamina(stamina, true, true, false, dt);
      stamina = st.stamina;
      const playerSpeed = st.isSprinting ? 8.4 : 5.2;
      gap = Math.max(0, gap + (playerSpeed - decision.moveSpeedWorld) * dt);
      modeTimer += dt;
    }

    return { caught: false, catchTime: modeTimer };
  };

  // Standard light-trap encounter (15u lead): caught right around 11-13 seconds!
  const standardRun = simulateSprintChase(15.0);
  assert.equal(standardRun.caught, true, 'Continuously sprinting player must be caught');
  assert.ok(
    standardRun.catchTime >= 9.0 && standardRun.catchTime <= 13.0,
    `Expected catch within 9..13s from 15u lead, got ${standardRun.catchTime.toFixed(2)}s`
  );

  // Max late-road light-trap encounter (17.5u lead): still caught within 13 seconds!
  const wideRun = simulateSprintChase(17.5);
  assert.equal(wideRun.caught, true, 'Even from max trigger distance, pure sprinting must be caught');
  assert.ok(
    wideRun.catchTime <= 13.2,
    `Expected catch by ~13s from 17.5u lead, got ${wideRun.catchTime.toFixed(2)}s`
  );
});

test('illusion trap activates between 500m and 800m and springs when approached', () => {
  const outside = evaluateIllusionTrap({
    playerMeter: 300,
    distanceToIllusionWorld: 2,
    alreadyTriggered: false,
    isHiding: false,
  });
  assert.equal(outside.shouldAppear, false);

  const sprung = evaluateIllusionTrap({
    playerMeter: 580,
    distanceToIllusionWorld: 3.1,
    alreadyTriggered: false,
    isHiding: false,
  });
  assert.equal(sprung.shouldAppear, true);
  assert.equal(sprung.triggeredNow, true);
});

test('all three ending conditions validate accurately', () => {
  assert.equal(isStandardEscapeReached(940), false);
  assert.equal(isStandardEscapeReached(945), true);

  assert.equal(canRepairBike(['spark_plug']), false);
  assert.equal(canRepairBike(['spark_plug', 'petrol_can']), true);

  assert.equal(
    canLightStoneLamp(['clue_newspaper', 'clue_diary', 'clue_locket']),
    false
  );
  assert.equal(
    canLightStoneLamp([
      'clue_newspaper',
      'clue_diary',
      'clue_locket',
      'matchbox',
    ]),
    true
  );
  assert.equal(countClues(['clue_newspaper', 'clue_locket', 'matchbox']), 2);
});

test('mobile virtual joystick applies deadzone, circular clamp, and forward auto-sprint', () => {
  const dead = computeVirtualJoystickVector(3, -3, 50, 0.14);
  assert.equal(dead.forward, 0);
  assert.equal(dead.strafe, 0);
  assert.equal(dead.autoSprint, false);

  const fullForward = computeVirtualJoystickVector(0, -120, 50, 0.14);
  assert.ok(fullForward.forward > 0.99);
  assert.equal(Math.round(fullForward.knobY), -50);
  assert.equal(fullForward.autoSprint, true);

  const rightStrafe = computeVirtualJoystickVector(50, 0, 50, 0.14);
  assert.ok(rightStrafe.strafe > 0.99);
  assert.ok(Math.abs(rightStrafe.forward) < 0.01);
  assert.equal(rightStrafe.autoSprint, false);
});

test('dynamic ambient mix increases haunting wind and spectral whispers monotonically with dangerLevel and fades at dawn', () => {
  const calm = computeDynamicAmbientMix(0, 0);
  const low = computeDynamicAmbientMix(0.25, 0);
  const mid = computeDynamicAmbientMix(0.6, 0);
  const max = computeDynamicAmbientMix(1.0, 0);

  // Calm state has gentle midnight breeze and no haunting whispers
  assert.ok(calm.baseWindGain > 0);
  assert.ok(calm.hauntingWindGain <= 0.03);
  assert.equal(calm.whisperBedGain, 0);
  assert.equal(calm.whisperBurstVolume, 0);

  // Increasing dangerLevel steadily boosts haunting wind, spectral whisper bed, whisper bursts, and pan speed
  assert.ok(low.baseWindGain > calm.baseWindGain);
  assert.ok(mid.baseWindGain > low.baseWindGain);
  assert.ok(max.baseWindGain > mid.baseWindGain);

  assert.ok(low.hauntingWindGain > calm.hauntingWindGain);
  assert.ok(mid.hauntingWindGain > low.hauntingWindGain);
  assert.ok(max.hauntingWindGain > mid.hauntingWindGain);

  assert.ok(low.whisperBedGain > calm.whisperBedGain);
  assert.ok(mid.whisperBedGain > low.whisperBedGain);
  assert.ok(max.whisperBedGain > mid.whisperBedGain);

  assert.ok(low.whisperBurstVolume > 0);
  assert.ok(mid.whisperBurstVolume > low.whisperBurstVolume);
  assert.ok(max.whisperBurstVolume > mid.whisperBurstVolume);
  assert.ok(max.whisperMinInterval < low.whisperMinInterval);
  assert.ok(max.whisperPanRate > calm.whisperPanRate);

  // Clamping guards out-of-range inputs safely
  const clampedLow = computeDynamicAmbientMix(-0.5, 0);
  const clampedHigh = computeDynamicAmbientMix(2.5, 0);
  assert.equal(clampedLow.danger, 0);
  assert.equal(clampedHigh.danger, 1);

  // Full dawn silences all midnight haunting ambient layers
  const dawn = computeDynamicAmbientMix(0.9, 1.0);
  assert.equal(dawn.baseWindGain, 0);
  assert.equal(dawn.hauntingWindGain, 0);
  assert.equal(dawn.hauntingMoanGain, 0);
  assert.equal(dawn.whisperBedGain, 0);
  assert.equal(dawn.whisperBurstVolume, 0);
});

test('panic heavy breathing activates strictly above 70% fear and accelerates in pitch, cadence, and volume', () => {
  // Inactive at or below 70% fear
  for (const calmFear of [0, 45, 70]) {
    const res = computePanicBreathingParams(calmFear, 0);
    assert.equal(res.active, false);
    assert.equal(res.volume, 0);
    assert.equal(res.panicIntensity, 0);
  }

  // Active above 70% fear with monotonic increases in volume & pitch and faster breathing cadence
  const mildPanic = computePanicBreathingParams(72, 0);
  const highPanic = computePanicBreathingParams(86, 0);
  const maxPanic = computePanicBreathingParams(100, 0);

  assert.equal(mildPanic.active, true);
  assert.equal(highPanic.active, true);
  assert.equal(maxPanic.active, true);

  assert.ok(mildPanic.volume > 0);
  assert.ok(highPanic.volume > mildPanic.volume);
  assert.ok(maxPanic.volume > highPanic.volume);

  assert.ok(highPanic.pitchMultiplier > mildPanic.pitchMultiplier);
  assert.ok(maxPanic.pitchMultiplier > highPanic.pitchMultiplier);
  assert.ok(maxPanic.inhaleFreq > highPanic.inhaleFreq);
  assert.ok(maxPanic.exhaleFreq > highPanic.exhaleFreq);
  assert.ok(maxPanic.throatTensionFreq > mildPanic.throatTensionFreq);

  assert.ok(highPanic.cycleIntervalSec < mildPanic.cycleIntervalSec);
  assert.ok(maxPanic.cycleIntervalSec < highPanic.cycleIntervalSec);
  assert.ok(maxPanic.inhaleDurationSec < mildPanic.inhaleDurationSec);
  assert.ok(maxPanic.exhaleDurationSec < mildPanic.exhaleDurationSec);

  // Dawn silences panic breathing cleanly
  const dawn = computePanicBreathingParams(95, 0.8);
  assert.equal(dawn.active, false);
  assert.equal(dawn.volume, 0);
});

test('camera bob and sway oscillates subtly when walking, dampens when idle/crouching, and intensifies when sprinting', () => {
  const idle = computeCameraBobAndSway({
    phase: Math.PI / 4,
    moveBlend: 0,
    sprintBlend: 0,
    crouchBlend: 0,
    strafeInput: 0,
    elapsed: 0,
    fear: 0,
  });
  assert.equal(idle.rollRad, 0);
  assert.equal(idle.pitchRad, 0);
  assert.equal(idle.torchRoll, 0);

  const crouch = computeCameraBobAndSway({
    phase: Math.PI / 4,
    moveBlend: 1,
    sprintBlend: 0,
    crouchBlend: 1,
    strafeInput: 0,
    elapsed: 0,
    fear: 0,
  });
  const walk = computeCameraBobAndSway({
    phase: Math.PI / 4,
    moveBlend: 1,
    sprintBlend: 0,
    crouchBlend: 0,
    strafeInput: 0,
    elapsed: 0,
    fear: 0,
  });
  const sprint = computeCameraBobAndSway({
    phase: Math.PI / 4,
    moveBlend: 1,
    sprintBlend: 1,
    crouchBlend: 0,
    strafeInput: 0,
    elapsed: 0,
    fear: 0,
  });

  // Crouch < Walk < Sprint across vertical bob, lateral sway, camera roll, and torch swing
  assert.ok(Math.abs(crouch.offsetUp) < Math.abs(walk.offsetUp));
  assert.ok(Math.abs(walk.offsetUp) < Math.abs(sprint.offsetUp));

  assert.ok(Math.abs(crouch.offsetRight) < Math.abs(walk.offsetRight));
  assert.ok(Math.abs(walk.offsetRight) < Math.abs(sprint.offsetRight));

  assert.ok(Math.abs(crouch.rollRad) < Math.abs(walk.rollRad));
  assert.ok(Math.abs(walk.rollRad) < Math.abs(sprint.rollRad));

  assert.ok(Math.abs(walk.torchRoll) < Math.abs(sprint.torchRoll));
});

test('spare battery collection auto-recharges when low and stores for manual recharge when high', () => {
  // High battery: stores spare cell in inventory without wasting charge
  const stored = collectSpareBattery(82, 0);
  assert.equal(stored.rechargedImmediately, false);
  assert.equal(stored.battery, 82);
  assert.equal(stored.spareBatteries, 1);

  // Low battery: immediately recharges flashlight up to 100%
  const autoRecharged = collectSpareBattery(30, 1);
  assert.equal(autoRecharged.rechargedImmediately, true);
  assert.equal(autoRecharged.battery, 95);
  assert.equal(autoRecharged.spareBatteries, 1);
  assert.equal(autoRecharged.rechargedAmount, 65);

  // Manual recharge from inventory consumes 1 spare cell and caps at 100%
  const manual = useSpareBatteryCharge(50, 2);
  assert.equal(manual.used, true);
  assert.equal(manual.battery, 100);
  assert.equal(manual.spareBatteries, 1);
  assert.equal(manual.gained, 50);

  // Refuses manual recharge when no spare batteries or already full
  const noSpares = useSpareBatteryCharge(20, 0);
  assert.equal(noSpares.used, false);
  const alreadyFull = useSpareBatteryCharge(100, 2);
  assert.equal(alreadyFull.used, false);
  assert.equal(alreadyFull.spareBatteries, 2);
});

test('landmark journal triggers unlock each landmark entry once and catalog provides readable text', () => {
  const unlocked: (keyof typeof JOURNAL_CATALOG)[] = [];

  // Visiting key landmarks unlocks their specific journal entries
  assert.deepEqual(evaluateLandmarkJournalTriggers(5, unlocked), ['landmark_start']);
  unlocked.push('landmark_start');

  // Re-checking same zone is idempotent
  assert.deepEqual(evaluateLandmarkJournalTriggers(10, unlocked), []);

  assert.deepEqual(evaluateLandmarkJournalTriggers(200, unlocked), [
    'landmark_waiting_shed',
  ]);
  unlocked.push('landmark_waiting_shed');

  assert.deepEqual(evaluateLandmarkJournalTriggers(450, unlocked), [
    'landmark_workshop',
  ]);
  unlocked.push('landmark_workshop');

  assert.deepEqual(evaluateLandmarkJournalTriggers(650, unlocked), [
    'landmark_kavu',
  ]);
  unlocked.push('landmark_kavu');

  assert.deepEqual(evaluateLandmarkJournalTriggers(805, unlocked), [
    'landmark_final_bend',
  ]);
  unlocked.push('landmark_final_bend');

  assert.deepEqual(evaluateLandmarkJournalTriggers(945, unlocked), [
    'landmark_thattukada',
  ]);

  // Every journal entry (landmarks + readable clue notes) has non-empty title & body
  for (const entry of Object.values(JOURNAL_CATALOG)) {
    assert.ok(entry.title.length > 0);
    assert.ok(entry.body.length > 20);
  }
});

test('character grounding transform scales cm/m FBX models to human height with feet firmly at y = 0', () => {
  // Typical Mixamo/FBX authored in centimeters (height 168cm, feet slightly offset at y = 2cm)
  const cmModel = computeCharacterGroundingTransform({
    minX: -35,
    maxX: 35,
    minY: 2,
    maxY: 170,
    minZ: -20,
    maxZ: 20,
    targetHeightMeters: 1.68,
  });
  assert.ok(Math.abs(cmModel.scale - 0.01) < 1e-6);
  // After applying scale + offsetY, bottom of feet sits exactly at y = 0
  assert.ok(Math.abs(2 * cmModel.scale + cmModel.offsetY) < 1e-6);
  assert.ok(Math.abs(170 * cmModel.scale + cmModel.offsetY - 1.68) < 1e-6);
  assert.equal(cmModel.offsetX, 0);
  assert.equal(cmModel.offsetZ, 0);

  // Model authored in meters with shifted origin (feet sunken at -0.85m)
  const meterModel = computeCharacterGroundingTransform({
    minX: 0.4,
    maxX: 1.0,
    minY: -0.85,
    maxY: 0.85,
    minZ: -0.5,
    maxZ: 0.1,
    targetHeightMeters: 1.7,
  });
  assert.ok(Math.abs(meterModel.scale - 1.0) < 1e-6);
  assert.ok(Math.abs(-0.85 * meterModel.scale + meterModel.offsetY) < 1e-6);
  assert.ok(Math.abs(0.7 * meterModel.scale + meterModel.offsetX) < 1e-6);
  assert.ok(Math.abs(-0.2 * meterModel.scale + meterModel.offsetZ) < 1e-6);

  // Degenerate zero-height bounding box falls back safely without NaN/Infinity
  const fallback = computeCharacterGroundingTransform({
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0,
  });
  assert.equal(fallback.scale, 0.01);
  assert.equal(fallback.offsetY, 0);
});

test('vehicle grounding transform scales motorcycle GLB to realistic length, aligns forward axis, and grounds both tires at y = 0', () => {
  // Z-aligned motorcycle authored in meters with tires slightly below origin (-0.35m)
  const zBike = computeVehicleGroundingTransform({
    minX: -0.4,
    maxX: 0.4,
    minY: -0.35,
    maxY: 0.85,
    minZ: -1.1,
    maxZ: 1.1,
    targetLengthMeters: 2.2,
  });
  assert.ok(Math.abs(zBike.scale - 1.0) < 1e-6);
  assert.equal(zBike.baseYawOffset, 0);
  assert.ok(Math.abs(-0.35 * zBike.scale + zBike.offsetY) < 1e-6);
  assert.ok(Math.abs(zBike.scaledLength - 2.2) < 1e-6);
  assert.ok(zBike.headlightY > 0.7 && zBike.headlightY < 1.2);

  // X-aligned motorcycle authored in centimeters (length 215cm)
  const xBike = computeVehicleGroundingTransform({
    minX: -107.5,
    maxX: 107.5,
    minY: 5,
    maxY: 125,
    minZ: -38,
    maxZ: 38,
    targetLengthMeters: 2.15,
  });
  assert.ok(Math.abs(xBike.scale - 0.01) < 1e-6);
  assert.ok(Math.abs(xBike.baseYawOffset - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(5 * xBike.scale + xBike.offsetY) < 1e-6);

  // Degenerate zero-size bounding box falls back safely
  const fallback = computeVehicleGroundingTransform({
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0,
  });
  assert.equal(fallback.scale, 1);
  assert.equal(fallback.offsetY, 0);
});

test('interactive bike escape physics steers smoothly across road width, clamps safely, and scales speed with throttle/boost/brake', () => {
  // Steering right increases lateral position, banks lean negative, and turns nose yaw
  let state = {
    meter: 20,
    lateral: 0,
    lateralVel: 0,
    speed: 20,
    leanAngle: 0,
  };
  for (let i = 0; i < 20; i++) {
    const next = stepBikeEscapePhysics({
      dt: 0.03,
      ...state,
      steerInput: 1,
      throttleInput: 1,
      boostActive: false,
      roadCurveCross: 0,
      stumbleTimer: 0,
    });
    state = next;
  }
  assert.ok(state.lateral > 1.5, 'Steering right should swerve bike cleanly into right lane');
  assert.ok(state.lateral <= BIKE_ROAD_MAX_LATERAL, 'Lateral offset must clamp within road width');
  assert.ok(state.speed > 24, 'Holding throttle should accelerate bike above cruise speed');
  assert.ok(state.leanAngle < -0.15, 'Steering right should lean motorcycle smoothly');

  // Braking slows bike down smoothly while boost accelerates faster
  const braked = stepBikeEscapePhysics({
    dt: 0.05,
    ...state,
    steerInput: 0,
    throttleInput: -1,
    boostActive: false,
    roadCurveCross: 0,
    stumbleTimer: 0,
  });
  const boosted = stepBikeEscapePhysics({
    dt: 0.05,
    ...state,
    steerInput: 0,
    throttleInput: 1,
    boostActive: true,
    roadCurveCross: 0,
    stumbleTimer: 0,
  });
  assert.ok(braked.speed < state.speed, 'Brake input must reduce bike speed');
  assert.ok(boosted.speed > state.speed, 'Boost input must accelerate bike speed');

  // Extreme left steering never leaves the tar road corridor
  let leftLat = 0;
  let leftVel = 0;
  for (let i = 0; i < 60; i++) {
    const res = stepBikeEscapePhysics({
      dt: 0.04,
      meter: 50,
      lateral: leftLat,
      lateralVel: leftVel,
      speed: 22,
      leanAngle: 0,
      steerInput: -1,
      throttleInput: 0,
      boostActive: false,
      roadCurveCross: 0,
      stumbleTimer: 0,
    });
    leftLat = res.lateral;
    leftVel = res.lateralVel;
  }
  assert.equal(leftLat, -BIKE_ROAD_MAX_LATERAL);
});

test('bike ambush evaluator stages Sumathi in exactly 3 scare places with dodge hints, clean dodges, and hits', () => {
  assert.equal(BIKE_AMBUSH_WAVES.length, 3, 'Sumathi must appear in exactly 3 scare locations during bike escape');
  const firstWave = BIKE_AMBUSH_WAVES[0]; // meter 215, baseLateral -1.45 (left side)

  // Approaching wave 0 (on left side of road) should guide player to dodge RIGHT
  const approaching = evaluateBikeAmbushEncounter({
    bikeMeter: firstWave.meter - 40,
    bikeLateral: 0,
    elapsed: 0,
    resolvedIds: [],
    invulnTimer: 0,
  });
  assert.equal(approaching.activeWaveId, firstWave.id);
  assert.equal(approaching.dodgeHint, 'right');
  assert.equal(approaching.outcome, 'none');
  assert.ok(approaching.dangerLevel > 0.35);

  // Passing right alongside Sumathi in the SAME lane registers a hit
  const hit = evaluateBikeAmbushEncounter({
    bikeMeter: firstWave.meter,
    bikeLateral: approaching.sumathiLateral,
    elapsed: 0,
    resolvedIds: [],
    invulnTimer: 0,
  });
  assert.equal(hit.outcome, 'hit');
  assert.equal(hit.resolvedWaveId, firstWave.id);

  // Swerving cleanly into the opposite lane and clearing her meter registers a clean dodge
  const dodged = evaluateBikeAmbushEncounter({
    bikeMeter: firstWave.meter + 3.0,
    bikeLateral: 2.1,
    elapsed: 0,
    resolvedIds: [],
    invulnTimer: 0,
  });
  assert.equal(dodged.outcome, 'dodged');
  assert.equal(dodged.resolvedWaveId, firstWave.id);

  // Once resolved, evaluator advances cleanly to the next wave
  const nextWave = evaluateBikeAmbushEncounter({
    bikeMeter: BIKE_AMBUSH_WAVES[1].meter - 35,
    bikeLateral: 0,
    elapsed: 0,
    resolvedIds: [firstWave.id],
    invulnTimer: 0,
  });
  assert.equal(nextWave.activeWaveId, BIKE_AMBUSH_WAVES[1].id);
  assert.equal(nextWave.dodgeHint, 'left'); // Wave 1 is on right side -> dodge left
});

test('swooping bat (wawwal) evaluator descends from canopy, triggers flip hit on collision, and awards dodge when swerved', () => {
  assert.ok(BIKE_BAT_WAVES.length >= 3, 'Multiple swooping bat encounters must be placed along the escape road');
  const firstBat = BIKE_BAT_WAVES[0]; // meter 125, targetLateral 1.25 (right lane)

  // Farther ahead, bat is still high in the forest canopy and guides player LEFT
  const farAhead = evaluateBikeBatEncounter({
    bikeMeter: firstBat.meter - 55,
    bikeLateral: 0,
    elapsed: 0,
    resolvedIds: [],
  });
  assert.equal(farAhead.activeWaveId, firstBat.id);
  assert.equal(farAhead.dodgeHint, 'left');
  assert.ok(farAhead.batHeight > 3.5, 'Bat should start high in the night canopy before swooping down');

  // Closer in, bat descends toward motorcycle height
  const closeIn = evaluateBikeBatEncounter({
    bikeMeter: firstBat.meter - 6,
    bikeLateral: 0,
    elapsed: 0,
    resolvedIds: [],
  });
  assert.ok(closeIn.batHeight < farAhead.batHeight, 'Bat must descend toward rider level as it swoops in');

  // Direct hit on bat plane triggers flip collision outcome
  const struck = evaluateBikeBatEncounter({
    bikeMeter: firstBat.meter,
    bikeLateral: firstBat.targetLateral,
    elapsed: 0,
    resolvedIds: [],
  });
  assert.equal(struck.outcome, 'hit');
  assert.equal(struck.resolvedWaveId, firstBat.id);

  // Swerving to the opposite lane cleanly dodges the swooping bat
  const dodged = evaluateBikeBatEncounter({
    bikeMeter: firstBat.meter + 2.8,
    bikeLateral: -1.8,
    elapsed: 0,
    resolvedIds: [],
  });
  assert.equal(dodged.outcome, 'dodged');
  assert.equal(dodged.resolvedWaveId, firstBat.id);
});

test('bike camera shake scales with speed, boost, and near-miss close shaves', () => {
  const slowCoast = computeBikeCameraShake({
    speed: 10,
    maxSpeed: 38.5,
    boostActive: false,
    elapsed: 1.25,
    trauma: 0,
    nearMissBurst: 0,
    nearMissSide: 1,
    stumbleTimer: 0,
  });

  const fastBoost = computeBikeCameraShake({
    speed: 38.5,
    maxSpeed: 38.5,
    boostActive: true,
    elapsed: 1.25,
    trauma: 0,
    nearMissBurst: 0,
    nearMissSide: 1,
    stumbleTimer: 0,
  });

  const nearMissShock = computeBikeCameraShake({
    speed: 32,
    maxSpeed: 38.5,
    boostActive: false,
    elapsed: 1.25,
    trauma: 0.5,
    nearMissBurst: 1.0,
    nearMissSide: 1,
    stumbleTimer: 0,
  });

  assert.equal(slowCoast.intensity, 0, 'Slow coasting below speed threshold should have zero speed shake');
  assert.ok(fastBoost.intensity > 0.55, 'High-speed boost should produce noticeable shake intensity');
  assert.ok(fastBoost.fovPunch > 0, 'Boost should add subtle FOV punch');
  assert.ok(
    nearMissShock.intensity > fastBoost.intensity,
    'Near-miss shock should spike intensity above normal boost rumble'
  );
  assert.ok(
    nearMissShock.fovPunch >= 4.0,
    'Near-miss shock should trigger a crisp adrenaline FOV punch'
  );

  // Verify near-miss triggers on close shave past Sumathi without colliding
  const wave = BIKE_AMBUSH_WAVES[0];
  const closePass = evaluateBikeAmbushEncounter({
    bikeMeter: wave.meter - 0.5,
    bikeLateral: wave.baseLateral + 1.9,
    elapsed: 0,
    resolvedIds: [],
    invulnTimer: 0,
  });
  assert.equal(closePass.outcome, 'none');
  assert.equal(closePass.nearMiss, true);

  // Verify near-miss triggers on close shave past a swooping bat
  const bat = BIKE_BAT_WAVES[0];
  const batClosePass = evaluateBikeBatEncounter({
    bikeMeter: bat.meter - 0.4,
    bikeLateral: bat.targetLateral - 1.75,
    elapsed: 0,
    resolvedIds: [],
  });
  assert.equal(batClosePass.outcome, 'none');
  assert.equal(batClosePass.nearMiss, true);
});

test('screen-space fear vignette darkens and contracts monotonically as fear rises and clears at dawn', () => {
  const calm = computeFearVignetteParams(0);
  const tense = computeFearVignetteParams(40);
  const panic = computeFearVignetteParams(90);
  const maxFear = computeFearVignetteParams(100);

  // Subtle baseline at 0 fear, zero tunnel vision
  assert.ok(calm.outerOpacity > 0.15 && calm.outerOpacity < 0.3);
  assert.equal(calm.tunnelOpacity, 0);
  assert.ok(calm.outerScale > 1.15);

  // Monotonic darkening (opacity rises) and edge constriction (scale drops) as fear climbs
  assert.ok(tense.outerOpacity > calm.outerOpacity);
  assert.ok(panic.outerOpacity > tense.outerOpacity);
  assert.ok(maxFear.outerOpacity > panic.outerOpacity && maxFear.outerOpacity <= 1);

  assert.ok(tense.outerScale < calm.outerScale);
  assert.ok(panic.outerScale < tense.outerScale);
  assert.ok(maxFear.outerScale < panic.outerScale);

  // Peripheral tunnel vignette kicks in above 20% fear and intensifies toward 100%
  assert.ok(tense.tunnelOpacity > 0);
  assert.ok(panic.tunnelOpacity > tense.tunnelOpacity);
  assert.ok(maxFear.tunnelOpacity > panic.tunnelOpacity);

  // Clamping & NaN safety
  const negative = computeFearVignetteParams(-40);
  const nanVal = computeFearVignetteParams(Number.NaN);
  const overflow = computeFearVignetteParams(250);
  assert.equal(negative.outerOpacity, calm.outerOpacity);
  assert.equal(nanVal.outerOpacity, calm.outerOpacity);
  assert.equal(overflow.outerOpacity, maxFear.outerOpacity);

  // Dawn cinematic clears vignette smoothly
  const dawn = computeFearVignetteParams(95, { dangerLevel: 0.9, isDawnCinematic: true });
  assert.equal(dawn.outerOpacity, 0);
  assert.equal(dawn.tunnelOpacity, 0);
  assert.equal(dawn.chromaticOpacity, 0);
});

test('dynamic Kerala monsoon weather & fog intensifies smoothly when Sumathi is nearby and clears at dawn', () => {
  const dormant = computeMonsoonWeatherParams({
    sumathiWorldDist: 50,
    sumathiMode: 'dormant',
    dangerLevel: 0,
  });
  assert.equal(dormant.stormIntensity, 0);
  assert.equal(dormant.rainPrimaryOpacity, 0);
  assert.equal(dormant.mistBackOpacity, 0);
  assert.equal(dormant.fogDensityBoost, 0);

  const farPatrol = computeMonsoonWeatherParams({
    sumathiWorldDist: 28,
    sumathiMode: 'patrol',
    dangerLevel: 0.05,
  });
  const nearbyStalk = computeMonsoonWeatherParams({
    sumathiWorldDist: 14,
    sumathiMode: 'stalk',
    dangerLevel: 0.42,
  });
  const activeChase = computeMonsoonWeatherParams({
    sumathiWorldDist: 6,
    sumathiMode: 'chase',
    dangerLevel: 0.85,
  });

  // Monotonic buildup as Sumathi draws near
  assert.ok(farPatrol.stormIntensity > 0);
  assert.ok(nearbyStalk.stormIntensity > farPatrol.stormIntensity);
  assert.ok(activeChase.stormIntensity > nearbyStalk.stormIntensity);
  assert.ok(activeChase.rainPrimaryOpacity > nearbyStalk.rainPrimaryOpacity);
  assert.ok(activeChase.mistBackOpacity > nearbyStalk.mistBackOpacity);
  assert.ok(activeChase.fogDensityBoost > nearbyStalk.fogDensityBoost);
  assert.ok(activeChase.rainDurationSec < farPatrol.rainDurationSec);

  // Strict low-opacity bounds so overlays heighten tension without obscuring vision
  assert.ok(activeChase.rainPrimaryOpacity <= 0.35);
  assert.ok(activeChase.rainSecondaryOpacity <= 0.25);
  assert.ok(activeChase.mistBackOpacity <= 0.32);
  assert.ok(activeChase.mistFrontOpacity <= 0.26);

  // Bike ambush with Sumathi also triggers a monsoon squall
  const bikeAmbush = computeMonsoonWeatherParams({
    sumathiWorldDist: 999,
    sumathiMode: 'dormant',
    dangerLevel: 0.6,
    bikeThreatKind: 'sumathi',
  });
  assert.ok(bikeAmbush.stormIntensity >= 0.8);

  // Dawn cinematic clears the monsoon storm
  const dawn = computeMonsoonWeatherParams({
    sumathiWorldDist: 5,
    sumathiMode: 'chase',
    dangerLevel: 1,
    isDawnCinematic: true,
  });
  assert.equal(dawn.stormIntensity, 0);
  assert.equal(dawn.rainPrimaryOpacity, 0);
  assert.equal(dawn.mistBackOpacity, 0);
});

test('oriented bounding box collision blocks player and Sumathi from walking through angled abandoned car', () => {
  const carBox = {
    centerX: 10,
    centerZ: -320,
    yaw: 0.42, // angled along the bend
    halfX: 0.95,
    halfZ: 2.18,
  };
  const agentRadius = 0.45;

  // Far outside the car: untouched
  const outside = resolveOrientedBoxCollision2D(15, -320, agentRadius, carBox);
  assert.equal(outside.collided, false);
  assert.equal(outside.x, 15);
  assert.equal(outside.z, -320);

  // Inside the car chassis: pushed cleanly outside the expanded OBB
  const inside = resolveOrientedBoxCollision2D(10.3, -319.8, agentRadius, carBox);
  assert.equal(inside.collided, true);

  // Verify the resolved position is now strictly outside (or on the boundary of) the OBB
  const recheck = resolveOrientedBoxCollision2D(inside.x, inside.z, agentRadius - 1e-4, carBox);
  assert.equal(recheck.collided, false);

  // Walking straight into the rotated front bumper pushes agent back without tunneling
  const cosY = Math.cos(carBox.yaw);
  const sinY = Math.sin(carBox.yaw);
  const bumperX = carBox.centerX + 2.3 * sinY;
  const bumperZ = carBox.centerZ + 2.3 * cosY;
  const bumperHit = resolveOrientedBoxCollision2D(bumperX, bumperZ, agentRadius, carBox);
  assert.equal(bumperHit.collided, true);
  const distFromCenter = Math.hypot(bumperHit.x - carBox.centerX, bumperHit.z - carBox.centerZ);
  assert.ok(distFromCenter >= carBox.halfZ + agentRadius - 1e-4);
});

test('6-bullet manual reload moves rounds cleanly from reserve into chamber (e.g. 0/6 -> 2/4)', () => {
  assert.equal(GUN_MAGAZINE_CAPACITY, 2);
  assert.equal(TOTAL_SCAVENGE_BULLETS, 6);

  // Full 6 scavenged bullets in reserve, 0 loaded -> reloads to 2 / 4
  const r1 = computeReloadAmmo(0, 6);
  assert.equal(r1.reloaded, true);
  assert.equal(r1.loaded, 2);
  assert.equal(r1.reserve, 4);
  assert.equal(r1.loadedCount, 2);

  // Already full magazine refuses reload
  const rFull = computeReloadAmmo(2, 4);
  assert.equal(rFull.reloaded, false);
  assert.equal(rFull.loaded, 2);
  assert.equal(rFull.reserve, 4);

  // Partial reload (1 loaded, 1 left in reserve -> 2 / 0)
  const rPartial = computeReloadAmmo(1, 1);
  assert.equal(rPartial.reloaded, true);
  assert.equal(rPartial.loaded, 2);
  assert.equal(rPartial.reserve, 0);
  assert.equal(rPartial.loadedCount, 1);

  // Empty reserve cannot reload
  const rEmpty = computeReloadAmmo(0, 0);
  assert.equal(rEmpty.reloaded, false);
  assert.equal(rEmpty.loaded, 0);
});

test('focus aim reticle narrows steadily when hiding/crouched and widens when standing or sprinting', () => {
  const sprinting = computeGunAimFocus({
    isHiding: false,
    isCrouching: false,
    isMoving: true,
    isSprinting: true,
    recoilAmount: 0,
  });
  const standing = computeGunAimFocus({
    isHiding: false,
    isCrouching: false,
    isMoving: false,
    isSprinting: false,
    recoilAmount: 0,
  });
  const hiding = computeGunAimFocus({
    isHiding: true,
    isCrouching: true,
    isMoving: false,
    isSprinting: false,
    recoilAmount: 0,
  });

  assert.equal(sprinting.isStealthSteady, false);
  assert.equal(standing.isStealthSteady, false);
  assert.equal(hiding.isStealthSteady, true);
  assert.ok(hiding.spreadPx < standing.spreadPx);
  assert.ok(standing.spreadPx < sprinting.spreadPx);
  assert.ok(hiding.focusRatio > 0.9);
});

test('stealth shooting banishes Sumathi in 1 headshot or 2 body hits from cover, while open frontal shot triggers dodge-lunge', () => {
  // Open frontal shot (not hiding/crouched) -> Sumathi dodges & lunges immediately
  const openShot = evaluateStealthGunshot({
    isHiding: false,
    isCrouching: false,
    hitZone: 'head',
    sumathiVisible: true,
    sumathiDistWorld: 14,
    currentHitsOnSumathi: 0,
    sumathiBanished: false,
  });
  assert.equal(openShot.outcome, 'open_shot_dodge_catch');
  assert.equal(openShot.triggersOpenLungeCatch, true);
  assert.equal(openShot.banished, false);

  // Stealth headshot from hiding -> instant 1-bullet banishment!
  const stealthHead = evaluateStealthGunshot({
    isHiding: true,
    isCrouching: true,
    hitZone: 'head',
    sumathiVisible: true,
    sumathiDistWorld: 12,
    currentHitsOnSumathi: 0,
    sumathiBanished: false,
  });
  assert.equal(stealthHead.outcome, 'banished_headshot');
  assert.equal(stealthHead.banished, true);
  assert.equal(stealthHead.triggersOpenLungeCatch, false);

  // Stealth body shot 1 -> staggers & alerts echo; body shot 2 -> banishes!
  const body1 = evaluateStealthGunshot({
    isHiding: false,
    isCrouching: true,
    hitZone: 'body',
    sumathiVisible: true,
    sumathiDistWorld: 16,
    currentHitsOnSumathi: 0,
    sumathiBanished: false,
  });
  assert.equal(body1.outcome, 'stagger_body');
  assert.equal(body1.nextHitsOnSumathi, 1);
  assert.equal(body1.alertsEcho, true);
  assert.equal(body1.banished, false);

  const body2 = evaluateStealthGunshot({
    isHiding: true,
    isCrouching: true,
    hitZone: 'body',
    sumathiVisible: true,
    sumathiDistWorld: 10,
    currentHitsOnSumathi: body1.nextHitsOnSumathi,
    sumathiBanished: false,
  });
  assert.equal(body2.outcome, 'banished_body');
  assert.equal(body2.banished, true);

  // Miss from cover alerts Sumathi to last firing spot
  const miss = evaluateStealthGunshot({
    isHiding: true,
    isCrouching: true,
    hitZone: 'miss' as 'none',
    sumathiVisible: true,
    sumathiDistWorld: 20,
    currentHitsOnSumathi: 0,
    sumathiBanished: false,
  });
  assert.equal(miss.outcome, 'missed_echo_alert');
  assert.equal(miss.alertsEcho, true);
});

test('shining flashlight onto haunted wooden corpse cart triggers subtle tension pulse within range', () => {
  const off = evaluateCorpseCartFlashlightTension({
    flashlightOn: false,
    distanceWorld: 8,
    lookDotCart: 0.98,
    cooldownRemaining: 0,
  });
  assert.equal(off.trigger, false);

  const lookingAway = evaluateCorpseCartFlashlightTension({
    flashlightOn: true,
    distanceWorld: 8,
    lookDotCart: 0.4,
    cooldownRemaining: 0,
  });
  assert.equal(lookingAway.trigger, false);

  const spotted = evaluateCorpseCartFlashlightTension({
    flashlightOn: true,
    distanceWorld: 9,
    lookDotCart: 0.95,
    cooldownRemaining: 0,
  });
  assert.equal(spotted.trigger, true);
  assert.ok(spotted.fearPulse >= 10);
});

test('gun viewmodel inspection animation brings firearm closer, rotates to show both flanks, and returns cleanly to combat stance', () => {
  assert.ok(GUN_INSPECT_DURATION_SEC >= 2.5 && GUN_INSPECT_DURATION_SEC <= 4.5);

  const start = computeGunInspectTransform(0);
  const midLeft = computeGunInspectTransform(0.35);
  const midCenter = computeGunInspectTransform(0.5);
  const midRight = computeGunInspectTransform(0.68);
  const end = computeGunInspectTransform(1);

  assert.equal(start.active, false);
  assert.equal(start.blend, 0);
  assert.equal(end.active, false);
  assert.equal(end.blend, 0);

  assert.equal(midCenter.active, true);
  assert.equal(midCenter.blend, 1);
  // Closer to camera (+offsetZ) and centered (-offsetX)
  assert.ok(midCenter.offsetZ > 0.08);
  assert.ok(midCenter.offsetX < -0.1);
  // Sweeps across both sides during inspection
  assert.ok(midLeft.rotY > midRight.rotY);
});

test('off-road dark tree hollow bullet spot requires flashlight beam to reveal glint', () => {
  const darkOff = isDarkHollowPickupRevealed({
    flashlightOn: false,
    distanceWorld: 5,
    lookDotPickup: 0.99,
  });
  assert.equal(darkOff.revealed, false);
  assert.equal(darkOff.glintIntensity, 0);

  const lookingAway = isDarkHollowPickupRevealed({
    flashlightOn: true,
    distanceWorld: 7,
    lookDotPickup: 0.35,
  });
  assert.equal(lookingAway.revealed, false);

  const illuminated = isDarkHollowPickupRevealed({
    flashlightOn: true,
    distanceWorld: 6,
    lookDotPickup: 0.94,
  });
  assert.equal(illuminated.revealed, true);
  assert.ok(illuminated.glintIntensity > 0.5);
});

test('gunshot echo hunt flushes out player who refuses to relocate from last firing spot', () => {
  const stayedPut = evaluateGunshotEchoFlush({
    enragedHuntTimer: 10,
    hasGunshotEchoTarget: true,
    sumathiDistToEchoPos: 1.9,
    playerDistToEchoPos: 1.2,
    sumathiBanished: false,
  });
  assert.equal(stayedPut.flushedAndCaught, true);
  assert.equal(stayedPut.echoCleared, true);

  const relocated = evaluateGunshotEchoFlush({
    enragedHuntTimer: 10,
    hasGunshotEchoTarget: true,
    sumathiDistToEchoPos: 1.8,
    playerDistToEchoPos: 12.5,
    sumathiBanished: false,
  });
  assert.equal(relocated.flushedAndCaught, false);
  assert.equal(relocated.echoCleared, true);
});


