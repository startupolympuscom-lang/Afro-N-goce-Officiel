/**
 * Afro Facturing: devis, bons de commande, bons de livraison and factures issued by the group's companies.
 * Pure types and calculations (no React, no store) so they can be tested on their own.
 */
import { amountInFrenchWords } from './frenchNumbers';

export type FactDocType = 'devis' | 'bon_commande' | 'bon_livraison' | 'facture';
export const FACT_DOC_TYPES: FactDocType[] = ['facture', 'devis', 'bon_commande', 'bon_livraison'];

export const DOC_LABEL: Record<FactDocType, string> = {
  facture: 'Facture', devis: 'Devis', bon_commande: 'Bon de commande', bon_livraison: 'Bon de livraison',
};
export const DOC_PLURAL: Record<FactDocType, string> = {
  facture: 'Factures', devis: 'Devis', bon_commande: 'Bons de commande', bon_livraison: 'Bons de livraison',
};
export const DOC_PREFIX: Record<FactDocType, string> = { facture: 'FA', devis: 'DV', bon_commande: 'BC', bon_livraison: 'BL' };

export const TVA_RATES = [0, 7, 10, 14, 20];
export const UNITS = ['Unité', 'Bouteille', 'Kg', 'Tonne', 'Litre', 'm³', 'Heure', 'Jour', 'Forfait'];
export const PAYMENT_MODES = ['Virement', 'Chèque', 'Espèces', 'Effet', 'Carte bancaire', 'Versement'];

/** A company that issues documents, with the legal details printed on them. */
export interface FactCompany {
  id: string;
  /** Short code used in document numbers (AFR, CHA, BMK). */
  code: string;
  name: string;
  legalForm: string;
  capital: string;
  address: string;
  city: string;
  postalCode: string;
  phone: string;
  email: string;
  website: string;
  ice: string;
  ifiscal: string;
  rc: string;
  patente: string;
  cnss: string;
  bankName: string;
  bankHolder: string;
  rib: string;
  iban: string;
  swift: string;
  /** Data URL (PNG/JPEG), resized on upload. */
  logo?: string;
  /** Hex color used for small accents on the documents. */
  color: string;
  /** Default payment conditions printed on factures. */
  paymentTerms: string;
  /** Days between a facture and its due date. */
  dueDays: number;
  /** Days a devis stays valid. */
  quoteDays: number;
}

export interface FactClient {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  ice: string;
  ifiscal: string;
  rc: string;
  notes: string;
  createdAt: string;
}

export interface FactProduct {
  id: string;
  designation: string;
  description: string;
  reference: string;
  unit: string;
  /** Unit price excluding tax. */
  priceHT: number;
  /** TVA rate in percent. */
  tva: number;
}

export interface FactLine {
  id: string;
  productId?: string;
  designation: string;
  description?: string;
  unit?: string;
  quantity: number;
  /** Unit price excluding tax. */
  unitPrice: number;
  /** TVA rate in percent. */
  tva: number;
}

export interface FactPayment {
  id: string;
  date: string;
  mode: string;
  amount: number;
  reference?: string;
}

/** Client details copied onto the document when it is saved, so editing the client later never changes it. */
export type FactClientSnapshot = Pick<FactClient, 'name' | 'contact' | 'phone' | 'email' | 'address' | 'city' | 'ice' | 'ifiscal' | 'rc'>;

export interface FactDocument {
  id: string;
  type: FactDocType;
  number: string;
  companyId: string;
  clientId: string;
  client: FactClientSnapshot;
  /** YYYY-MM-DD */
  date: string;
  /** Facture: due date. Devis: valid until. Bon de commande: wished delivery date. YYYY-MM-DD */
  dueDate?: string;
  /** Free reference, e.g. the client's order number. */
  reference?: string;
  /** Subject line shown above the table. */
  subject?: string;
  lines: FactLine[];
  notes?: string;
  paymentTerms?: string;
  /** Bon de livraison: print prices too. */
  showPrices?: boolean;
  /** Without TVA: lines show a unit price and a total, the document a single total (line TVA rates are kept but ignored). */
  noTax?: boolean;
  payments: FactPayment[];
  /** Document this one was created from (devis → facture…). */
  sourceId?: string;
  createdAt: string;
  updatedAt: string;
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

export function lineTotals(l: Pick<FactLine, 'quantity' | 'unitPrice' | 'tva'>) {
  const ht = round2(num(l.quantity) * num(l.unitPrice));
  const tva = round2(ht * num(l.tva) / 100);
  return { ht, tva, ttc: round2(ht + tva), unitTva: round2(num(l.unitPrice) * num(l.tva) / 100), unitTtc: round2(num(l.unitPrice) * (1 + num(l.tva) / 100)) };
}

export interface DocTotals {
  ht: number;
  tva: number;
  ttc: number;
  /** One row per TVA rate used, lowest rate first. */
  byRate: { rate: number; ht: number; tva: number; ttc: number }[];
  paid: number;
  balance: number;
}

/** The lines as they are counted: without TVA when the document has none. */
export const taxedLines = <L extends Pick<FactLine, 'tva'>>(lines: L[], noTax?: boolean): L[] => (noTax ? lines.map((l) => ({ ...l, tva: 0 })) : lines);

export function docTotals(doc: Pick<FactDocument, 'lines'> & { payments?: FactPayment[]; noTax?: boolean }): DocTotals {
  const rates = new Map<number, { ht: number; tva: number }>();
  taxedLines(doc.lines, doc.noTax).forEach((l) => {
    const t = lineTotals(l);
    const r = rates.get(num(l.tva)) || { ht: 0, tva: 0 };
    rates.set(num(l.tva), { ht: r.ht + t.ht, tva: r.tva + t.tva });
  });
  const byRate = [...rates.entries()].sort((a, b) => a[0] - b[0])
    .map(([rate, v]) => ({ rate, ht: round2(v.ht), tva: round2(v.tva), ttc: round2(v.ht + v.tva) }));
  const ht = round2(byRate.reduce((s, r) => s + r.ht, 0));
  const tva = round2(byRate.reduce((s, r) => s + r.tva, 0));
  const ttc = round2(ht + tva);
  const paid = round2((doc.payments || []).reduce((s, p) => s + num(p.amount), 0));
  return { ht, tva, ttc, byRate, paid, balance: round2(ttc - paid) };
}

export type InvoiceStatus = 'payee' | 'partielle' | 'en_retard' | 'a_payer';
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  payee: 'Payée', partielle: 'Partiellement payée', en_retard: 'En retard', a_payer: 'À payer',
};

