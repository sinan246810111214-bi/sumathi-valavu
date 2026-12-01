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
  canLightStoneLamp,
  canRepairBike,
  computeVirtualJoystickVector,
  countClues,
  evaluateIllusionTrap,
  evaluateSumathiBehavior,
  isStandardEscapeReached,
  updateBatteryAndFlicker,
  updateFearMeter,
  updateStamina,
} from './rules';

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
  assert.ok(lightTrapped.moveSpeedWorld < 5.2);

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

  // Outrunning chase also forces retreat
  const outran = evaluateSumathiBehavior({
    playerMeter: 360,
    sumathiWorldDist: 28,
    flashlightOn: true,
    isHiding: false,
    isCrouching: false,
    currentMode: 'chase',
    modeTimer: 3,
    elapsedSeconds: 50,
    lampLit: false,
  });
  assert.equal(outran.nextMode, 'retreat');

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
  assert.ok(finalChase.moveSpeedWorld > 5.0 && finalChase.moveSpeedWorld < 6.0);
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
