import type { GraphicsStatus } from '../graphics/types';

export type GameMode = 'menu' | 'playing' | 'paused';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type BiomeId = 'forest' | 'mountain' | 'desert' | 'volcanic' | 'swamp' | 'frozen';

export type SurfaceType =
  | 'grass'
  | 'dirt'
  | 'sand'
  | 'stone'
  | 'rock'
  | 'water'
  | 'wood'
  | 'cave'
  | 'swamp'
  | 'snow'
  | 'ash';

export type LocationId =
  | 'enchanted_forest'
  | 'crystal_lake'
  | 'ancient_ruins'
  | 'dark_caves'
  | 'mountain_region'
  | 'whispering_swamp'
  | 'ancient_castle'
  | 'dragon_nest_north'
  | 'dragon_nest_east'
  | 'sun_temple'
  | 'oasis_hollow'
  | 'volcanic_caldera'
  | 'frozen_lake'
  | 'ice_cavern'
  | 'shadow_crypt'
  | 'oakhaven_village'
  | 'duneward_outpost'
  | 'frostwatch_camp'
  | 'elder_hollow_west'
  | 'elder_hollow_east'
  | 'elder_hollow_north';

export interface LocationInfo {
  id: LocationId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  biome: BiomeId;
  kind:
    | 'forest'
    | 'water'
    | 'ruins'
    | 'cave'
    | 'mountain'
    | 'swamp'
    | 'castle'
    | 'dragon'
    | 'temple'
    | 'volcano'
    | 'frozen'
    | 'dungeon'
    | 'village'
    | 'hollow_tree';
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
  | 'diamond'
  | 'dragon_ember'
  | 'obsidian'
  | 'frost_shard';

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
  diamond: { id: 'diamond', name: 'Radiant Diamond', category: 'rare' },
  dragon_ember: { id: 'dragon_ember', name: 'Dragon Ember', category: 'rare' },
  obsidian: { id: 'obsidian', name: 'Volcanic Obsidian', category: 'rare' },
  frost_shard: { id: 'frost_shard', name: 'Frost Shard', category: 'rare' },
};

export type EquippedTool = 'axe' | 'sword' | 'build';

export type BuildMaterial = 'wood' | 'stone';

export type BuildPieceType =
  | 'wall'
  | 'half_wall'
  | 'door_wall'
  | 'window_wall'
  | 'floor'
  | 'half_floor'
  | 'ramp'
  | 'roof'
  | 'campfire'
  | 'torch';

export interface BuildPieceDef {
  id: BuildPieceType;
  name: string;
  cost: Partial<Record<ItemId, number>>;
  stoneCost?: Partial<Record<ItemId, number>>;
  supportsMaterial?: boolean;
}

