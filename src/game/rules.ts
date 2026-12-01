import type {
  ClueLore,
  EndingType,
  InventoryItemId,
  SumathiMode,
} from './types';

export const CLUE_LORE: Record<ClueLore['id'], ClueLore> = {
  clue_newspaper: {
    id: 'clue_newspaper',
    title: 'പഴയ പത്രക്കട്ടിംഗ് (1953)',
    subtitle: 'ക്ലൂ 1 / 3 · വെയിറ്റിംഗ് ഷെഡിൽ നിന്ന് ലഭിച്ചത്',
    dateLabel: '1953 നവംബർ 14 · തിരുവനന്തപുരം',
    body: 'മൈലമൂട് കാട്ടുപാതയിലെ കൊടുംവളവിൽ ഗർഭിണിയായ യുവതിയെ ക്രൂരമായി കൊലപ്പെടുത്തിയ നിലയിൽ കണ്ടെത്തി. രാത്രിയിൽ തനിച്ചു നടന്നുപോയ സുമതിയെ ചതിച്ചുവരുത്തി ആൽമരച്ചുവട്ടിൽ വച്ചാണ് അക്രമം നടന്നതെന്ന് നാട്ടുകാർ സംശയിക്കുന്നു. അന്നുമുതൽ അർദ്ധരാത്രി ഈ വളവ് കടക്കുന്ന യാത്രക്കാർ ചിലങ്കയുടെ ശബ്ദവും കരച്ചിലും കേൾക്കാറുണ്ട്.',
  },
  clue_diary: {
    id: 'clue_diary',
    title: 'റബ്ബർ ടാപ്പറുടെ ഡയറി പേജ്',
    subtitle: 'ക്ലൂ 2 / 3 · വർക്ക്ഷോപ്പ് ഷെഡിൽ നിന്ന് ലഭിച്ചത്',
    dateLabel: 'ഒക്ടോബർ 28 · അർദ്ധരാത്രി 12:15',
    body: 'ഇന്നും അവൾ റോഡിലിറങ്ങി... വെള്ള സാരിയുടുത്ത് കോടമഞ്ഞിലൂടെ ഒഴുകിവരുന്ന ആ രൂപം. ടോർച്ച് അടിച്ചാൽ അവൾ കോപിക്കും—വെളിച്ചം കെടുത്തി മരത്തിന് പിന്നിലോ ഷെഡിലോ ഒളിച്ചിരുന്നാൽ മാത്രമേ രക്ഷയുള്ളൂ. പഴയ കാവിലെ കൽവിളക്ക് അണഞ്ഞതിന് ശേഷമാണ് ശല്യം കൂടിയത്. അവളുടെ ലോക്കറ്റും സത്യവും തിരിച്ചറിഞ്ഞ് കൽവിളക്ക് കത്തിച്ചാൽ മാത്രമേ ആത്മാവിന് ശാന്തി ലഭിക്കൂ.',
  },
  clue_locket: {
    id: 'clue_locket',
    title: 'സുമതിയുടെ സ്വർണ്ണ ലോക്കറ്റ്',
    subtitle: 'ക്ലൂ 3 / 3 · കാവിലെ ആൽമരച്ചുവട്ടിൽ നിന്ന് ലഭിച്ചത്',
    dateLabel: 'ചെളിയിൽ പുതഞ്ഞ ഓർമ്മ',
    body: 'ആൽമരവേരുകൾക്കിടയിൽ മറഞ്ഞിരുന്ന പഴയ സ്വർണ്ണ ലോക്കറ്റ്. അതിനുള്ളിൽ മങ്ങിയ അക്ഷരങ്ങളിൽ കൊത്തിയിരിക്കുന്നു: "സുമതി — ഇരുട്ടിൽ അണഞ്ഞ ജീവൻ, വിളക്ക് തെളിഞ്ഞാൽ ശാന്തി." മൂന്ന് തെളിവുകളും തീപ്പെട്ടിയും കയ്യിലുണ്ട്. കാവിലെ കൽവിളക്ക് കത്തിക്കൂ.',
  },
};

export interface ItemMeta {
  id: InventoryItemId;
  nameMl: string;
  shortMl: string;
  isClue: boolean;
}

