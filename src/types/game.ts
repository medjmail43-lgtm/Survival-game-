export type GameMode = 'menu' | 'playing' | 'paused';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type SurfaceType = 'grass' | 'dirt' | 'sand' | 'stone' | 'rock' | 'water' | 'wood' | 'cave' | 'swamp';

export type LocationId =
  | 'enchanted_forest'
  | 'crystal_lake'
  | 'ancient_ruins'
  | 'dark_caves'
  | 'mountain_region'
  | 'whispering_swamp'
  | 'ancient_castle'
  | 'dragon_nest_north'
  | 'dragon_nest_east';

export interface LocationInfo {
  id: LocationId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  kind: 'forest' | 'water' | 'ruins' | 'cave' | 'mountain' | 'swamp' | 'castle' | 'dragon';
}

export type ItemId =
  | 'wood'
  | 'stone'
  | 'fiber'
  | 'herb'
  | 'berries'
  | 'mushroom'
  | 'fish'
  | 'meat'
  | 'hide'
  | 'bone'
  | 'crystal'
  | 'dragon_ember';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: 'resource' | 'food' | 'material' | 'rare';
  heal?: number;
  stamina?: number;
}

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  wood: { id: 'wood', name: 'Wood', category: 'resource' },
  stone: { id: 'stone', name: 'Stone', category: 'resource' },
  fiber: { id: 'fiber', name: 'Plant Fiber', category: 'resource' },
  herb: { id: 'herb', name: 'Healing Herb', category: 'food', heal: 22, stamina: 15 },
  berries: { id: 'berries', name: 'Wild Berries', category: 'food', heal: 10, stamina: 24 },
  mushroom: { id: 'mushroom', name: 'Glow Mushroom', category: 'food', heal: 14, stamina: 30 },
  fish: { id: 'fish', name: 'Lake Fish', category: 'food', heal: 28, stamina: 35 },
  meat: { id: 'meat', name: 'Raw Meat', category: 'food', heal: 24, stamina: 30 },
  hide: { id: 'hide', name: 'Beast Hide', category: 'material' },
  bone: { id: 'bone', name: 'Ancient Bone', category: 'material' },
  crystal: { id: 'crystal', name: 'Arcane Crystal', category: 'rare' },
  dragon_ember: { id: 'dragon_ember', name: 'Dragon Ember', category: 'rare' },
};

export type BuildPieceType = 'wall' | 'floor' | 'ramp' | 'campfire' | 'torch';

export interface BuildPieceDef {
  id: BuildPieceType;
  name: string;
  cost: Partial<Record<ItemId, number>>;
}

export const BUILD_PIECES: BuildPieceDef[] = [
  { id: 'wall', name: 'Wall', cost: { wood: 4 } },
  { id: 'floor', name: 'Floor', cost: { wood: 3 } },
  { id: 'ramp', name: 'Ramp', cost: { wood: 4 } },
  { id: 'campfire', name: 'Fire', cost: { wood: 3, stone: 2 } },
  { id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 } },
];

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  minY?: number;
  maxY?: number;
  tag?: string;
}

export interface WalkablePlatform {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  surface: SurfaceType;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  sensitivity: number;
  invertY: boolean;
  muted: boolean;
  volume: number;
  showTouchControls: boolean;
}

export interface LandmarkMarker {
  id: LocationId;
  label: string;
  bearingDeg: number;
  distance: number;
  kind: LocationInfo['kind'];
}

export interface LootNotification {
  id: number;
  itemId: ItemId;
  amount: number;
}

export interface HudSnapshot {
  mode: GameMode;
  pointerLocked: boolean;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  isSprinting: boolean;
  isCrouching: boolean;
  isSwimming: boolean;
  isUnderwater: boolean;
  isGrounded: boolean;
  surface: SurfaceType;
  locationId: LocationId;
  locationName: string;
  discoveredCount: number;
  totalLocations: number;
  position: { x: number; y: number; z: number };
  headingDeg: number;
  markers: LandmarkMarker[];
  toast: { title: string; subtitle: string; key: number } | null;
  lootToast: LootNotification | null;
  lookPrompt: string | null;
  timeOfDay: number;
  timeLabel: string;
  inventory: Partial<Record<ItemId, number>>;
  buildMode: boolean;
  activeBuildPiece: BuildPieceType;
  buildCount: number;
  creatureCount: number;
  webglError: string | null;
}

export const WORLD_LOCATIONS: LocationInfo[] = [
  {
    id: 'enchanted_forest',
    name: 'The Enchanted Forest',
    subtitle: 'Whispering Canopy Clearing',
    x: 0,
    z: 18,
    radius: 62,
    kind: 'forest',
  },
  {
    id: 'crystal_lake',
    name: 'The Crystal Lake',
    subtitle: 'Mirror of the Sunken Stars',
    x: 52,
    z: 12,
    radius: 46,
    kind: 'water',
  },
  {
    id: 'ancient_ruins',
    name: 'Ancient Ruins',
    subtitle: 'Sanctum of the First Dawn',
    x: -38,
    z: -36,
    radius: 34,
    kind: 'ruins',
  },
  {
    id: 'dark_caves',
    name: 'The Dark Caves',
    subtitle: 'Hollow of Bioluminescent Stone',
    x: -72,
    z: -56,
    radius: 26,
    kind: 'cave',
  },
  {
    id: 'mountain_region',
    name: 'Mountain Ridge',
    subtitle: 'High Mist Overlook',
    x: 34,
    z: -74,
    radius: 42,
    kind: 'mountain',
  },
  {
    id: 'whispering_swamp',
    name: 'Whispering Swamp',
    subtitle: 'Mists of the Sunken Hollow',
    x: -88,
    z: 54,
    radius: 48,
    kind: 'swamp',
  },
  {
    id: 'ancient_castle',
    name: 'Ashen Citadel',
    subtitle: 'Fortress of the Forgotten Kings',
    x: 108,
    z: -88,
    radius: 46,
    kind: 'castle',
  },
  {
    id: 'dragon_nest_north',
    name: 'Elder Wyrm Roost',
    subtitle: 'Scorched Crag of the First Flame',
    x: -116,
    z: -102,
    radius: 34,
    kind: 'dragon',
  },
  {
    id: 'dragon_nest_east',
    name: 'Emberwing Nest',
    subtitle: 'Volcanic Spire of Ash',
    x: 132,
    z: 34,
    radius: 34,
    kind: 'dragon',
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'medium',
  sensitivity: 1.0,
  invertY: false,
  muted: false,
  volume: 0.65,
  showTouchControls: false,
};

export const WATER_LEVEL = -1.15;
export const WORLD_RADIUS = 228;
export const TERRAIN_SIZE = 560;
