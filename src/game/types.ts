export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'jumpscare'
  | 'cinematic_bike'
  | 'cinematic_dawn'
  | 'gameover'
  | 'victory';

export type EndingType = 'standard' | 'bike' | 'secret';

export type DeathReason = 'sumathi' | 'darkness' | 'illusion';

export type InventoryItemId =
  | 'clue_newspaper'
  | 'clue_diary'
  | 'clue_locket'
  | 'spark_plug'
  | 'petrol_can'
  | 'matchbox';

export type InteractableKind =
  | 'item'
  | 'battery'
  | 'hide'
  | 'bike'
  | 'stone_lamp';

export interface ClueLore {
  id: 'clue_newspaper' | 'clue_diary' | 'clue_locket';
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
  flashlightOn: boolean;
  stamina: number; // 0..100
  fear: number; // 0..100
  dangerLevel: number; // 0..1 (proximity & chase intensity)
  isCrouching: boolean;
  isHiding: boolean;
  isSprinting: boolean;
  isPointerLocked: boolean;
  sumathiMode: SumathiMode;
  inventory: InventoryItemId[];
  prompt: InteractPrompt | null;
  toastMessage: string | null;
  activeClue: ClueLore | null;
  bikeSpeedKmh: number;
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