export const ITEM_CATALOG: Record<InventoryItemId, ItemMeta> = {
  clue_newspaper: {
    id: 'clue_newspaper',
    nameMl: 'പത്രക്കട്ടിംഗ്',
    shortMl: 'ക്ലൂ 1',
    isClue: true,
  },
  clue_diary: {
    id: 'clue_diary',
    nameMl: 'ഡയറി പേജ്',
    shortMl: 'ക്ലൂ 2',
    isClue: true,
  },
  clue_locket: {
    id: 'clue_locket',
    nameMl: 'ലോക്കറ്റ്',
    shortMl: 'ക്ലൂ 3',
    isClue: true,
  },
  spark_plug: {
    id: 'spark_plug',
    nameMl: 'സ്പാർക്ക് പ്ലഗ്',
    shortMl: 'സ്പാർക്ക്',
    isClue: false,
  },
  petrol_can: {
    id: 'petrol_can',
    nameMl: 'പെട്രോൾ ക്യാൻ',
    shortMl: 'പെട്രോൾ',
    isClue: false,
  },
  matchbox: {
    id: 'matchbox',
    nameMl: 'തീപ്പെട്ടി',
    shortMl: 'തീപ്പെട്ടി',
    isClue: false,
  },
};

export interface EndingNarrative {
  type: EndingType;
  badgeMl: string;
  titleMl: string;
  subtitleMl: string;
  storyMl: string;
}

export const ENDING_NARRATIVES: Record<EndingType, EndingNarrative> = {
  standard: {
    type: 'standard',
    badgeMl: 'എൻഡിംഗ് 1 / 3 · സ്റ്റാൻഡേർഡ് എൻഡിംഗ്',
    titleMl: 'ദി മിഡ്നൈറ്റ് എസ്കേപ്പ്',
    subtitleMl: 'തട്ടുകടയിലെ സുരക്ഷിത വെളിച്ചം',
    storyMl:
      'ചിലങ്കയുടെ ശബ്ദവും തണുത്ത കോടമഞ്ഞും പിന്നിലാക്കി നിങ്ങൾ മെയിൻ റോഡിലെ തട്ടുകടയിലെത്തി. ചായക്കടയിലെ ചൂടുവെളിച്ചത്തിൽ തിരിഞ്ഞുനോക്കുമ്പോൾ, ഇരുണ്ട വളവിനപ്പുറം വെള്ള സാരിയുടെ നിഴൽ മഞ്ഞിലേക്ക് മറയുന്നു. നിങ്ങൾ ജീവനോടെ രക്ഷപ്പെട്ടു... പക്ഷേ സുമതി വളവിന്റെ രഹസ്യം ഇന്നും ഇരുട്ടിൽ തന്നെയാണ്.',
  },
  bike: {
    type: 'bike',
    badgeMl: 'എൻഡിംഗ് 2 / 3 · ആക്ഷൻ എൻഡിംഗ്',
    titleMl: 'ബൈക്ക് എസ്കേപ്പ്',
    subtitleMl: 'കൊടുംവളവ് കീറിമുറിച്ച് അതിവേഗ രക്ഷപ്പെടൽ',
    storyMl:
      'സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോളും നിറച്ച് ബൈക്ക് ഇരമ്പിയുണർന്നു! ഹെഡ്ലൈറ്റിന്റെ വെളിച്ചത്തിൽ മഴനനഞ്ഞ ടാർ റോഡിലൂടെ പാഞ്ഞുപോകുമ്പോൾ സുമതിയുടെ നിഴൽ കോടമഞ്ഞിൽ നിന്ന് പാഞ്ഞടുത്തു—പക്ഷേ ആക്സിലറേറ്റർ മുറുക്കി നിങ്ങൾ കൊടുംവളവ് കടന്ന് മെയിൻ റോഡിലേക്ക് പറന്നുയർന്നു.',
  },
  secret: {
    type: 'secret',
    badgeMl: 'എൻഡിംഗ് 3 / 3 · ട്രൂ / സീക്രട്ട് എൻഡിംഗ്',
    titleMl: 'കാവിലെ രഹസ്യം',
    subtitleMl: 'അണഞ്ഞ കൽവിളക്ക് വീണ്ടും തെളിഞ്ഞു',
    storyMl:
      'മൂന്ന് തെളിവുകളിലൂടെ സുമതിയുടെ വേദന തിരിച്ചറിഞ്ഞ് നിങ്ങൾ പഴയ കാവിലെ കൽവിളക്കിൽ ദീപം തെളിയിച്ചു. സ്വർണ്ണജ്വാല പടർന്ന നിമിഷം കനത്ത കോടമഞ്ഞ് വഴിമാറി, ആകാശത്ത് പുലർച്ചെയുടെ ഇളംവെളിച്ചം പരന്നു. ചിലങ്കയുടെ ശബ്ദം ശാന്തമായ കാറ്റിലലിഞ്ഞു—വർഷങ്ങളായി അലഞ്ഞിരുന്ന ആത്മാവിന് ഒടുവിൽ മോക്ഷം ലഭിച്ചു.',
  },
};

