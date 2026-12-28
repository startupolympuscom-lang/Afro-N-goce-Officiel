import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useFacturingStore } from '../../stores/useFacturingStore';
import { formatDH, type FactProduct } from '../../lib/facturing';
import { usePageMeta } from '../../lib/seo';
import { ProductModal } from './forms';
import { PageTitle, btnPrimary, cardCls, inputCls } from './ui';

export default function FacturingProductsPage() {
  usePageMeta({ title: 'Produits | Afro Facturing' });
  const { products, deleteProduct } = useFacturingStore();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<FactProduct | 'new' | null>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => !q || `${p.designation} ${p.description} ${p.reference}`.toLowerCase().includes(q))
      .sort((a, b) => a.designation.localeCompare(b.designation, 'fr'));
  }, [products, search]);

  const remove = (p: FactProduct) => {
    if (!window.confirm(`Supprimer ${p.designation} du catalogue ?\nLes documents existants ne changent pas.`)) return;
    deleteProduct(p.id);
    toast.success('Produit supprimé');
  };

  return (
    <div>
      <PageTitle title="Produits" subtitle="Votre catalogue : désignation, description et prix repris automatiquement sur les documents."
        actions={<button type="button" className={btnPrimary} onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Nouveau produit</button>} />
      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Désignation, référence…" aria-label="Rechercher un produit" className={`${inputCls} pl-9`} />
      </div>
      {rows.length === 0 ? (
        <div className={`${cardCls} p-10 text-center text-sm text-slate-500`}>
          {products.length ? 'Aucun produit ne correspond.' : 'Aucun produit pour l’instant. Ajoutez vos produits et prestations avec leur prix HT et leur TVA.'}
        </div>
      ) : (
        <div className={`${cardCls} overflow-hidden`}>
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Désignation</th>
                <th className="hidden px-4 py-3 sm:table-cell">Unité</th>
                <th className="px-4 py-3 text-right">Prix HT</th>
                <th className="hidden px-4 py-3 text-right sm:table-cell">TVA</th>
                <th className="hidden px-4 py-3 text-right sm:table-cell">Prix TTC</th>
                <th className="w-20 px-2 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{p.designation}</div>
                    {(p.description || p.reference) && <div className="text-xs text-slate-500">{[p.reference, p.description].filter(Boolean).join(' · ')}</div>}
                    <div className="text-xs text-slate-500 sm:hidden">TVA {p.tva} % · {formatDH(p.priceHT * (1 + p.tva / 100))} TTC</div>
                  </td>
                  <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">{p.unit}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900">{formatDH(p.priceHT)}</td>
                  <td className="hidden px-4 py-3 text-right text-slate-600 sm:table-cell">{p.tva} %</td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600 sm:table-cell">{formatDH(p.priceHT * (1 + p.tva / 100))}</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right">
                    <button type="button" onClick={() => setEditing(p)} aria-label={`Modifier ${p.designation}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-4 w-4" /></button>
                    <button type="button" onClick={() => remove(p)} aria-label={`Supprimer ${p.designation}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <ProductModal product={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
