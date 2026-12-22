import type { FleetDocRef, FleetDocType } from './fleetDocuments';
import { normalizeDocNumber } from './fleetDocuments';
import type { Pneu } from '../stores/usePneuStore';
import type { Maintenance } from '../stores/useMaintenanceStore';
import type { Vidange } from '../stores/useVidangeStore';
import type { MagasinItem, MagasinTransaction } from '../stores/useMagasinStore';
import type { ChargeVariable } from '../stores/useChargeVariableStore';
import type { ApprovisionnementStation, TicketCarburant } from '../types';

export type CorrespondanceSource = 'pneus' | 'maintenance' | 'vidange' | 'magasin' | 'carburant' | 'charges';

export const SOURCE_LABEL: Record<CorrespondanceSource, string> = {
  pneus: 'Pneus', maintenance: 'Maintenance', vidange: 'Vidange', magasin: 'Magasin', carburant: 'Carburant', charges: 'Charges variables',
};

/** The fleet entry a document is attached to. */
export interface CorrespondanceLink {
  /** Id of the entry (fitting, maintenance, ticket…). */
  id: string;
  source: CorrespondanceSource;
  label: string;
  vehicule?: string;
  /** Amount of the entry itself. */
  montant: number;
  date?: string;
  path: string;
}

/** One supplier document, with every entry that refers to it. */
export interface CorrespondanceDoc {
  key: string;
  type: FleetDocType;
  numero: string;
  /** YYYY-MM-DD */
  date: string;
  fournisseurId?: string;
  fournisseur: string;
  /** Amount written on the document when given, otherwise the sum of the linked entries. */
  montant: number;
  links: CorrespondanceLink[];
}

export interface CorrespondanceInput {
  pneus: Pneu[];
  maintenances: Maintenance[];
  vidanges: Vidange[];
  magasinItems: MagasinItem[];
  magasinTransactions: MagasinTransaction[];
  tickets: TicketCarburant[];
  approvisionnements: ApprovisionnementStation[];
  charges: ChargeVariable[];
  vehicules: { id: string; immatriculation: string }[];
  prestataires: { id: string; nom: string }[];
}