export function canRepairBike(inventory: readonly InventoryItemId[]): boolean {
  return (
    inventory.includes('spark_plug') && inventory.includes('petrol_can')
  );
}

export function canLightStoneLamp(
  inventory: readonly InventoryItemId[]
): boolean {
  return (
    inventory.includes('clue_newspaper') &&
    inventory.includes('clue_diary') &&
    inventory.includes('clue_locket') &&
    inventory.includes('matchbox')
  );
}

export function countClues(inventory: readonly InventoryItemId[]): number {
  let c = 0;
  if (inventory.includes('clue_newspaper')) c++;
  if (inventory.includes('clue_diary')) c++;
  if (inventory.includes('clue_locket')) c++;
  return c;
}

export function isStandardEscapeReached(distanceMeters: number): boolean {
  return distanceMeters >= 942;
}

export function getObjectiveHint(
  playerMeter: number,
  inventory: readonly InventoryItemId[]
): string {
  if (canLightStoneLamp(inventory)) {
    return 'ലക്ഷ്യം: 650m കാവിലെ കൽവിളക്ക് കത്തിക്കൂ (സീക്രട്ട് എൻഡിംഗ്)';
  }
  if (canRepairBike(inventory) && playerMeter < 560) {
    return 'ലക്ഷ്യം: 0m ബൈക്കിലേക്ക് മടങ്ങൂ അല്ലെങ്കിൽ 950m തട്ടുകടയിലേക്ക് ഓടൂ';
  }
  if (playerMeter < 185) {
    return 'അടുത്തത്: 200m പഴയ വെയിറ്റിംഗ് ഷെഡ് (ബാറ്ററി & ക്ലൂ 1)';
  }
  if (playerMeter < 435) {
    return 'അടുത്തത്: 450m വർക്ക്ഷോപ്പ് ഷെഡ് (ബൈക്ക് ഭാഗങ്ങൾ & ക്ലൂ 2)';
  }
  if (playerMeter < 635) {
    return 'അടുത്തത്: 650m പഴയ കാവ് (ആൽമരം & കൽവിളക്ക്)';
  }
  if (playerMeter < 942) {
    return 'അവസാന ലക്ഷ്യം: 950m തട്ടുകടയിലെ വെളിച്ചത്തിലേക്ക് എത്തുക';
  }
  return 'തട്ടുകട · സുരക്ഷിത മേഖല';
}

export interface BatteryUpdate {
  battery: number;
  flashlightOn: boolean;
  flickerMultiplier: number; // 0..1
}

export function updateBatteryAndFlicker(
  currentBattery: number,
  flashlightOn: boolean,
  dt: number,
  elapsedTime: number
): BatteryUpdate {
  let battery = currentBattery;
  let on = flashlightOn;

  if (on) {
    // Generous ~250s charge plus 3 extra battery pickups along the road
    battery = Math.max(0, battery - dt * 0.4);
    if (battery <= 0.01) {
      battery = 0;
      on = false;
    }
  }

  if (!on || battery <= 0) {
    return { battery, flashlightOn: false, flickerMultiplier: 0 };
  }

  let flicker = 1.0;
  if (battery < 30) {
    const severity = (30 - battery) / 30; // 0..1
    const wave =
      Math.sin(elapsedTime * 23.0) *
      Math.sin(elapsedTime * 7.3) *
      Math.cos(elapsedTime * 41.7);
    if (wave > 0.64 - severity * 0.36) {
      flicker = Math.max(0.12, 1 - severity * 0.8);
    } else if (battery < 12 && Math.sin(elapsedTime * 15.1) > 0.45) {
      flicker = 0.28;
    }
  }

  return { battery, flashlightOn: on, flickerMultiplier: flicker };
}

export function updateStamina(
  currentStamina: number,
  wantsSprint: boolean,
  isMoving: boolean,
  isCrouching: boolean,
  dt: number
): { stamina: number; isSprinting: boolean } {
  const canSprint = wantsSprint && isMoving && !isCrouching && currentStamina > 2;
  if (canSprint) {
    const next = Math.max(0, currentStamina - dt * 13.5);
    return { stamina: next, isSprinting: next > 0 };
  }
  const regenRate = isMoving ? 15 : 28;
  return {
    stamina: Math.min(100, currentStamina + dt * regenRate),
    isSprinting: false,
  };
}

