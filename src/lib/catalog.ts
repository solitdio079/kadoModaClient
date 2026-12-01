import { z } from 'zod';

export const colorVariantSchema = z.object({ id: z.string(), color: z.string(), images: z.array(z.string()).optional(), sharedStock: z.number().int().nonnegative().optional(), sizes: z.array(z.object({ size: z.string(), quantity: z.number().int().nonnegative() })) });
export type ColorVariant = z.infer<typeof colorVariantSchema>;

export const productSchema = z.object({
  id: z.number().int(), name: z.string(), details: z.string(),
  sizes: z.array(z.string()), stock: z.number().int().nonnegative(),
  price: z.number().int().nonnegative(), // integer kuruş, never floating-point totals
  images: z.array(z.string()).min(1), category: z.string(), categoryId: z.number().int().optional(), color: z.string(),
  colorVariants: z.array(colorVariantSchema).optional(), selectedColorId: z.string().optional(), mergedProducts: z.array(z.object({ id: z.number().int() })).optional(),
  originalPrice: z.number().int().nonnegative().optional(), label: z.string().optional(), demo: z.boolean(),
});
export type Product = z.infer<typeof productSchema>;
export const money = (kurus: number) => new Intl.NumberFormat('tr-TR', {
  style: 'currency', currency: 'TRY', maximumFractionDigits: 2,
}).format(kurus / 100);

export const normalizeSearch = (value: string) => value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

export function filterProducts(products: Product[], filters: { q?: string; category?: string; size?: string; sort?: string }) {
  const terms = normalizeSearch(filters.q ?? '').trim().split(/\s+/).filter(Boolean);
  const result = products.filter(p =>
    terms.every(term => normalizeSearch(`${p.name} ${p.category} ${p.color}`).includes(term)) &&
    (!filters.category || p.category === filters.category) &&
    (!filters.size || (p.colorVariants?.length ? p.colorVariants.some(v => v.sizes.some(s => s.size === filters.size && (v.sharedStock ?? s.quantity) > 0)) : p.sizes.includes(filters.size))),
  );
  if (filters.sort === 'price-asc') result.sort((a, b) => a.price - b.price);
  if (filters.sort === 'price-desc') result.sort((a, b) => b.price - a.price);
  if (filters.sort === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  return result;
}

const apiProductSchema = z.object({
  id: z.number().int(), name: z.string(), details: z.string(), sizes: z.array(z.string()),
  total_qty: z.number().int().nonnegative(), price: z.union([z.string(), z.number()]),
  images: z.array(z.string()), variant: z.string(),
  categoryId: z.number().int().optional(),
  category: z.object({ name: z.string() }).nullable().optional(),
  campaign: z.object({ name: z.string(), discount: z.number().int().min(0).max(100) }).nullable().optional(),
  mergedProducts: z.array(z.object({ id: z.number().int() })).optional(), isDemo: z.boolean().optional(), colorVariants: z.array(colorVariantSchema).optional(),
});

export function parseApiProducts(body: unknown): Product[] {
  return z.object({ data: z.array(apiProductSchema) }).parse(body).data.map(p => {
    const price = Math.round(Number(p.price) * 100);
    if (!Number.isSafeInteger(price) || price < 0) throw new Error('Invalid price');
    return {
      id: p.id, mergedProducts: p.mergedProducts, colorVariants: p.colorVariants?.map(v => ({ ...v, images: v.images?.map(image => /^https:\/\//.test(image) ? image : `/api/${encodeURIComponent(image)}`) })), name: p.name, details: p.details, sizes: p.sizes, stock: p.total_qty, price: Math.round(price * (100 - (p.campaign?.discount ?? 0)) / 100),
      originalPrice: p.campaign?.discount ? price : undefined,
      label: p.isDemo ? 'Örnek ürün' : p.campaign?.discount ? `%${p.campaign.discount} indirim` : undefined,
      images: p.images.length ? p.images.map(image => {
        if (/^https:\/\//.test(image)) return image;
        return `/api/${encodeURIComponent(image)}`;
      }) : ['/assets/product-placeholder.svg'],
      category: p.category?.name ?? 'Koleksiyon', categoryId: p.categoryId, color: p.variant, demo: false,
    };
  });
}

// A selected snapshot keeps the shared product ID, price and content.
export function selectColor(product: Product, colorId?: string): Product {
  const variant = product.colorVariants?.find(v => v.id === colorId);
  if (!variant) return product;
  return { ...product, selectedColorId: variant.id, color: variant.color, sizes: variant.sizes.map(s => s.size), images: variant.images?.length ? variant.images : product.images, stock: variant.sharedStock ?? variant.sizes.reduce((n, s) => n + s.quantity, 0) };
}
export function sizeStock(product: Product, size: string): number {
  if (!product.colorVariants?.length) return product.sizes.includes(size) ? product.stock : 0;
  const color = product.colorVariants.find(v => v.id === product.selectedColorId);
  return color?.sizes.some(s => s.size === size) ? color.sharedStock ?? color.sizes.find(s => s.size === size)!.quantity : 0;
}

export function sharedColorStock(product: Product) {
  return product.colorVariants?.find(v => v.id === product.selectedColorId)?.sharedStock !== undefined;
}
