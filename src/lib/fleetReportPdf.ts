import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COST_CATEGORIES, COST_LABEL, changePct, type MonthlyReport } from './fleetReports';

const clean = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');
export const mad = (n: number) => clean(`${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)} MAD`);
const int = (n: number) => clean(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n || 0));
const dec1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : clean(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n)));
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
const pct = (p: number | null) => (p === null ? '—' : `${p > 0 ? '+' : ''}${dec1(p)} %`);

const TYPE: Record<string, string> = { preventive: 'Préventive', curative: 'Curative', inspection: 'Inspection' };
const STATUS: Record<string, string> = { terminee: 'Terminée', en_cours: 'En cours', planifiee: 'Planifiée', annulee: 'Annulée', payee: 'Payée', non_payee: 'Non payée', contestee: 'Contestée' };

/** The month's report as an A4 landscape PDF. */
export function buildFleetReportPdf(r: MonthlyReport, company = 'Afro Négoce'): jsPDF {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = 297;
  const M = 12;
  const INK: [number, number, number] = [17, 24, 39];
  const PRIMARY: [number, number, number] = [11, 92, 173];
  let y = 0;

  pdf.setFillColor(...PRIMARY);
  pdf.rect(0, 0, W, 26, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9);
  pdf.text(clean(`FLEETOPS · ${company.toUpperCase()}`), M, 9);
  pdf.setFontSize(17);
  pdf.text(clean(`Rapport mensuel - ${r.label}`), M, 19);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5);
  pdf.text(clean(`Généré le ${new Date().toLocaleDateString('fr-FR')}`), W - M, 19, { align: 'right' });
  pdf.setTextColor(...INK);
  y = 34;

  const section = (title: string) => {
    if (y > 160) { pdf.addPage(); y = 16; }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11.5); pdf.setTextColor(...INK);
    pdf.text(clean(title), M, y);
    y += 2.5;
  };
  const table = (head: string[], body: (string | number)[][], opts: { right?: number[]; foot?: (string | number)[] } = {}) => {
    autoTable(pdf, {
      startY: y,
      head: [head.map(clean)],
      body: body.map((row) => row.map((c) => clean(String(c)))),
      foot: opts.foot ? [opts.foot.map((c) => clean(String(c)))] : undefined,
      theme: 'striped',
      margin: { left: M, right: M, bottom: 16 },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: INK, overflow: 'linebreak' },
      headStyles: { fillColor: PRIMARY, textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [235, 240, 246], textColor: INK, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: Object.fromEntries((opts.right || []).map((i) => [i, { halign: 'right' }])),
      didParseCell: (d) => { if ((d.section === 'head' || d.section === 'foot') && (opts.right || []).includes(d.column.index)) d.cell.styles.halign = 'right'; },
    });
    y = ((pdf as any).lastAutoTable?.finalY ?? y) + 8;
  };

  // Key figures
  const p = r.previous;
  section('Chiffres clés');
  table(['Indicateur', r.label, 'Mois précédent', 'Évolution'], [
    ['Coût total', mad(r.costs.total), p ? mad(p.total) : '—', pct(changePct(r.costs.total, p?.total))],
    ['Kilomètres parcourus (relevés aux pleins)', `${int(r.km)} km`, p ? `${int(p.km)} km` : '—', pct(changePct(r.km, p?.km))],
    ['Carburant', `${dec1(r.fuel.litres)} L · ${mad(r.fuel.cost)}`, p ? `${dec1(p.litres)} L · ${mad(p.carburant)}` : '—', pct(changePct(r.fuel.litres, p?.litres))],
    ['Consommation moyenne', r.l100 === null ? '—' : `${dec1(r.l100)} L/100 km`, '', ''],
    ['Coût par kilomètre', r.costPerKm === null ? '—' : mad(r.costPerKm), '', ''],
    ['Missions (terminées / total)', `${r.missions.done} / ${r.missions.total}`, '', ''],
    ['Maintenances réalisées', String(r.maintenance.done), '', ''],
  ], { right: [1, 2, 3] });

  section('Répartition des coûts');
  table(['Catégorie', 'Montant', 'Part'], COST_CATEGORIES.filter((k) => r.costs[k] > 0).map((k) => [
    COST_LABEL[k], mad(r.costs[k]), r.costs.total > 0 ? `${dec1((r.costs[k] / r.costs.total) * 100)} %` : '—',
  ]), { right: [1, 2], foot: ['Total', mad(r.costs.total), '100 %'] });

  if (r.vehicles.length) {
    section('Coûts par véhicule');
    table(['Véhicule', 'Km', 'Carburant', 'Maintenance', 'Vidanges', 'Pneus', 'Charges', 'Leasing', 'Amendes', 'Total', 'Coût/km'],
      r.vehicles.map((v) => [v.immatriculation, int(v.km), mad(v.carburant), mad(v.maintenance), mad(v.vidange), mad(v.pneus), mad(v.charges), mad(v.leasing), mad(v.amendes), mad(v.total), v.costPerKm === null ? '—' : mad(v.costPerKm)]),
      { right: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
  }

  if (r.fuel.pleins || r.supplies.count) {
    section('Carburant');
    table(['Véhicule', 'Pleins', 'Litres', 'Km', 'L/100 km', 'Coût'],
      r.vehicles.filter((v) => v.pleins).map((v) => [v.immatriculation, v.pleins, dec1(v.litres), int(v.km), dec1(v.l100), mad(v.carburant)]),
      { right: [1, 2, 3, 4, 5], foot: ['Total', r.fuel.pleins, dec1(r.fuel.litres), int(r.km), dec1(r.l100), mad(r.fuel.cost)] });
    if (r.supplies.count) {
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5);
      pdf.text(clean(`Station interne : ${r.supplies.count} approvisionnement(s), ${dec1(r.supplies.litres)} L achetés pour ${mad(r.supplies.cost)}. Pleins à la station interne : ${dec1(r.fuel.interne)} L, en station externe : ${dec1(r.fuel.externe)} L.`), M, y - 4);
      y += 3;
    }
  }

  if (r.maintenance.items.length) {
    section('Maintenance');
    table(['Date', 'Véhicule', 'Type', 'Intervention', 'Statut', 'Coût'],
      r.maintenance.items.map((m) => [day(m.date), m.vehicule, TYPE[m.type] || m.type, m.description, STATUS[m.status] || m.status, m.counted ? mad(m.cost) : `(${mad(m.cost)})`]),
      { right: [5] });
    if (r.maintenance.planned || r.maintenance.cancelled) {
      pdf.setFont('helvetica', 'italic'); pdf.setFontSize(8);
      pdf.text(clean('Montants entre parenthèses : interventions planifiées non clôturées ou annulées, non comptées dans les coûts.'), M, y - 4);
      y += 2;
    }
  }
  if (r.vidanges.length) {
    section('Vidanges');
    table(['Date', 'Véhicule', 'Kilométrage', 'Huile', 'Coût'], r.vidanges.map((v) => [day(v.date), v.vehicule, `${int(v.km)} km`, v.litres ? `${dec1(v.litres)} L` : '—', mad(v.cost)]), { right: [2, 3, 4] });
  }
  if (r.pneus.length) {
    section('Pneus');
    table(['Date', 'Véhicule', 'Pneus montés', 'Coût'], r.pneus.map((x) => [day(x.date), x.vehicule, x.tyres, mad(x.cost)]), { right: [2, 3] });
  }
  if (r.charges.length) {
    section('Charges variables');
    table(['Date', 'Véhicule', 'Description', 'Montant'], r.charges.map((c) => [day(c.date), c.vehicule, c.description, mad(c.amount)]), { right: [3] });
  }
  if (r.drivers.length) {
    section('Chauffeurs');
    table(['Chauffeur', 'Pleins', 'Litres', 'Missions (terminées / total)', 'Km missions', 'Infractions', 'Amendes', 'Points retirés'],
      r.drivers.map((d) => [d.name, d.pleins, dec1(d.litres), `${d.missionsDone} / ${d.missions}`, int(d.missionKm), d.infractions, mad(d.amendes), d.points]),
      { right: [1, 2, 3, 4, 5, 6, 7] });
  }
  if (r.infractions.length) {
    section('Infractions');
    table(['Date', 'Véhicule', 'Chauffeur', 'Type', 'Montant', 'Points', 'Statut'],
      r.infractions.map((i) => [day(i.date), i.vehicule, i.driver || '—', i.type, mad(i.amount), i.points, STATUS[i.status] || i.status]), { right: [4, 5] });
  }
  if (r.leasing.length) {
    section('Leasing');
    table(['Véhicule', 'Organisme', 'Mensualité'], r.leasing.map((l) => [l.vehicule, l.organisme, mad(l.amount)]), { right: [2] });
  }

  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(107, 114, 128);
    pdf.text(clean(`Rapport généré automatiquement à partir des données saisies dans FleetOps - ${r.label}`), M, 203);
    pdf.text(`${i} / ${pages}`, W - M, 203, { align: 'right' });
  }
  return pdf;
}