export function updateFearMeter(params: {
  fear: number;
  battery: number;
  flashlightOn: boolean;
  isHiding: boolean;
  sumathiWorldDist: number;
  sumathiActive: boolean;
  inSafeLight: boolean;
  dt: number;
}): { fear: number; darknessAttack: boolean } {
  const {
    fear,
    battery,
    flashlightOn,
    isHiding,
    sumathiWorldDist,
    sumathiActive,
    inSafeLight,
    dt,
  } = params;

  let delta = 0;

  if (inSafeLight) {
    delta -= 24 * dt;
  } else if (!flashlightOn && !isHiding) {
    // Pitch darkness drains sanity noticeably only when battery is empty
    const darknessRate = battery <= 0.1 ? 7.5 : 2.2;
    delta += darknessRate * dt;
  } else if (flashlightOn) {
    delta -= 12.0 * dt;
  } else if (isHiding) {
    // Hiding safely calms nerves unless Sumathi is right beside the bush
    delta += sumathiActive && sumathiWorldDist < 8 ? 2.0 * dt : -8.5 * dt;
  }

  if (sumathiActive && sumathiWorldDist < 15) {
    const proximity = 1 - sumathiWorldDist / 15;
    delta += (isHiding ? 2.5 : 9.5) * proximity * dt;
  }

  const nextFear = Math.max(0, Math.min(100, fear + delta));
  return {
    fear: nextFear,
    darknessAttack: nextFear >= 100 && !inSafeLight,
  };
}

export interface SumathiDecisionInput {
  playerMeter: number;
  sumathiWorldDist: number;
  flashlightOn: boolean;
  isHiding: boolean;
  isCrouching: boolean;
  currentMode: SumathiMode;
  modeTimer: number;
  elapsedSeconds: number;
  lampLit: boolean;
}

export interface SumathiDecisionOutput {
  nextMode: SumathiMode;
  moveSpeedWorld: number; // world units per second
  caughtPlayer: boolean;
  dangerLevel: number; // 0..1
}

/**
 * Evaluates Sumathi's horror AI state transitions with fair warning windows & escape options:
 * - Graceful opening (first 10s or before 75m): dormant so spawn is atmospheric & survivable
 * - Warning telegraph: patrolling Sumathi stalks for 2.2s before escalating into full chase
 * - Light Trap: flashlight ON within 15–17.5 world units triggers stalk -> chase
 * - Stealth & Sprint Evasion: hiding in darkness (> 6u), crouching dark (> 12u), or outrunning (> 26u) breaks chase
 * - Final 200m (750m..942m): thrilling 'final_chase' at 5.4 u/s (player sprints at 8.4 u/s)
 */
export function evaluateSumathiBehavior(
  input: SumathiDecisionInput
): SumathiDecisionOutput {
  const {
    playerMeter,
    sumathiWorldDist,
    flashlightOn,
    isHiding,
    isCrouching,
    currentMode,
    modeTimer,
    elapsedSeconds,
    lampLit,
  } = input;

  if (lampLit) {
    return {
      nextMode: 'banished',
      moveSpeedWorld: 0,
      caughtPlayer: false,
      dangerLevel: 0,
    };
  }

  // Opening safety window so the player gets oriented at the broken motorcycle
  if (elapsedSeconds < 10.0 && playerMeter < 75) {
    return {
      nextMode: 'dormant',
      moveSpeedWorld: 0,
      caughtPlayer: false,
      dangerLevel: 0,
    };
  }

  // Final 200m climactic chase toward Thattukada (player sprints at 8.4 u/s, walks at 5.2 u/s)
  if (playerMeter >= 750 && playerMeter < 942) {
    const caught = sumathiWorldDist < 1.65 && !isHiding;
    const danger = Math.max(
      0.42,
      Math.min(1, 1 - sumathiWorldDist / 32)
    );
    return {
      nextMode: 'final_chase',
      moveSpeedWorld: 5.4,
      caughtPlayer: caught,
      dangerLevel: danger,
    };
  }

  let nextMode: SumathiMode = currentMode;

  if (currentMode === 'dormant') {
    if (playerMeter >= 95 || elapsedSeconds > 28) {
      nextMode = 'patrol';
    }
  } else if (currentMode === 'retreat') {
    if (modeTimer > 10.0 || sumathiWorldDist > 42) {
      nextMode = 'patrol';
    }
  } else if (currentMode === 'chase') {
    // Fair escape options: hide in darkness, crouch quietly with light off, or sprint out of range
    if (isHiding && !flashlightOn && sumathiWorldDist > 6.0) {
      nextMode = 'retreat';
    } else if (!flashlightOn && isCrouching && sumathiWorldDist > 12.0 && modeTimer > 2.0) {
      nextMode = 'retreat';
    } else if (sumathiWorldDist > 26) {
      nextMode = 'retreat';
    }
  } else {
    // 'patrol' or 'stalk'
    const lightTrapRange = playerMeter >= 550 ? 17.5 : 15.0;
    const unhiddenNoiseRange = isCrouching ? 4.0 : 6.8;

    if (!isHiding && flashlightOn && sumathiWorldDist < lightTrapRange) {
      // Give a fair 2.2s stalk warning window before sprinting full chase
      if (currentMode === 'stalk' && modeTimer >= 2.2) {
        nextMode = 'chase';
      } else {
        nextMode = 'stalk';
      }
    } else if (!isHiding && sumathiWorldDist < unhiddenNoiseRange) {
      nextMode = 'chase';
    } else if (isHiding && !flashlightOn && sumathiWorldDist < 18 && modeTimer > 2.8) {
      nextMode = 'retreat';
    } else if (sumathiWorldDist < 28) {
      nextMode = 'stalk';
    } else {
      nextMode = 'patrol';
    }
  }

  const speedMap: Record<SumathiMode, number> = {
    dormant: 0,
    patrol: 1.8,
    stalk: 2.35,
    chase: 4.95,
    retreat: 4.6,
    final_chase: 5.4,
    banished: 0,
  };

  const caughtPlayer =
    (nextMode === 'chase' || nextMode === 'final_chase') &&
    sumathiWorldDist < 1.65 &&
    !isHiding;

  let dangerLevel = 0;
  if (nextMode === 'chase' || nextMode === 'final_chase') {
    dangerLevel = Math.max(0.38, Math.min(1, 1 - sumathiWorldDist / 26));
  } else if (nextMode === 'stalk' || nextMode === 'patrol') {
    dangerLevel = Math.max(0, Math.min(0.62, 1 - sumathiWorldDist / 24));
  }

  return {
    nextMode,
    moveSpeedWorld: speedMap[nextMode],
    caughtPlayer,
    dangerLevel,
  };
}

