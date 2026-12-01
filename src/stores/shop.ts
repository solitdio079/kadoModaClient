import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { z } from 'zod';
import { productSchema, selectColor, sizeStock, sharedColorStock, type Product } from '../lib/catalog';

export const lineSchema = z.object({ product: productSchema, size: z.string(), quantity: z.number().int().min(1).max(99) });
export type CartLine = z.infer<typeof lineSchema>;
export const lineKey = (product: Product, size: string) => `${product.demo ? 'demo' : 'live'}:${product.id}:${product.selectedColorId ? product.selectedColorId + ':' : ''}${size}`;
export const cartTotal = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);

export function addCartLine(lines: CartLine[], product: Product, size: string): CartLine[] | null {
  if (!product.sizes.includes(size) || sizeStock(product, size) < 1) return null;
  const total = lines.filter(l => l.product.id === product.id && l.product.demo === product.demo && (!product.colorVariants?.length || (l.product.selectedColorId === product.selectedColorId && (sharedColorStock(product) || l.size === size)))).reduce((n, l) => n + l.quantity, 0);
  if (total >= Math.min(sizeStock(product, size), 99)) return null;
  const key = lineKey(product, size);
  const existing = lines.find(l => lineKey(l.product, l.size) === key);
  return existing ? lines.map(l => lineKey(l.product, l.size) === key ? { ...l, product, quantity: l.quantity + 1 } : l)
    : [...lines, { product, size, quantity: 1 }];
}

// Refresh browser-local cart snapshots after successful catalog loads. Deleted
// products/sizes are removed and quantities are capped across all sizes.
export function reconcileCart(lines: CartLine[], products: Product[], demo: boolean): CartLine[] {
  const byId = new Map(products.flatMap(p => [[p.id, p] as const, ...(p.mergedProducts ?? []).map(alias => [alias.id, p] as const)]));
  const used = new Map<string, number>();
  return lines.flatMap(line => {
    if (line.product.demo !== demo) return [line];
    const base = byId.get(line.product.id);
    const product = base ? selectColor(base, line.product.selectedColorId ?? (base.colorVariants?.some(v => v.id === `p${line.product.id}`) ? `p${line.product.id}` : undefined)) : undefined;
    if (!product || !product.sizes.includes(line.size)) return [];
    const stockKey = product.colorVariants?.length ? sharedColorStock(product) ? `${product.id}:${product.selectedColorId}` : lineKey(product, line.size) : String(product.id);
    const available = Math.max(0, Math.min(sizeStock(product, line.size), 99) - (used.get(stockKey) ?? 0));
    const quantity = Math.min(line.quantity, available);
    if (!quantity) return [];
    used.set(stockKey, (used.get(stockKey) ?? 0) + quantity);
    return [{ ...line, product, quantity }];
  });
}

interface ShopState {
  lines: CartLine[]; favorites: number[];
  add: (product: Product, size: string) => boolean;
  quantity: (key: string, quantity: number) => boolean;
  remove: (key: string) => void;
  toggleFavorite: (id: number) => void;
  reconcile: (products: Product[], demo: boolean) => void;
}

export const useShop = create<ShopState>()(persist((set, get) => ({
  lines: [], favorites: [],
  reconcile: (products, demo) => {
    const aliases = new Map(products.flatMap(p => (p.mergedProducts ?? []).map(alias => [alias.id, p.id] as const)));
    set({ lines: reconcileCart(get().lines, products, demo), favorites: [...new Set(get().favorites.map(id => aliases.get(id) ?? id))] });
  },
  add: (product, size) => {
    const lines = addCartLine(get().lines, product, size);
    if (!lines) return false;
    set({ lines }); return true;
  },
  quantity: (key, quantity) => {
    const line = get().lines.find(l => lineKey(l.product, l.size) === key);
    if (!line || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return false;
    const others = get().lines.filter(l => l.product.id === line.product.id && l.product.demo === line.product.demo && lineKey(l.product, l.size) !== key && (!line.product.colorVariants?.length || l.product.selectedColorId === line.product.selectedColorId)).reduce((sum, l) => sum + l.quantity, 0);
    if (quantity + (line.product.colorVariants?.length && !sharedColorStock(line.product) ? 0 : others) > sizeStock(line.product, line.size)) return false;
    set({ lines: get().lines.map(l => lineKey(l.product, l.size) === key ? { ...l, quantity } : l) }); return true;
  },
  remove: key => set({ lines: get().lines.filter(l => lineKey(l.product, l.size) !== key) }),
  toggleFavorite: id => set({ favorites: get().favorites.includes(id) ? get().favorites.filter(x => x !== id) : [...get().favorites, id] }),
}), {
  name: 'kadomoda-shop-v1', version: 1,
  storage: createJSONStorage(() => localStorage),
  partialize: ({ lines, favorites }) => ({ lines, favorites }),
  merge: (persisted, current) => {
    const parsed = z.object({ lines: z.array(lineSchema).max(200), favorites: z.array(z.number().int()).max(1000) }).safeParse(persisted);
    return parsed.success ? { ...current, ...parsed.data } : current;
  },
}));
