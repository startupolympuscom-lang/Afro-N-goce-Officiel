import React from 'react';
import { FileText } from 'lucide-react';
import { FLEET_DOC_LABEL, type FleetDocRef } from '../../lib/fleetDocuments';

const SHORT: Record<FleetDocRef['type'], string> = { facture: 'Facture', bon_commande: 'BC', devis: 'Devis' };

/** Small chips showing the documents attached to an entry ("Facture FA-118 · BC 2026-41"). */
export function DocBadges({ docs, className = 'mt-1' }: { docs?: FleetDocRef[]; className?: string }) {
  if (!docs?.length) return null;
  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {docs.map((d) => (
        <span key={d.id} title={`${FLEET_DOC_LABEL[d.type]} ${d.numero}`}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-text-secondary">
          <FileText className="h-3 w-3 text-primary" />{SHORT[d.type]} {d.numero}
        </span>
      ))}
    </span>
  );
}