export const BUILD_PIECES: BuildPieceDef[] = [
  { id: 'wall', name: 'Wall', cost: { wood: 4 }, stoneCost: { stone: 4 }, supportsMaterial: true },
  { id: 'half_wall', name: 'Half Wall', cost: { wood: 2 }, stoneCost: { stone: 2 }, supportsMaterial: true },
  { id: 'door_wall', name: 'Doorway', cost: { wood: 4 }, stoneCost: { stone: 4 }, supportsMaterial: true },
  { id: 'window_wall', name: 'Window', cost: { wood: 4 }, stoneCost: { stone: 4 }, supportsMaterial: true },
  { id: 'floor', name: 'Floor', cost: { wood: 3 }, stoneCost: { stone: 3 }, supportsMaterial: true },
  { id: 'half_floor', name: 'Half Floor', cost: { wood: 2 }, stoneCost: { stone: 2 }, supportsMaterial: true },
  { id: 'ramp', name: 'Ramp', cost: { wood: 4 }, stoneCost: { stone: 4 }, supportsMaterial: true },
  { id: 'roof', name: 'Roof', cost: { wood: 4 }, stoneCost: { stone: 4 }, supportsMaterial: true },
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

export interface BoxCollider {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  rotY: number;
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
  /** Optional oriented box bounds (used by rotated floors, ramps, stairs). */
  cx?: number;
  cz?: number;
  halfW?: number;
  halfD?: number;
  rotY?: number;
  /** Optional linear slope height from local min (-half) to max (+half). */
  slopeAxis?: 'x' | 'z';
  heightStart?: number;
  heightEnd?: number;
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
  biome: BiomeId;
  biomeName: string;
  locationId: LocationId;
  locationName: string;
  discoveredIds: LocationId[];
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
  equippedTool: EquippedTool;
  buildMode: boolean;
  activeBuildPiece: BuildPieceType;
  buildMaterial: BuildMaterial;
  buildRotationDeg: number;
  demolishMode: boolean;
  buildCount: number;
  creatureCount: number;
  graphicsStatus: GraphicsStatus;
  webglError: string | null;
}

export const WORLD_LOCATIONS: LocationInfo[] = [
  {
    id: 'enchanted_forest',
    name: 'The Enchanted Forest',
    subtitle: 'Whispering Canopy Clearing',
    x: 0,
    z: 18,
    radius: 68,
    biome: 'forest',
    kind: 'forest',
  },
  {
    id: 'crystal_lake',
    name: 'The Crystal Lake',
    subtitle: 'Mirror of the Sunken Stars',
    x: 52,
    z: 12,
    radius: 46,
    biome: 'forest',
    kind: 'water',
  },
  {
    id: 'ancient_ruins',
    name: 'Ancient Ruins',
    subtitle: 'Sanctum of the First Dawn',
    x: -38,
    z: -36,
    radius: 34,
    biome: 'forest',
    kind: 'ruins',
  },
  {
    id: 'dark_caves',
    name: 'The Dark Caves',
    subtitle: 'Hollow of Bioluminescent Stone',
    x: -68,
    z: -52,
    radius: 26,
    biome: 'mountain',
    kind: 'cave',
  },
  {
    id: 'mountain_region',
    name: 'Mountain Ridge',
    subtitle: 'High Mist Overlook',
    x: 34,
    z: -74,
    radius: 46,
    biome: 'mountain',
    kind: 'mountain',
  },
  {
    id: 'whispering_swamp',
    name: 'Whispering Swamp',
    subtitle: 'Mists of the Sunken Hollow',
    x: -102,
    z: 88,
    radius: 62,
    biome: 'swamp',
    kind: 'swamp',
  },
  {
    id: 'ancient_castle',
    name: 'Ashen Citadel',
    subtitle: 'Fortress of the Forgotten Kings',
    x: 108,
    z: -88,
    radius: 48,
    biome: 'mountain',
    kind: 'castle',
  },
  {
    id: 'shadow_crypt',
    name: 'Shadow Crypt',
    subtitle: 'Abandoned Dungeon of Bones',
    x: 146,
    z: -116,
    radius: 34,
    biome: 'mountain',
    kind: 'dungeon',
  },
  {
    id: 'dragon_nest_north',
    name: 'Elder Wyrm Roost',
    subtitle: 'Scorched Crag of the First Flame',
    x: -148,
    z: -136,
    radius: 42,
    biome: 'mountain',
    kind: 'dragon',
  },
  {
    id: 'dragon_nest_east',
    name: 'Emberwing Nest',
    subtitle: 'Volcanic Spire of Ash',
    x: 168,
    z: 48,
    radius: 40,
    biome: 'volcanic',
    kind: 'dragon',
  },
  {
    id: 'volcanic_caldera',
    name: 'Cinder Caldera',
    subtitle: 'Heart of Molten Basalt',
    x: 248,
    z: 108,
    radius: 68,
    biome: 'volcanic',
    kind: 'volcano',
  },
  {
    id: 'sun_temple',
    name: 'Sunken Sun Temple',
    subtitle: 'Relic of the Scorched Sands',
    x: -228,
    z: -24,
    radius: 52,
    biome: 'desert',
    kind: 'temple',
  },
  {
    id: 'oasis_hollow',
    name: 'Mirage Oasis',
    subtitle: 'Emerald Spring in the Dunes',
    x: -186,
    z: 16,
    radius: 38,
    biome: 'desert',
    kind: 'water',
  },
  {
    id: 'frozen_lake',
    name: 'Mirror of Frost',
    subtitle: 'Glacial Expanse of the North',
    x: 12,
    z: -252,
    radius: 62,
    biome: 'frozen',
    kind: 'frozen',
  },
  {
    id: 'ice_cavern',
    name: 'Glacier Maw',
    subtitle: 'Frozen Crystal Vault',
    x: -56,
    z: -288,
    radius: 38,
    biome: 'frozen',
    kind: 'cave',
  },
  {
    id: 'oakhaven_village',
    name: 'Oakhaven Hamlet',
    subtitle: 'Timber Settlement by the River',
    x: 38,
    z: 62,
    radius: 34,
    biome: 'forest',
    kind: 'village',
  },
  {
    id: 'duneward_outpost',
    name: 'Duneward Outpost',
    subtitle: 'Desert Trading Camp',
    x: -148,
    z: 22,
    radius: 32,
    biome: 'desert',
    kind: 'village',
  },
  {
    id: 'frostwatch_camp',
    name: 'Frostwatch',
    subtitle: 'Northern Border Village',
    x: 18,
    z: -168,
    radius: 34,
    biome: 'frozen',
    kind: 'village',
  },
  {
    id: 'elder_hollow_west',
    name: 'Elder Hollow Oak',
    subtitle: 'Root Cavern of Glowing Diamonds',
    x: -54,
    z: 18,
    radius: 22,
    biome: 'forest',
    kind: 'hollow_tree',
  },
  {
    id: 'elder_hollow_east',
    name: 'Heartwood Cavern',
    subtitle: 'Ancient Tree of Shimmering Gems',
    x: 86,
    z: 48,
    radius: 22,
    biome: 'forest',
    kind: 'hollow_tree',
  },
  {
    id: 'elder_hollow_north',
    name: 'Crownroot Hollow',
    subtitle: 'Highland Tree Vault',
    x: -18,
    z: -82,
    radius: 22,
    biome: 'mountain',
    kind: 'hollow_tree',
  },
];

export const BIOME_LABELS: Record<BiomeId, string> = {
  forest: 'Enchanted Forest',
  mountain: 'Highland Peaks',
  desert: 'Sunbaked Barrens',
  volcanic: 'Ashen Wastes',
  swamp: 'Whispering Swamp',
  frozen: 'Frozen Reaches',
};

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'medium',
  sensitivity: 1.0,
  invertY: false,
  muted: false,
  volume: 0.65,
  showTouchControls: false,
};

export const WATER_LEVEL = -1.15;
export const WORLD_RADIUS = 415;
export const TERRAIN_SIZE = 960;
export const CHUNK_SIZE = 120; // 8x8 seamless chunks across 960m world
export const CHUNK_GRID = TERRAIN_SIZE / CHUNK_SIZE;
