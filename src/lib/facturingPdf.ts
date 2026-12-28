import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DOC_LABEL, amountInWords, docTotals, formatDH, formatDay, formatMoney, lineTotals, taxedLines,
  type FactCompany, type FactDocument,
} from './facturing';

type RGB = [number, number, number];
const INK: RGB = [17, 24, 39];
const MUTED: RGB = [107, 114, 128];
const PANEL: RGB = [242, 242, 242];
const RULE: RGB = [214, 214, 214];
const W = 210;
const M = 12;
const RIGHT = W - M;
const FOOTER_TOP = 269;
const LIMIT = 271;

/** jsPDF's standard fonts only know the Windows-1252 characters. */
const clean = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ').replace(/\u2212/g, '-');

const hexToRgb = (hex: string): RGB => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [55, 65, 81];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const STATEMENT: Record<FactDocument['type'], string> = {
  facture: 'Arrêtée la présente facture à la somme de',
  devis: 'Arrêté le présent devis à la somme de',
  bon_commande: 'Arrêté le présent bon de commande à la somme de',
  bon_livraison: 'Arrêté le présent bon de livraison à la somme de',
};

const DATE_LABEL: Record<FactDocument['type'], string> = {
  facture: "Date d'échéance", devis: "Valable jusqu'au", bon_commande: 'Livraison souhaitée', bon_livraison: 'Date de livraison',
};

