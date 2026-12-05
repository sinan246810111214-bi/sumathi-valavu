import type {
  ClueLore,
  EndingType,
  InventoryItemId,
  JournalEntry,
  JournalEntryId,
  LandmarkJournalId,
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

export type ItemCategory = 'note' | 'key' | 'tool';

export interface ItemMeta {
  id: InventoryItemId;
  nameMl: string;
  shortMl: string;
  category: ItemCategory;
  descriptionMl: string;
  locationHintMl: string;
  isClue: boolean;
}

export const ITEM_CATALOG: Record<InventoryItemId, ItemMeta> = {
  clue_newspaper: {
    id: 'clue_newspaper',
    nameMl: 'പത്രക്കട്ടിംഗ് (1953)',
    shortMl: 'ക്ലൂ 1',
    category: 'note',
    descriptionMl: 'മൈലമൂട് കൊടുംവളവിലെ ദുരന്തത്തെക്കുറിച്ചുള്ള പഴയ പത്രവാർത്ത.',
    locationHintMl: '200m പഴയ വെയിറ്റിംഗ് ഷെഡ്',
    isClue: true,
  },
  clue_diary: {
    id: 'clue_diary',
    nameMl: 'ടാപ്പറുടെ ഡയറി പേജ്',
    shortMl: 'ക്ലൂ 2',
    category: 'note',
    descriptionMl: 'സുമതിയെ അതിജീവിക്കാനും കൽവിളക്ക് തെളിയിക്കാനുമുള്ള മുന്നറിയിപ്പ് കുറിപ്പ്.',
    locationHintMl: '450m വർക്ക്ഷോപ്പ് ഷെഡ്',
    isClue: true,
  },
  clue_locket: {
    id: 'clue_locket',
    nameMl: 'സുമതിയുടെ ലോക്കറ്റ്',
    shortMl: 'ക്ലൂ 3',
    category: 'note',
    descriptionMl: 'ആൽമരച്ചുവട്ടിൽ മറഞ്ഞിരുന്ന സുമതിയുടെ സ്വർണ്ണ ലോക്കറ്റും സന്ദേശവും.',
    locationHintMl: '650m പഴയ കാവ്',
    isClue: true,
  },
  workshop_key: {
    id: 'workshop_key',
    nameMl: 'പഴയ പിച്ചള താക്കോൽ',
    shortMl: 'താക്കോൽ',
    category: 'key',
    descriptionMl: 'തുരുമ്പിച്ച പഴയ വർക്ക്ഷോപ്പ് ഷെഡിന്റെ താക്കോൽ — ഷെഡിലെ സാധനങ്ങൾ ശേഖരിക്കാൻ സഹായിക്കും.',
    locationHintMl: '200m വെയിറ്റിംഗ് ഷെഡ് ബെഞ്ച്',
    isClue: false,
  },
  spark_plug: {
    id: 'spark_plug',
    nameMl: 'സ്പാർക്ക് പ്ലഗ്',
    shortMl: 'സ്പാർക്ക്',
    category: 'tool',
    descriptionMl: '0m-ൽ കേടായ ബൈക്ക് വീണ്ടും സ്റ്റാർട്ടാക്കാൻ ആവശ്യമായ സ്പാർക്ക് പ്ലഗ്.',
    locationHintMl: '450m വർക്ക്ഷോപ്പ് ഷെഡ്',
    isClue: false,
  },
  petrol_can: {
    id: 'petrol_can',
    nameMl: 'പെട്രോൾ ക്യാൻ',
    shortMl: 'പെട്രോൾ',
    category: 'tool',
    descriptionMl: 'ബൈക്ക് ഓടിച്ച് കൊടുംവളവ് കടക്കാൻ ആവശ്യമായ ഇന്ധനം.',
    locationHintMl: '450m വർക്ക്ഷോപ്പ് ഷെഡ്',
    isClue: false,
  },
  matchbox: {
    id: 'matchbox',
    nameMl: 'തീപ്പെട്ടി',
    shortMl: 'തീപ്പെട്ടി',
    category: 'tool',
    descriptionMl: '650m കാവിലെ അണഞ്ഞ കൽവിളക്ക് തെളിയിക്കാനുള്ള തീപ്പെട്ടി.',
    locationHintMl: '650m പഴയ കാവ്',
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
    subtitleMl: 'സുമതിയെയും വവ്വാലുകളെയും വെട്ടിച്ച് അതിവേഗ രക്ഷപ്പെടൽ',
    storyMl:
      'സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോളും നിറച്ച് ബൈക്ക് ഇരമ്പിയുണർന്നു! കൊടുംവളവിലെ ഇരുട്ടിൽ മൂന്നിടത്ത് ചാടിവീണ സുമതിയെയും തലയ്ക്കുമുകളിലൂടെ പാഞ്ഞുവന്ന വവ്വാലുകളെയും കൃത്യമായി വെട്ടിച്ച്, ആക്സിലറേറ്റർ മുറുക്കി നിങ്ങൾ മെയിൻ റോഡിലെ തട്ടുകടയിലേക്ക് സുരക്ഷിതമായി പാഞ്ഞെത്തി!',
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

export const JOURNAL_CATALOG: Record<JournalEntryId, JournalEntry> = {
  landmark_start: {
    id: 'landmark_start',
    kind: 'landmark',
    meterLabel: '0m',
    title: 'കേടായ ബൈക്ക് — കൊടുംവളവിന്റെ തുടക്കം',
    subtitle: 'യാത്രാക്കുറിപ്പ് · അർദ്ധരാത്രി 12:00',
    dateLabel: '0m · സ്റ്റാർട്ട് പോയിന്റ്',
    body: 'മൈലമൂട് കാട്ടുപാതയിൽ വച്ച് എന്റെ ബൈക്ക് പെട്ടെന്ന് ഓഫായി. മൊബൈലിൽ റേഞ്ച് ഒട്ടും ഇല്ല. മുന്നിൽ 950 മീറ്റർ അകലെ മെയിൻ റോഡിലെ തട്ടുകടയിലെത്തുക, അല്ലെങ്കിൽ 450m വർക്ക്ഷോപ്പിൽ നിന്ന് സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോളും കൊണ്ടുവന്ന് ബൈക്ക് നന്നാക്കുക—അതാണ് ഇപ്പോൾ മുന്നിലുള്ള വഴി.',
  },
  landmark_waiting_shed: {
    id: 'landmark_waiting_shed',
    kind: 'landmark',
    meterLabel: '200m',
    title: 'പഴയ ബസ് വെയിറ്റിംഗ് ഷെഡ്',
    subtitle: 'സ്ഥല നിരീക്ഷണം · 200m',
    dateLabel: '200m · വെയിറ്റിംഗ് ഷെഡ്',
    body: 'പായൽ പിടിച്ച പഴയ കോൺക്രീറ്റ് വെയിറ്റിംഗ് ഷെഡ്. മിന്നിക്കത്തുന്ന ട്യൂബ് ലൈറ്റിന് താഴെ തണുത്ത ബെഞ്ചിൽ പഴയ പത്രക്കട്ടിംഗും തുരുമ്പിച്ച പിച്ചള താക്കോലും എക്സ്ട്രാ ബാറ്ററിയും കണ്ടു. അപകടം അടുക്കുമ്പോൾ ഈ ഷെഡിന്റെ ഇരുണ്ട മൂലയിൽ ടോർച്ച് കെടുത്തി ഒളിച്ചിരിക്കാനാകും.',
  },
  landmark_workshop: {
    id: 'landmark_workshop',
    kind: 'landmark',
    meterLabel: '450m',
    title: 'റബ്ബർ എസ്റ്റേറ്റ് & വർക്ക്ഷോപ്പ് ഷെഡ്',
    subtitle: 'സ്ഥല നിരീക്ഷണം · 450m',
    dateLabel: '450m · വർക്ക്ഷോപ്പ്',
    body: 'തിങ്ങിനിറഞ്ഞ റബ്ബർ മരങ്ങൾക്കിടയിലെ ഉപേക്ഷിക്കപ്പെട്ട വർക്ക്ഷോപ്പ്. ഇവിടെ നിന്നാണ് ബൈക്ക് നന്നാക്കാനുള്ള സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോൾ ക്യാനും റബ്ബർ ടാപ്പറുടെ ഡയറി പേജും കണ്ടെത്താനാവുക. മുന്നോട്ട് പോകുംതോറും കോടമഞ്ഞും ചിലങ്കയുടെ ശബ്ദവും കടുക്കുന്നു.',
  },
  landmark_kavu: {
    id: 'landmark_kavu',
    kind: 'landmark',
    meterLabel: '650m',
    title: 'പഴയ കാവും അണഞ്ഞ കൽവിളക്കും',
    subtitle: 'സ്ഥല നിരീക്ഷണം · 650m കൊടുംവളവ്',
    dateLabel: '650m · പഴയ കാവ്',
    body: 'സുമതി വളവിലെ ഏറ്റവും ഭീകരമായ വളവ്. പടുകൂറ്റൻ ആൽമരത്തിന്റെ വേരുകൾക്കിടയിൽ പഴയ കാവും വർഷങ്ങളായി അണഞ്ഞുകിടക്കുന്ന കൽവിളക്കും കാണാം. മൂന്ന് തെളിവുകളും തീപ്പെട്ടിയും ശേഖരിച്ച് ഈ കൽവിളക്ക് തെളിയിച്ചാൽ ഒരുപക്ഷേ ഈ ശാപം അവസാനിച്ചേക്കാം.',
  },
  landmark_final_bend: {
    id: 'landmark_final_bend',
    kind: 'landmark',
    meterLabel: '800m',
    title: 'അവസാന കൊടുംവളവ്',
    subtitle: 'അപകട മുന്നറിയിപ്പ് · 800m',
    dateLabel: '800m · അവസാന വളവ്',
    body: 'തട്ടുകടയിലേക്ക് ഇനി 150 മീറ്റർ മാത്രം! പക്ഷേ അവൾ എന്നെ വിടാൻ തയ്യാറല്ല—ചിലങ്കയുടെ ശബ്ദം തൊട്ടുപിന്നിൽ മുഴങ്ങുന്നു. പിന്തിരിഞ്ഞു നോക്കാതെ മുന്നിലെ ചൂടുവെളിച്ചത്തിലേക്ക് ഓടുക മാത്രമാണ് രക്ഷ.',
  },
  landmark_thattukada: {
    id: 'landmark_thattukada',
    kind: 'landmark',
    meterLabel: '950m',
    title: 'മെയിൻ റോഡ് തട്ടുകട',
    subtitle: 'സുരക്ഷിത മേഖല · 950m',
    dateLabel: '950m · തട്ടുകട',
    body: 'ചായക്കടയിലെ മഞ്ഞ വെളിച്ചവും ആളുകളുടെ ശബ്ദവും. കൊടുംവളവിലെ ഇരുട്ടും കോടമഞ്ഞും പിന്നിലാക്കി ഒടുവിൽ മെയിൻ റോഡിൽ സുരക്ഷിതമായി എത്തിച്ചേർന്നു.',
  },
  clue_newspaper: {
    id: 'clue_newspaper',
    kind: 'note',
    meterLabel: '200m',
    title: CLUE_LORE.clue_newspaper.title,
    subtitle: CLUE_LORE.clue_newspaper.subtitle,
    dateLabel: CLUE_LORE.clue_newspaper.dateLabel,
    body: CLUE_LORE.clue_newspaper.body,
  },
  clue_diary: {
    id: 'clue_diary',
    kind: 'note',
    meterLabel: '450m',
    title: CLUE_LORE.clue_diary.title,
    subtitle: CLUE_LORE.clue_diary.subtitle,
    dateLabel: CLUE_LORE.clue_diary.dateLabel,
    body: CLUE_LORE.clue_diary.body,
  },
  clue_locket: {
    id: 'clue_locket',
    kind: 'note',
    meterLabel: '650m',
    title: CLUE_LORE.clue_locket.title,
    subtitle: CLUE_LORE.clue_locket.subtitle,
    dateLabel: CLUE_LORE.clue_locket.dateLabel,
    body: CLUE_LORE.clue_locket.body,
  },
};

interface LandmarkJournalTriggerZone {
  id: LandmarkJournalId;
  minMeter: number;
  maxMeter: number;
}

const LANDMARK_JOURNAL_ZONES: readonly LandmarkJournalTriggerZone[] = [
  { id: 'landmark_start', minMeter: 0, maxMeter: 35 },
  { id: 'landmark_waiting_shed', minMeter: 182, maxMeter: 220 },
  { id: 'landmark_workshop', minMeter: 430, maxMeter: 472 },
  { id: 'landmark_kavu', minMeter: 630, maxMeter: 672 },
  { id: 'landmark_final_bend', minMeter: 785, maxMeter: 845 },
  { id: 'landmark_thattukada', minMeter: 932, maxMeter: 960 },
];

/**
 * Evaluates which landmark journal entries should unlock based on the player's
 * current distance along the 950m Sumathi Valavu road.
 */
export function evaluateLandmarkJournalTriggers(
  playerMeter: number,
  unlockedEntries: readonly JournalEntryId[]
): LandmarkJournalId[] {
  if (!Number.isFinite(playerMeter)) return [];
  const newlyUnlocked: LandmarkJournalId[] = [];
  for (const zone of LANDMARK_JOURNAL_ZONES) {
    if (
      playerMeter >= zone.minMeter &&
      playerMeter <= zone.maxMeter &&
      !unlockedEntries.includes(zone.id)
    ) {
      newlyUnlocked.push(zone.id);
    }
  }
  return newlyUnlocked;
}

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
    // Meaningful ~180s charge balanced by 4 spare battery pickups along the road
    battery = Math.max(0, battery - dt * 0.55);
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

export interface SpareBatteryResult {
  battery: number;
  spareBatteries: number;
  rechargedImmediately: boolean;
  rechargedAmount: number;
}

/**
 * Handles picking up a spare battery in the 3D world:
 * - Immediately recharges the flashlight if battery is below `autoUseThreshold` (default 55%).
 * - Otherwise stores the spare battery in inventory for manual recharge via [B] or Inventory [I].
 */
export function collectSpareBattery(
  currentBattery: number,
  spareBatteries: number,
  autoUseThreshold = 55,
  rechargeAmount = 65
): SpareBatteryResult {
  const clamped = Math.max(0, Math.min(100, currentBattery));
  const spares = Math.max(0, Math.floor(spareBatteries));
  if (clamped < autoUseThreshold) {
    const nextBattery = Math.min(100, clamped + rechargeAmount);
    return {
      battery: nextBattery,
      spareBatteries: spares,
      rechargedImmediately: true,
      rechargedAmount: Math.round(nextBattery - clamped),
    };
  }
  return {
    battery: clamped,
    spareBatteries: spares + 1,
    rechargedImmediately: false,
    rechargedAmount: 0,
  };
}

/**
 * Consumes one stored spare battery to recharge the player's flashlight.
 */
export function useSpareBatteryCharge(
  currentBattery: number,
  spareBatteries: number,
  rechargeAmount = 65
): { battery: number; spareBatteries: number; used: boolean; gained: number } {
  const clamped = Math.max(0, Math.min(100, currentBattery));
  const spares = Math.max(0, Math.floor(spareBatteries));
  if (spares <= 0 || clamped >= 99) {
    return { battery: clamped, spareBatteries: spares, used: false, gained: 0 };
  }
  const nextBattery = Math.min(100, clamped + rechargeAmount);
  return {
    battery: nextBattery,
    spareBatteries: spares - 1,
    used: true,
    gained: Math.round(nextBattery - clamped),
  };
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
 * Computes Sumathi's accelerating pursuit speed during active chases.
 * - Regular 'chase': starts slightly below player full sprint (6.95 u/s) so the player
 *   has a brief high-tension window to cut their flashlight and duck into cover, then
 *   accelerates relentlessly over 13 seconds so pure running NEVER saves the player
 *   (catches a continuously sprinting player in ~12-13s).
 * - 'final_chase' (750m..942m): terrifying sprint pressure toward Thattukada (7.35..8.5 u/s),
 *   fast enough to catch any hesitating/walking player while keeping a clean sprint winnable.
 */
export function computeSumathiChaseSpeed(
  mode: 'chase' | 'final_chase',
  modeTimer: number,
  sumathiWorldDist: number
): number {
  const t = Math.max(0, Number.isFinite(modeTimer) ? modeTimer : 0);
  const dist = Math.max(0, Number.isFinite(sumathiWorldDist) ? sumathiWorldDist : 0);

  if (mode === 'final_chase') {
    const finalRamp = Math.min(1, t / 14.0);
    return 7.35 + finalRamp * 1.15;
  }

  // Regular chase: relentless 13-second catch curve
  const ramp = Math.min(1, t / 13.0);
  const baseSpeed = 6.95 + ramp * 3.35; // 6.95 u/s -> 10.30 u/s over 13s
  const gapPressure = dist > 11.0 ? Math.min(1.45, (dist - 11.0) * 0.15) : 0;
  const endgameSurge = t > 10.5 ? Math.min(2.2, (t - 10.5) * 0.85) : 0;
  return baseSpeed + gapPressure + endgameSurge;
}

/**
 * Evaluates Sumathi's horror AI state transitions with fair warning windows & stealth escape:
 * - Graceful opening (first 10s or before 75m): dormant so spawn is atmospheric & survivable
 * - Warning telegraph: patrolling Sumathi stalks for 2.2s before escalating into full chase
 * - Light Trap: flashlight ON within 15–17.5 world units triggers stalk -> chase
 * - Relentless 13s Pursuit: pure running no longer breaks chase — she accelerates and catches
 *   a fleeing runner within ~13 seconds unless the player cuts the light and hides/crouches
 * - Stealth Evasion: hiding in darkness (> 5u) or crouching in darkness (> 11u) breaks chase
 * - Final 200m (750m..942m): high-pressure 'final_chase' toward Thattukada's safe light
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
      moveSpeedWorld: computeSumathiChaseSpeed('final_chase', modeTimer, sumathiWorldDist),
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
    // Only true stealth (hiding or crouching in darkness) breaks chase — pure running cannot outrun her!
    if (isHiding && !flashlightOn && sumathiWorldDist > 5.0) {
      nextMode = 'retreat';
    } else if (!flashlightOn && isCrouching && sumathiWorldDist > 11.0 && modeTimer > 1.8) {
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

  const chaseTimerForSpeed = currentMode === nextMode ? modeTimer : 0;
  const speedMap: Record<SumathiMode, number> = {
    dormant: 0,
    patrol: 1.8,
    stalk: 2.35,
    chase: computeSumathiChaseSpeed('chase', chaseTimerForSpeed, sumathiWorldDist),
    retreat: 4.6,
    final_chase: computeSumathiChaseSpeed('final_chase', chaseTimerForSpeed, sumathiWorldDist),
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

export interface CameraBobSwayInput {
  phase: number; // Stride-synced gait phase (PI radians per footstep)
  moveBlend: number; // 0..1 smoothed movement intensity
  sprintBlend: number; // 0..1 smoothed sprint blend
  crouchBlend: number; // 0..1 smoothed crouch blend
  strafeInput: number; // -1..1 smoothed lateral strafe input
  elapsed: number; // Total elapsed seconds for organic idle breathing
  fear: number; // 0..100 player fear (accelerates subtle idle breathing)
}

export interface CameraBobSwayOutput {
  offsetRight: number; // Camera-local horizontal sway
  offsetUp: number; // Camera-local vertical bob + breathing
  rollRad: number; // Subtle rhythmic gait roll + strafe tilt
  pitchRad: number; // Subtle vertical stride pitch nod
  torchOffsetX: number; // Complementary handheld torch lateral swing
  torchOffsetY: number; // Complementary handheld torch vertical pump
  torchRoll: number; // Complementary handheld torch roll sway
}

/**
 * Pure organic first-person camera bob & sway calculation.
 * Oscillates subtly during normal walking, dampens while crouching or idle,
 * and intensifies cleanly in vertical bounce, lateral sway, roll, and torch swing when sprinting.
 */
export function computeCameraBobAndSway(
  input: CameraBobSwayInput
): CameraBobSwayOutput {
  const move = Math.max(0, Math.min(1, Number.isFinite(input.moveBlend) ? input.moveBlend : 0));
  const sprint = Math.max(0, Math.min(1, Number.isFinite(input.sprintBlend) ? input.sprintBlend : 0));
  const crouch = Math.max(0, Math.min(1, Number.isFinite(input.crouchBlend) ? input.crouchBlend : 0));
  const strafe = Math.max(-1, Math.min(1, Number.isFinite(input.strafeInput) ? input.strafeInput : 0));
  const fearRatio = Math.max(0, Math.min(1, (Number.isFinite(input.fear) ? input.fear : 0) / 100));

  // Blend posture amplitudes smoothly: crouch -> walk -> sprint
  const baseAmpY = 0.044 * (1 - crouch) + 0.022 * crouch;
  const baseAmpX = 0.032 * (1 - crouch) + 0.016 * crouch;
  const baseRoll = 0.011 * (1 - crouch) + 0.005 * crouch;
  const basePitch = 0.005 * (1 - crouch) + 0.0025 * crouch;

  const ampY = (baseAmpY + (0.095 - baseAmpY) * sprint) * move;
  const ampX = (baseAmpX + (0.072 - baseAmpX) * sprint) * move;
  const ampRoll = (baseRoll + (0.028 - baseRoll) * sprint) * move;
  const ampPitch = (basePitch + (0.014 - basePitch) * sprint) * move;

  // Classic organic figure-8 human gait: lateral sway at 1x stride, vertical lift/dip at 2x stride
  const strideSin = Math.sin(input.phase);
  const strideCos = Math.cos(input.phase);
  const doubleSin = Math.sin(input.phase * 2);
  const doubleCos = Math.cos(input.phase * 2);

  // Subtle organic breathing oscillation (accelerates mildly with high fear)
  const breathRate = 1.75 + fearRatio * 1.9;
  const breathAmp = 0.011 + fearRatio * 0.008;
  const breathUp = Math.sin(input.elapsed * breathRate) * breathAmp;
  const breathSway = Math.cos(input.elapsed * breathRate * 0.5) * 0.004;

  const offsetRight = strideSin * ampX + breathSway * (1 - move * 0.5);
  const offsetUp = doubleSin * ampY + breathUp;
  const rollRad = (-strideSin * ampRoll - strafe * (0.016 + sprint * 0.012) * move) || 0;
  const pitchRad = doubleCos * ampPitch || 0;

  // Complementary handheld torch arm swing (subtle during walk, pronounced pump during sprint)
  const torchScale = (0.018 + sprint * 0.032) * move;
  const torchOffsetX = -strideCos * torchScale * 1.15;
  const torchOffsetY = Math.abs(strideSin) * torchScale * 0.9 - torchScale * 0.45 + breathUp * 0.45;
  const torchRoll = strideSin * (0.03 + sprint * 0.055) * move;

  return {
    offsetRight,
    offsetUp,
    rollRad,
    pitchRad,
    torchOffsetX,
    torchOffsetY,
    torchRoll,
  };
}

export interface CharacterGroundingInput {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  targetHeightMeters?: number;
}

export interface CharacterGroundingTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

/**
 * Computes uniform scale and pivot translation so any loaded 3D character mesh
 * (whether authored in cm or m, with arbitrary origin) stands at realistic human
 * height with its feet firmly resting on y = 0 and centered horizontally on X/Z.
 */
export function computeCharacterGroundingTransform(
  input: CharacterGroundingInput
): CharacterGroundingTransform {
  const targetHeight = Math.max(
    0.5,
    Number.isFinite(input.targetHeightMeters) ? input.targetHeightMeters! : 1.68
  );
  const rawHeight = input.maxY - input.minY;
  if (!Number.isFinite(rawHeight) || rawHeight <= 0.0001) {
    return {
      scale: 0.01,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    };
  }

  const scale = targetHeight / rawHeight;
  const centerX = (input.minX + input.maxX) * 0.5;
  const centerZ = (input.minZ + input.maxZ) * 0.5;

  return {
    scale,
    offsetX: -centerX * scale || 0,
    offsetY: -input.minY * scale || 0,
    offsetZ: -centerZ * scale || 0,
  };
}

export interface VehicleGroundingInput {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  targetLengthMeters?: number;
}

export interface VehicleGroundingTransform {
  scale: number;
  baseYawOffset: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  scaledLength: number;
  scaledHeight: number;
  headlightY: number;
  headlightZ: number;
}

/**
 * Computes uniform scale, axis alignment yaw, and tire-grounding offset so a loaded
 * 3D motorcycle GLB matches realistic dimensions, sits with both tires firmly on y = 0,
 * and aligns its lengthwise axis along local +Z.
 */
export function computeVehicleGroundingTransform(
  input: VehicleGroundingInput
): VehicleGroundingTransform {
  const targetLength = Math.max(
    1.0,
    Number.isFinite(input.targetLengthMeters) ? input.targetLengthMeters! : 2.15
  );
  const sizeX = input.maxX - input.minX;
  const sizeY = input.maxY - input.minY;
  const sizeZ = input.maxZ - input.minZ;
  const rawLength = Math.max(sizeX, sizeZ);

  if (!Number.isFinite(rawLength) || rawLength <= 0.0001) {
    return {
      scale: 1,
      baseYawOffset: 0,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      scaledLength: targetLength,
      scaledHeight: 1.15,
      headlightY: 0.96,
      headlightZ: targetLength * 0.42,
    };
  }

  const scale = targetLength / rawLength;
  const alignedAlongX = sizeX > sizeZ;
  const baseYawOffset = alignedAlongX ? Math.PI / 2 : 0;
  const centerX = (input.minX + input.maxX) * 0.5;
  const centerZ = (input.minZ + input.maxZ) * 0.5;
  const scaledHeight = Math.max(0.6, sizeY * scale);

  return {
    scale,
    baseYawOffset,
    offsetX: -centerX * scale || 0,
    offsetY: -input.minY * scale || 0,
    offsetZ: -centerZ * scale || 0,
    scaledLength: rawLength * scale,
    scaledHeight,
    headlightY: Math.min(1.12, Math.max(0.76, scaledHeight * 0.78)),
    headlightZ: rawLength * scale * 0.42,
  };
}

export const BIKE_MAX_STABILITY = 2;
export const BIKE_ROAD_MAX_LATERAL = 3.05;

export interface BikeAmbushWave {
  id: number;
  meter: number;
  baseLateral: number;
  swayAmp: number;
  swaySpeed: number;
}

/**
 * Three iconic Sumathi scare ambush places along the 950m dark foggy escape ride:
 * 1) Near the 200m Waiting Shed curve
 * 2) Past the 450m Rubber Estate Workshop bend
 * 3) Past the 650m Kavu hairpin bend toward the final stretch
 */
export const BIKE_AMBUSH_WAVES: readonly BikeAmbushWave[] = [
  { id: 0, meter: 215, baseLateral: -1.45, swayAmp: 0.45, swaySpeed: 1.1 },
  { id: 1, meter: 515, baseLateral: 1.45, swayAmp: 0.48, swaySpeed: 1.25 },
  { id: 2, meter: 765, baseLateral: -0.55, swayAmp: 0.58, swaySpeed: 1.35 },
];

export interface BikeBatWave {
  id: number;
  meter: number;
  targetLateral: number;
  entrySide: -1 | 1;
}

/**
 * Four swooping night bat ("വവ്വാൽ പക്ഷി") ambushes staggered cleanly between
 * Sumathi's 3 scare locations. Hitting a swooping bat flips/crashes the bike!
 */
export const BIKE_BAT_WAVES: readonly BikeBatWave[] = [
  { id: 0, meter: 125, targetLateral: 1.25, entrySide: 1 },
  { id: 1, meter: 370, targetLateral: -1.35, entrySide: -1 },
  { id: 2, meter: 635, targetLateral: 1.2, entrySide: 1 },
  { id: 3, meter: 865, targetLateral: -1.2, entrySide: -1 },
];

export interface BikePhysicsInput {
  dt: number;
  meter: number;
  lateral: number;
  lateralVel: number;
  speed: number;
  leanAngle: number;
  steerInput: number; // -1 left .. +1 right
  throttleInput: number; // -1 brake .. 0 coast .. +1 throttle
  boostActive: boolean;
  roadCurveCross: number;
  stumbleTimer: number;
}

export interface BikePhysicsOutput {
  meter: number;
  lateral: number;
  lateralVel: number;
  speed: number;
  leanAngle: number;
  steerYaw: number;
  speedKmh: number;
}

/**
 * Pure manual road-following motorcycle physics for steering & dodging Sumathi and bats.
 * Responds directly to player throttle (W/Up), boost (Shift/Space), brake (S/Down), and
 * responsive left/right swerving (A/D or ArrowLeft/ArrowRight), with a gentle forward roll
 * while coasting so players can focus on swerving smoothly.
 */
export function stepBikeEscapePhysics(
  input: BikePhysicsInput
): BikePhysicsOutput {
  const dt = Math.max(0.001, Math.min(0.05, Number.isFinite(input.dt) ? input.dt : 0.016));
  const steer = Math.max(-1, Math.min(1, Number.isFinite(input.steerInput) ? input.steerInput : 0));
  const throttle = Math.max(-1, Math.min(1, Number.isFinite(input.throttleInput) ? input.throttleInput : 0));

  let targetSpeed: number;
  if (input.stumbleTimer > 0) {
    targetSpeed = 12.0;
  } else if (throttle < -0.1) {
    targetSpeed = 7.5;
  } else if (input.boostActive) {
    targetSpeed = 38.5;
  } else if (throttle > 0.1) {
    targetSpeed = 29.5;
  } else {
    // Gentle forward idle coast so steering/dodging feels fluid even between throttle presses
    targetSpeed = 14.5;
  }

  const speedAccel = targetSpeed > input.speed ? 2.6 : 4.4;
  const speed = input.speed + (targetSpeed - input.speed) * (1 - Math.exp(-speedAccel * dt));
  const meter = input.meter + speed * dt;

  // Responsive lateral swerve with smooth damping and safe road clamping
  const targetLatVel = steer * 7.4;
  const lateralVel =
    input.lateralVel + (targetLatVel - input.lateralVel) * (1 - Math.exp(-11.0 * dt));

  let lateral = input.lateral + lateralVel * dt;
  let clampedLatVel = lateralVel;
  if (lateral > BIKE_ROAD_MAX_LATERAL) {
    lateral = BIKE_ROAD_MAX_LATERAL;
    clampedLatVel = Math.min(0, clampedLatVel);
  } else if (lateral < -BIKE_ROAD_MAX_LATERAL) {
    lateral = -BIKE_ROAD_MAX_LATERAL;
    clampedLatVel = Math.max(0, clampedLatVel);
  }

  // Smooth motorcycle bank/lean combining manual steering and road bend curvature
  const targetLean = Math.max(
    -0.44,
    Math.min(0.44, -steer * 0.34 - input.roadCurveCross * 3.8)
  );
  const leanAngle =
    input.leanAngle + (targetLean - input.leanAngle) * (1 - Math.exp(-7.8 * dt));

  // Nose yaw angle turns cleanly into the player's swerve direction
  const steerYaw = Math.max(-0.29, Math.min(0.29, -clampedLatVel * 0.039));

  return {
    meter,
    lateral,
    lateralVel: clampedLatVel,
    speed,
    leanAngle,
    steerYaw,
    speedKmh: Math.round(speed * 2.65),
  };
}

export interface BikeAmbushEvalInput {
  bikeMeter: number;
  bikeLateral: number;
  elapsed: number;
  resolvedIds: readonly number[];
  invulnTimer: number;
}

export interface BikeAmbushEvalOutput {
  activeWaveId: number | null;
  sumathiMeter: number;
  sumathiLateral: number;
  distanceAhead: number;
  dodgeHint: 'left' | 'right' | null;
  dangerLevel: number;
  outcome: 'none' | 'dodged' | 'hit';
  resolvedWaveId: number | null;
  nearMiss: boolean;
  nearMissSide: -1 | 1;
}

/**
 * Evaluates Sumathi's road ambush position, optimal dodge direction cue,
 * clean dodge detection, and collision hit checks during the interactive bike escape.
 */
export function evaluateBikeAmbushEncounter(
  input: BikeAmbushEvalInput
): BikeAmbushEvalOutput {
  let targetWave: BikeAmbushWave | null = null;

  for (let i = 0; i < BIKE_AMBUSH_WAVES.length; i++) {
    const wave = BIKE_AMBUSH_WAVES[i];
    if (input.resolvedIds.includes(wave.id)) continue;
    // Focus on the first unresolved wave that is either ahead or just being passed
    if (wave.meter >= input.bikeMeter - 14) {
      targetWave = wave;
      break;
    }
  }

  if (!targetWave) {
    return {
      activeWaveId: null,
      sumathiMeter: 0,
      sumathiLateral: 0,
      distanceAhead: 999,
      dodgeHint: null,
      dangerLevel: 0.12,
      outcome: 'none',
      resolvedWaveId: null,
      nearMiss: false,
      nearMissSide: 1,
    };
  }

  const rawLat =
    targetWave.baseLateral +
    Math.sin(input.elapsed * targetWave.swaySpeed + targetWave.id * 1.7) *
      targetWave.swayAmp;
  const sumathiLateral = Math.max(-2.15, Math.min(2.15, rawLat));
  const distanceAhead = targetWave.meter - input.bikeMeter;
  const latDelta = input.bikeLateral - sumathiLateral;
  const absLatDelta = Math.abs(latDelta);
  const nearMissSide: -1 | 1 = latDelta >= 0 ? 1 : -1;

  // Visible in the foggy road ahead within 95m until 12m behind
  const visible = distanceAhead <= 95 && distanceAhead >= -12;
  const activeWaveId = visible ? targetWave.id : null;

  // Recommend steering toward the wider open lane while approaching
  let dodgeHint: 'left' | 'right' | null = null;
  if (distanceAhead <= 78 && distanceAhead >= 2.2) {
    dodgeHint = sumathiLateral >= 0 ? 'left' : 'right';
  }

  // Smooth proximity danger level for horror audio & visual feedback
  const dangerLevel =
    distanceAhead <= 75 && distanceAhead >= -6
      ? Math.max(0.18, Math.min(0.95, 1 - Math.abs(distanceAhead) / 78))
      : 0.14;

  // Collision check when right alongside Sumathi (forgiving hitbox so swerves feel crisp & fair)
  if (
    input.invulnTimer <= 0 &&
    Math.abs(distanceAhead) <= 2.35 &&
    absLatDelta <= 1.2
  ) {
    return {
      activeWaveId,
      sumathiMeter: targetWave.meter,
      sumathiLateral,
      distanceAhead,
      dodgeHint: null,
      dangerLevel: 0.98,
      outcome: 'hit',
      resolvedWaveId: targetWave.id,
      nearMiss: false,
      nearMissSide,
    };
  }

  // Thrilling close-shave near-miss when whipping past Sumathi without colliding
  const nearMiss =
    Math.abs(distanceAhead) <= 3.6 &&
    absLatDelta > 1.2 &&
    absLatDelta <= 2.95;

  // Clean dodge once motorcycle clears past Sumathi's position safely
  if (distanceAhead < -2.4) {
    return {
      activeWaveId,
      sumathiMeter: targetWave.meter,
      sumathiLateral,
      distanceAhead,
      dodgeHint: null,
      dangerLevel: 0.2,
      outcome: 'dodged',
      resolvedWaveId: targetWave.id,
      nearMiss,
      nearMissSide,
    };
  }

  return {
    activeWaveId,
    sumathiMeter: targetWave.meter,
    sumathiLateral,
    distanceAhead,
    dodgeHint,
    dangerLevel,
    outcome: 'none',
    resolvedWaveId: null,
    nearMiss,
    nearMissSide,
  };
}

export interface BikeBatEvalInput {
  bikeMeter: number;
  bikeLateral: number;
  elapsed: number;
  resolvedIds: readonly number[];
}

export interface BikeBatEvalOutput {
  activeWaveId: number | null;
  batMeter: number;
  batLateral: number;
  batHeight: number;
  distanceAhead: number;
  dodgeHint: 'left' | 'right' | null;
  dangerLevel: number;
  outcome: 'none' | 'dodged' | 'hit';
  resolvedWaveId: number | null;
  nearMiss: boolean;
  nearMissSide: -1 | 1;
}

/**
 * Evaluates swooping night bat ("വവ്വാൽ പക്ഷി") ambushes during manual bike escape.
 * Bats dive cleanly out of the dark forest canopy down to headlight/rider level;
 * colliding with a swooping bat flips the motorcycle, while swerving around them awards a dodge.
 */
export function evaluateBikeBatEncounter(
  input: BikeBatEvalInput
): BikeBatEvalOutput {
  let targetWave: BikeBatWave | null = null;

  for (let i = 0; i < BIKE_BAT_WAVES.length; i++) {
    const wave = BIKE_BAT_WAVES[i];
    if (input.resolvedIds.includes(wave.id)) continue;
    if (wave.meter >= input.bikeMeter - 12) {
      targetWave = wave;
      break;
    }
  }

  if (!targetWave) {
    return {
      activeWaveId: null,
      batMeter: 0,
      batLateral: 0,
      batHeight: 4.5,
      distanceAhead: 999,
      dodgeHint: null,
      dangerLevel: 0.1,
      outcome: 'none',
      resolvedWaveId: null,
      nearMiss: false,
      nearMissSide: 1,
    };
  }

  const distanceAhead = targetWave.meter - input.bikeMeter;
  const visible = distanceAhead <= 72 && distanceAhead >= -10;
  const activeWaveId = visible ? targetWave.id : null;

  // Swoop progress 0 (high in canopy at 65m ahead) -> 1 (at bike collision plane)
  const swoopT = Math.max(0, Math.min(1, 1 - distanceAhead / 65));
  const easeOut = 1 - Math.pow(1 - swoopT, 2.1);

  const startLateral = targetWave.entrySide * 4.8;
  const flutter = Math.sin(input.elapsed * 9.5 + targetWave.id * 2.1) * 0.18;
  const batLateral =
    startLateral + (targetWave.targetLateral - startLateral) * easeOut + flutter;
  const batHeight =
    5.4 - 4.25 * easeOut + Math.sin(input.elapsed * 14 + targetWave.id) * 0.12;
  const latDelta = input.bikeLateral - batLateral;
  const absLatDelta = Math.abs(latDelta);
  const nearMissSide: -1 | 1 = latDelta >= 0 ? 1 : -1;

  let dodgeHint: 'left' | 'right' | null = null;
  if (distanceAhead <= 62 && distanceAhead >= 2.0) {
    dodgeHint = targetWave.targetLateral >= 0 ? 'left' : 'right';
  }

  const dangerLevel =
    distanceAhead <= 58 && distanceAhead >= -5
      ? Math.max(0.2, Math.min(0.92, 1 - Math.abs(distanceAhead) / 60))
      : 0.12;

  // Direct bat strike at rider/headlight plane -> flips/crashes the bike!
  if (Math.abs(distanceAhead) <= 2.15 && absLatDelta <= 1.05) {
    return {
      activeWaveId,
      batMeter: targetWave.meter,
      batLateral,
      batHeight,
      distanceAhead,
      dodgeHint: null,
      dangerLevel: 1.0,
      outcome: 'hit',
      resolvedWaveId: targetWave.id,
      nearMiss: false,
      nearMissSide,
    };
  }

  // Close-shave near-miss when a swooping bat whips just past the rider's helmet
  const nearMiss =
    Math.abs(distanceAhead) <= 3.4 &&
    absLatDelta > 1.05 &&
    absLatDelta <= 2.75;

  // Cleanly dodged past the swooping bat
  if (distanceAhead < -2.2) {
    return {
      activeWaveId,
      batMeter: targetWave.meter,
      batLateral,
      batHeight,
      distanceAhead,
      dodgeHint: null,
      dangerLevel: 0.18,
      outcome: 'dodged',
      resolvedWaveId: targetWave.id,
      nearMiss,
      nearMissSide,
    };
  }

  return {
    activeWaveId,
    batMeter: targetWave.meter,
    batLateral,
    batHeight,
    distanceAhead,
    dodgeHint,
    dangerLevel,
    outcome: 'none',
    resolvedWaveId: null,
    nearMiss,
    nearMissSide,
  };
}

export interface BikeCameraShakeInput {
  speed: number;
  maxSpeed: number;
  boostActive: boolean;
  elapsed: number;
  trauma: number;
  nearMissBurst: number;
  nearMissSide: -1 | 1;
  stumbleTimer: number;
}

export interface BikeCameraShakeOutput {
  offsetX: number;
  offsetY: number;
  rollRad: number;
  pitchRad: number;
  fovPunch: number;
  intensity: number;
}

/**
 * Pure deterministic multi-frequency camera shake synthesizer for manual bike escape.
 * Blends speed-scaled road/engine vibration, high-RPM boost buffet, near-miss adrenaline
 * directional whip-shock, and impact trauma into smooth non-nauseating camera offsets.
 */
export function computeBikeCameraShake(
  input: BikeCameraShakeInput
): BikeCameraShakeOutput {
  const safeMax = Math.max(1, input.maxSpeed);
  const speedRatio = Math.max(0, Math.min(1.15, input.speed / safeMax));
  const speedCurve = Math.max(0, (speedRatio - 0.35) / 0.65);
  const speedAmp = speedCurve * speedCurve * 0.042 + (input.boostActive ? 0.028 : 0);

  const nearMiss = Math.max(0, Math.min(1, input.nearMissBurst));
  const nearMissSq = nearMiss * nearMiss;
  const trauma = Math.max(0, Math.min(1, input.trauma));
  const traumaSq = trauma * trauma;
  const stumble = input.stumbleTimer > 0 ? Math.min(1, input.stumbleTimer / 0.7) : 0;

  const t = input.elapsed;
  // Layered engine/asphalt harmonics (non-repeating organic feel without jagged white noise)
  const hX =
    Math.sin(t * 29.3) * 0.55 +
    Math.sin(t * 47.7 + 1.3) * 0.3 +
    Math.cos(t * 71.1 + 0.4) * 0.15;
  const hY =
    Math.cos(t * 33.7 + 0.7) * 0.55 +
    Math.sin(t * 53.9 + 2.1) * 0.3 +
    Math.sin(t * 79.3) * 0.15;
  const hRoll =
    Math.sin(t * 23.1 + 0.9) * 0.6 + Math.cos(t * 41.3 + 1.8) * 0.4;

  const totalPosAmp =
    speedAmp + nearMissSq * 0.095 + traumaSq * 0.12 + stumble * 0.05;
  const totalRollAmp =
    speedCurve * 0.011 +
    (input.boostActive ? 0.009 : 0) +
    nearMissSq * 0.048 +
    traumaSq * 0.055;

  // Directional shockwave pushes camera subtly away from the hazard side on near-miss
  const whipPushX = input.nearMissSide * nearMissSq * 0.065;
  const whipRoll = -input.nearMissSide * nearMissSq * 0.036;

  const offsetX = hX * totalPosAmp + whipPushX;
  const offsetY = hY * totalPosAmp * 0.82;
  const rollRad = hRoll * totalRollAmp + whipRoll;
  const pitchRad =
    (Math.sin(t * 37.2) * (speedAmp * 0.25 + nearMissSq * 0.022));
  const fovPunch = nearMiss * 4.8 + (input.boostActive ? 1.8 : 0);

  const intensity = Math.max(
    0,
    Math.min(
      1,
      speedCurve * 0.45 +
        (input.boostActive ? 0.22 : 0) +
        nearMiss * 0.75 +
        traumaSq * 0.6
    )
  );

  return {
    offsetX,
    offsetY,
    rollRad,
    pitchRad,
    fovPunch,
    intensity,
  };
}

export interface FearVignetteParams {
  fearRatio: number;
  outerOpacity: number;
  outerScale: number;
  tunnelOpacity: number;
  tunnelScale: number;
  chromaticOpacity: number;
}

/**
 * Pure deterministic calculation for the GPU-composited screen-space fear vignette.
 * Uses opacity + uniform scale (never dynamic gradient strings) so CSS transitions
 * run smoothly on the compositor thread without main-thread repaints.
 */
export function computeFearVignetteParams(
  fear: number,
  options?: { dangerLevel?: number; isDawnCinematic?: boolean }
): FearVignetteParams {
  const safeFear = Number.isFinite(fear) ? Math.max(0, Math.min(100, fear)) : 0;
  const fearRatio = safeFear / 100;
  const danger = Number.isFinite(options?.dangerLevel)
    ? Math.max(0, Math.min(1, options!.dangerLevel!))
    : 0;

  if (options?.isDawnCinematic) {
    return {
      fearRatio: 0,
      outerOpacity: 0,
      outerScale: 1.24,
      tunnelOpacity: 0,
      tunnelScale: 1.18,
      chromaticOpacity: 0,
    };
  }

  const easedFear = Math.pow(fearRatio, 1.1);
  // Subtle baseline edge darkening at calm fear, intensifying strongly toward deep dread
  const outerOpacity = 0.22 + easedFear * 0.74;
  // Contracting scale pulls the radial darkening smoothly inward around viewport edges
  const outerScale = 1.22 - easedFear * 0.24;

  // Secondary claustrophobic peripheral darkening builds above 20% fear
  const tunnelRamp = Math.max(0, (fearRatio - 0.2) / 0.8);
  const tunnelOpacity = Math.pow(tunnelRamp, 1.25) * 0.86;
  const tunnelScale = 1.18 - Math.pow(tunnelRamp, 1.1) * 0.2;

  const stress = Math.max(fearRatio, danger);
  const chromaticOpacity = Math.max(0, (stress - 0.22) / 0.78) * 0.85;

  return {
    fearRatio,
    outerOpacity,
    outerScale,
    tunnelOpacity,
    tunnelScale,
    chromaticOpacity,
  };
}

export interface MonsoonWeatherInput {
  sumathiWorldDist: number;
  sumathiMode: SumathiMode;
  dangerLevel: number;
  bikeThreatKind?: 'sumathi' | 'bat' | null;
  isDawnCinematic?: boolean;
}

export interface MonsoonWeatherParams {
  stormIntensity: number; // 0..1 overall monsoon squall & mist intensity
  rainPrimaryOpacity: number; // 0..0.34 low-opacity diagonal rain streaks
  rainSecondaryOpacity: number; // 0..0.22 parallax fine wind-driven rain
  mistBackOpacity: number; // 0..0.30 low-opacity rolling valley mist
  mistFrontOpacity: number; // 0..0.24 faster foreground fog wisps
  fogDensityBoost: number; // 0..0.022 extra Three.js FogExp2 thickness
  rainDurationSec: number; // 0.78s (drizzle) -> 0.42s (heavy squall)
}

/**
 * Pure deterministic calculator for the dynamic Kerala monsoon rain & fog system.
 * Triggers smoothly as Sumathi approaches, peaks during stalks/chases/bike ambushes,
 * keeps CSS overlays strictly low-opacity for psychological tension without obscuring vision,
 * and clears completely at dawn or when Sumathi is dormant/banished.
 */
export function computeMonsoonWeatherParams(
  input: MonsoonWeatherInput
): MonsoonWeatherParams {
  if (
    input.isDawnCinematic ||
    input.sumathiMode === 'banished' ||
    (input.sumathiMode === 'dormant' && input.bikeThreatKind !== 'sumathi')
  ) {
    return {
      stormIntensity: 0,
      rainPrimaryOpacity: 0,
      rainSecondaryOpacity: 0,
      mistBackOpacity: 0,
      mistFrontOpacity: 0,
      fogDensityBoost: 0,
      rainDurationSec: 0.78,
    };
  }

  const dist = Number.isFinite(input.sumathiWorldDist)
    ? Math.max(0, input.sumathiWorldDist)
    : 999;
  const danger = Number.isFinite(input.dangerLevel)
    ? Math.max(0, Math.min(1, input.dangerLevel))
    : 0;

  // Starts swelling softly at 34u, intensifies heavily inside 18u
  const rawProx = Math.max(0, Math.min(1, 1 - dist / 34));
  const curvedProx = Math.pow(rawProx, 1.25);

  let modeMult = 1.0;
  let modeFloor = 0;
  if (input.sumathiMode === 'chase' || input.sumathiMode === 'final_chase') {
    modeMult = 1.25;
    modeFloor = 0.74;
  } else if (input.sumathiMode === 'stalk') {
    modeMult = 1.12;
    modeFloor = rawProx > 0.15 ? 0.34 : 0;
  } else if (input.sumathiMode === 'retreat') {
    modeMult = 0.55;
  }

  if (input.bikeThreatKind === 'sumathi') {
    modeFloor = Math.max(modeFloor, 0.86);
  }

  const stormIntensity = Math.max(
    0,
    Math.min(1, Math.max(curvedProx * modeMult, danger * 0.92, modeFloor))
  );

  // Strict low-opacity caps so the 3D scene and Sumathi remain readable and chilling
  const rainPrimaryOpacity = stormIntensity * 0.34;
  const rainSecondaryOpacity = Math.max(0, (stormIntensity - 0.12) / 0.88) * 0.22;
  const mistBackOpacity = stormIntensity * 0.3;
  const mistFrontOpacity = Math.max(0, (stormIntensity - 0.18) / 0.82) * 0.24;
  const fogDensityBoost = stormIntensity * 0.022;
  const rainDurationSec = 0.78 - stormIntensity * 0.36;

  return {
    stormIntensity,
    rainPrimaryOpacity,
    rainSecondaryOpacity,
    mistBackOpacity,
    mistFrontOpacity,
    fogDensityBoost,
    rainDurationSec,
  };
}

export interface OrientedBox2D {
  centerX: number;
  centerZ: number;
  yaw: number; // Three.js rotation.y in radians
  halfX: number;
  halfZ: number;
}

/**
 * Pure 2D Oriented Bounding Box (OBB) collision resolution matching Three.js Y-up
 * rotation.y conventions. Pushes agents smoothly out along the shortest axis so neither
 * the player nor Sumathi can walk through solid roadside obstacles like the abandoned car.
 */
export function resolveOrientedBoxCollision2D(
  posX: number,
  posZ: number,
  agentRadius: number,
  box: OrientedBox2D
): { x: number; z: number; collided: boolean } {
  const r = Math.max(0, Number.isFinite(agentRadius) ? agentRadius : 0);
  const ex = Math.max(0.05, box.halfX) + r;
  const ez = Math.max(0.05, box.halfZ) + r;

  const dx = posX - box.centerX;
  const dz = posZ - box.centerZ;
  const cosY = Math.cos(box.yaw);
  const sinY = Math.sin(box.yaw);

  // Transform world delta into box-local coordinates
  let localX = dx * cosY - dz * sinY;
  let localZ = dx * sinY + dz * cosY;

  if (Math.abs(localX) >= ex || Math.abs(localZ) >= ez) {
    return { x: posX, z: posZ, collided: false };
  }

  const penX = ex - Math.abs(localX);
  const penZ = ez - Math.abs(localZ);

  if (penX <= penZ) {
    localX = (localX >= 0 ? 1 : -1) * ex;
  } else {
    localZ = (localZ >= 0 ? 1 : -1) * ez;
  }

  // Transform resolved point back to world coordinates
  const outX = box.centerX + localX * cosY + localZ * sinY;
  const outZ = box.centerZ - localX * sinY + localZ * cosY;
  return { x: outX, z: outZ, collided: true };
}

export const GUN_MAGAZINE_CAPACITY = 2;
export const TOTAL_SCAVENGE_BULLETS = 6;

export interface GunReloadResult {
  loaded: number;
  reserve: number;
  loadedCount: number;
  reloaded: boolean;
}

/**
 * Pure manual reload calculation for the 6-bullet stealth survival gun.
 * Loads up to `magCapacity` (2) rounds from reserve (e.g. 0/6 -> 2/4).
 */
export function computeReloadAmmo(
  loaded: number,
  reserve: number,
  magCapacity = GUN_MAGAZINE_CAPACITY
): GunReloadResult {
  const cap = Math.max(1, Math.floor(magCapacity));
  const curLoaded = Math.max(0, Math.min(cap, Math.floor(loaded)));
  const curReserve = Math.max(0, Math.floor(reserve));
  const needed = cap - curLoaded;
  if (needed <= 0 || curReserve <= 0) {
    return {
      loaded: curLoaded,
      reserve: curReserve,
      loadedCount: 0,
      reloaded: false,
    };
  }
  const taken = Math.min(needed, curReserve);
  return {
    loaded: curLoaded + taken,
    reserve: curReserve - taken,
    loadedCount: taken,
    reloaded: true,
  };
}

export interface GunAimFocusInput {
  isHiding: boolean;
  isCrouching: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  recoilAmount: number; // 0..1
}

export interface GunAimFocusOutput {
  focusRatio: number; // 0..1 (1 = razor-steady focus in cover/crouch)
  spreadPx: number; // reticle spread radius in px
  isStealthSteady: boolean;
}

/**
 * Computes center-screen aim focus & reticle spread:
 * - Wide and unsteady while standing, walking, or sprinting in the open.
 * - Tightly focused when crouched or hidden in cover as the player steadies their breath.
 */
export function computeGunAimFocus(input: GunAimFocusInput): GunAimFocusOutput {
  const recoil = Math.max(0, Math.min(1, Number.isFinite(input.recoilAmount) ? input.recoilAmount : 0));
  let baseFocus: number;

  if (input.isHiding) {
    baseFocus = 0.98;
  } else if (input.isCrouching) {
    baseFocus = input.isMoving ? 0.72 : 0.92;
  } else if (input.isSprinting) {
    baseFocus = 0.1;
  } else if (input.isMoving) {
    baseFocus = 0.24;
  } else {
    baseFocus = 0.42;
  }

  const focusRatio = Math.max(0.05, Math.min(1, baseFocus - recoil * 0.48));
  const spreadPx = Math.round(8 + (1 - focusRatio) * 32);
  const isStealthSteady = (input.isHiding || input.isCrouching) && focusRatio >= 0.65;

  return {
    focusRatio,
    spreadPx,
    isStealthSteady,
  };
}

export type GunShotOutcome =
  | 'open_shot_dodge_catch'
  | 'banished_headshot'
  | 'stagger_body'
  | 'banished_body'
  | 'missed_echo_alert';

export interface StealthGunshotInput {
  isHiding: boolean;
  isCrouching: boolean;
  hitZone: 'none' | 'body' | 'head';
  sumathiVisible: boolean;
  sumathiDistWorld: number;
  currentHitsOnSumathi: number;
  sumathiBanished: boolean;
}

export interface StealthGunshotResult {
  outcome: GunShotOutcome;
  nextHitsOnSumathi: number;
  alertsEcho: boolean;
  banished: boolean;
  triggersOpenLungeCatch: boolean;
}

/**
 * Evaluates stealth vs. open-frontal gun combat rules against Sumathi:
 * - Open frontal shot (standing in the open while Sumathi is active/nearby):
 *   Sumathi dodges at supernatural speed and immediately lunges to catch the player.
 * - Stealth headshot (hidden or crouched + head hit): 1-bullet banishment!
 * - Stealth body shot (hidden or crouched + body hit): staggers on hit 1, banishes on hit 2.
 * - Miss / distant echo: gunshot echo alerts Sumathi into enraged hunt toward firing spot.
 */
export function evaluateStealthGunshot(
  input: StealthGunshotInput
): StealthGunshotResult {
  const hits = Math.max(0, Math.floor(input.currentHitsOnSumathi));
  if (input.sumathiBanished) {
    return {
      outcome: 'missed_echo_alert',
      nextHitsOnSumathi: hits,
      alertsEcho: false,
      banished: true,
      triggersOpenLungeCatch: false,
    };
  }

  const inCoverStealth = input.isHiding || input.isCrouching;

  // Standing in the open in front of Sumathi: supernatural dodge & immediate lunge catch!
  if (!inCoverStealth && input.sumathiVisible && input.sumathiDistWorld <= 42) {
    return {
      outcome: 'open_shot_dodge_catch',
      nextHitsOnSumathi: hits,
      alertsEcho: true,
      banished: false,
      triggersOpenLungeCatch: true,
    };
  }

  if (inCoverStealth && input.sumathiVisible && input.hitZone === 'head') {
    return {
      outcome: 'banished_headshot',
      nextHitsOnSumathi: 2,
      alertsEcho: false,
      banished: true,
      triggersOpenLungeCatch: false,
    };
  }

  if (inCoverStealth && input.sumathiVisible && input.hitZone === 'body') {
    const nextHits = hits + 1;
    if (nextHits >= 2) {
      return {
        outcome: 'banished_body',
        nextHitsOnSumathi: 2,
        alertsEcho: false,
        banished: true,
        triggersOpenLungeCatch: false,
      };
    }
    return {
      outcome: 'stagger_body',
      nextHitsOnSumathi: nextHits,
      alertsEcho: true,
      banished: false,
      triggersOpenLungeCatch: false,
    };
  }

  return {
    outcome: 'missed_echo_alert',
    nextHitsOnSumathi: hits,
    alertsEcho: true,
    banished: false,
    triggersOpenLungeCatch: false,
  };
}

/**
 * Checks whether shining the player's flashlight onto the haunted wooden corpse cart
 * near the end of the road should trigger a subtle eerie heartbeat & fear tension spike.
 */
export function evaluateCorpseCartFlashlightTension(params: {
  flashlightOn: boolean;
  distanceWorld: number;
  lookDotCart: number;
  cooldownRemaining: number;
}): { trigger: boolean; fearPulse: number } {
  if (
    !params.flashlightOn ||
    params.cooldownRemaining > 0 ||
    !Number.isFinite(params.distanceWorld) ||
    params.distanceWorld > 18 ||
    params.lookDotCart < 0.86
  ) {
    return { trigger: false, fearPulse: 0 };
  }
  const prox = Math.max(0.25, 1 - params.distanceWorld / 18);
  return {
    trigger: true,
    fearPulse: Math.round(8 + prox * 10),
  };
}

export const GUN_INSPECT_DURATION_SEC = 3.4;

export interface GunInspectTransform {
  active: boolean;
  blend: number; // 0 = combat stance, 1 = full close-up showcase
  offsetX: number; // camera-space delta relative to combat stance
  offsetY: number;
  offsetZ: number;
  rotX: number; // pitch tilt (rad)
  rotY: number; // showcase yaw rotation (rad)
  rotZ: number; // roll tilt (rad)
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Pure deterministic first-person 'View Model' inspection animation for the 3D gun:
 * - 0.00..0.22: Smoothly brings the firearm closer to center-view so the player can examine it
 * - 0.22..0.78: Tilts and sweeps left-to-right to showcase both flanks, barrel, and grip
 * - 0.78..1.00: Smoothly returns to the ready combat stance
 */
export function computeGunInspectTransform(progress: number): GunInspectTransform {
  if (!Number.isFinite(progress) || progress <= 0 || progress >= 1) {
    return {
      active: false,
      blend: 0,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
    };
  }

  let blend: number;
  if (progress < 0.22) {
    blend = smoothstep01(progress / 0.22);
  } else if (progress <= 0.78) {
    blend = 1;
  } else {
    blend = 1 - smoothstep01((progress - 0.78) / 0.22);
  }

  // Normalized showcase phase (0..1 across the middle inspection window)
  const midT = Math.max(0, Math.min(1, (progress - 0.16) / 0.68));
  // Smooth side-to-side showcase sweep: first inspect left flank (+yaw), then roll over to inspect right flank (-yaw)
  const flankSweep = Math.sin(midT * Math.PI * 2);
  const sideTilt = Math.sin(midT * Math.PI);

  return {
    active: true,
    blend,
    offsetX: -0.17 * blend + flankSweep * 0.018 * blend,
    offsetY: 0.088 * blend + Math.sin(midT * Math.PI) * 0.015 * blend,
    offsetZ: 0.125 * blend,
    rotX: 0.18 * sideTilt * blend,
    rotY: (0.72 + flankSweep * 0.52) * blend,
    rotZ: (-0.28 + flankSweep * 0.36) * blend,
  };
}

export interface DarkHollowRevealInput {
  flashlightOn: boolean;
  distanceWorld: number;
  lookDotPickup: number;
}

export interface DarkHollowRevealResult {
  revealed: boolean;
  glintIntensity: number; // 0..1 metallic glint opacity when illuminated by flashlight
}

/**
 * Off-road Spot 3 (dark tree hollow / abandoned crate) stays shrouded in shadow
 * until the player shines their flashlight toward it within range.
 */
export function isDarkHollowPickupRevealed(
  input: DarkHollowRevealInput
): DarkHollowRevealResult {
  if (!input.flashlightOn || !Number.isFinite(input.distanceWorld)) {
    return { revealed: false, glintIntensity: 0 };
  }
  const dist = Math.max(0, input.distanceWorld);
  if (dist > 18) {
    return { revealed: false, glintIntensity: 0 };
  }
  const closeProximity = dist <= 2.6;
  const inBeamCone = input.lookDotPickup >= 0.72;
  if (!closeProximity && !inBeamCone) {
    return { revealed: false, glintIntensity: 0 };
  }
  const distFactor = Math.max(0.25, 1 - dist / 18);
  const coneFactor = closeProximity
    ? 1
    : Math.max(0, Math.min(1, (input.lookDotPickup - 0.72) / 0.24));
  return {
    revealed: true,
    glintIntensity: Math.max(0.32, Math.min(1, distFactor * (0.45 + 0.55 * coneFactor))),
  };
}

/**
 * Evaluates whether an enraged Sumathi investigating a gunshot echo position
 * flushes out & catches a player who refused to relocate after firing.
 */
export function evaluateGunshotEchoFlush(params: {
  enragedHuntTimer: number;
  hasGunshotEchoTarget: boolean;
  sumathiDistToEchoPos: number;
  playerDistToEchoPos: number;
  sumathiBanished: boolean;
}): { flushedAndCaught: boolean; echoCleared: boolean } {
  if (params.sumathiBanished || params.enragedHuntTimer <= 0 || !params.hasGunshotEchoTarget) {
    return { flushedAndCaught: false, echoCleared: false };
  }
  if (params.sumathiDistToEchoPos <= 2.3) {
    if (params.playerDistToEchoPos <= 3.5) {
      return { flushedAndCaught: true, echoCleared: true };
    }
    return { flushedAndCaught: false, echoCleared: true };
  }
  return { flushedAndCaught: false, echoCleared: false };
}


