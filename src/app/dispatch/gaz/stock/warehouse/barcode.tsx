import React from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import type { GazBrand } from '../../../../../stores/useDispatchGazStore';
import { companyName } from '../../../../../lib/dispatchCompanies';
import { CASE_CAPACITY, STATE_LABEL, positionLabel, sectionCompany, type StockCase, type StorageSection, type Warehouse } from '../../../../../lib/warehouse';

/** Code 128 modules ("1" = bar) for a text, computed by JsBarcode without any DOM. */
export function code128Modules(text: string): string {
  const out: { encodings?: { data: string }[] } = {};
  JsBarcode(out as unknown as HTMLElement, text, { format: 'CODE128' });
  return (out.encodings || []).map((e) => e.data).join('');
}

/** Bars as [start, width] runs, in modules. */
function runs(modules: string) {
  const r: [number, number][] = [];
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] !== '1') continue;
    let j = i;
    while (modules[j + 1] === '1') j++;
    r.push([i, j - i + 1]);
    i = j;
  }
  return r;
}

export function BarcodeSvg({ value, height = 48, className = '' }: { value: string; height?: number; className?: string }) {
  const modules = code128Modules(value);
  const quiet = 10;
  const width = modules.length + quiet * 2;
  return (
    <svg viewBox={`0 0 ${width} ${height + 14}`} className={className} role="img" aria-label={`Code-barres ${value}`} preserveAspectRatio="xMidYMid meet">
      <rect width={width} height={height + 14} fill="#fff" />
      {runs(modules).map(([x, w]) => <rect key={x} x={x + quiet} y={0} width={w} height={height} fill="#000" />)}
      <text x={width / 2} y={height + 11} textAnchor="middle" fontSize={10} fontFamily="monospace" fill="#000">{value}</text>
    </svg>
  );
}

/** A4 sheet of labels (3 × 8, 70 × 37 mm) to stick on the physical cases. */
export function printCaseLabels(cases: StockCase[], sections: StorageSection[], warehouses: Warehouse[], brands: GazBrand[], fileName: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const cols = 3; const rows = 8; const w = 70; const h = 37;
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  [...cases].sort((a, b) => a.sectionId.localeCompare(b.sectionId) || a.stack - b.stack || a.level - b.level).forEach((c, i) => {
    const section = sections.find((s) => s.id === c.sectionId);
    const wh = section && warehouses.find((x) => x.id === section.warehouseId);
    if (!section || !wh) return;
    const k = i % (cols * rows);
    if (i > 0 && k === 0) doc.addPage();
    const x = (k % cols) * w; const y = Math.floor(k / cols) * h + 0.5;
    doc.setDrawColor(220); doc.setLineWidth(0.1); doc.rect(x + 1, y + 1, w - 2, h - 2);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(20);
    doc.text(`${brandName(section.brandId)} ${section.category} - ${STATE_LABEL[section.state]}`, x + 4, y + 5.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(90);
    doc.text(`${companyName(sectionCompany(section, wh))} - ${wh.name}`, x + 4, y + 9);
    doc.text(`${positionLabel(section, c)} - ${CASE_CAPACITY} bouteilles max.`, x + 4, y + 12);
    const modules = code128Modules(c.barcode);
    const bw = Math.min(0.4, (w - 10) / modules.length);
    const bx = x + (w - modules.length * bw) / 2;
    doc.setFillColor(0, 0, 0);
    runs(modules).forEach(([m, n]) => doc.rect(bx + m * bw, y + 14, n * bw, 15, 'F'));
    doc.setFont('courier', 'bold'); doc.setFontSize(9); doc.setTextColor(0);
    doc.text(c.barcode, x + w / 2, y + 33, { align: 'center' });
  });
  doc.save(fileName);
}
