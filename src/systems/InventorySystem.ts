import { ITEM_DEFS, ItemId } from '../types/game';

/**
 * Manages player resources, loot drops, food consumption, and building costs.
 */
export class InventorySystem {
  private readonly items: Partial<Record<ItemId, number>> = {
    // Starter camp supplies so the player can immediately test crafting/building too
    wood: 8,
    stone: 4,
    fiber: 3,
    berries: 2,
  };

  public add(id: ItemId, amount = 1): void {
    if (amount <= 0) return;
    this.items[id] = (this.items[id] ?? 0) + amount;
  }

  public get(id: ItemId): number {
    return this.items[id] ?? 0;
  }

  public hasAll(cost: Partial<Record<ItemId, number>>): boolean {
    for (const [k, v] of Object.entries(cost)) {
      if ((this.items[k as ItemId] ?? 0) < (v ?? 0)) return false;
    }
    return true;
  }

  public consume(cost: Partial<Record<ItemId, number>>): boolean {
    if (!this.hasAll(cost)) return false;
    for (const [k, v] of Object.entries(cost)) {
      const id = k as ItemId;
      const next = (this.items[id] ?? 0) - (v ?? 0);
      if (next <= 0) delete this.items[id];
      else this.items[id] = next;
    }
    return true;
  }

  public consumeFood(id: ItemId): { heal: number; stamina: number } | null {
    const def = ITEM_DEFS[id];
    if (!def || def.category !== 'food' || this.get(id) <= 0) return null;
    this.consume({ [id]: 1 });
    return { heal: def.heal ?? 0, stamina: def.stamina ?? 0 };
  }

  public snapshot(): Partial<Record<ItemId, number>> {
    return { ...this.items };
  }
}
