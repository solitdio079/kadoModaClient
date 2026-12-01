import { describe, it, expect } from 'vitest';
import { parseApiProducts, selectColor, sizeStock, filterProducts } from '../src/lib/catalog';
import { addCartLine, lineKey, reconcileCart, useShop } from '../src/stores/shop';
const variants = [{ id: 'black', color: 'Siyah', sizes: [{ size: 'S', quantity: 1 }, { size: 'M', quantity: 0 }] }, { id: 'blue', color: 'Mavi', sizes: [{ size: 'M', quantity: 3 }] }];
const product = parseApiProducts({ data: [{ id: 23, name: 'Elbise', details: 'Ortak açıklama', sizes: ['S', 'M'], total_qty: 4, price: '100', images: [], variant: 'Siyah, Mavi', colorVariants: variants }] })[0];
describe('Color and size inventory', () => {
 it('keeps one product while switching available sizes and stock', () => {
  expect(product.id).toBe(23);
  const black = selectColor(product, 'black'); const blue = selectColor(product, 'blue');
  expect(black.sizes).toEqual(['S', 'M']); expect(blue.sizes).toEqual(['M']);
  expect(sizeStock(black, 'M')).toBe(0); expect(sizeStock(blue, 'M')).toBe(3);
  expect(black.details).toBe(blue.details); expect(black.price).toBe(blue.price);
  expect(filterProducts([product], { size: 'M' })).toHaveLength(1);
 });
 it('requires a color and rejects unavailable combinations and overstock', () => {
  expect(addCartLine([], product, 'S')).toBeNull();
  const black = selectColor(product, 'black'), blue = selectColor(product, 'blue');
  expect(addCartLine([], black, 'M')).toBeNull(); expect(addCartLine([], blue, 'S')).toBeNull();
  const one = addCartLine([], black, 'S')!;
  expect(addCartLine(one, black, 'S')).toBeNull();
  const two = addCartLine(one, blue, 'M')!;
  expect(two).toHaveLength(2); expect(lineKey(black, 'M')).not.toBe(lineKey(blue, 'M'));
  useShop.setState({ lines: two }); expect(useShop.getState().quantity(lineKey(blue, 'M'), 3)).toBe(true); expect(useShop.getState().quantity(lineKey(blue, 'M'), 4)).toBe(false);
 });
 it('reconciles removed colors, changed names and size stock without substitution', () => {
  const lines = addCartLine(addCartLine([], selectColor(product, 'black'), 'S')!, selectColor(product, 'blue'), 'M')!;
  const updated = { ...product, colorVariants: [{ ...variants[1], color: 'Lacivert', sizes: [{ size: 'M', quantity: 1 }] }] };
  const result = reconcileCart(lines.map(l => ({ ...l, quantity: 3 })), [updated], false);
  expect(result).toHaveLength(1); expect(result[0].product.color).toBe('Lacivert'); expect(result[0].quantity).toBe(1);
 });
});

it('preserves pooled legacy stock across sizes, color photos and old product aliases', () => {
 const pooled = { ...product, mergedProducts: [{ id: 99 }], colorVariants: [{ id: 'p99', color: 'Mavi', images: ['/api/blue.webp'], sharedStock: 2, sizes: [{ size: 'S', quantity: 0 }, { size: 'M', quantity: 0 }] }] };
 const blue = selectColor(pooled, 'p99'); expect(blue.images).toEqual(['/api/blue.webp']); expect(blue.stock).toBe(2);
 const one = addCartLine([], blue, 'S')!; const two = addCartLine(one, blue, 'M')!; expect(addCartLine(two, blue, 'S')).toBeNull();
 useShop.setState({lines:two}); expect(useShop.getState().quantity(lineKey(blue, 'M'),2)).toBe(false);
 const legacy = [{product:{...product,id:99,colorVariants:undefined},size:'S',quantity:2}];
 const updated = reconcileCart(legacy,[pooled],false); expect(updated[0].product.id).toBe(product.id); expect(updated[0].product.selectedColorId).toBe('p99'); expect(updated[0].quantity).toBe(2);
});
