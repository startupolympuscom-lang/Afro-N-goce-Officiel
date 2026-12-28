import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Copy, Download, Pencil, Printer, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useFacturingStore } from '../../stores/useFacturingStore';
import {
  CONVERSIONS, DOC_LABEL, PAYMENT_MODES, docTotals, formatDH, formatDay, formatMoney, invoiceStatus, todayKey,
} from '../../lib/facturing';
import { downloadFacturingPdf, facturingPdfUrl, printFacturingPdf } from '../../lib/facturingPdf';
import { usePageMeta } from '../../lib/seo';
import { Field, StatusBadge, TypeBadge, btnGhost, btnPrimary, btnSecondary, cardCls, inputCls } from './ui';

export default function FacturingDocumentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { documents, companies, deleteDocument, addPayment, deletePayment } = useFacturingStore();
  const doc = documents.find((d) => d.id === id);
  const company = companies.find((c) => c.id === doc?.companyId);
  usePageMeta({ title: `${doc ? doc.number : 'Document'} | Afro Facturing` });

  const [pdfUrl, setPdfUrl] = useState('');
  useEffect(() => {
    if (!doc || !company) return;
    const url = facturingPdfUrl(doc, company);
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [doc, company]);

  const totals = doc ? docTotals(doc) : undefined;
  const [payDate, setPayDate] = useState(todayKey());
  const [payMode, setPayMode] = useState(PAYMENT_MODES[0]);
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  useEffect(() => { if (totals) setPayAmount(totals.balance > 0 ? String(totals.balance) : ''); }, [totals?.balance]); // eslint-disable-line react-hooks/exhaustive-deps

  const sourceDoc = doc?.sourceId ? documents.find((d) => d.id === doc.sourceId) : undefined;
  const derived = useMemo(() => documents.filter((d) => doc && d.sourceId === doc.id), [documents, doc]);

  if (!doc || !company || !totals) {
    return (
      <div className={`${cardCls} p-10 text-center`}>
        <p className="text-sm text-slate-600">Ce document n’existe plus.</p>
        <Link to="/facturation" className={`${btnSecondary} mt-4`}>Retour aux documents</Link>
      </div>
    );
  }
  const withPrices = doc.type !== 'bon_livraison' || !!doc.showPrices;
  const noTax = !!doc.noTax;

  const remove = () => {
    const warn = doc.type === 'facture' ? '\nLa numérotation des factures doit rester continue : préférez un avoir si la facture a déjà été envoyée.' : '';
    if (!window.confirm(`Supprimer ${DOC_LABEL[doc.type].toLowerCase()} ${doc.number} ?${warn}`)) return;
    deleteDocument(doc.id);
    toast.success(`${doc.number} supprimé`);
    navigate('/facturation', { replace: true });
  };
  const submitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(payAmount.replace(/\s/g, '').replace(',', '.'));
    if (!(amount > 0)) { toast.error('Saisissez un montant.'); return; }
    if (amount > totals.balance + 0.004 && !window.confirm(`Le montant dépasse le solde (${formatDH(totals.balance)}). Enregistrer quand même ?`)) return;
    addPayment(doc.id, { date: payDate, mode: payMode, amount: Math.round(amount * 100) / 100, reference: payRef.trim() || undefined });
    setPayRef('');
    toast.success(`Paiement de ${formatDH(amount)} enregistré`);
  };

  return (
    <div>
      <Link to="/facturation" className={`${btnGhost} -ml-3 mb-2`}><ArrowLeft className="h-4 w-4" /> Documents</Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <TypeBadge type={doc.type} />
            {doc.type === 'facture' && <StatusBadge status={invoiceStatus(doc)} />}
          </div>
          <h1 className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900">{doc.number}</h1>
          <p className="mt-1 text-sm text-slate-500">{doc.client.name} · {company.name} · {formatDay(doc.date)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadFacturingPdf(doc, company)} className={btnPrimary}><Download className="h-4 w-4" /> Télécharger le PDF</button>
          <button type="button" onClick={() => printFacturingPdf(doc, company)} className={btnSecondary}><Printer className="h-4 w-4" /> Imprimer</button>
          <Link to={`/facturation/documents/${doc.id}/modifier`} className={btnSecondary}><Pencil className="h-4 w-4" /> Modifier</Link>
          <Link to={`/facturation/nouveau?copie=${doc.id}`} className={btnSecondary}><Copy className="h-4 w-4" /> Dupliquer</Link>
          <button type="button" onClick={remove} className={`${btnGhost} text-red-600 hover:bg-red-50 hover:text-red-700`}><Trash2 className="h-4 w-4" /> Supprimer</button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-6">
          {CONVERSIONS[doc.type].length > 0 && (
            <section className={`${cardCls} p-5`} aria-label="Convertir">
              <h2 className="text-sm font-semibold text-slate-900">Créer à partir de ce document</h2>
              <p className="mt-1 text-sm text-slate-500">Le client et les lignes sont repris ; vous pouvez tout modifier avant d’enregistrer.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {CONVERSIONS[doc.type].map((t) => (
                  <Link key={t} to={`/facturation/nouveau?type=${t}&from=${doc.id}`} className={btnSecondary}><ArrowRight className="h-4 w-4" /> {DOC_LABEL[t]}</Link>
                ))}
              </div>
            </section>
          )}

          {doc.type === 'facture' && (
            <section className={`${cardCls} p-5`} aria-label="Paiements">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Paiements</h2>
                <span className="text-sm text-slate-500">Solde : <strong className="tabular-nums text-slate-900" data-testid="solde">{formatDH(Math.max(0, totals.balance))}</strong></span>
              </div>
              {doc.payments.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {doc.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 text-slate-700">{formatDay(p.date)} · {p.mode}{p.reference ? ` (${p.reference})` : ''}</span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums font-medium text-slate-900">{formatDH(p.amount)}</span>
                        <button type="button" onClick={() => { if (window.confirm('Supprimer ce paiement ?')) deletePayment(doc.id, p.id); }} aria-label="Supprimer le paiement" className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {totals.balance > 0.004 && (
                <form onSubmit={submitPayment} className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                  <Field label="Date" htmlFor="pay-date"><input id="pay-date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value || todayKey())} className={inputCls} /></Field>
                  <Field label="Mode" htmlFor="pay-mode"><select id="pay-mode" value={payMode} onChange={(e) => setPayMode(e.target.value)} className={inputCls}>{PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
                  <Field label="Montant (DH)" htmlFor="pay-amount"><input id="pay-amount" inputMode="decimal" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={`${inputCls} text-right`} /></Field>
                  <Field label="Référence" htmlFor="pay-ref"><input id="pay-ref" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="N° chèque, virement…" className={inputCls} /></Field>
                  <button type="submit" className={`${btnPrimary} col-span-2`}>Enregistrer le paiement</button>
                </form>
              )}
            </section>
          )}

          <section className={`${cardCls} p-5`} aria-label="Détails">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Client</dt><dd className="text-slate-900">{doc.client.name}{doc.client.ice ? <span className="block text-xs text-slate-500">ICE {doc.client.ice}</span> : null}</dd></div>
              <div><dt className="text-slate-500">Société</dt><dd className="text-slate-900">{company.name}</dd></div>
              <div><dt className="text-slate-500">Date d'émission</dt><dd className="text-slate-900">{formatDay(doc.date)}</dd></div>
              {doc.dueDate && <div><dt className="text-slate-500">{doc.type === 'facture' ? "Échéance" : doc.type === 'devis' ? "Valable jusqu'au" : 'Livraison'}</dt><dd className="text-slate-900">{formatDay(doc.dueDate)}</dd></div>}
              {doc.reference && <div><dt className="text-slate-500">Référence</dt><dd className="text-slate-900">{doc.reference}</dd></div>}
              {sourceDoc && <div><dt className="text-slate-500">Créé depuis</dt><dd><Link to={`/facturation/documents/${sourceDoc.id}`} className="font-mono text-slate-900 underline">{sourceDoc.number}</Link></dd></div>}
              {derived.length > 0 && <div><dt className="text-slate-500">Documents créés</dt><dd className="flex flex-wrap gap-x-3">{derived.map((d) => <Link key={d.id} to={`/facturation/documents/${d.id}`} className="font-mono text-slate-900 underline">{d.number}</Link>)}</dd></div>}
            </dl>
            <div className="mt-4 overflow-x-auto border-t border-slate-100 pt-3">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr><th className="py-1.5 font-medium">Désignation</th><th className="py-1.5 text-right font-medium">Qté</th>{withPrices && <><th className="py-1.5 text-right font-medium">{noTax ? 'Prix' : 'Prix HT'}</th>{!noTax && <th className="py-1.5 text-right font-medium">TVA</th>}</>}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-2 text-slate-900">{l.designation}{l.description && <span className="block text-xs text-slate-500">{l.description}</span>}</td>
                      <td className="whitespace-nowrap py-2 text-right tabular-nums text-slate-700">{formatMoney(l.quantity).replace(/,00$/, '')}{l.unit && l.unit !== 'Unité' ? ` ${l.unit}` : ''}</td>
                      {withPrices && <><td className="whitespace-nowrap py-2 text-right tabular-nums text-slate-700">{formatDH(l.unitPrice)}</td>{!noTax && <td className="py-2 text-right text-slate-700">{l.tva} %</td>}</>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {withPrices && (
              <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                {noTax ? (
                  <div className="flex justify-between font-semibold"><dt>Total <span className="font-normal text-slate-500">(sans TVA)</span></dt><dd className="tabular-nums">{formatDH(totals.ttc)}</dd></div>
                ) : (
                  <>
                    <div className="flex justify-between"><dt className="text-slate-500">Total HT</dt><dd className="tabular-nums">{formatDH(totals.ht)}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">TVA</dt><dd className="tabular-nums">{formatDH(totals.tva)}</dd></div>
                    <div className="flex justify-between font-semibold"><dt>Total TTC</dt><dd className="tabular-nums">{formatDH(totals.ttc)}</dd></div>
                  </>
                )}
              </dl>
            )}
          </section>
        </div>

        <section className={`${cardCls} hidden overflow-hidden lg:block`} aria-label="Aperçu du PDF">
          {pdfUrl && <iframe title={`Aperçu ${doc.number}`} src={`${pdfUrl}#toolbar=0&view=FitH`} className="h-[900px] w-full" />}
        </section>
      </div>
    </div>
  );
}