export const fleetReportFileName = (r: MonthlyReport) => `Rapport FleetOps ${r.month}.pdf`;

/** CSV (semicolon, UTF-8 with BOM for Excel) with one section per table. */
export function fleetReportCsv(r: MonthlyReport) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const n2 = (v: number) => (v || 0).toFixed(2).replace('.', ',');
  const lines: string[] = [];
  const block = (title: string, head: string[], rows: (string | number)[][]) => {
    if (!rows.length) return;
    lines.push(esc(title), head.map(esc).join(';'), ...rows.map((row) => row.map(esc).join(';')), '');
  };
  block(`Rapport FleetOps - ${r.label}`, ['Catégorie', 'Montant (MAD)'], [...COST_CATEGORIES.map((k) => [COST_LABEL[k], n2(r.costs[k])]), ['Total', n2(r.costs.total)]]);
  block('Coûts par véhicule', ['Véhicule', 'Km', 'Litres', 'L/100 km', 'Carburant', 'Maintenance', 'Vidanges', 'Pneus', 'Charges', 'Leasing', 'Amendes', 'Total', 'Coût/km'],
    r.vehicles.map((v) => [v.immatriculation, v.km, n2(v.litres), v.l100 === null ? '' : n2(v.l100), n2(v.carburant), n2(v.maintenance), n2(v.vidange), n2(v.pneus), n2(v.charges), n2(v.leasing), n2(v.amendes), n2(v.total), v.costPerKm === null ? '' : n2(v.costPerKm)]));
  block('Chauffeurs', ['Chauffeur', 'Pleins', 'Litres', 'Missions', 'Missions terminées', 'Km missions', 'Infractions', 'Amendes', 'Points'],
    r.drivers.map((d) => [d.name, d.pleins, n2(d.litres), d.missions, d.missionsDone, d.missionKm, d.infractions, n2(d.amendes), d.points]));
  block('Maintenance', ['Date', 'Véhicule', 'Type', 'Intervention', 'Statut', 'Coût', 'Compté'],
    r.maintenance.items.map((m) => [day(m.date), m.vehicule, TYPE[m.type] || m.type, m.description, STATUS[m.status] || m.status, n2(m.cost), m.counted ? 'oui' : 'non']));
  return '\ufeff' + lines.join('\n');
}
