import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, FileStack, Search, X } from 'lucide-react';
import { usePneuStore } from '../../../stores/usePneuStore';
import { useMaintenanceStore } from '../../../stores/useMaintenanceStore';
import { useVidangeStore } from '../../../stores/useVidangeStore';
import { useMagasinStore } from '../../../stores/useMagasinStore';
import { useCarburantStore } from '../../../stores/useCarburantStore';
import { useChargeVariableStore } from '../../../stores/useChargeVariableStore';
import { useVehiculeStore } from '../../../stores/useVehiculeStore';
import { usePrestataireStore } from '../../../stores/usePrestataireStore';
import { FLEET_DOC_LABEL, FLEET_DOC_TYPES, type FleetDocType } from '../../../lib/fleetDocuments';
import { buildCorrespondance, sortCorrespondance, SOURCE_LABEL, type CorrespondanceSort, type CorrespondanceSource } from '../../../lib/correspondance';
import { formatMAD } from '../../../lib/formatters';

const TYPE_BADGE: Record<FleetDocType, string> = {
  facture: 'bg-blue-50 text-blue-800 border-blue-200',
  bon_commande: 'bg-amber-50 text-amber-800 border-amber-200',
  devis: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};
const PLURAL: Record<FleetDocType, string> = { facture: 'Factures', bon_commande: 'Bons de commande', devis: 'Devis' };
const SORTS: { id: CorrespondanceSort; label: string }[] = [
  { id: 'date', label: 'Date' }, { id: 'numero', label: 'Numéro' }, { id: 'fournisseur', label: 'Fournisseur' }, { id: 'type', label: 'Type de document' }, { id: 'montant', label: 'Montant' },
];
const field = 'h-10 rounded-lg border border-border bg-surface px-3 text-sm text-text-primary outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';
const showDay = (d: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export default function CorrespondancePage() {
  const pneus = usePneuStore((s) => s.pneus);
  const maintenances = useMaintenanceStore((s) => s.maintenances);
  const vidanges = useVidangeStore((s) => s.vidanges);
  const magasinItems = useMagasinStore((s) => s.items);
  const magasinTransactions = useMagasinStore((s) => s.transactions);
  const tickets = useCarburantStore((s) => s.tickets);
  const approvisionnements = useCarburantStore((s) => s.stationInterne.historique);
  const charges = useChargeVariableStore((s) => s.charges);
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const prestataires = usePrestataireStore((s) => s.prestataires);

  const all = useMemo(() => buildCorrespondance({
    pneus, maintenances, vidanges, magasinItems, magasinTransactions, tickets, approvisionnements, charges, vehicules, prestataires,
  }), [pneus, maintenances, vidanges, magasinItems, magasinTransactions, tickets, approvisionnements, charges, vehicules, prestataires]);

  const [search, setSearch] = useState('');
  const [type, setType] = useState<FleetDocType | ''>('');
  const [fournisseur, setFournisseur] = useState('');
  const [source, setSource] = useState<CorrespondanceSource | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<CorrespondanceSort>('date');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');

  const suppliers = useMemo(() => [...new Set(all.map((d) => d.fournisseur).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), [all]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = all.filter((d) => {
      if (type && d.type !== type) return false;
      if (fournisseur && (fournisseur === '__none' ? d.fournisseur : d.fournisseur !== fournisseur)) return false;
      if (source && !d.links.some((l) => l.source === source)) return false;
      if (from && (!d.date || d.date < from)) return false;
      if (to && (!d.date || d.date > to)) return false;
      if (q && !`${d.numero} ${d.fournisseur} ${d.links.map((l) => `${l.label} ${l.vehicule || ''}`).join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortCorrespondance(filtered, sort, dir);
  }, [all, search, type, fournisseur, source, from, to, sort, dir]);

  const byType = (t: FleetDocType) => all.filter((d) => d.type === t);
  const filtersOn = !!(search || type || fournisseur || source || from || to);
  const resetFilters = () => { setSearch(''); setType(''); setFournisseur(''); setSource(''); setFrom(''); setTo(''); };

  const clickSort = (id: CorrespondanceSort) => {
    if (sort === id) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSort(id); setDir(id === 'date' || id === 'montant' ? 'desc' : 'asc'); }
  };

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [['Type', 'Numéro', 'Date', 'Fournisseur', 'Montant (MAD)', 'Modules', 'Lié à'].map(esc).join(';')];
    rows.forEach((d) => lines.push([
      FLEET_DOC_LABEL[d.type], d.numero, d.date, d.fournisseur, d.montant.toFixed(2).replace('.', ','),
      [...new Set(d.links.map((l) => SOURCE_LABEL[l.source]))].join(', '),
      d.links.map((l) => `${l.label}${l.vehicule ? ` (${l.vehicule})` : ''}`).join(' | '),
    ].map(esc).join(';')));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `correspondance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const SortHeader = ({ id, children, className = '' }: { id: CorrespondanceSort; children: React.ReactNode; className?: string }) => (
    <th className={`px-4 py-3 font-medium ${className}`} aria-sort={sort === id ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => clickSort(id)} className={`inline-flex items-center gap-1 hover:text-text-primary ${sort === id ? 'text-text-primary' : ''}`}>
        {children}
        {sort === id ? (dir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />) : <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />}
      </button>
    </th>
  );

  const Links = ({ d }: { d: (typeof rows)[number] }) => (
    <ul className="space-y-1">
      {d.links.map((l) => (
        <li key={l.id} className="flex min-w-0 items-center gap-1.5 text-xs">
          <span className="shrink-0 rounded border border-border bg-surface-2 px-1.5 py-0.5 font-medium text-text-secondary">{SOURCE_LABEL[l.source]}</span>
          <Link to={l.path} title={`${l.label}${l.vehicule ? ` · ${l.vehicule}` : ''}`} className="truncate text-text-primary hover:text-primary hover:underline">{l.label}{l.vehicule ? ` · ${l.vehicule}` : ''}</Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-text-primary"><FileStack className="h-6 w-6 text-primary" /> Correspondance</h1>
          <p className="mt-1 text-sm text-text-secondary">Factures, bons de commande et devis saisis dans les pneus, maintenances, vidanges, achats magasin, carburant et charges variables.</p>
        </div>
        <button type="button" onClick={exportCsv} disabled={!rows.length}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text-primary hover:border-primary/50 hover:text-primary disabled:opacity-50">
          <Download className="h-4 w-4" /> Exporter (CSV)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        {FLEET_DOC_TYPES.map((t) => {
          const list = byType(t);
          const active = type === t;
          return (
            <button key={t} type="button" onClick={() => setType(active ? '' : t)} aria-pressed={active}
              className={`rounded-xl border bg-surface p-3 text-left shadow-sm transition-colors sm:p-4 ${active ? 'border-primary ring-1 ring-primary/30' : 'border-border hover:border-primary/40'}`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">{PLURAL[t]}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${TYPE_BADGE[t]}`}>{list.length}</span>
              </div>
              <div className="mt-1 text-lg font-bold text-text-primary sm:text-xl">{formatMAD(list.reduce((s, d) => s + d.montant, 0))}</div>
            </button>
          );
        })}
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="N° de document, fournisseur, véhicule…" aria-label="Rechercher un document"
              className={`${field} w-full pl-9`} />
          </div>
          <div className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1" role="group" aria-label="Type de document">
            {([['', 'Tous'], ...FLEET_DOC_TYPES.map((t) => [t, PLURAL[t]])] as [FleetDocType | '', string][]).map(([id, label]) => (
              <button key={id || 'all'} type="button" onClick={() => setType(id)} aria-pressed={type === id}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${type === id ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
          <select value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} aria-label="Fournisseur" className={`${field} col-span-2 md:col-span-1`}>
            <option value="">Tous les fournisseurs</option>
            {suppliers.map((s) => <option key={s} value={s}>{s}</option>)}
            <option value="__none">Sans fournisseur</option>
          </select>
          <select value={source} onChange={(e) => setSource(e.target.value as CorrespondanceSource | '')} aria-label="Module" className={`${field} col-span-2 md:col-span-1`}>
            <option value="">Tous les modules</option>
            {(Object.keys(SOURCE_LABEL) as CorrespondanceSource[]).map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
          </select>
          <label className="flex flex-col gap-1 text-xs text-text-muted">Du<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
          <label className="flex flex-col gap-1 text-xs text-text-muted">Au<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
          <div className="col-span-2 flex items-end gap-2 md:col-span-1">
            <select value={sort} onChange={(e) => setSort(e.target.value as CorrespondanceSort)} aria-label="Trier par" className={`${field} flex-1 md:hidden`}>
              {SORTS.map((s) => <option key={s.id} value={s.id}>Trier : {s.label}</option>)}
            </select>
            <button type="button" onClick={() => setDir(dir === 'asc' ? 'desc' : 'asc')} aria-label={dir === 'asc' ? 'Ordre croissant' : 'Ordre décroissant'}
              className={`${field} inline-flex items-center gap-1 md:hidden`}>{dir === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}</button>
            {filtersOn && (
              <button type="button" onClick={resetFilters} className="inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-2">
                <X className="h-4 w-4" /> Effacer
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-text-muted" aria-live="polite">{rows.length} document{rows.length > 1 ? 's' : ''} · {formatMAD(rows.reduce((s, d) => s + d.montant, 0))}</p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center text-sm text-text-muted">
          {all.length === 0
            ? 'Aucun document pour l’instant. Ajoutez une facture, un bon de commande ou un devis (facultatif) lors d’un montage de pneu, d’une maintenance, d’une vidange, d’un achat magasin, d’un plein ou d’une charge variable.'
            : 'Aucun document ne correspond à ces filtres.'}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-sm md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-surface-2 text-left text-xs text-text-muted">
                <tr>
                  <SortHeader id="type">Type</SortHeader>
                  <SortHeader id="numero">Numéro</SortHeader>
                  <SortHeader id="date">Date</SortHeader>
                  <SortHeader id="fournisseur">Fournisseur</SortHeader>
                  <th className="px-4 py-3 font-medium">Lié à</th>
                  <SortHeader id="montant" className="text-right">Montant</SortHeader>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((d) => (
                  <tr key={d.key} className="align-top hover:bg-surface-2/50">
                    <td className="px-4 py-3"><span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${TYPE_BADGE[d.type]}`}>{FLEET_DOC_LABEL[d.type]}</span></td>
                    <td className="px-4 py-3 font-mono text-sm font-semibold text-text-primary">{d.numero}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-text-secondary">{showDay(d.date)}</td>
                    <td className="px-4 py-3 text-text-primary">{d.fournisseur || <span className="text-text-muted">—</span>}</td>
                    <td className="max-w-[360px] px-4 py-3"><Links d={d} /></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-text-primary">{formatMAD(d.montant)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden" aria-label="Documents">
            {rows.map((d) => (
              <li key={d.key} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${TYPE_BADGE[d.type]}`}>{FLEET_DOC_LABEL[d.type]}</span>
                    <div className="mt-1 break-all font-mono font-semibold text-text-primary">{d.numero}</div>
                    <div className="text-xs text-text-muted">{showDay(d.date)}{d.fournisseur ? ` · ${d.fournisseur}` : ''}</div>
                  </div>
                  <div className="shrink-0 text-right font-semibold text-text-primary">{formatMAD(d.montant)}</div>
                </div>
                <div className="mt-3 border-t border-border pt-3"><Links d={d} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
