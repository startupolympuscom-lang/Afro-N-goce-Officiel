import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { GazBrand, GazCommande, GazSupplier } from '../../../../stores/useDispatchGazStore';
import { companyLegalName, companyOf, type CompanyId } from '../../../../lib/dispatchCompanies';
import { amountInFrenchWords } from '../../../../lib/frenchNumbers';
import { drawHeader, formatAmount, loadLetterhead, type InvoiceIssuer } from '../facturation/invoicePdf';
import { INVOICE_COMPANIES, toIssuer } from '../facturation/companies';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 18;
const DRAWN_AREA = { top: 52, bottom: 270 };
const INK: [number, number, number] = [10, 28, 32];
const MUTED: [number, number, number] = [100, 116, 139];

/**
 * Full-page A4 letterhead used on purchase orders, per company (files in public/images/documents).
 * `top`/`bottom` delimit the free area in mm; `stamped` means the stamp and signature are printed on it,
 * otherwise a "Cachet et signature" box is drawn under the order.
 */
export interface PurchaseOrderLetterhead { url: string; top: number; bottom: number; stamped: boolean }
export const BC_LETTERHEADS: Partial<Record<CompanyId, PurchaseOrderLetterhead>> = {
  // Official letterhead (header, watermark, stamp and signature at 241–261 mm on the right, footer at 278 mm).
  bensaid_mek: { url: '/images/documents/bon-de-commande-bensaid-mek.jpg', top: 60, bottom: 236, stamped: true },
};

/** Random code for the QR status link: unguessable, so the public page only opens from the printed QR. */
export function newBcToken() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
export const bcStatusUrl = (token: string) => `${window.location.origin}/bc/${token}`;

/** QR code as vector squares (one rectangle per run of dark modules), with its white quiet zone. */
function drawQr(doc: jsPDF, text: string, x: number, y: number, size: number) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size; const cell = size / n;
  doc.setFillColor(255, 255, 255);
  doc.rect(x - cell * 2, y - cell * 2, size + cell * 4, size + cell * 4, 'F');
  doc.setFillColor(0, 0, 0);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.modules.get(r, c)) continue;
      let end = c;
      while (end + 1 < n && qr.modules.get(r, end + 1)) end++;
      doc.rect(x + c * cell, y + r * cell, (end - c + 1) * cell, cell + 0.02, 'F');
      c = end;
    }
  }
}

export interface PurchaseOrderLine { label: string; quantity: number; unitPrice: number; total: number }
export interface PurchaseOrderInput {
  number: string;
  /** YYYY-MM-DD */
  date: string;
  deliveryDate?: string;
  issuer: InvoiceIssuer;
  issuerLegalName: string;
  letterhead?: PurchaseOrderLetterhead;
  supplier: Partial<GazSupplier> & { name: string; clientCode?: string };
  subject: string;
  lines: PurchaseOrderLine[];
  total: number;
  notes?: string;
  /** Public status page encoded in the QR code (invoice received, paid). */
  qrUrl?: string;
  fileName: string;
}