export function buildFacturingPdf(doc: FactDocument, company: FactCompany): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const text = (s: string, x: number, y: number, opts?: Parameters<jsPDF['text']>[3]) => pdf.text(clean(s), x, y, opts);
  const font = (style: 'normal' | 'bold' | 'italic', size: number, color: RGB = INK) => {
    pdf.setFont('helvetica', style); pdf.setFontSize(size); pdf.setTextColor(...color);
  };
  const panel = (x: number, y: number, w: number, h: number) => { pdf.setFillColor(...PANEL); pdf.roundedRect(x, y, w, h, 2.5, 2.5, 'F'); };
  const accent = hexToRgb(company.color);
  const totals = docTotals(doc);
  const withPrices = doc.type !== 'bon_livraison' || !!doc.showPrices;
  const noTax = !!doc.noTax;
  const title = DOC_LABEL[doc.type].toUpperCase();

  /** Label on the left, value right-aligned (wrapped), returns the next y. */
  const keyValues = (rows: [string, string | undefined][], x: number, w: number, y: number, labelW = 34) => {
    rows.filter(([, v]) => v && v.trim()).forEach(([k, v]) => {
      font('bold', 8.5);
      text(k, x, y);
      font('normal', 8.5);
      const lines = pdf.splitTextToSize(clean(v!.trim()), w - labelW) as string[];
      lines.forEach((line, i) => text(line, x + w, y + i * 3.9, { align: 'right' }));
      y += Math.max(1, lines.length) * 3.9 + 0.6;
    });
    return y;
  };
  const ensure = (y: number, h: number) => {
    if (y + h <= LIMIT) return y;
    pdf.addPage();
    smallHeader();
    return 24;
  };
  const smallHeader = () => {
    font('bold', 9, MUTED);
    text(`${title} ${doc.number}`, RIGHT, 12, { align: 'right' });
  };

  // ── Header: logo or name on the left, document type and number on the right
  let logoBottom = 24;
  if (company.logo) {
    try {
      const p = pdf.getImageProperties(company.logo);
      const h = Math.min(16, (55 * p.height) / p.width);
      const w = (h * p.width) / p.height;
      pdf.addImage(company.logo, company.logo.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, 12, w, h);
      logoBottom = 12 + h;
    } catch {
      company = { ...company, logo: undefined };
    }
  }
  if (!company.logo) {
    pdf.setFillColor(...accent);
    pdf.roundedRect(M, 13, 4, 10, 1, 1, 'F');
    font('bold', 15);
    text(company.name, M + 7, 20);
    if (company.legalForm) { font('normal', 8, MUTED); text(company.legalForm, M + 7, 24.5); }
  }
  font('bold', 18);
  const titleLines = pdf.splitTextToSize(title, 90) as string[];
  titleLines.forEach((l, i) => text(l, RIGHT, 18 + i * 7, { align: 'right' }));
  font('bold', 12);
  text(doc.number, RIGHT, 18 + titleLines.length * 7, { align: 'right' });

  // ── Client (left) and dates + bank details (right)
  let y = Math.max(logoBottom, 18 + titleLines.length * 7) + 8;
  const leftW = 95;
  const rightX = 113;
  const rightW = RIGHT - rightX;

  const nameLines = pdf.splitTextToSize(clean(doc.client.name || '—'), leftW - 12) as string[];
  const boxH = 10 + nameLines.length * 4.6;
  panel(M, y, leftW, boxH);
  font('bold', 9.5);
  text(doc.type === 'bon_commande' ? 'Destinataire' : 'Client', M + 6, y + 6.5);
  font('normal', 10);
  nameLines.forEach((l, i) => text(l, M + 6, y + 11.5 + i * 4.6));
  const address = [doc.client.address, doc.client.city].filter((s) => s && s.trim()).join(', ');
  let leftY = keyValues([
    ['Contact', doc.client.contact],
    ['Adresse', address],
    ['ICE', doc.client.ice],
    ['IF', doc.client.ifiscal],
    ['RC', doc.client.rc],
    ['Téléphone', doc.client.phone],
    ['Email', doc.client.email],
  ], M, leftW, y + boxH + 6);

  let rightY = keyValues([
    ["Date d'émission", formatDay(doc.date)],
    [DATE_LABEL[doc.type], doc.type === 'bon_livraison' ? formatDay(doc.dueDate || doc.date) : formatDay(doc.dueDate)],
    ['Référence', doc.reference],
  ], rightX, rightW, y + 4, 38);

  const bank: [string, string | undefined][] = [
    ['Titulaire', company.bankHolder || company.name],
    ['Banque', company.bankName],
    ['RIB', company.rib],
    ['IBAN', company.iban],
    ['SWIFT', company.swift],
  ];
  if ((doc.type === 'facture' || doc.type === 'devis') && (company.rib || company.iban)) {
    const rows = bank.filter(([, v]) => v && v.trim());
    const est = rows.reduce((h, [, v]) => h + (pdf.splitTextToSize(clean(v!), rightW - 10 - 20) as string[]).length * 3.9 + 0.6, 0);
    const top = rightY + 2;
    panel(rightX, top, rightW, est + 14);
    font('bold', 9.5);
    text('Coordonnées bancaires', rightX + 5, top + 7);
    rightY = keyValues(rows, rightX + 5, rightW - 10, top + 13, 20) + 3;
  }
  y = Math.max(leftY, rightY) + 4;
  pdf.setDrawColor(...RULE); pdf.setLineWidth(0.3);
  pdf.line(M, y, RIGHT, y);
  y += 7;

  if (doc.subject?.trim()) {
    font('bold', 12.5);
    const s = pdf.splitTextToSize(clean(doc.subject.trim()), RIGHT - M) as string[];
    s.forEach((l, i) => text(l, M + 1, y + i * 5.5));
    y += s.length * 5.5 + 2;
  }

  // ── Lines
  const head = !withPrices ? [['DÉSIGNATION', 'UNITÉ', 'QUANTITÉ']]
    : noTax ? [['DÉSIGNATION', 'PRIX UNITAIRE', 'QUANTITÉ', 'TOTAL']]
    : [['DÉSIGNATION', 'PRIX HT', 'TVA', 'PRIX TTC', 'QUANTITÉ', 'TOTAL TTC']];
  const body: any[] = [];
  taxedLines(doc.lines, noTax).forEach((l) => {
    const t = lineTotals(l);
    const qty = formatMoney(l.quantity).replace(/,00$/, '');
    const qtyUnit = `${qty}${l.unit && l.unit !== 'Unité' ? ` ${l.unit}` : ''}`;
    body.push(!withPrices ? [clean(l.designation), l.unit || 'Unité', qty]
      : noTax ? [clean(l.designation), formatDH(l.unitPrice), qtyUnit, formatDH(t.ht)]
      : [clean(l.designation), formatDH(l.unitPrice), `${formatDH(t.unitTva)}\n(${l.tva} %)`, formatDH(t.unitTtc), qtyUnit, formatDH(t.ttc)]);
    if (l.description?.trim()) {
      body.push([{ content: clean(l.description.trim()), colSpan: head[0].length, styles: { textColor: MUTED, fontSize: 7.8, cellPadding: { top: 0, bottom: 1.8, left: 6, right: 2 } } }]);
    }
  });
  autoTable(pdf, {
    startY: y,
    head,
    body,
    theme: 'plain',
    margin: { left: M, right: M, top: 22, bottom: 297 - LIMIT },
    styles: { font: 'helvetica', fontSize: 8.6, textColor: INK, cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 }, valign: 'top', overflow: 'linebreak' },
    headStyles: { fontStyle: 'bold', fontSize: 8.6, textColor: INK },
    columnStyles: !withPrices
      ? { 0: { cellWidth: 'auto' }, 1: { cellWidth: 35 }, 2: { halign: 'right', cellWidth: 30 } }
      : noTax
        ? { 0: { cellWidth: 'auto' }, 1: { halign: 'right', cellWidth: 32 }, 2: { halign: 'right', cellWidth: 28 }, 3: { halign: 'right', cellWidth: 32 } }
        : { 0: { cellWidth: 'auto' }, 1: { halign: 'right', cellWidth: 24 }, 2: { halign: 'right', cellWidth: 22 }, 3: { halign: 'right', cellWidth: 24 }, 4: { halign: 'right', cellWidth: 20 }, 5: { halign: 'right', cellWidth: 27 } },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index > 0 && (withPrices || data.column.index === 2)) data.cell.styles.halign = 'right';
    },
    didDrawPage: (data) => { if (data.pageNumber > 1) smallHeader(); },
  });
  y = ((pdf as any).lastAutoTable?.finalY ?? y) + 3;

  // ── Totals
  if (withPrices && noTax) {
    // Just the sum.
    y = ensure(y, 14);
    panel(M, y, RIGHT - M, 11);
    font('bold', 11);
    text('TOTAL', M + 6, y + 7.4);
    text(formatDH(totals.ttc), RIGHT - 6, y + 7.4, { align: 'right' });
    y += 15.5;
    const words = `${STATEMENT[doc.type]} : ${amountInWords(totals.ttc)}.`;
    font('italic', 8.8);
    const wl = pdf.splitTextToSize(clean(words), RIGHT - M - 4) as string[];
    y = ensure(y, wl.length * 4.2 + 3);
    wl.forEach((l, i) => text(l, M + 2, y + i * 4.2));
    y += wl.length * 4.2 + 3;
  } else if (withPrices) {
    y = ensure(y, 12);
    panel(M, y, RIGHT - M, 9);
    font('bold', 8.8);
    text(`Total${doc.client.name ? ` (${doc.client.name})` : ''}`.slice(0, 90), M + 4, y + 5.8);
    text(formatDH(totals.ttc), RIGHT - 4, y + 5.8, { align: 'right' });
    y += 12;

    const rateRows = totals.byRate.length;
    const h = 26 + rateRows * 4.4;
    y = ensure(y, h);
    panel(M, y, RIGHT - M, h);
    font('bold', 11);
    text('TOTAL', M + 6, y + 8);
    text(formatDH(totals.ttc), RIGHT - 6, y + 8, { align: 'right' });
    pdf.setDrawColor(...RULE); pdf.line(M + 6, y + 11.5, RIGHT - 6, y + 11.5);
    const cols = [110, 140, 168, RIGHT - 6];
    font('bold', 9);
    ['TAUX TVA', 'TOTAL HT', 'TVA', 'MONTANT'].forEach((c, i) => text(c, cols[i], y + 17, { align: 'right' }));
    font('normal', 8.6);
    let ry = y + 22;
    totals.byRate.forEach((r) => {
      [`${r.rate} %`, formatDH(r.ht), formatDH(r.tva), formatDH(r.ttc)].forEach((c, i) => text(c, cols[i], ry, { align: 'right' }));
      ry += 4.4;
    });
    font('bold', 8.6);
    ['Total', formatDH(totals.ht), formatDH(totals.tva), formatDH(totals.ttc)].forEach((c, i) => text(c, cols[i], ry, { align: 'right' }));
    y += h + 4.5;

    const words = `${STATEMENT[doc.type]} : ${amountInWords(totals.ttc)} TTC.`;
    font('italic', 8.8);
    const wl = pdf.splitTextToSize(clean(words), RIGHT - M - 4) as string[];
    y = ensure(y, wl.length * 4.2 + 3);
    wl.forEach((l, i) => text(l, M + 2, y + i * 4.2));
    y += wl.length * 4.2 + 3;
  } else {
    y = ensure(y, 12);
    panel(M, y, RIGHT - M, 9);
    font('bold', 8.8);
    text('Nombre de lignes', M + 4, y + 5.8);
    text(String(doc.lines.length), RIGHT - 4, y + 5.8, { align: 'right' });
    y += 14;
  }

  // ── Payments and balance (factures)
  if (doc.type === 'facture') {
    const payments = doc.payments || [];
    if (payments.length) {
      const h = 19.5 + payments.length * 4.4;
      y = ensure(y, h);
      panel(M, y, RIGHT - M, h);
      font('bold', 10);
      text('PAIEMENT', M + 6, y + 7.5);
      font('bold', 9);
      text('PAYÉ LE', 160, y + 7.5, { align: 'right' });
      text('TOTAL', RIGHT - 6, y + 7.5, { align: 'right' });
      font('normal', 8.6);
      let py = y + 13.5;
      payments.forEach((p) => {
        text(`${p.mode}${p.reference ? ` (${p.reference})` : ''}`.slice(0, 80), M + 6, py);
        text(formatDay(p.date), 160, py, { align: 'right' });
        text(`-${formatDH(p.amount)}`, RIGHT - 6, py, { align: 'right' });
        py += 4.4;
      });
      font('bold', 8.6);
      text('Total', M + 6, py);
      text(`-${formatDH(totals.paid)}`, RIGHT - 6, py, { align: 'right' });
      y += h + 3;
    }
    y = ensure(y, 14);
    panel(M, y, RIGHT - M, 11);
    font('bold', 10.5);
    text('SOLDE', M + 6, y + 7.2);
    text(formatDH(Math.max(0, totals.balance)), RIGHT - 6, y + 7.2, { align: 'right' });
    y += 15;
  }

  // ── Conditions and notes
  const notes: [string, string | undefined][] = [
    ['Conditions de paiement', doc.type === 'facture' || doc.type === 'devis' ? doc.paymentTerms : undefined],
    ['Notes', doc.notes],
  ];
  const shown = notes.filter(([, v]) => v && v.trim());
  if (shown.length) {
    // Side by side when there are two, to keep a usual facture on one page.
    const colW = shown.length === 2 ? (RIGHT - M - 8) / 2 : RIGHT - M - 4;
    font('normal', 8.6);
    const blocks = shown.map(([k, v]) => ({ k, lines: pdf.splitTextToSize(clean(v!.trim()), colW) as string[] }));
    const h = 6 + Math.max(...blocks.map((b) => b.lines.length)) * 4;
    y = ensure(y, h);
    blocks.forEach((b, i) => {
      const x = M + 2 + i * (colW + 4);
      font('bold', 8.8); text(b.k, x, y);
      font('normal', 8.6, [55, 65, 81]);
      b.lines.forEach((l, j) => text(l, x, y + 4.4 + j * 4));
    });
    y += h + 3;
  }

  // ── Signatures
  const boxes: string[] = doc.type === 'devis' ? ['Bon pour accord du client (date, cachet et signature)']
    : doc.type === 'bon_commande' ? ['Cachet et signature']
    : doc.type === 'bon_livraison' ? ['Livré par', 'Reçu par (nom, date et signature)']
    : [];
  if (boxes.length) {
    y = ensure(y + 2, 32);
    const bw = 85;
    boxes.forEach((label, i) => {
      const x = boxes.length === 1 ? RIGHT - bw : i === 0 ? M : RIGHT - bw;
      pdf.setDrawColor(...RULE); pdf.setLineWidth(0.3);
      pdf.roundedRect(x, y, bw, 28, 2.5, 2.5, 'S');
      font('bold', 8.4, MUTED);
      text(label, x + 4, y + 5.5);
    });
  }

  // ── Footer on every page
  const pages = pdf.getNumberOfPages();
  const line1 = [company.name + (company.legalForm ? ` ${company.legalForm}` : '') + (company.capital ? ` au capital de ${company.capital}` : ''), company.email, company.phone, company.website].filter(Boolean).join(' | ');
  const line2 = [
    company.rc && `R.C : ${company.rc}`, company.ice && `ICE : ${company.ice}`, company.patente && `TP : ${company.patente}`,
    company.ifiscal && `IF : ${company.ifiscal}`, company.cnss && `CNSS : ${company.cnss}`,
  ].filter(Boolean).join(' - ');
  const line3 = [company.address, [company.postalCode, company.city].filter(Boolean).join(' ')].filter((s) => s && s.trim()).join(', ');
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    font('normal', 8, [55, 65, 81]);
    [line1, line2, line3].filter(Boolean).forEach((l, j) => text(l, W / 2, FOOTER_TOP + 8 + j * 4, { align: 'center', maxWidth: RIGHT - M }));
    font('normal', 7.5, MUTED);
    text(`${i} / ${pages}`, RIGHT, 291, { align: 'right' });
  }
  return pdf;
}

export const facturingFileName = (doc: FactDocument) => `${doc.number}${doc.client.name ? ` - ${doc.client.name}` : ''}.pdf`.replace(/[\\/:*?"<>|]/g, '-');

export function downloadFacturingPdf(doc: FactDocument, company: FactCompany) {
  buildFacturingPdf(doc, company).save(facturingFileName(doc));
}

/** Opens the document in a new tab with the print dialog. */
export function printFacturingPdf(doc: FactDocument, company: FactCompany) {
  const tab = window.open('', '_blank'); // opened during the click, or pop-up blockers stop it
  const pdf = buildFacturingPdf(doc, company);
  pdf.autoPrint();
  const url = String(pdf.output('bloburl'));
  if (tab) tab.location.href = url; else window.location.href = url;
}

export const facturingPdfUrl = (doc: FactDocument, company: FactCompany) => String(buildFacturingPdf(doc, company).output('bloburl'));
