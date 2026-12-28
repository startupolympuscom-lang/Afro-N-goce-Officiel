import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Eye, ImagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useFacturingStore } from '../../stores/useFacturingStore';
import { missingCompanyFields, todayKey, addDays, type FactCompany, type FactDocument } from '../../lib/facturing';
import { buildFacturingPdf } from '../../lib/facturingPdf';
import { usePageMeta } from '../../lib/seo';
import { Field, PageTitle, btnPrimary, btnSecondary, cardCls, inputCls, textareaCls } from './ui';

/** Fits the logo in 600×240 px; large images become JPEG so the saved data stays small. */
async function readLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 600 / img.naturalWidth, 240 / img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const g = canvas.getContext('2d')!;
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    let data = canvas.toDataURL('image/png');
    if (data.length > 180_000) {
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      data = canvas.toDataURL('image/jpeg', 0.85);
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const sampleInvoice = (c: FactCompany): FactDocument => ({
  id: 'apercu', type: 'facture', number: `FA-${c.code}-${todayKey().slice(2, 4)}-0000`, companyId: c.id, clientId: '',
  client: { name: 'Client exemple SARL', contact: '', phone: '05 00 00 00 00', email: '', address: '1 avenue Mohammed V', city: 'Meknès', ice: '000000000000000', ifiscal: '', rc: '' },
  date: todayKey(), dueDate: addDays(todayKey(), c.dueDays), subject: 'Aperçu des informations de la société',
  lines: [{ id: 'l1', designation: 'Produit exemple', description: 'Description du produit', unit: 'Unité', quantity: 10, unitPrice: 100, tva: 20 }],
  paymentTerms: c.paymentTerms, payments: [], createdAt: '', updatedAt: '',
});

type TextKey = Exclude<keyof FactCompany, 'id' | 'logo' | 'dueDays' | 'quoteDays'>;

export default function FacturingCompaniesPage() {
  usePageMeta({ title: 'Sociétés | Afro Facturing' });
  const { companies, updateCompany } = useFacturingStore();
  const [params, setParams] = useSearchParams();
  const selected = companies.find((c) => c.id === params.get('societe')) || companies[0];
  // Edits of the selected company; switching company simply ignores a draft that belongs to another one.
  const [edits, setEdits] = useState<FactCompany | null>(null);
  const draft = edits && edits.id === selected.id ? edits : selected;
  const setDraft = (next: FactCompany | ((d: FactCompany) => FactCompany)) => setEdits((prev) => {
    const cur = prev && prev.id === selected.id ? prev : selected;
    return typeof next === 'function' ? next(cur) : next;
  });

  const dirty = JSON.stringify(draft) !== JSON.stringify(selected);
  const missing = missingCompanyFields(draft);
  const set = (k: TextKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const text = (k: TextKey, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> & { hint?: string; span?: boolean } = {}) => {
    const { hint, span, ...rest } = extra;
    return (
      <Field label={label} htmlFor={`co-${k}`} hint={hint} className={span ? 'sm:col-span-2' : ''}>
        <input id={`co-${k}`} value={String(draft[k] ?? '')} onChange={set(k)} className={inputCls} {...rest} />
      </Field>
    );
  };

  const choose = (id: string) => {
    if (dirty && !window.confirm('Les modifications non enregistrées seront perdues. Continuer ?')) return;
    setEdits(null);
    setParams({ societe: id });
  };
  const save = () => {
    const clean = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, typeof v === 'string' && k !== 'logo' ? v.trim() : v])) as unknown as FactCompany;
    clean.code = (clean.code || selected.code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || selected.code;
    updateCompany(selected.id, clean);
    setEdits(null);
    toast.success(`${clean.name} enregistrée`);
  };
  const preview = () => {
    const tab = window.open('', '_blank');
    const url = String(buildFacturingPdf(sampleInvoice(draft), draft).output('bloburl'));
    if (tab) tab.location.href = url; else window.location.href = url;
  };
  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { toast.error('Choisissez une image PNG, JPEG, WebP ou SVG.'); return; }
    try { const logo = await readLogo(file); setDraft((d) => ({ ...d, logo })); } catch { toast.error("Impossible de lire l'image."); }
  };

  return (
    <div className="pb-20">
      <PageTitle title="Sociétés" subtitle="Informations imprimées sur les documents de chaque société." />
      <div className="mb-6 flex gap-1 overflow-x-auto" role="tablist" aria-label="Société">
        {companies.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={c.id === selected.id} onClick={() => choose(c.id)}
            className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${c.id === selected.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />{c.name}
            {missingCompanyFields(c).length > 0 && <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-label="Informations manquantes" />}
          </button>
        ))}
      </div>

      {missing.length > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> À compléter pour des factures conformes : {missing.join(', ')}.
        </p>
      )}

      <div className="space-y-6">
        <section className={`${cardCls} p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Identité</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {text('name', 'Raison sociale', { span: true })}
            {text('legalForm', 'Forme juridique', { placeholder: 'SARL, SARL AU, SA…' })}
            {text('capital', 'Capital', { placeholder: 'Ex : 100 000 DH' })}
            {text('code', 'Code dans les numéros', { hint: `Ex : FA-${draft.code || 'BMK'}-${todayKey().slice(2, 4)}-0001`, maxLength: 6 })}
            <Field label="Couleur" htmlFor="co-color" hint="Petit repère à côté du nom quand il n'y a pas de logo.">
              <input id="co-color" type="color" value={draft.color} onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))} className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" />
            </Field>
            <div className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">Logo</span>
              <div className="flex flex-wrap items-center gap-3">
                {draft.logo
                  ? <img src={draft.logo} alt={`Logo ${draft.name}`} className="h-14 max-w-[220px] rounded-lg border border-slate-200 bg-white object-contain p-1" />
                  : <span className="flex h-14 w-28 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400">Aucun logo</span>}
                <label className={`${btnSecondary} cursor-pointer`}><ImagePlus className="h-4 w-4" /> {draft.logo ? 'Changer' : 'Ajouter un logo'}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={onLogo} className="sr-only" aria-label="Fichier du logo" />
                </label>
                {draft.logo && <button type="button" onClick={() => setDraft((d) => ({ ...d, logo: undefined }))} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-red-600"><Trash2 className="h-4 w-4" /> Retirer</button>}
              </div>
            </div>
          </div>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Coordonnées</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {text('address', 'Adresse', { span: true })}
            {text('postalCode', 'Code postal', { inputMode: 'numeric' })}
            {text('city', 'Ville')}
            {text('phone', 'Téléphone', { type: 'tel' })}
            {text('email', 'Email', { type: 'email' })}
            {text('website', 'Site web', { span: true })}
          </div>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Identifiants légaux</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {text('ice', 'ICE', { inputMode: 'numeric', hint: '15 chiffres.' })}
            {text('ifiscal', 'Identifiant fiscal (IF)')}
            {text('rc', 'Registre de commerce (RC)')}
            {text('patente', 'Taxe professionnelle (TP)')}
            {text('cnss', 'CNSS')}
          </div>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Banque</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {text('bankName', 'Banque')}
            {text('bankHolder', 'Titulaire du compte')}
            {text('rib', 'RIB', { span: true, inputMode: 'numeric', hint: 'Imprimé sur les factures et les devis.' })}
            {text('iban', 'IBAN')}
            {text('swift', 'BIC / SWIFT')}
          </div>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Valeurs par défaut</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Conditions de paiement" htmlFor="co-terms" className="sm:col-span-2">
              <textarea id="co-terms" rows={2} value={draft.paymentTerms} onChange={set('paymentTerms')} className={textareaCls} />
            </Field>
            <Field label="Échéance des factures (jours)" htmlFor="co-due">
              <input id="co-due" type="number" min={0} value={draft.dueDays} onChange={(e) => setDraft((d) => ({ ...d, dueDays: Math.max(0, parseInt(e.target.value, 10) || 0) }))} className={inputCls} />
            </Field>
            <Field label="Validité des devis (jours)" htmlFor="co-quote">
              <input id="co-quote" type="number" min={0} value={draft.quoteDays} onChange={(e) => setDraft((d) => ({ ...d, quoteDays: Math.max(0, parseInt(e.target.value, 10) || 0) }))} className={inputCls} />
            </Field>
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3">
          {dirty && <span className="mr-auto text-sm text-slate-500">Modifications non enregistrées</span>}
          <button type="button" onClick={preview} className={btnSecondary}><Eye className="h-4 w-4" /> Aperçu PDF</button>
          <button type="button" onClick={save} disabled={!dirty} className={btnPrimary}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
