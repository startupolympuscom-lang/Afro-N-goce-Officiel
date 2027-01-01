import type { Chauffeur, Document, Mission, TicketCarburant, Vehicule } from '../../types';
import type { Infraction } from '../../stores/useInfractionStore';
import { monthKeyOf, monthOf } from '../../lib/fleetReports';

export const DOC_TYPE_LABEL: Record<string, string> = {
  permis_conduire: 'Permis de conduire', certificat_medical: 'Certificat médical', carte_professionnelle: 'Carte professionnelle',
  visite_medicale: 'Visite médicale', formation_continue: 'Formation continue', carte_carburant: 'Carte carburant', autre: 'Document',
};

/** Whole days from today to a date (negative when it is past). */
export function daysUntil(date?: string): number | null {
  if (!date) return null;
  const d = new Date(`${date.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

export interface DocAlert { label: string; date: string; days: number }

/** Permit, medical certificate, driver card and uploaded documents that are expired or expire within `within` days. */
export function driverAlerts(c: Chauffeur, docs: Document[], within = 30): DocAlert[] {
  const dated: [string, string | undefined][] = [
    ['Permis', c.dateExpirationPermis],
    ['Certificat médical', c.dateExpirationCertificatMedical],
    ['Carte conducteur', c.dateExpirationCarte],
    ...docs.filter((d) => d.entiteType === 'chauffeur' && d.entiteId === c.id).map((d) => [DOC_TYPE_LABEL[d.type] || d.type, d.dateExpiration] as [string, string]),
  ];
  const seen = new Set<string>();
  return dated
    .map(([label, date]) => ({ label, date: date || '', days: daysUntil(date) }))
    .filter((a): a is DocAlert => a.days !== null && a.days <= within)
    .filter((a) => { const k = `${a.label}|${a.date.slice(0, 10)}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.days - b.days);
}

export const alertText = (a: DocAlert) =>
  a.days < 0 ? `${a.label} expiré depuis ${-a.days} j` : a.days === 0 ? `${a.label} expire aujourd'hui` : `${a.label} expire dans ${a.days} j`;

/** The vehicle assigned to the driver (set on the vehicle, or on the driver for older data). */
export const assignedVehicle = (c: Chauffeur, vehicules: Vehicule[]) =>
  vehicules.find((v) => v.chauffeurAssigneId === c.id) || vehicules.find((v) => v.id === c.vehiculeAssigneId);

export interface DriverActivity { missions: number; done: number; km: number; pleins: number; litres: number; infractions: number; amendes: number; points: number }

/** What the driver did in a month, from missions, fuel tickets and fines. */
export function driverActivity(id: string, month: string, tickets: TicketCarburant[], missions: Mission[], infractions: Infraction[]): DriverActivity {
  const ms = missions.filter((m) => m.chauffeurId === id && monthOf(m.dateDepartReelle || m.dateDepartPlanifiee) === month);
  const done = ms.filter((m) => m.status === 'terminee');
  const ts = tickets.filter((t) => t.chauffeurId === id && monthOf(t.dateHeure) === month);
  const inf = infractions.filter((i) => i.chauffeurId === id && monthOf(i.date) === month);
  return {
    missions: ms.length,
    done: done.length,
    km: done.reduce((s, m) => s + (m.distanceReelle ?? m.distanceEstimee ?? 0), 0),
    pleins: ts.length,
    litres: Math.round(ts.reduce((s, t) => s + (t.volume || 0), 0)),
    infractions: inf.length,
    amendes: inf.reduce((s, i) => s + (i.montant || 0), 0),
    points: inf.reduce((s, i) => s + (i.pointsRetires || 0), 0),
  };
}

export const thisMonth = () => monthKeyOf(new Date());

/** Years and months since hiring, e.g. "3 ans 2 mois". */
export function seniority(date?: string) {
  if (!date) return '';
  const start = new Date(date);
  if (Number.isNaN(start.getTime())) return '';
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
  if (now.getDate() < start.getDate()) months--;
  if (months < 1) return "moins d'un mois";
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} an${y > 1 ? 's' : ''}` : '', m ? `${m} mois` : ''].filter(Boolean).join(' ');
}

export const initials = (c: Pick<Chauffeur, 'prenom' | 'nom'>) => `${c.prenom?.[0] || ''}${c.nom?.[0] || ''}`.toUpperCase();