const day = (iso?: string) => (iso ? iso.slice(0, 10) : '');
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/** Lists every facture, bon de commande and devis attached to a fleet entry, one row per document. */
export function buildCorrespondance(input: CorrespondanceInput): CorrespondanceDoc[] {
  const immat = (id?: string) => (id ? input.vehicules.find((v) => v.id === id)?.immatriculation : undefined);
  const supplier = (id?: string) => (id ? input.prestataires.find((p) => p.id === id)?.nom || '' : '');
  const docs = new Map<string, CorrespondanceDoc & { docAmounts: number[] }>();

  const add = (doc: Omit<FleetDocRef, 'id'>, link: CorrespondanceLink, fallbackSupplierId?: string, fallbackSupplierName?: string) => {
    if (!doc.numero?.trim()) return;
    const fournisseurId = doc.fournisseurId || (doc.fournisseurNom ? undefined : fallbackSupplierId) || undefined;
    const fournisseur = (fournisseurId ? supplier(fournisseurId) : '') || doc.fournisseurNom?.trim() || (fournisseurId ? '' : fallbackSupplierName?.trim() || '');
    const key = `${doc.type}|${normalizeDocNumber(doc.numero)}|${fournisseurId || fournisseur.toLowerCase()}`;
    const row = docs.get(key) || {
      key, type: doc.type, numero: doc.numero.trim(), date: day(doc.date) || day(link.date), fournisseurId, fournisseur,
      montant: 0, links: [], docAmounts: [],
    };
    if (!row.links.some((l) => l.id === link.id)) row.links.push(link);
    if (doc.montant && doc.montant > 0 && !row.docAmounts.includes(doc.montant)) row.docAmounts.push(doc.montant);
    if (!row.date) row.date = day(doc.date) || day(link.date);
    docs.set(key, row);
  };

  // Pneus: one entry per fitting (tyres saved together).
  const montages = new Map<string, Pneu[]>();
  input.pneus.forEach((p) => {
    const k = p.montageId || `${p.vehiculeId}|${day(p.dateMontage)}|${p.numeroCommande || ''}`;
    montages.set(k, [...(montages.get(k) || []), p]);
  });
  montages.forEach((tyres, montageKey) => {
    const first = tyres[0];
    const link: CorrespondanceLink = {
      id: `pneus:${montageKey}`, source: 'pneus', label: `Montage de ${tyres.length} pneu${tyres.length > 1 ? 's' : ''} (${first.marque} ${first.dimensions})`.trim(),
      vehicule: immat(first.vehiculeId), montant: tyres.reduce((s, t) => s + num(t.cout), 0), date: first.dateMontage,
      path: `/flotte/pneus?vehicule=${encodeURIComponent(first.vehiculeId)}`,
    };
    const attached = first.documents || [];
    attached.forEach((d) => add(d, link, first.fournisseurId));
    if (first.numeroCommande && !attached.some((d) => d.type === 'bon_commande' && normalizeDocNumber(d.numero) === normalizeDocNumber(first.numeroCommande!))) {
      add({ type: 'bon_commande', numero: first.numeroCommande, date: day(first.dateMontage) }, link, first.fournisseurId);
    }
  });

  input.maintenances.forEach((m) => {
    const link: CorrespondanceLink = {
      id: `maintenance:${m.id}`, source: 'maintenance', label: m.description || 'Maintenance', vehicule: immat(m.vehiculeId),
      montant: num(m.coutTotalGlobal ?? m.coutReel ?? m.coutEstime), date: m.dateRealisation || m.datePrevue, path: '/flotte/maintenance',
    };
    const sup = m.fournisseurMaintenanceId || m.fournisseurPieceId || m.prestataireId;
    if (m.numeroDevis) add({ type: 'devis', numero: m.numeroDevis, date: day(m.dateDevis) }, link, sup);
    if (m.numeroCommande) add({ type: 'bon_commande', numero: m.numeroCommande, date: day(m.dateCommande) }, link, sup);
    if (m.numeroFacture) add({ type: 'facture', numero: m.numeroFacture, date: day(m.dateFacture) }, link, sup);
  });

  input.vidanges.forEach((v) => (v.documents || []).forEach((d) => add(d, {
    id: `vidange:${v.id}`, source: 'vidange', label: 'Vidange', vehicule: immat(v.vehiculeId), montant: num(v.cout), date: v.date, path: '/flotte/vidange',
  })));

  input.magasinItems.forEach((it) => (it.documents || []).forEach((d) => add(d, {
    id: `magasin:${it.id}`, source: 'magasin', label: `Achat : ${it.name} (${it.quantity})`, montant: num(it.unitPrice) * num(it.quantity), date: it.dateAdded, path: '/flotte/magasin',
  }, it.supplierId)));
  input.magasinTransactions.forEach((t) => {
    if (!t.documents?.length) return;
    const it = input.magasinItems.find((i) => i.id === t.itemId);
    t.documents.forEach((d) => add(d, {
      id: `magasin-in:${t.id}`, source: 'magasin', label: `Arrivage : ${it?.name || 'article'} (+${t.quantity})`, montant: num(it?.unitPrice) * num(t.quantity), date: t.date, path: '/flotte/magasin',
    }, it?.supplierId));
  });

  input.tickets.forEach((t) => (t.documents || []).forEach((d) => add(d, {
    id: `ticket:${t.id}`, source: 'carburant', label: `Ticket ${t.reference} (${num(t.volume)} L)`, vehicule: immat(t.vehiculeId), montant: num(t.coutTotal), date: t.dateHeure, path: '/flotte/carburant',
  }, t.prestataireId)));
  input.approvisionnements.forEach((a) => (a.documents || []).forEach((d) => add(d, {
    id: `appro:${a.id}`, source: 'carburant', label: `Approvisionnement station (${num(a.volume)} L)`, montant: num(a.coutTotal), date: a.date, path: '/flotte/carburant',
  }, undefined, a.fournisseur && a.fournisseur !== 'Station Interne' && a.fournisseur !== 'N/A' ? a.fournisseur : undefined)));

  input.charges.forEach((c) => (c.documents || []).forEach((d) => add(d, {
    id: `charge:${c.id}`, source: 'charges', label: c.description || 'Charge variable', vehicule: immat(c.vehiculeId), montant: num(c.montant), date: c.date, path: '/flotte/charges-variables',
  })));

  return [...docs.values()].map(({ docAmounts, ...row }) => ({
    ...row,
    montant: docAmounts.length ? docAmounts.reduce((s, a) => s + a, 0) : row.links.reduce((s, l) => s + l.montant, 0),
  }));
}

export type CorrespondanceSort = 'date' | 'numero' | 'fournisseur' | 'type' | 'montant';

export function sortCorrespondance(rows: CorrespondanceDoc[], by: CorrespondanceSort, dir: 'asc' | 'desc') {
  const f = dir === 'asc' ? 1 : -1;
  const coll = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
  const cmp = (a: CorrespondanceDoc, b: CorrespondanceDoc) => {
    switch (by) {
      case 'numero': return coll.compare(a.numero, b.numero);
      case 'fournisseur': return coll.compare(a.fournisseur || '\uffff', b.fournisseur || '\uffff');
      case 'type': return coll.compare(a.type, b.type);
      case 'montant': return a.montant - b.montant;
      default: return a.date.localeCompare(b.date);
    }
  };
  return [...rows].sort((a, b) => f * cmp(a, b) || -a.date.localeCompare(b.date) || coll.compare(a.numero, b.numero));
}
