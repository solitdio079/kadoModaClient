import { useMemo, useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Modal } from './Editors';
import { apiRequest, errorMessage } from '../../lib/api';
import { type AdminProduct } from '../../lib/admin';
import { colorVariantSchema } from '../../lib/catalog';
const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
const previewSchema = z.object({ primaryId: z.number(), productIds: z.array(z.number()), fingerprint: z.string(), name: z.string(), sharedDetails: z.string().optional(), total_qty: z.number(), descriptionDiffers: z.boolean(), colors: z.array(colorVariantSchema), sources: z.array(z.object({ id: z.number(), details: z.string() })) });
type Preview = z.infer<typeof previewSchema>;
export function MergeProducts({ products, token, close, saved }: { products: AdminProduct[]; token: string; close: () => void; saved: () => void }) {
 const groups = useMemo(() => {
  const map = new Map<string, AdminProduct[]>();
  for (const p of products) map.set(key(p.name), [...(map.get(key(p.name)) ?? []), p]);
  return [...map.values()].filter(rows => rows.length > 1);
 }, [products]);
 const [group, setGroup] = useState<AdminProduct[] | null>(null);
 const [preview, setPreview] = useState<Preview | null>(null);
 const [busy, setBusy] = useState(false), [failure, setFailure] = useState<string | null>(null);
 async function inspect(rows: AdminProduct[], primaryId = rows[0].id) {
  setGroup(rows); setPreview(null); setFailure(null); setBusy(true);
  try { const body = await apiRequest<{ data: unknown }>('/product/merge/preview', { token, method: 'POST', body: JSON.stringify({ productIds: rows.map(p => p.id), primaryId }) }); setPreview(previewSchema.parse(body.data)); }
  catch (e) { setFailure(errorMessage(e)); } finally { setBusy(false); }
 }
 async function merge() {
  if (!preview) return;
  setBusy(true); setFailure(null);
  try { await apiRequest('/product/merge', { token, method: 'POST', body: JSON.stringify({ productIds: preview.productIds, primaryId: preview.primaryId, fingerprint: preview.fingerprint }) }); toast.success('Renkler tek üründe birleştirildi.'); saved(); }
  catch (e) { setPreview(null); setFailure(errorMessage(e)); } finally { setBusy(false); }
 }
 return <Modal title="Aynı adlı ürünleri birleştir" close={close} busy={busy}><div className="admin-fields"><p>Aynı adlı ürünleri renk seçenekleriyle tek ürün altında toplayın. Eski kayıtlar ve görseller korunur; mağazada yalnızca ana ürün gösterilir.</p>{!group ? groups.length ? groups.map(rows => <button key={rows[0].id} className="btn btn-outline merge-group" disabled={busy} onClick={() => inspect(rows)}><strong>{rows[0].name}</strong><span>{rows.map(p => p.variant).join(' · ')}</span></button>) : <p>Aynı adlı ürün bulunamadı.</p> : <><button className="text-link" disabled={busy} onClick={() => { setGroup(null); setPreview(null); setFailure(null); }}>Diğer grupları gör</button><h3>{group[0].name}</h3><label className="admin-field">Ortak açıklamanın alınacağı ana ürün<select className="select" disabled={busy} value={preview?.primaryId ?? group[0].id} onChange={e => inspect(group, Number(e.target.value))}>{group.map(p => <option key={p.id} value={p.id}>#{p.id} · {p.variant}</option>)}</select></label>{preview && <><p className="notice">{preview.colors.length} renk · {preview.total_qty} adet toplam stok. Fiyat, kategori ve kampanya kontrol edildi.</p>{preview.descriptionDiffers && <p className="notice">Açıklamalar farklı. Seçtiğiniz ana ürünün açıklaması kullanılacak; diğer açıklamalar eski kayıtlarda korunacak.</p>}<p>{preview.sharedDetails ?? preview.sources.find(p => p.id === preview.primaryId)?.details}</p>{preview.colors.map(color => <article className="color-inventory-card" key={color.id}><h4>{color.color}</h4><div className="admin-previews">{color.images?.map(src => <img key={src} src={`/api/${encodeURIComponent(src)}`} alt={`${color.color} görseli`} />)}</div><p>{color.sharedStock !== undefined ? `${color.sharedStock} adet renk toplamı · Bedenlere dağıtılmamış` : `${color.sizes.reduce((n, s) => n + s.quantity, 0)} adet`}</p><p>Bedenler: {color.sizes.map(s => color.sharedStock === undefined ? `${s.size}: ${s.quantity}` : s.size).join(' · ')}</p></article>)}<button className="btn btn-primary" disabled={busy} onClick={merge}>Renkleri birleştir</button></>}{busy && <p role="status">Kontrol ediliyor…</p>}</>}{failure && <p className="field-error" role="alert">{failure}</p>}</div></Modal>;
}
