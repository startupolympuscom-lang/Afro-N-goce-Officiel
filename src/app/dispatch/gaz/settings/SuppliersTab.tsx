import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore, type CommandeKind, type GazSupplier } from '../../../../stores/useDispatchGazStore';
import { DISPATCH_COMPANIES } from '../../../../lib/dispatchCompanies';
import { Card, EmptyState, buttonPrimary, inputClass } from '../../../../components/dispatch/DispatchUI';

/** Text field saved when it loses focus (empty clears it). */
function Field({ label, value, onSave, placeholder, wide, type = 'text' }: { label: string; value?: string; onSave: (v: string) => void; placeholder?: string; wide?: boolean; type?: string }) {
  return (
    <label className={`block text-xs font-medium text-slate-500 ${wide ? 'sm:col-span-2' : ''}`}>{label}
      <input key={value ?? ''} type={type} defaultValue={value ?? ''} placeholder={placeholder}
        onBlur={(e) => { const v = e.target.value.trim(); if (v !== (value ?? '')) onSave(v); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={`${inputClass} mt-1 block w-full`} />
    </label>
  );
}

function PriceInput({ value, onSave, label }: { value?: number; onSave: (v: number) => void; label: string }) {
  return (
    <input key={value ?? 'empty'} type="number" inputMode="decimal" min={0} step="0.01" aria-label={label} defaultValue={value ?? ''} placeholder="—"
      onBlur={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v !== value) onSave(v); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      className={`${inputClass} w-28 text-right tabular-nums`} />
  );
}

function SupplierCard({ supplier }: { supplier: GazSupplier }) {
  const { brands, commandePrices = [], setCommandePrice, updateGazSupplier, deleteGazSupplier, commandes = [] } = useDispatchGazStore();
  const save = (patch: Partial<GazSupplier>) => updateGazSupplier(supplier.id, patch);
  const supplied = brands.filter((b) => !supplier.brandIds?.length || supplier.brandIds.includes(b.id));
  const priceOf = (kind: CommandeKind, brandId: string, category: string) => commandePrices.find((p) => p.brandId === brandId && p.category === category && (p.kind || 'gaz') === kind)?.price;
  const toggleBrand = (id: string) => {
    const current = supplier.brandIds || [];
    save({ brandIds: current.includes(id) ? current.filter((x) => x !== id) : [...current, id] });
  };
  const orders = new Set(commandes.filter((c) => c.supplierId === supplier.id).map((c) => c.bcNumber || c.id)).size;

  return (
    <Card title={supplier.name} subtitle={orders ? `${orders} bon(s) de commande` : 'Aucune commande pour le moment'}
      actions={<button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer ${supplier.name}`} title="Supprimer"
        onClick={() => { if (window.confirm(`Supprimer le fournisseur ${supplier.name} ? Ses bons de commande déjà émis gardent son nom.`)) deleteGazSupplier(supplier.id); }}><Trash2 className="h-4 w-4" /></button>}>
      <div className="space-y-5 p-5">
        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600">Coordonnées imprimées sur le bon de commande</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Raison sociale" value={supplier.name} onSave={(v) => (v ? save({ name: v }) : toast.error('La raison sociale est obligatoire.'))} wide />
            <Field label="Interlocuteur" value={supplier.contact} onSave={(v) => save({ contact: v || undefined })} placeholder="Nom du commercial" />
            <Field label="Téléphone" type="tel" value={supplier.phone} onSave={(v) => save({ phone: v || undefined })} />
            <Field label="Adresse" value={supplier.address} onSave={(v) => save({ address: v || undefined })} wide />
            <Field label="Ville" value={supplier.city} onSave={(v) => save({ city: v || undefined })} />
            <Field label="E-mail" type="email" value={supplier.email} onSave={(v) => save({ email: v || undefined })} />
            <Field label="ICE" value={supplier.ice} onSave={(v) => save({ ice: v || undefined })} />
            <Field label="RC" value={supplier.rc} onSave={(v) => save({ rc: v || undefined })} />
            <Field label="IF (identifiant fiscal)" value={supplier.ifiscal} onSave={(v) => save({ ifiscal: v || undefined })} />
            <Field label="Patente" value={supplier.patente} onSave={(v) => save({ patente: v || undefined })} />
            <Field label="Conditions de paiement" value={supplier.paymentTerms} onSave={(v) => save({ paymentTerms: v || undefined })} placeholder="ex : règlement le lundi et le jeudi" wide />
            <Field label="Notes internes (non imprimées)" value={supplier.notes} onSave={(v) => save({ notes: v || undefined })} wide />
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600">Notre code client chez ce fournisseur</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {DISPATCH_COMPANIES.map((c) => (
              <Field key={c.id} label={c.name} value={supplier.clientCodes?.[c.id]} onSave={(v) => save({ clientCodes: { ...(supplier.clientCodes || {}), [c.id]: v || undefined } })} />
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600">Marques livrées (proposées dans le formulaire de commande)</p>
          <div className="flex flex-wrap gap-2">
            {brands.map((b) => {
              const on = !!supplier.brandIds?.includes(b.id);
              return (
                <button key={b.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggleBrand(b.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ${on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-200 hover:ring-slate-400'}`}>{b.name}</button>
              );
            })}
          </div>
          {!supplier.brandIds?.length && <p className="mt-1 text-xs text-slate-500">Aucune marque cochée : toutes les marques sont proposées.</p>}
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600">Prix d'achat par défaut (MAD)</p>
          <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="bg-slate-50/60 text-xs text-slate-500">
                <tr><th className="px-4 py-2 text-left font-semibold">Produit</th><th className="px-3 py-2 text-right font-semibold">Recharge de gaz</th><th className="px-4 py-2 text-right font-semibold">Bouteille neuve</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplied.flatMap((b) => [...b.categories].sort((x, y) => (parseFloat(x) || 0) - (parseFloat(y) || 0)).map((cat) => (
                  <tr key={`${b.id}|${cat}`}>
                    <td className="px-4 py-2 font-medium text-slate-900">{b.name} <span className="text-slate-500">{cat}</span></td>
                    <td className="px-3 py-1.5 text-right"><PriceInput label={`Prix recharge ${b.name} ${cat}`} value={priceOf('gaz', b.id, cat)} onSave={(v) => setCommandePrice(b.id, cat, v, 'gaz')} /></td>
                    <td className="px-4 py-1.5 text-right"><PriceInput label={`Prix bouteille ${b.name} ${cat}`} value={priceOf('bouteille', b.id, cat)} onSave={(v) => setCommandePrice(b.id, cat, v, 'bouteille')} /></td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function SuppliersTab() {
  const { gazSuppliers = [], addGazSupplier } = useDispatchGazStore();
  const [name, setName] = useState('');
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (gazSuppliers.some((s) => s.name.toLowerCase() === n.toLowerCase())) { toast.error('Ce fournisseur existe déjà.'); return; }
    addGazSupplier({ id: `sup-${Date.now().toString(36)}`, name: n });
    setName('');
    toast.success(`${n} ajouté : complétez ses coordonnées, elles seront imprimées sur les bons de commande.`);
  };
  return (
    <div className="space-y-5">
      <Card title="Ajouter un fournisseur" bodyClass="p-4">
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <label className="block text-xs font-medium text-slate-500">Raison sociale<input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex : Afriquia Gaz" className={`${inputClass} mt-1 block w-64`} /></label>
          <button type="submit" className={buttonPrimary} disabled={!name.trim()}><Plus className="h-4 w-4" /> Ajouter le fournisseur</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">Chaque modification est enregistrée dès que vous quittez le champ.</p>
      </Card>
      {gazSuppliers.length === 0 ? <Card><EmptyState>Aucun fournisseur.</EmptyState></Card> : gazSuppliers.map((s) => <SupplierCard key={s.id} supplier={s} />)}
    </div>
  );
}
