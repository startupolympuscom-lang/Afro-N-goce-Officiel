import { jsPDF } from 'jspdf';
import type { Vehicule } from '../../../types';
import type { Prestataire } from '../../../stores/usePrestataireStore';
import { POSITION_LABEL, tyreCost, type Montage } from './montages';

/** jsPDF's standard fonts have no narrow/normal no-break spaces. */
const pdfText = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');
const money = (n: number) => pdfText(new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n));

export const montageBcNumber = (m: Montage) =>
  m.tyres.find((t) => t.numeroCommande)?.numeroCommande || `BC-PNEU-${(m.tyres[0].montageId || m.tyres[0].id).slice(-6).toUpperCase()}`;

/** FleetOps purchase order for the tyres of one fitting. */
export function downloadMontageBc(m: Montage, vehicule: Vehicule | undefined, supplier: Prestataire | undefined) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const bcRef = montageBcNumber(m);

  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, 210, 35, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('FLEETOPS - BON DE COMMANDE (PNEU)', 15, 18);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Réf BC: ${bcRef}`, 15, 26);
  doc.text(`Date: ${new Date(m.date).toLocaleDateString('fr-FR')}`, 150, 26);
  doc.setTextColor(0, 0, 0);

  doc.setDrawColor(220, 225, 230);
  doc.setFillColor(245, 247, 250);
  doc.rect(15, 45, 85, 40, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.text('FOURNISSEUR :', 20, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(supplier?.nom || 'Non spécifié', 20, 58);
  doc.setFontSize(9);
  doc.text(`Contact: ${supplier?.contact || 'N/A'}`, 20, 64);
  doc.text(`Tél: ${supplier?.telephone || 'N/A'}`, 20, 70);
  doc.text(`Email: ${supplier?.email || 'N/A'}`, 20, 76);

  doc.rect(110, 45, 85, 40, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('VÉHICULE & PARC :', 115, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(`Immatriculation: ${vehicule?.immatriculation || 'N/A'}`, 115, 58);
  doc.setFontSize(9);
  doc.text(`Marque / Modèle: ${vehicule ? `${vehicule.marque} ${vehicule.modele}` : 'N/A'}`, 115, 64);
  doc.text(`Kilométrage: ${pdfText(new Intl.NumberFormat('fr-FR').format(m.kilometrage || 0))} km`, 115, 70);
  doc.text(`Parc: ${vehicule?.parc || 'N/A'}`, 115, 76);

  let y = 95;
  doc.setFillColor(11, 17, 32);
  doc.rect(15, y, 180, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('DÉSIGNATION / COMPOSANT', 20, y + 5.5);
  doc.text('QTÉ', 125, y + 5.5);
  doc.text('P.U (MAD)', 145, y + 5.5);
  doc.text('TOTAL (MAD)', 170, y + 5.5);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  y += 8;

  m.tyres.forEach((t) => {
    const cost = tyreCost(t);
    doc.setDrawColor(230, 235, 240);
    doc.line(15, y + 7, 195, y + 7);
    doc.text(doc.splitTextToSize(`Pneu ${t.marque} ${t.modele} ${t.dimensions} (${POSITION_LABEL[t.position]})`, 100)[0], 20, y + 5);
    doc.text('1', 125, y + 5);
    doc.text(money(cost), 145, y + 5);
    doc.text(money(cost), 170, y + 5);
    y += 8;
  });

  y += 5;
  doc.setDrawColor(11, 17, 32);
  doc.setLineWidth(0.5);
  doc.line(130, y, 195, y);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('MONTANT TOTAL :', 130, y);
  doc.text(`${money(m.total)} MAD`, 195, y, { align: 'right' });

  doc.save(`BC_${bcRef}.pdf`);
}
