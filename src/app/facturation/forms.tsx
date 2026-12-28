import React, { useState } from 'react';
import { toast } from 'sonner';
import { useFacturingStore } from '../../stores/useFacturingStore';
import { TVA_RATES, UNITS, formatDH, type FactClient, type FactProduct } from '../../lib/facturing';
import { Field, Modal, btnPrimary, btnSecondary, inputCls, textareaCls } from './ui';

const emptyClient = { name: '', contact: '', phone: '', email: '', address: '', city: '', ice: '', ifiscal: '', rc: '', notes: '' };

/** Create or edit a client. */
export function ClientModal({ client, onClose, onSaved }: { client?: FactClient; onClose: () => void; onSaved?: (c: FactClient) => void }) {
  const { addClient, updateClient } = useFacturingStore();
  const [f, setF] = useState(() => (client ? { ...emptyClient, ...client } : emptyClient));
  const set = (k: keyof typeof emptyClient) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) { toast.error('Le nom du client est obligatoire.'); return; }
    const data = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as typeof emptyClient;
    if (data.ice && !/^\d{15}$/.test(data.ice.replace(/\s/g, ''))) toast.warning("L'ICE compte normalement 15 chiffres.");
    if (client) {
      updateClient(client.id, data);
      onSaved?.({ ...client, ...data });
    } else {
      const created = addClient(data); // not inside onSaved?.(…): that would skip it when there is no callback
      onSaved?.(created);
    }
    toast.success(client ? 'Client modifié' : 'Client ajouté');
    onClose();
  };
  return (
    <Modal title={client ? 'Modifier le client' : 'Nouveau client'} onClose={onClose} wide
      footer={<><button type="button" className={btnSecondary} onClick={onClose}>Annuler</button><button type="submit" form="fact-client-form" className={btnPrimary}>Enregistrer</button></>}>
      <form id="fact-client-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Nom ou raison sociale *" htmlFor="cl-name" className="sm:col-span-2"><input id="cl-name" autoFocus value={f.name} onChange={set('name')} className={inputCls} placeholder="Ex : Station Al Amal SARL" /></Field>
        <Field label="Contact" htmlFor="cl-contact"><input id="cl-contact" value={f.contact} onChange={set('contact')} className={inputCls} placeholder="Nom de l'interlocuteur" /></Field>
        <Field label="Téléphone" htmlFor="cl-phone"><input id="cl-phone" type="tel" value={f.phone} onChange={set('phone')} className={inputCls} /></Field>
        <Field label="Email" htmlFor="cl-email" className="sm:col-span-2"><input id="cl-email" type="email" value={f.email} onChange={set('email')} className={inputCls} /></Field>
        <Field label="Adresse" htmlFor="cl-address"><input id="cl-address" value={f.address} onChange={set('address')} className={inputCls} /></Field>
        <Field label="Ville" htmlFor="cl-city"><input id="cl-city" value={f.city} onChange={set('city')} className={inputCls} /></Field>
        <Field label="ICE" htmlFor="cl-ice" hint="15 chiffres, obligatoire sur les factures entre entreprises."><input id="cl-ice" inputMode="numeric" value={f.ice} onChange={set('ice')} className={inputCls} /></Field>
        <Field label="Identifiant fiscal (IF)" htmlFor="cl-if"><input id="cl-if" value={f.ifiscal} onChange={set('ifiscal')} className={inputCls} /></Field>
        <Field label="Registre de commerce (RC)" htmlFor="cl-rc"><input id="cl-rc" value={f.rc} onChange={set('rc')} className={inputCls} /></Field>
        <Field label="Notes internes" htmlFor="cl-notes" className="sm:col-span-2"><textarea id="cl-notes" rows={2} value={f.notes} onChange={set('notes')} className={textareaCls} /></Field>
      </form>
    </Modal>
  );
}

const emptyProduct = { designation: '', description: '', reference: '', unit: 'Unité', priceHT: '', tva: '20' };

/** Create or edit a catalogue product. */
export function ProductModal({ product, onClose, onSaved }: { product?: FactProduct; onClose: () => void; onSaved?: (p: FactProduct) => void }) {
  const { addProduct, updateProduct } = useFacturingStore();
  const [f, setF] = useState(() => (product
    ? { designation: product.designation, description: product.description, reference: product.reference, unit: product.unit || 'Unité', priceHT: String(product.priceHT), tva: String(product.tva) }
    : emptyProduct));
  const set = (k: keyof typeof emptyProduct) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const price = parseFloat(f.priceHT.replace(',', '.'));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.designation.trim()) { toast.error('La désignation est obligatoire.'); return; }
    if (!Number.isFinite(price) || price < 0) { toast.error('Saisissez un prix HT valide.'); return; }
    const data = { designation: f.designation.trim(), description: f.description.trim(), reference: f.reference.trim(), unit: f.unit, priceHT: Math.round(price * 100) / 100, tva: Number(f.tva) };
    if (product) {
      updateProduct(product.id, data);
      onSaved?.({ ...product, ...data });
    } else {
      const created = addProduct(data);
      onSaved?.(created);
    }
    toast.success(product ? 'Produit modifié' : 'Produit ajouté');
    onClose();
  };
  return (
    <Modal title={product ? 'Modifier le produit' : 'Nouveau produit'} onClose={onClose} wide
      footer={<><button type="button" className={btnSecondary} onClick={onClose}>Annuler</button><button type="submit" form="fact-product-form" className={btnPrimary}>Enregistrer</button></>}>
      <form id="fact-product-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Désignation *" htmlFor="pr-des" className="sm:col-span-2"><input id="pr-des" autoFocus value={f.designation} onChange={set('designation')} className={inputCls} placeholder="Ex : Recharge gaz butane 12 kg" /></Field>
        <Field label="Description" htmlFor="pr-desc" className="sm:col-span-2" hint="Imprimée sous la désignation, en petit."><textarea id="pr-desc" rows={2} value={f.description} onChange={set('description')} className={textareaCls} /></Field>
        <Field label="Référence" htmlFor="pr-ref"><input id="pr-ref" value={f.reference} onChange={set('reference')} className={inputCls} placeholder="Facultatif" /></Field>
        <Field label="Unité" htmlFor="pr-unit">
          <select id="pr-unit" value={f.unit} onChange={set('unit')} className={inputCls}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
        </Field>
        <Field label="Prix unitaire HT (DH) *" htmlFor="pr-price"><input id="pr-price" inputMode="decimal" value={f.priceHT} onChange={set('priceHT')} className={`${inputCls} text-right`} placeholder="0,00" /></Field>
        <Field label="TVA" htmlFor="pr-tva" hint={Number.isFinite(price) ? `Prix TTC : ${formatDH(price * (1 + Number(f.tva) / 100))}` : undefined}>
          <select id="pr-tva" value={f.tva} onChange={set('tva')} className={inputCls}>{TVA_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}</select>
        </Field>
      </form>
    </Modal>
  );
}