export function invoiceStatus(doc: FactDocument, today = new Date().toISOString().slice(0, 10)): InvoiceStatus {
  const t = docTotals(doc);
  if (t.ttc > 0 && t.balance <= 0.004) return 'payee';
  if (t.paid > 0) return 'partielle';
  if (doc.dueDate && doc.dueDate < today) return 'en_retard';
  return 'a_payer';
}

/** "FA-BMK-26-0007": prefix, company code, 2-digit year, 4-digit sequence. */
export function formatDocNumber(type: FactDocType, companyCode: string, year: number, seq: number) {
  return `${DOC_PREFIX[type]}-${(companyCode || 'SOC').toUpperCase()}-${String(year).slice(-2)}-${String(seq).padStart(4, '0')}`;
}

/** Next free number for this company, type and year: one more than the highest already used. */
export function nextDocNumber(docs: Pick<FactDocument, 'type' | 'companyId' | 'number'>[], type: FactDocType, company: Pick<FactCompany, 'id' | 'code'>, date: string) {
  const year = Number(date.slice(0, 4)) || new Date().getFullYear();
  const head = `${DOC_PREFIX[type]}-${(company.code || 'SOC').toUpperCase()}-${String(year).slice(-2)}-`;
  const max = docs
    .filter((d) => d.type === type && d.companyId === company.id && d.number.toUpperCase().startsWith(head))
    .reduce((m, d) => Math.max(m, parseInt(d.number.slice(head.length), 10) || 0), 0);
  return formatDocNumber(type, company.code, year, max + 1);
}

export const addDays = (day: string, days: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export const todayKey = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/** "1 234,50" — plain spaces only (PDF fonts cannot draw the narrow no-break space). */
export const formatMoney = (n: number) =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num(n)).replace(/[\u202f\u00a0]/g, ' ');
export const formatDH = (n: number) => `${formatMoney(n)} DH`;
export const formatDay = (day?: string) => (day ? day.split('-').reverse().join('/') : '');

export const amountInWords = (ttc: number) => amountInFrenchWords(round2(ttc));

/** What a document can be turned into. */
export const CONVERSIONS: Record<FactDocType, FactDocType[]> = {
  devis: ['facture', 'bon_commande', 'bon_livraison'],
  bon_commande: ['bon_livraison', 'facture'],
  bon_livraison: ['facture'],
  facture: [],
};

export const snapshotClient = (c: FactClient): FactClientSnapshot => ({
  name: c.name, contact: c.contact, phone: c.phone, email: c.email, address: c.address, city: c.city, ice: c.ice, ifiscal: c.ifiscal, rc: c.rc,
});

/** Legal details a company still has to fill in before its factures are complete. */
export function missingCompanyFields(c: FactCompany): string[] {
  const missing: string[] = [];
  if (!c.address.trim()) missing.push('adresse');
  if (!c.ice.trim()) missing.push('ICE');
  if (!c.ifiscal.trim()) missing.push('IF');
  if (!c.rc.trim()) missing.push('RC');
  return missing;
}

export const emptyCompany = (id: string, code: string, name: string, color: string, cnss = ''): FactCompany => ({
  id, code, name, legalForm: '', capital: '', address: '', city: '', postalCode: '', phone: '', email: '', website: '',
  ice: '', ifiscal: '', rc: '', patente: '', cnss, bankName: '', bankHolder: name, rib: '', iban: '', swift: '',
  color, paymentTerms: 'Paiement à 30 jours par virement bancaire.', dueDays: 30, quoteDays: 30,
});

/** The group's three companies; their legal details are filled in on the Sociétés page. */
export const DEFAULT_COMPANIES: FactCompany[] = [
  emptyCompany('afro_negoce', 'AFR', 'Afro Négoce', '#0E6CD0', '9764251'),
  emptyCompany('chakirine_gaz', 'CHA', 'Chakirine Gaz', '#B45309', '8425163'),
  emptyCompany('bensaid_mek', 'BMK', 'Bensaid Mek Énergie', '#007D73'),
];
