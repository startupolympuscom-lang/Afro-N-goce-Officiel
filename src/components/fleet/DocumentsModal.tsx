import React, { useState } from 'react';
import { FileText, X } from 'lucide-react';
import { DocumentsField } from './DocumentsField';
import { cleanFleetDocs, type FleetDocRef } from '../../lib/fleetDocuments';

/** Edits the documents of an existing entry, e.g. to add the facture once it arrives. */
export function DocumentsModal({ title, subtitle, initial, defaultFournisseurId, defaultDate, onClose, onSave }: {
  title?: string;
  subtitle?: string;
  initial?: FleetDocRef[];
  defaultFournisseurId?: string;
  defaultDate?: string;
  onClose: () => void;
  onSave: (docs: FleetDocRef[] | undefined) => void;
}) {
  const [docs, setDocs] = useState<FleetDocRef[]>(() => initial?.map((d) => ({ ...d })) || []);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title || 'Documents'}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-border p-5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-bold text-text-primary"><FileText className="h-5 w-5 text-primary" /> {title || 'Facture, bon de commande, devis'}</h2>
            {subtitle && <p className="mt-0.5 truncate text-sm text-text-secondary">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-md p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <DocumentsField value={docs} onChange={setDocs} defaultFournisseurId={defaultFournisseurId} defaultDate={defaultDate} />
        </div>
        <div className="flex justify-end gap-3 border-t border-border bg-surface-2 p-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-border bg-surface px-5 py-2.5 font-medium text-text-primary hover:bg-surface-2">Annuler</button>
          <button type="button" onClick={() => onSave(cleanFleetDocs(docs))} className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-hover">Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
