import React from 'react';
import { FileText, Plus, X } from 'lucide-react';
import { usePrestataireStore } from '../../stores/usePrestataireStore';
import { FLEET_DOC_LABEL, FLEET_DOC_TYPES, newFleetDocId, type FleetDocRef, type FleetDocType } from '../../lib/fleetDocuments';

const input = 'w-full h-10 px-3 rounded-lg border border-border bg-surface text-sm text-text-primary focus:ring-2 focus:ring-primary/20 outline-none';
const OTHER = '__autre';

/**
 * Optional factures / bons de commande / devis of an expense. Rows without a number are ignored when saved,
 * so nothing here is mandatory.
 */
export function DocumentsField({ value, onChange, defaultFournisseurId, defaultDate, hint }: {
  value: FleetDocRef[];
  onChange: (docs: FleetDocRef[]) => void;
  defaultFournisseurId?: string;
  /** YYYY-MM-DD */
  defaultDate?: string;
  hint?: string;
}) {
  const prestataires = usePrestataireStore((s) => s.prestataires);
  const update = (id: string, patch: Partial<FleetDocRef>) => onChange(value.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const add = (type: FleetDocType) => onChange([...value, {
    id: newFleetDocId(), type, numero: '', date: (defaultDate || new Date().toISOString()).slice(0, 10),
    fournisseurId: defaultFournisseurId || undefined,
  }]);

  return (
    <div className="rounded-xl border border-border bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-text-primary"><FileText className="h-4 w-4 text-primary" /> Factures, bons de commande, devis <span className="font-normal text-text-muted">(facultatif)</span></p>
          <p className="mt-0.5 text-xs text-text-muted">{hint || 'Les documents saisis apparaissent dans la page Correspondance.'}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FLEET_DOC_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => add(t)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text-primary hover:border-primary/50 hover:text-primary">
              <Plus className="h-3.5 w-3.5" /> {FLEET_DOC_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      {value.length > 0 && (
        <ul className="mt-3 space-y-3">
          {value.map((d) => {
            const supplierValue = d.fournisseurId || (d.fournisseurNom !== undefined ? OTHER : '');
            return (
              <li key={d.id} className="rounded-lg border border-border bg-surface p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_minmax(0,1fr)_150px_32px]">
                  <select value={d.type} onChange={(e) => update(d.id, { type: e.target.value as FleetDocType })} className={input} aria-label="Type de document">
                    {FLEET_DOC_TYPES.map((t) => <option key={t} value={t}>{FLEET_DOC_LABEL[t]}</option>)}
                  </select>
                  <input value={d.numero} onChange={(e) => update(d.id, { numero: e.target.value })} placeholder={`N° ${FLEET_DOC_LABEL[d.type].toLowerCase()}`} aria-label={`Numéro ${FLEET_DOC_LABEL[d.type]}`} className={input} />
                  <input type="date" value={d.date || ''} onChange={(e) => update(d.id, { date: e.target.value || undefined })} aria-label="Date du document" className={input} />
                  <button type="button" onClick={() => onChange(value.filter((x) => x.id !== d.id))} aria-label="Retirer ce document" title="Retirer"
                    className="flex h-10 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-danger/10 hover:text-danger"><X className="h-4 w-4" /></button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_150px]">
                  <select value={supplierValue} aria-label="Fournisseur du document"
                    onChange={(e) => (e.target.value === OTHER ? update(d.id, { fournisseurId: undefined, fournisseurNom: '' }) : update(d.id, { fournisseurId: e.target.value || undefined, fournisseurNom: undefined }))}
                    className={input}>
                    <option value="">Fournisseur…</option>
                    {prestataires.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                    <option value={OTHER}>Autre (saisir le nom)</option>
                  </select>
                  {supplierValue === OTHER
                    ? <input value={d.fournisseurNom || ''} onChange={(e) => update(d.id, { fournisseurNom: e.target.value })} placeholder="Nom du fournisseur" aria-label="Nom du fournisseur" className={input} />
                    : <span className="hidden sm:block" />}
                  <input type="number" inputMode="decimal" min={0} step="0.01" value={d.montant ?? ''} placeholder="Montant (MAD)" aria-label="Montant du document"
                    onChange={(e) => update(d.id, { montant: e.target.value === '' ? undefined : parseFloat(e.target.value) })} className={`${input} text-right`} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