const frDate = (ymd: string) => new Date(`${ymd.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR');

export async function buildPurchaseOrderPdf(input: PurchaseOrderInput) {
  const { issuer, supplier } = input;
  const letterhead = input.letterhead ? await loadLetterhead(input.letterhead.url).catch(() => null) : null;
  const area = letterhead && input.letterhead ? input.letterhead : DRAWN_AREA;
  const stamped = !!(letterhead && input.letterhead?.stamped);
  const top = area.top; const bottom = area.bottom;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const decorated = new Set<number>();
  const decoratePage = () => {
    const page = doc.getCurrentPageInfo().pageNumber;
    if (decorated.has(page)) return;
    decorated.add(page);
    if (letterhead) doc.addImage(letterhead, 'JPEG', 0, 0, PAGE_W, PAGE_H, 'bc-letterhead', 'FAST');
    else drawHeader(doc, issuer);
  };
  decoratePage();

  // Title, number and dates
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('BON DE COMMANDE', MARGIN_X, top + 6);
  const meta: [string, string][] = [
    ['N° :', input.number],
    ['Date :', frDate(input.date)],
    ...(input.deliveryDate ? [['Livraison souhaitée :', frDate(input.deliveryDate)] as [string, string]] : []),
    ['Émis par :', input.issuerLegalName],
  ];
  doc.setFontSize(9.5);
  meta.forEach(([k, v], i) => {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTED);
    doc.text(k, MARGIN_X, top + 15 + i * 5.5);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(v, 58)[0], MARGIN_X + 34, top + 15 + i * 5.5);
  });

  // Supplier box
  const boxW = 86;
  const boxX = PAGE_W - MARGIN_X - boxW;
  const ids = [supplier.ice && `ICE : ${supplier.ice}`, supplier.rc && `RC : ${supplier.rc}`, supplier.ifiscal && `IF : ${supplier.ifiscal}`, supplier.patente && `Patente : ${supplier.patente}`].filter(Boolean) as string[];
  const supplierLines = [
    supplier.address,
    supplier.city,
    ids.slice(0, 2).join('   ') || undefined,
    ids.slice(2).join('   ') || undefined,
    [supplier.phone && `Tél : ${supplier.phone}`, supplier.email].filter(Boolean).join('   ') || undefined,
    supplier.contact ? `À l'attention de : ${supplier.contact}` : undefined,
    supplier.clientCode ? `Notre code client : ${supplier.clientCode}` : undefined,
  ].filter(Boolean) as string[];
  doc.setFontSize(11);
  const nameLines: string[] = doc.splitTextToSize(supplier.name.toUpperCase(), boxW - 10);
  doc.setFontSize(8.8);
  const wrapped = supplierLines.flatMap((l) => doc.splitTextToSize(l, boxW - 10) as string[]);
  const boxH = 12 + nameLines.length * 5 + wrapped.length * 4.3 + 2;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(boxX, top - 2, boxW, boxH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text('FOURNISSEUR', boxX + 5, top + 4);
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text(nameLines, boxX + 5, top + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  let y = top + 10 + nameLines.length * 5;
  wrapped.forEach((line) => { doc.text(line, boxX + 5, y); y += 4.3; });

  // Subject
  const startY = Math.max(top + 15 + meta.length * 5.5 + 6, top + boxH + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(`Objet : ${input.subject}`, MARGIN_X, startY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Nous vous prions de bien vouloir nous livrer les articles suivants :', MARGIN_X, startY + 6);

  autoTable(doc, {
    startY: startY + 10,
    margin: { top, bottom: PAGE_H - bottom, left: MARGIN_X, right: MARGIN_X },
    head: [['Désignation', 'Quantité', 'Prix unitaire (MAD)', 'Montant (MAD)']],
    body: input.lines.map((l) => [l.label, String(l.quantity), formatAmount(l.unitPrice), formatAmount(l.total)]),
    foot: [[{ content: 'Montant total', colSpan: 3, styles: { halign: 'right' } }, `${formatAmount(input.total)} MAD`]],
    theme: 'grid',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 3, textColor: INK, lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: issuer.color, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fillColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [247, 250, 250] },
    footStyles: { fillColor: [255, 255, 255], textColor: INK, fontStyle: 'bold', fontSize: 11 },
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right', cellWidth: 22 }, 2: { halign: 'right', cellWidth: 36 }, 3: { halign: 'right', cellWidth: 36 } },
    willDrawPage: decoratePage,
  });

  // Amount in words, conditions, observations, stamp box
  let after = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 30) + 8;
  const block = (lines: string[], bold = false, size = 9.5) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const h = lines.length * 4.6;
    if (after + h > bottom) { doc.addPage(); decoratePage(); after = top + 4; }
    doc.text(lines, MARGIN_X, after);
    after += h + 1.5;
  };
  doc.setTextColor(...INK);
  doc.setFontSize(9.5);
  block(doc.splitTextToSize(`Arrêté le présent bon de commande à la somme de : ${amountInFrenchWords(input.total)}.`, PAGE_W - 2 * MARGIN_X) as string[], true);
  after += 2;
  doc.setTextColor(51, 65, 85);
  if (supplier.paymentTerms) block(doc.splitTextToSize(`Conditions de paiement : ${supplier.paymentTerms}`, PAGE_W - 2 * MARGIN_X) as string[]);
  if (input.notes?.trim()) block(doc.splitTextToSize(`Observations : ${input.notes.trim()}`, PAGE_W - 2 * MARGIN_X) as string[]);

  // QR code (left) and, without a stamped letterhead, a stamp box (right). On the stamped letterhead the
  // QR sits at the bottom left, level with the printed stamp and signature.
  const qrSize = 22;
  const rowH = Math.max(input.qrUrl ? qrSize + 2 : 0, stamped ? 0 : 32);
  let rowY = after + 4;
  if (!stamped && rowH && rowY + rowH > bottom) { doc.addPage(); decoratePage(); rowY = top + 4; }
  if (input.qrUrl) {
    const qx = MARGIN_X; const qy = stamped ? bottom + 6 : rowY;
    drawQr(doc, input.qrUrl, qx, qy, qrSize);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...INK);
    doc.text('Suivi de ce bon de commande', qx + qrSize + 4, qy + 5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor(...MUTED);
    doc.text(doc.splitTextToSize('Scannez le QR code pour voir si la facture a été reçue et si la commande est payée.', 62) as string[], qx + qrSize + 4, qy + 9.5);
    doc.setFont('courier', 'bold'); doc.setFontSize(8); doc.setTextColor(...INK);
    doc.text(input.number, qx + qrSize + 4, qy + 19.5);
  }
  if (!stamped) {
    const w = 72; const h = 32;
    const x = PAGE_W - MARGIN_X - w;
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, rowY, w, h, 2, 2, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('CACHET ET SIGNATURE', x + w / 2, rowY + 5, { align: 'center' });
  }

  const pages = doc.getNumberOfPages();
  if (pages > 1) {
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(`${input.number} · page ${p} / ${pages}`, PAGE_W - MARGIN_X, top - 4, { align: 'right' });
    }
  }
  return doc;
}

