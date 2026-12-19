import {
  Backpack,
  Beef,
  Bone,
  Cherry,
  Fish,
  Flame,
  Gem,
  Leaf,
  Mountain,
  Shield,
  Snowflake,
  Sparkles,
  Trees,
  X,
} from 'lucide-react';
import { ITEM_DEFS, ItemId } from '../types/game';

interface InventoryPanelProps {
  inventory: Partial<Record<ItemId, number>>;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  onConsume: (itemId: ItemId) => void;
  onClose: () => void;
}

export function ItemIcon({ itemId, className = 'h-5 w-5' }: { itemId: ItemId; className?: string }) {
  switch (itemId) {
    case 'wood':
      return <Trees className={`${className} text-[#b88a5a]`} />;
    case 'stone':
      return <Mountain className={`${className} text-[#9ea6b2]`} />;
    case 'fiber':
      return <Leaf className={`${className} text-[#79b86c]`} />;
    case 'herb':
      return <Leaf className={`${className} text-[#4ede7b]`} />;
    case 'berries':
      return <Cherry className={`${className} text-[#e05874]`} />;
    case 'mushroom':
      return <Sparkles className={`${className} text-[#6fe8fa]`} />;
    case 'fish':
      return <Fish className={`${className} text-[#62c5f0]`} />;
    case 'meat':
      return <Beef className={`${className} text-[#d67058]`} />;
    case 'hide':
      return <Shield className={`${className} text-[#9e7454]`} />;
    case 'bone':
      return <Bone className={`${className} text-[#ded7c4]`} />;
    case 'crystal':
      return <Gem className={`${className} text-[#76efff]`} />;
    case 'diamond':
      return <Gem className={`${className} text-[#d6f8ff] drop-shadow-[0_0_6px_rgba(124,244,255,0.85)]`} />;
    case 'dragon_ember':
      return <Flame className={`${className} text-[#ff7336]`} />;
    case 'obsidian':
      return <Mountain className={`${className} text-[#b06b5a]`} />;
    case 'frost_shard':
      return <Snowflake className={`${className} text-[#8be6ff]`} />;
  }
}

export function InventoryPanel({
  inventory,
  health,
  maxHealth,
  stamina,
  maxStamina,
  onConsume,
  onClose,
}: InventoryPanelProps) {
  const entries = (Object.keys(ITEM_DEFS) as ItemId[]).map((id) => ({
    def: ITEM_DEFS[id],
    count: inventory[id] ?? 0,
  }));

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.84)' }}
      onClick={onClose}
    >
      <div
        className="flex max-h-[calc(100dvh-20px)] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#c9a461]/40 text-[#ebe6dc] shadow-2xl"
        style={{ backgroundColor: 'rgba(12, 17, 24, 0.97)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Backpack className="h-4 w-4 text-[#e2b86f]" />
            <h2 className="font-display text-sm tracking-[0.12em] text-[#f5efe2] sm:text-base">Backpack</h2>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
            <span className="text-[#e07b6e]">HP {Math.round(health)}/{maxHealth}</span>
            <span className="text-[#e2b86f]">SP {Math.round(stamina)}/{maxStamina}</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close backpack"
              className="flex h-8 w-8 items-center justify-center rounded border border-white/15 text-[#ebe6dc]/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Item Grid */}
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3 sm:gap-2.5 sm:p-4">
          {entries.map(({ def, count }) => {
            const isFood = def.category === 'food';
            const canUse = isFood && count > 0;
            return (
              <div
                key={def.id}
                className={`flex flex-col justify-between rounded border p-2.5 ${
                  count > 0
                    ? 'border-white/15 bg-white/5'
                    : 'border-white/8 bg-black/20 opacity-45'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-black/35">
                      <ItemIcon itemId={def.id} className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-[#f5efe2]">{def.name}</div>
                      <div className="text-[10px] capitalize text-[#ebe6dc]/50">{def.category}</div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#e2b86f]">
                    {count}
                  </span>
                </div>

                {isFood && (
                  <button
                    type="button"
                    disabled={!canUse}
                    onClick={() => onConsume(def.id)}
                    className={`mt-2 w-full rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                      canUse
                        ? 'bg-[#c9a461] text-[#0b1016] hover:bg-[#e2b86f]'
                        : 'bg-white/10 text-[#ebe6dc]/40'
                    }`}
                  >
                    Use (+{def.heal ?? 0} HP / +{def.stamina ?? 0} SP)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
