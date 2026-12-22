/**
 * Supplier documents (facture, bon de commande, devis) that can be attached, optionally, to any fleet
 * expense: tyre fitting, maintenance, oil change, shop purchase, fuel, variable charge. They are all
 * listed on the Correspondance page.
 */

export type FleetDocType = 'facture' | 'bon_commande' | 'devis';

export interface FleetDocRef {
  id: string;
  type: FleetDocType;
  numero: string;
  /** YYYY-MM-DD */
  date?: string;
  /** Supplier from the Prestataires list… */
  fournisseurId?: string;
  /** …or typed by hand. */
  fournisseurNom?: string;
  /** Amount on the document, when it differs from the entry's amount. */
  montant?: number;
}

export const FLEET_DOC_TYPES: FleetDocType[] = ['facture', 'bon_commande', 'devis'];
export const FLEET_DOC_LABEL: Record<FleetDocType, string> = { facture: 'Facture', bon_commande: 'Bon de commande', devis: 'Devis' };

export const newFleetDocId = () => `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Keeps the documents that have a number, trimmed; returns undefined when there are none. */
export function cleanFleetDocs(docs?: FleetDocRef[]): FleetDocRef[] | undefined {
  const kept = (docs || [])
    .filter((d) => d.numero && d.numero.trim())
    .map((d) => ({
      ...d,
      numero: d.numero.trim(),
      fournisseurNom: d.fournisseurId ? undefined : d.fournisseurNom?.trim() || undefined,
      montant: d.montant !== undefined && Number.isFinite(d.montant) && d.montant > 0 ? d.montant : undefined,
      date: d.date || undefined,
    }));
  return kept.length ? kept : undefined;
}

export const normalizeDocNumber = (n: string) => n.trim().toUpperCase().replace(/\s+/g, '');