export async function downloadPurchaseOrderPdf(input: PurchaseOrderInput) {
  (await buildPurchaseOrderPdf(input)).save(input.fileName);
}

/** Opens the purchase order in a new tab with the print dialog. */
export async function printPurchaseOrderPdf(input: PurchaseOrderInput) {
  const tab = window.open('', '_blank'); // opened during the click, or pop-up blockers stop it
  try {
    const doc = await buildPurchaseOrderPdf(input);
    doc.autoPrint();
    const url = String(doc.output('bloburl'));
    if (tab) tab.location.href = url; else window.location.href = url;
  } catch (error) {
    tab?.close();
    throw error;
  }
}

const sizeOrder = (c: string) => parseFloat(c) || 0;
export const lineLabel = (l: Pick<GazCommande, 'kind' | 'category'>, brandName: string) =>
  (l.kind || 'gaz') === 'bouteille' ? `Bouteille ${brandName} ${l.category} (emballage neuf)` : `Recharge gaz ${brandName} ${l.category}`;

/** Everything printed on the bon de commande, from the order lines and the supplier list. */
export function purchaseOrderFromLines(opts: {
  lines: GazCommande[]; brands: GazBrand[]; suppliers: GazSupplier[]; issuerDetails?: string[];
}): PurchaseOrderInput {
  const { lines, brands, suppliers } = opts;
  const first = lines[0];
  const company = companyOf(first.company);
  const supplierEntity = suppliers.find((s) => s.id === first.supplierId);
  const supplier = supplierEntity
    ? { ...supplierEntity, clientCode: supplierEntity.clientCodes?.[company] }
    : { name: first.supplierName || first.supplierId || 'Fournisseur' };
  const invoiceCompany = INVOICE_COMPANIES.find((c) => c.id === company) ?? INVOICE_COMPANIES[0];
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const sorted = [...lines].sort((a, b) => ((a.kind || 'gaz') === (b.kind || 'gaz') ? 0 : (a.kind || 'gaz') === 'gaz' ? -1 : 1)
    || brandName(a.brandId).localeCompare(brandName(b.brandId)) || sizeOrder(a.category) - sizeOrder(b.category));
  const kinds = new Set(lines.map((l) => l.kind || 'gaz'));
  const number = first.bcNumber || first.id;
  return {
    number,
    date: first.date,
    deliveryDate: first.deliveryDate,
    issuer: toIssuer({ ...invoiceCompany, letterheadUrl: undefined }, opts.issuerDetails ?? []),
    issuerLegalName: companyLegalName(company),
    letterhead: BC_LETTERHEADS[company],
    supplier: { ...supplier, name: supplierEntity?.name || first.supplierName || first.supplierId || 'Fournisseur' },
    subject: kinds.size > 1 ? 'Commande de gaz et de bouteilles' : kinds.has('bouteille') ? 'Commande de bouteilles' : 'Commande de gaz',
    lines: sorted.map((l) => ({ label: lineLabel(l, brandName(l.brandId)), quantity: l.quantity, unitPrice: l.unitPrice, total: l.totalPrice })),
    total: lines.reduce((s, l) => s + l.totalPrice, 0),
    notes: first.notes,
    qrUrl: first.bcToken ? bcStatusUrl(first.bcToken) : undefined,
    fileName: `${number}.pdf`,
  };
}

const CODES: Record<CompanyId, string> = { afro_negoce: 'AFR', chakirine_gaz: 'CHA', bensaid_mek: 'BMK' };
/** Next purchase order number for a company and year: BC-AFR-2026-0001, BC-AFR-2026-0002… */
export function nextBcNumber(commandes: GazCommande[], company: CompanyId, date: string) {
  const prefix = `BC-${CODES[company]}-${date.slice(0, 4)}-`;
  const max = commandes.reduce((m, c) => (c.bcNumber?.startsWith(prefix) ? Math.max(m, parseInt(c.bcNumber.slice(prefix.length), 10) || 0) : m), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
