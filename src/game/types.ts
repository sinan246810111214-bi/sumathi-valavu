export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'jumpscare'
  | 'riding_bike'
  | 'bike_crash'
  | 'cinematic_dawn'
  | 'gameover'
  | 'victory';

export type GraphicsQuality = 'high' | 'low';

export type EndingType = 'standard' | 'bike' | 'secret';

export type DeathReason =
  | 'sumathi'
  | 'darkness'
  | 'illusion'
  | 'bike_crash'
  | 'bat_crash'
  | 'open_shot_lunge';

export type InventoryItemId =
  | 'clue_newspaper'
  | 'clue_diary'
  | 'clue_locket'
  | 'workshop_key'
  | 'spark_plug'
  | 'petrol_can'
  | 'matchbox';

export type InteractableKind =
  | 'item'
  | 'battery'
  | 'hide'
  | 'bike'
  | 'stone_lamp'
  | 'gun'
  | 'ammo';

export interface ClueLore {
  id: 'clue_newspaper' | 'clue_diary' | 'clue_locket';
  title: string;
  subtitle: string;
  dateLabel: string;
  body: string;
}

export type LandmarkJournalId =
  | 'landmark_start'
  | 'landmark_waiting_shed'
  | 'landmark_workshop'
  | 'landmark_kavu'
  | 'landmark_final_bend'
  | 'landmark_thattukada';

export type JournalEntryId = LandmarkJournalId | ClueLore['id'];

export interface JournalEntry {
  id: JournalEntryId;
  kind: 'landmark' | 'note';
  meterLabel: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  body: string;
}

export interface InteractPrompt {
  id: string;
  kind: InteractableKind;
  label: string;
  sublabel?: string;
  disabled?: boolean;
}

export interface LandmarkInfo {
  meter: number;
  nameMl: string;
  subtitleMl: string;
}

export interface RunStats {
  elapsedSeconds: number;
  maxDistanceMeters: number;
  currentDistanceMeters: number;
  cluesCollected: number;
  itemsCollected: number;
  timesHidden: number;
  bikeDodges?: number;
  bikeBatDodges?: number;
  wasRidingBike?: boolean;
  ending?: EndingType;
  deathReason?: DeathReason;
}

export interface HudSnapshot {
  phase: GamePhase;
  distanceMeters: number;
  landmarkName: string;
  objectiveHint: string;
  warningAlert: string | null;
  battery: number; // 0..100
  spareBatteries: number;
  flashlightOn: boolean;
  stamina: number; // 0..100
  fear: number; // 0..100
  dangerLevel: number; // 0..1 (proximity & chase intensity)
  isCrouching: boolean;
  isHiding: boolean;
  isSprinting: boolean;
  isPointerLocked: boolean;
  sumathiMode: SumathiMode;
  sumathiDistance: number; // world units (999 when dormant/banished)
  hasGun: boolean;
  gunEquipped: boolean;
  ammoLoaded: number;
  ammoReserve: number;
  ammoMagCapacity: number;
  gunReloading: boolean;
  gunInspecting: boolean;
  aimFocus: number; // 0..1 (higher = steadier aim from cover/crouch)
  aimSpreadPx: number; // reticle spread radius in px
  aimTargetZone: 'none' | 'body' | 'head';
  sumathiHitsTaken: number;
  sumathiBanishedByGun: boolean;
  graphicsQuality: GraphicsQuality;
  inventory: InventoryItemId[];
  inventoryOpen: boolean;
  journalEntries: JournalEntryId[];
  unreadJournalCount: number;
  prompt: InteractPrompt | null;
  toastMessage: string | null;
  activeClue: ClueLore | null;
  bikeSpeedKmh: number;
  bikeStability: number;
  bikeMaxStability: number;
  bikeDodges: number;
  bikeTotalAmbushes: number;
  bikeBatDodges: number;
  bikeTotalBats: number;
  bikeThreatKind: 'sumathi' | 'bat' | null;
  bikeDodgeHint: 'left' | 'right' | null;
  bikeBoostActive: boolean;
  muted: boolean;
  stats: RunStats;
}

export type SumathiMode =
  | 'dormant'
  | 'patrol'
  | 'stalk'
  | 'chase'
  | 'retreat'
  | 'final_chase'
  | 'banished';
