import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useFacturingStore } from '../../stores/useFacturingStore';
import {
  DOC_LABEL, FACT_DOC_TYPES, TVA_RATES, addDays, amountInWords, docTotals, formatDH, lineTotals, missingCompanyFields, newId,
  nextDocNumber, snapshotClient, taxedLines, todayKey,
  type FactCompany, type FactDocType, type FactDocument, type FactLine,
} from '../../lib/facturing';
import { downloadFacturingPdf } from '../../lib/facturingPdf';
import { usePageMeta } from '../../lib/seo';
import { ClientModal, ProductModal } from './forms';
import { Field, btnGhost, btnPrimary, btnSecondary, cardCls, inputCls, textareaCls } from './ui';

const LAST_COMPANY = 'facturing-last-company';
const readLastCompany = () => { try { return localStorage.getItem(LAST_COMPANY) || ''; } catch { return ''; } };

function defaultDue(type: FactDocType, company: FactCompany | undefined, date: string) {
  if (type === 'facture') return addDays(date, company?.dueDays ?? 30);
  if (type === 'devis') return addDays(date, company?.quoteDays ?? 30);
  if (type === 'bon_livraison') return date;
  return '';
}

const DUE_LABEL: Record<FactDocType, string> = {
  facture: "Date d'échéance", devis: "Valable jusqu'au", bon_commande: 'Livraison souhaitée', bon_livraison: 'Date de livraison',
};

/** Text kept while typing ("12," or "") and turned into a number on save. */
type LineDraft = Omit<FactLine, 'quantity' | 'unitPrice'> & { quantity: string; unitPrice: string };
const toDraft = (l: FactLine, fresh = false): LineDraft => ({ ...l, id: fresh ? newId('ln') : l.id, quantity: String(l.quantity), unitPrice: String(l.unitPrice) });
const parse = (s: string) => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
const fromDraft = (l: LineDraft): FactLine => ({ ...l, quantity: parse(l.quantity) || 0, unitPrice: parse(l.unitPrice) || 0 });

