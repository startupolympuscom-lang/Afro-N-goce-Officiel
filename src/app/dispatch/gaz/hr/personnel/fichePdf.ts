import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PersonnelRecord } from '../../../../../stores/useDispatchGazStore';
import { getCompany } from '../../../../../lib/dispatchCompanies';
import { LEVEL_LABEL, RECORD_LABEL, RECORD_TYPES, SEVERITY_LABEL, summarize, type PersonEntry } from '../../../../../lib/personnel';

const clean = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ').replace(/[’]/g, "'");
const day = (d: string) => d.split('-').reverse().join('/');

export function recordDetails(r: PersonnelRecord) {
  return [
    r.type === 'retard' && [r.time && `arrivé(e) à ${r.time}`, r.minutesLate && `${r.minutesLate} min de retard`].filter(Boolean).join(', '),
    r.type === 'absence' && `${r.days || 1} jour(s), ${r.justified ? 'justifiée' : 'non justifiée'}`,
    r.severity && `gravité ${SEVERITY_LABEL[r.severity].toLowerCase()}`,
    r.level && LEVEL_LABEL[r.level],
  ].filter(Boolean).join(' · ');
}

/** The person's file: identity, counts per type and every declaration. */
export function downloadFichePdf(p: PersonEntry, records: PersonnelRecord[]) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 14;
  pdf.setFillColor(37, 99, 235);
  pdf.rect(0, 0, 210, 24, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9);
  pdf.text('AFRO DISPATCH - FICHE DU PERSONNEL', M, 9);
  pdf.setFontSize(16);
  pdf.text(clean(p.fullName), M, 18);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5);
  pdf.text(clean(`Éditée le ${new Date().toLocaleDateString('fr-FR')}`), 210 - M, 18, { align: 'right' });
  pdf.setTextColor(17, 24, 39);

  const rows: [string, string][] = ([
    ['Fonction', p.fonction], ['Société', p.company ? getCompany(p.company).name : ''], ['Statut', p.status === 'actif' ? 'Actif' : 'Inactif'],
    ['Téléphone', p.phone], ['Email', p.email], ['CIN', p.cin], ['CNSS', p.cnss], ['Adresse', p.address],
    ["Date d'embauche", p.dateEmbauche ? day(p.dateEmbauche) : ''], ["Contact d'urgence", [p.urgenceNom, p.urgenceTel].filter(Boolean).join(' · ')],
  ] as [string, string][]).filter(([, v]) => v);
  autoTable(pdf, {
    startY: 30, body: rows.map(([k, v]) => [clean(k), clean(v)]), theme: 'plain', margin: { left: M, right: M },
    styles: { fontSize: 9, cellPadding: 1.4 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } },
  });
  let y = ((pdf as any).lastAutoTable?.finalY ?? 60) + 6;

  const sum = summarize(records);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11);
  pdf.text('Synthèse', M, y);
  autoTable(pdf, {
    startY: y + 2, head: [RECORD_TYPES.map((t) => clean(RECORD_LABEL[t]))], body: [RECORD_TYPES.map((t) => String(sum.total[t]))],
    theme: 'grid', margin: { left: M, right: M }, styles: { fontSize: 8, halign: 'center' }, headStyles: { fillColor: [37, 99, 235] },
  });
  y = ((pdf as any).lastAutoTable?.finalY ?? y) + 8;

  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11);
  pdf.text(`Historique (${records.length} déclaration${records.length > 1 ? 's' : ''})`, M, y);
  autoTable(pdf, {
    startY: y + 2,
    head: [['Date', 'Type', 'Détails', 'Description', 'Déclaré par']],
    body: records.length ? records.map((r) => [day(r.date), clean(RECORD_LABEL[r.type]), clean(recordDetails(r)), clean(r.description || ''), clean(r.recordedBy || '')]) : [['', 'Aucune déclaration', '', '', '']],
    theme: 'striped', margin: { left: M, right: M, bottom: 16 }, styles: { fontSize: 8, cellPadding: 1.6, overflow: 'linebreak' },
    headStyles: { fillColor: [37, 99, 235] }, columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 32 }, 2: { cellWidth: 40 }, 4: { cellWidth: 28 } },
  });
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(107, 114, 128);
    pdf.text(clean(`Fiche confidentielle - ${p.fullName}`), M, 290);
    pdf.text(`${i} / ${pages}`, 210 - M, 290, { align: 'right' });
  }
  pdf.save(`Fiche ${p.fullName}.pdf`.replace(/[\\/:*?"<>|]/g, '-'));
}