/**
 * Evaluates the Illusion Trap ("വ്യാജ സഹായം") placed between 500m and 800m.
 */
export function evaluateIllusionTrap(params: {
  playerMeter: number;
  distanceToIllusionWorld: number;
  alreadyTriggered: boolean;
  isHiding: boolean;
}): {
  shouldAppear: boolean;
  triggeredNow: boolean;
  isWarningDistortion: boolean;
} {
  const { playerMeter, distanceToIllusionWorld, alreadyTriggered, isHiding } =
    params;

  if (alreadyTriggered) {
    return {
      shouldAppear: false,
      triggeredNow: false,
      isWarningDistortion: false,
    };
  }

  const inZone = playerMeter >= 500 && playerMeter <= 800;
  if (!inZone) {
    return {
      shouldAppear: false,
      triggeredNow: false,
      isWarningDistortion: false,
    };
  }

  const isWarningDistortion = distanceToIllusionWorld < 12;
  const triggeredNow = distanceToIllusionWorld < 4.2 && !isHiding;

  return {
    shouldAppear: true,
    triggeredNow,
    isWarningDistortion,
  };
}

export interface VirtualStickOutput {
  forward: number; // -1..1
  strafe: number; // -1..1
  knobX: number; // -maxRadius..maxRadius
  knobY: number; // -maxRadius..maxRadius
  autoSprint: boolean;
}

/**
 * Pure virtual thumbstick calculation with circular clamping, deadzone, and
 * full-push forward auto-sprint detection for mobile touch playability.
 */
export function computeVirtualJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.14
): VirtualStickOutput {
  if (maxRadius <= 0) {
    return { forward: 0, strafe: 0, knobX: 0, knobY: 0, autoSprint: false };
  }
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, maxRadius);
  const angle = dist > 0.0001 ? Math.atan2(dy, dx) : 0;
  const knobX = Math.cos(angle) * clampedDist;
  const knobY = Math.sin(angle) * clampedDist;

  const norm = clampedDist / maxRadius;
  if (norm < deadzone) {
    return { forward: 0, strafe: 0, knobX, knobY, autoSprint: false };
  }

  const rescaled = (norm - deadzone) / (1 - deadzone);
  const strafe = Math.cos(angle) * rescaled;
  // Screen Y increases downward, so dragging UP (dy < 0) means forward > 0
  const forward = -Math.sin(angle) * rescaled;
  const autoSprint = forward > 0.86;

  return {
    forward: Math.max(-1, Math.min(1, forward)),
    strafe: Math.max(-1, Math.min(1, strafe)),
    knobX,
    knobY,
    autoSprint,
  };
}
