import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Download, Plus, Search } from 'lucide-react';
import { useFacturingStore } from '../../stores/useFacturingStore';
import {
  DOC_LABEL, DOC_PLURAL, FACT_DOC_TYPES, INVOICE_STATUS_LABEL, docTotals, formatDH, formatDay, invoiceStatus, missingCompanyFields,
  type FactDocType, type InvoiceStatus,
} from '../../lib/facturing';
import { downloadFacturingPdf } from '../../lib/facturingPdf';
import { usePageMeta } from '../../lib/seo';
import { PageTitle, StatusBadge, TypeBadge, btnPrimary, cardCls, inputCls } from './ui';

export function NewDocumentMenu({ label = 'Nouveau document' }: { label?: string }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <div className="relative">
      <button type="button" className={btnPrimary} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <Plus className="h-4 w-4" /> {label} <ChevronDown className="h-4 w-4 opacity-70" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
            {FACT_DOC_TYPES.map((t) => (
              <button key={t} role="menuitem" type="button" onClick={() => navigate(`/facturation/nouveau?type=${t}`)}
                className="block w-full px-4 py-2.5 text-left text-sm text-slate-800 hover:bg-slate-50">{DOC_LABEL[t]}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function FacturingDocumentsPage() {
  usePageMeta({ title: 'Documents | Afro Facturing' });
  const { documents, companies, clients, products } = useFacturingStore();
  const navigate = useNavigate();
  const [type, setType] = useState<FactDocType | ''>('');
  const [company, setCompany] = useState('');
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [search, setSearch] = useState('');

  const companyName = (id: string) => companies.find((c) => c.id === id)?.name || id;
  const year = new Date().getFullYear().toString();

  const stats = useMemo(() => {
    const factures = documents.filter((d) => d.type === 'facture' && (!company || d.companyId === company));
    const thisYear = factures.filter((d) => d.date.startsWith(year));
    return {
      billed: thisYear.reduce((s, d) => s + docTotals(d).ttc, 0),
      cashed: thisYear.reduce((s, d) => s + docTotals(d).paid, 0),
      open: factures.reduce((s, d) => s + Math.max(0, docTotals(d).balance), 0),
      late: factures.filter((d) => invoiceStatus(d) === 'en_retard').length,
    };
  }, [documents, company, year]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter((d) => (!type || d.type === type) && (!company || d.companyId === company))
      .filter((d) => !status || (d.type === 'facture' && invoiceStatus(d) === status))
      .filter((d) => !q || `${d.number} ${d.client.name} ${d.reference || ''} ${d.subject || ''}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  }, [documents, type, company, status, search]);

  const incomplete = companies.filter((c) => missingCompanyFields(c).length);
  const steps = [
    { done: incomplete.length < companies.length, label: 'Complétez les informations légales de votre société (adresse, ICE, IF, RC, banque)', to: '/facturation/societes', cta: 'Sociétés' },
    { done: clients.length > 0, label: 'Ajoutez vos clients', to: '/facturation/clients', cta: 'Clients' },
    { done: products.length > 0, label: 'Ajoutez vos produits avec leurs prix', to: '/facturation/produits', cta: 'Produits' },
  ];
  const showSetup = steps.some((s) => !s.done);

  return (
    <div>
      <PageTitle title="Documents" subtitle="Factures, devis, bons de commande et bons de livraison." actions={<NewDocumentMenu />} />

      {showSetup && (
        <section className={`${cardCls} mb-6 p-5`} aria-label="Pour commencer">
          <h2 className="text-sm font-semibold text-slate-900">Pour commencer</h2>
          <ol className="mt-3 space-y-2">
            {steps.map((s, i) => (
              <li key={s.to} className="flex items-center gap-3 text-sm">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${s.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                  {s.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className={`flex-1 ${s.done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{s.label}</span>
                {!s.done && <Link to={s.to} className="font-medium text-orange-700 hover:underline">{s.cta}</Link>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          [`Facturé en ${year}`, formatDH(stats.billed), ''],
          [`Encaissé en ${year}`, formatDH(stats.cashed), ''],
          ['Reste à encaisser', formatDH(stats.open), stats.late ? `${stats.late} facture${stats.late > 1 ? 's' : ''} en retard` : ''],
        ].map(([label, value, note]) => (
          <div key={label} className={`${cardCls} p-4`}>
            <div className="text-sm text-slate-500">{label}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</div>
            {note && <div className="mt-0.5 text-xs font-medium text-red-600">{note}</div>}
          </div>
        ))}
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto" role="tablist" aria-label="Type de document">
        {([['', 'Tous'], ...FACT_DOC_TYPES.map((t) => [t, DOC_PLURAL[t]])] as [FactDocType | '', string][]).map(([id, label]) => {
          const count = documents.filter((d) => !id || d.type === id).length;
          return (
            <button key={id || 'all'} type="button" role="tab" aria-selected={type === id} onClick={() => { setType(id); if (id !== 'facture' && id !== '') setStatus(''); }}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${type === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {label} <span className={type === id ? 'text-slate-300' : 'text-slate-400'}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_200px_200px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Numéro, client, référence…" aria-label="Rechercher un document" className={`${inputCls} pl-9`} />
        </div>
        <select value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Société" className={inputCls}>
          <option value="">Toutes les sociétés</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value as InvoiceStatus | ''); if (e.target.value) setType('facture'); }} aria-label="Statut de paiement" className={inputCls}>
          <option value="">Tous les statuts</option>
          {(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map((s) => <option key={s} value={s}>{INVOICE_STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      {rows.length === 0 ? (
        <div className={`${cardCls} p-10 text-center`}>
          <p className="text-sm text-slate-500">{documents.length ? 'Aucun document ne correspond à ces filtres.' : 'Aucun document pour l’instant.'}</p>
          {!documents.length && <div className="mt-4 flex justify-center"><NewDocumentMenu label="Créer un document" /></div>}
        </div>
      ) : (
        <>
          <div className={`${cardCls} hidden overflow-hidden md:block`}>
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Numéro</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Société</th>
                  <th className="px-4 py-3 text-right">Montant TTC</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="w-12 px-2 py-3"><span className="sr-only">PDF</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((d) => {
                  const co = companies.find((c) => c.id === d.companyId);
                  return (
                    <tr key={d.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/facturation/documents/${d.id}`)}>
                      <td className="px-4 py-3"><Link to={`/facturation/documents/${d.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-[13px] font-semibold text-slate-900 hover:underline">{d.number}</Link></td>
                      <td className="px-4 py-3"><TypeBadge type={d.type} /></td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDay(d.date)}</td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-slate-900">{d.client.name}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{companyName(d.companyId)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900">{d.type === 'bon_livraison' && !d.showPrices ? '—' : formatDH(docTotals(d).ttc)}</td>
                      <td className="px-4 py-3">{d.type === 'facture' ? <StatusBadge status={invoiceStatus(d)} /> : <span className="text-slate-400">—</span>}</td>
                      <td className="px-2 py-3">
                        {co && <button type="button" title="Télécharger le PDF" aria-label={`Télécharger ${d.number}`} onClick={(e) => { e.stopPropagation(); downloadFacturingPdf(d, co); }}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Download className="h-4 w-4" /></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden" aria-label="Documents">
            {rows.map((d) => (
              <li key={d.id}>
                <Link to={`/facturation/documents/${d.id}`} className={`${cardCls} block p-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><TypeBadge type={d.type} /><span className="font-mono text-[13px] font-semibold text-slate-900">{d.number}</span></div>
                      <div className="mt-1 truncate text-sm text-slate-900">{d.client.name}</div>
                      <div className="text-xs text-slate-500">{formatDay(d.date)} · {companyName(d.companyId)}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-semibold tabular-nums text-slate-900">{d.type === 'bon_livraison' && !d.showPrices ? '' : formatDH(docTotals(d).ttc)}</div>
                      {d.type === 'facture' && <div className="mt-1"><StatusBadge status={invoiceStatus(d)} /></div>}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