export default function FacturingEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { documents, companies, clients, products, saveDocument } = useFacturingStore();

  const existing = id ? documents.find((d) => d.id === id) : undefined;
  const source = params.get('from') ? documents.find((d) => d.id === params.get('from')) : undefined;
  const copy = params.get('copie') ? documents.find((d) => d.id === params.get('copie')) : undefined;
  const base: FactDocument | undefined = existing || source || copy;
  const requestedType = params.get('type') as FactDocType | null;

  const [type, setType] = useState<FactDocType>(() => existing?.type || (requestedType && FACT_DOC_TYPES.includes(requestedType) ? requestedType : copy?.type || 'facture'));
  const [companyId, setCompanyId] = useState(() => base?.companyId || (companies.some((c) => c.id === readLastCompany()) ? readLastCompany() : companies[0]?.id));
  const [clientId, setClientId] = useState(() => base?.clientId || params.get('client') || '');
  const [date, setDate] = useState(() => existing?.date || todayKey());
  const company = companies.find((c) => c.id === companyId);
  const others = useMemo(() => documents.filter((d) => d.id !== existing?.id), [documents, existing?.id]);

  const [number, setNumber] = useState(() => existing?.number || '');
  const [numberTouched, setNumberTouched] = useState(!!existing);
  const [dueDate, setDueDate] = useState(() => existing?.dueDate || '');
  const [dueTouched, setDueTouched] = useState(!!existing);
  const [reference, setReference] = useState(() => existing?.reference ?? (source ? `${DOC_LABEL[source.type]} ${source.number}` : copy?.reference || ''));
  const [subject, setSubject] = useState(() => base?.subject || '');
  const [notes, setNotes] = useState(() => base?.notes || '');
  const [paymentTerms, setPaymentTerms] = useState(() => existing?.paymentTerms ?? company?.paymentTerms ?? '');
  const [termsTouched, setTermsTouched] = useState(!!existing);
  const [showPrices, setShowPrices] = useState(() => !!base?.showPrices);
  const [noTax, setNoTax] = useState(() => !!base?.noTax);
  const [lines, setLines] = useState<LineDraft[]>(() => (base?.lines || []).map((l) => toDraft(l, !existing)));
  const [clientModal, setClientModal] = useState<'new' | 'edit' | null>(null);
  const [productModal, setProductModal] = useState(false);

  usePageMeta({ title: `${existing ? `${existing.number}` : `Nouveau ${DOC_LABEL[type].toLowerCase()}`} | Afro Facturing` });

  useEffect(() => { if (!numberTouched && company) setNumber(nextDocNumber(others, type, company, date)); }, [numberTouched, company, others, type, date]);
  useEffect(() => { if (!dueTouched) setDueDate(defaultDue(type, company, date)); }, [dueTouched, type, company, date]);
  useEffect(() => { if (!termsTouched) setPaymentTerms(company?.paymentTerms || ''); }, [termsTouched, company]);

  const client = clients.find((c) => c.id === clientId);
  const sortedClients = useMemo(() => [...clients].sort((a, b) => a.name.localeCompare(b.name, 'fr')), [clients]);
  const sortedProducts = useMemo(() => [...products].sort((a, b) => a.designation.localeCompare(b.designation, 'fr')), [products]);
  const parsedLines = lines.map(fromDraft);
  const totals = docTotals({ lines: parsedLines, noTax });
  // Tailwind needs both class lists written out in full.
  const lineGrid = noTax ? 'sm:grid-cols-[minmax(0,1fr)_84px_120px_120px_36px]' : 'sm:grid-cols-[minmax(0,1fr)_84px_112px_84px_112px_36px]';
  const withPrices = type !== 'bon_livraison' || showPrices;
  const missing = company ? missingCompanyFields(company) : [];

  if (id && !existing) {
    return (
      <div className={`${cardCls} p-10 text-center`}>
        <p className="text-sm text-slate-600">Ce document n’existe plus.</p>
        <Link to="/facturation" className={`${btnSecondary} mt-4`}>Retour aux documents</Link>
      </div>
    );
  }

  const updateLine = (lid: string, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.id === lid ? { ...l, ...patch } : l)));
  const addProductLine = (pid: string) => {
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    setLines((ls) => [...ls, { id: newId('ln'), productId: p.id, designation: p.designation, description: p.description, unit: p.unit, quantity: '1', unitPrice: String(p.priceHT), tva: p.tva }]);
  };
  const addFreeLine = () => setLines((ls) => [...ls, { id: newId('ln'), designation: '', description: '', unit: 'Unité', quantity: '1', unitPrice: '', tva: 20 }]);

  const save = (andDownload: boolean) => {
    if (!company) return;
    if (!client && !existing) { toast.error('Choisissez un client.'); return; }
    const kept = parsedLines.filter((l) => l.designation.trim());
    if (!kept.length) { toast.error('Ajoutez au moins une ligne avec une désignation.'); return; }
    if (kept.some((l) => !(l.quantity > 0))) { toast.error('Chaque ligne doit avoir une quantité supérieure à 0.'); return; }
    if (withPrices && kept.some((l) => l.unitPrice < 0)) { toast.error('Les prix ne peuvent pas être négatifs.'); return; }
    const num = number.trim();
    if (!num) { toast.error('Le numéro est obligatoire.'); return; }
    if (others.some((d) => d.companyId === companyId && d.number.trim().toUpperCase() === num.toUpperCase())) {
      toast.error(`Le numéro ${num} existe déjà pour ${company.name}.`); return;
    }
    const now = new Date().toISOString();
    const doc: FactDocument = {
      id: existing?.id || newId('doc'),
      type, number: num, companyId: company.id,
      clientId: client?.id || existing!.clientId,
      client: client ? snapshotClient(client) : existing!.client,
      date, dueDate: dueDate || undefined,
      reference: reference.trim() || undefined,
      subject: subject.trim() || undefined,
      lines: kept.map((l) => ({ ...l, designation: l.designation.trim(), description: l.description?.trim() || undefined })),
      notes: notes.trim() || undefined,
      paymentTerms: paymentTerms.trim() || undefined,
      showPrices: type === 'bon_livraison' ? showPrices : undefined,
      noTax: noTax || undefined,
      payments: existing?.payments || [],
      sourceId: existing?.sourceId || source?.id,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    saveDocument(doc);
    try { localStorage.setItem(LAST_COMPANY, company.id); } catch { /* private mode */ }
    toast.success(`${DOC_LABEL[type]} ${num} enregistré${type === 'facture' ? 'e' : ''}`);
    if (andDownload) downloadFacturingPdf(doc, company);
    navigate(`/facturation/documents/${doc.id}`, { replace: true });
  };

  return (
    <div className="pb-24">
      <Link to={existing ? `/facturation/documents/${existing.id}` : '/facturation'} className={`${btnGhost} -ml-3 mb-2`}><ArrowLeft className="h-4 w-4" /> {existing ? existing.number : 'Documents'}</Link>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight text-slate-900">
        {existing ? `Modifier ${DOC_LABEL[type].toLowerCase()} ${existing.number}` : source ? `${DOC_LABEL[type]} depuis ${DOC_LABEL[source.type].toLowerCase()} ${source.number}` : `Nouveau document`}
      </h1>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {/* Type and company */}
          <section className={`${cardCls} space-y-4 p-5`}>
            {!existing && (
              <div>
                <span className="mb-1 block text-sm font-medium text-slate-700" id="doc-type-label">Type de document</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-labelledby="doc-type-label">
                  {FACT_DOC_TYPES.map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium ${type === t ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'}`}>{DOC_LABEL[t]}</button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700" id="doc-company-label">Société émettrice</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="doc-company-label">
                {companies.map((c) => (
                  <button key={c.id} type="button" role="radio" aria-checked={companyId === c.id} onClick={() => setCompanyId(c.id)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium ${companyId === c.id ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-300 hover:border-slate-400'}`}>
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />{c.name}
                  </button>
                ))}
              </div>
              {missing.length > 0 && (
                <p className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Informations manquantes pour {company?.name} : {missing.join(', ')}. <Link to={`/facturation/societes?societe=${companyId}`} className="font-medium underline">Compléter</Link></span>
                </p>
              )}
            </div>
          </section>

          {/* Client */}
          <section className={`${cardCls} p-5`}>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Client" htmlFor="doc-client" className="min-w-0 flex-1">
                <select id="doc-client" value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputCls}>
                  <option value="">{clients.length ? 'Choisir un client…' : 'Aucun client : créez-en un'}</option>
                  {sortedClients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.city ? ` — ${c.city}` : ''}</option>)}
                </select>
              </Field>
              <button type="button" onClick={() => setClientModal('new')} className={btnSecondary}><Plus className="h-4 w-4" /> Nouveau client</button>
            </div>
            {client ? (
              <div className="mt-3 flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <div className="min-w-0 text-slate-600">
                  <div className="font-medium text-slate-900">{client.name}</div>
                  {[client.address, client.city].filter(Boolean).join(', ') && <div>{[client.address, client.city].filter(Boolean).join(', ')}</div>}
                  <div>{client.ice ? `ICE ${client.ice}` : <span className="text-amber-700">ICE non renseigné</span>}{client.phone ? ` · ${client.phone}` : ''}</div>
                </div>
                <button type="button" onClick={() => setClientModal('edit')} className={btnGhost} aria-label="Modifier le client"><Pencil className="h-3.5 w-3.5" /> Modifier</button>
              </div>
            ) : existing && !clientId ? null : existing && !client ? (
              <p className="mt-3 text-sm text-slate-500">Client supprimé : les informations enregistrées sur le document sont conservées ({existing.client.name}).</p>
            ) : null}
          </section>

          {/* Lines */}
          <section className={`${cardCls} p-5`} aria-label="Lignes">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Produits et prestations</h2>
            {lines.length > 0 && (
              <div className={`mb-2 hidden gap-2 px-1 text-xs font-medium text-slate-500 sm:grid ${lineGrid}`}>
                {noTax
                  ? <><span>Désignation</span><span className="text-right">Quantité</span><span className="text-right">Prix unitaire</span><span className="text-right">Total</span><span /></>
                  : <><span>Désignation</span><span className="text-right">Quantité</span><span className="text-right">Prix HT</span><span>TVA</span><span className="text-right">Total TTC</span><span /></>}
              </div>
            )}
            <ul className="space-y-3 sm:space-y-2">
              {lines.map((l, i) => {
                const t = lineTotals(taxedLines([fromDraft(l)], noTax)[0]);
                return (
                  <li key={l.id} className={`grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3 ${lineGrid} sm:items-start sm:rounded-none sm:border-0 sm:border-t sm:border-slate-100 sm:px-1 sm:py-2 sm:first:border-t-0`}>
                    <div className="col-span-2 space-y-1.5 sm:col-span-1">
                      <input value={l.designation} onChange={(e) => updateLine(l.id, { designation: e.target.value })} aria-label={`Désignation ligne ${i + 1}`} placeholder="Désignation" className={inputCls} />
                      <input value={l.description || ''} onChange={(e) => updateLine(l.id, { description: e.target.value })} aria-label={`Description ligne ${i + 1}`} placeholder="Description (facultatif)" className={`${inputCls} h-8 text-xs`} />
                    </div>
                    <label className="text-xs text-slate-500 sm:text-[0px]">Quantité{l.unit && l.unit !== 'Unité' ? ` (${l.unit})` : ''}
                      <input inputMode="decimal" value={l.quantity} onChange={(e) => updateLine(l.id, { quantity: e.target.value })} aria-label={`Quantité ligne ${i + 1}`} className={`${inputCls} mt-1 text-right sm:mt-0`} />
                    </label>
                    <label className="text-xs text-slate-500 sm:text-[0px]">{noTax ? 'Prix unitaire' : 'Prix unitaire HT'}
                      <input inputMode="decimal" value={l.unitPrice} onChange={(e) => updateLine(l.id, { unitPrice: e.target.value })} aria-label={`${noTax ? 'Prix' : 'Prix HT'} ligne ${i + 1}`} placeholder="0,00" className={`${inputCls} mt-1 text-right sm:mt-0`} />
                    </label>
                    {!noTax && (
                      <label className="text-xs text-slate-500 sm:text-[0px]">TVA
                        <select value={l.tva} onChange={(e) => updateLine(l.id, { tva: Number(e.target.value) })} aria-label={`TVA ligne ${i + 1}`} className={`${inputCls} mt-1 sm:mt-0`}>
                          {TVA_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}
                        </select>
                      </label>
                    )}
                    <div className="flex items-end justify-end text-sm font-medium tabular-nums text-slate-900 sm:h-10 sm:items-center">{formatDH(t.ttc)}</div>
                    <div className="col-span-2 flex justify-end sm:col-span-1 sm:h-10 sm:items-center">
                      <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))} aria-label={`Supprimer la ligne ${i + 1}`} title="Supprimer la ligne"
                        className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <select value="" onChange={(e) => { if (e.target.value === '__new') setProductModal(true); else addProductLine(e.target.value); }} aria-label="Ajouter un produit du catalogue" className={`${inputCls} w-full sm:w-80`}>
                <option value="">{products.length ? '+ Ajouter un produit du catalogue…' : '+ Ajouter un produit…'}</option>
                {sortedProducts.map((p) => <option key={p.id} value={p.id}>{p.designation} — {formatDH(p.priceHT)} HT</option>)}
                <option value="__new">+ Créer un nouveau produit…</option>
              </select>
              <button type="button" onClick={addFreeLine} className={btnSecondary}><Plus className="h-4 w-4" /> Ligne libre</button>
            </div>
            {withPrices && (
              <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={noTax} onChange={(e) => setNoTax(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
                <span><span className="font-medium text-slate-900">Sans TVA</span> — les lignes affichent le prix et le total, le document uniquement la somme. Les taux de TVA des produits sont conservés si vous décochez.</span>
              </label>
            )}
            {type === 'bon_livraison' && (
              <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={showPrices} onChange={(e) => setShowPrices(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
                Afficher les prix sur le bon de livraison
              </label>
            )}
          </section>

          {/* Details */}
          <section className={`${cardCls} grid grid-cols-1 gap-4 p-5 sm:grid-cols-2`}>
            <Field label="Objet" htmlFor="doc-subject" className="sm:col-span-2" hint="Facultatif, imprimé au-dessus des lignes."><input id="doc-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex : Livraison de gaz butane - décembre 2026" className={inputCls} /></Field>
            <Field label="Référence" htmlFor="doc-ref" hint="Ex : numéro de bon de commande du client."><input id="doc-ref" value={reference} onChange={(e) => setReference(e.target.value)} className={inputCls} /></Field>
            {(type === 'facture' || type === 'devis') && (
              <Field label="Conditions de paiement" htmlFor="doc-terms"><input id="doc-terms" value={paymentTerms} onChange={(e) => { setPaymentTerms(e.target.value); setTermsTouched(true); }} className={inputCls} /></Field>
            )}
            <Field label="Notes" htmlFor="doc-notes" className="sm:col-span-2"><textarea id="doc-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={textareaCls} placeholder="Imprimées en bas du document" /></Field>
          </section>
        </div>

        {/* Side: number, dates, totals */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <section className={`${cardCls} space-y-4 p-5`}>
            <Field label="Numéro" htmlFor="doc-number" hint={numberTouched && !existing ? undefined : 'Attribué automatiquement, modifiable.'}>
              <input id="doc-number" value={number} onChange={(e) => { setNumber(e.target.value); setNumberTouched(true); }} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Date d'émission" htmlFor="doc-date"><input id="doc-date" type="date" value={date} onChange={(e) => setDate(e.target.value || todayKey())} className={inputCls} /></Field>
            <Field label={DUE_LABEL[type]} htmlFor="doc-due"><input id="doc-due" type="date" value={dueDate} onChange={(e) => { setDueDate(e.target.value); setDueTouched(true); }} className={inputCls} /></Field>
          </section>
          {withPrices && (
            <section className={`${cardCls} p-5`} aria-label="Totaux">
              {noTax ? (
                <>
                  <dl className="text-sm"><div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd className="tabular-nums" data-testid="total-ttc">{formatDH(totals.ttc)}</dd></div></dl>
                  <p className="mt-1 text-xs text-slate-500">Sans TVA</p>
                </>
              ) : (
                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between"><dt className="text-slate-500">Total HT</dt><dd className="tabular-nums text-slate-900">{formatDH(totals.ht)}</dd></div>
                  {totals.byRate.map((r) => (
                    <div key={r.rate} className="flex justify-between"><dt className="text-slate-500">TVA {r.rate} %</dt><dd className="tabular-nums text-slate-900">{formatDH(r.tva)}</dd></div>
                  ))}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold"><dt>Total TTC</dt><dd className="tabular-nums" data-testid="total-ttc">{formatDH(totals.ttc)}</dd></div>
                </dl>
              )}
              {totals.ttc > 0 && <p className="mt-3 text-xs italic text-slate-500">{amountInWords(totals.ttc)}{noTax ? '' : ' TTC'}</p>}
            </section>
          )}
          <div className="hidden flex-col gap-2 lg:flex">
            <button type="button" onClick={() => save(false)} className={btnPrimary}>Enregistrer</button>
            <button type="button" onClick={() => save(true)} className={btnSecondary}>Enregistrer et télécharger le PDF</button>
          </div>
        </aside>
      </div>

      {/* Phone: actions stay reachable */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-slate-200 bg-white p-3 lg:hidden">
        <button type="button" onClick={() => save(true)} className={`${btnSecondary} flex-1`}>Enregistrer + PDF</button>
        <button type="button" onClick={() => save(false)} className={`${btnPrimary} flex-1`}>Enregistrer</button>
      </div>

      {clientModal && (
        <ClientModal client={clientModal === 'edit' ? client : undefined} onClose={() => setClientModal(null)} onSaved={(c) => setClientId(c.id)} />
      )}
      {productModal && (
        <ProductModal onClose={() => setProductModal(false)}
          onSaved={(p) => setLines((ls) => [...ls, { id: newId('ln'), productId: p.id, designation: p.designation, description: p.description, unit: p.unit, quantity: '1', unitPrice: String(p.priceHT), tva: p.tva }])} />
      )}
    </div>
  );
}
